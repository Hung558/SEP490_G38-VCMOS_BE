jest.mock('../../src/models/Cage', () => ({
  create: jest.fn(),
  find: jest.fn(),
  countDocuments: jest.fn(),
  findById: jest.fn(),
  findByIdAndUpdate: jest.fn(),
  findOneAndUpdate: jest.fn(),
  findOneAndDelete: jest.fn(),
}));

const Cage = require('../../src/models/Cage');
const cageService = require('../../src/services/cage.service');

const { ServiceError } = cageService;

const CAGE_ID = '6ad96d4a9664da6b2c0d8d70';

const sampleCage = (overrides = {}) => ({
  _id: CAGE_ID,
  label: 'A-01',
  size: 'M',
  isIsolated: false,
  status: 'Available',
  ...overrides,
});

// Builds the chain used by getCages: find().sort().skip().limit().lean()
const mockFindChain = (items) => {
  const chain = {
    sort: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    lean: jest.fn().mockResolvedValue(items),
  };
  Cage.find.mockReturnValue(chain);
  return chain;
};

// Asserts that a promise rejects with a ServiceError of the given status/message
const expectServiceError = async (promise, statusCode, message) => {
  await expect(promise).rejects.toBeInstanceOf(ServiceError);
  await expect(promise).rejects.toMatchObject({ statusCode, message });
};

beforeEach(() => {
  jest.resetAllMocks();
});

describe('ServiceError', () => {
  it('stores message, name and statusCode', () => {
    const err = new ServiceError('Lỗi', 404);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('ServiceError');
    expect(err.message).toBe('Lỗi');
    expect(err.statusCode).toBe(404);
  });

  it('defaults statusCode to 500', () => {
    expect(new ServiceError('Lỗi').statusCode).toBe(500);
  });
});

describe('createCage', () => {
  it('creates a cage with the given data and returns it', async () => {
    const data = { label: 'A-01', size: 'M' };
    const created = sampleCage();
    Cage.create.mockResolvedValue(created);

    const result = await cageService.createCage(data);

    expect(Cage.create).toHaveBeenCalledTimes(1);
    expect(Cage.create).toHaveBeenCalledWith({ ...data, status: 'Available' });
    expect(result).toBe(created);
  });

  it('throws a 409 ServiceError when the label already exists', async () => {
    Cage.create.mockRejectedValue({ code: 11000 });

    await expectServiceError(
      cageService.createCage({ label: 'A-01', size: 'M' }),
      409,
      'Nhãn chuồng đã tồn tại'
    );
  });

  it('rethrows unexpected errors unchanged', async () => {
    const dbError = new Error('DB down');
    Cage.create.mockRejectedValue(dbError);

    await expect(cageService.createCage({ label: 'A-01', size: 'M' })).rejects.toBe(dbError);
  });
});

describe('getCages', () => {
  it('uses default pagination and sort when no options are given', async () => {
    const items = [sampleCage()];
    const chain = mockFindChain(items);
    Cage.countDocuments.mockResolvedValue(1);

    const result = await cageService.getCages();

    expect(Cage.find).toHaveBeenCalledWith({ status: { $ne: 'Deleted' } });
    expect(chain.sort).toHaveBeenCalledWith('label');
    expect(chain.skip).toHaveBeenCalledWith(0);
    expect(chain.limit).toHaveBeenCalledWith(20);
    expect(chain.lean).toHaveBeenCalledTimes(1);
    expect(Cage.countDocuments).toHaveBeenCalledWith({ status: { $ne: 'Deleted' } });
    expect(result).toEqual({
      items,
      total: 1,
      page: 1,
      limit: 20,
      totalPages: 1,
    });
  });

  it('passes filters to both find and countDocuments', async () => {
    mockFindChain([]);
    Cage.countDocuments.mockResolvedValue(0);
    const filters = { status: 'Available', size: 'L', isIsolated: true };

    await cageService.getCages(filters);

    expect(Cage.find).toHaveBeenCalledWith(filters);
    expect(Cage.countDocuments).toHaveBeenCalledWith(filters);
  });

  it('applies custom page, limit and sort', async () => {
    const chain = mockFindChain([]);
    Cage.countDocuments.mockResolvedValue(45);

    const result = await cageService.getCages({}, { page: 3, limit: 10, sort: '-createdAt' });

    expect(chain.sort).toHaveBeenCalledWith('-createdAt');
    expect(chain.skip).toHaveBeenCalledWith(20); // (3 - 1) * 10
    expect(chain.limit).toHaveBeenCalledWith(10);
    expect(result.page).toBe(3);
    expect(result.limit).toBe(10);
    expect(result.total).toBe(45);
    expect(result.totalPages).toBe(5); // ceil(45 / 10)
  });

  it('returns totalPages = 0 when nothing matches', async () => {
    mockFindChain([]);
    Cage.countDocuments.mockResolvedValue(0);

    const result = await cageService.getCages();

    expect(result.items).toEqual([]);
    expect(result.total).toBe(0);
    expect(result.totalPages).toBe(0);
  });

  it('propagates database errors', async () => {
    const dbError = new Error('DB down');
    const chain = mockFindChain([]);
    chain.lean.mockRejectedValue(dbError);
    Cage.countDocuments.mockResolvedValue(0);

    await expect(cageService.getCages()).rejects.toBe(dbError);
  });
});

describe('getCageById', () => {
  it('returns the cage when found', async () => {
    const cage = sampleCage();
    Cage.findById.mockResolvedValue(cage);

    const result = await cageService.getCageById(CAGE_ID);

    expect(Cage.findById).toHaveBeenCalledWith(CAGE_ID);
    expect(result).toBe(cage);
  });

  it('throws a 404 ServiceError when the cage does not exist', async () => {
    Cage.findById.mockResolvedValue(null);

    await expectServiceError(cageService.getCageById(CAGE_ID), 404, 'Không tìm thấy chuồng');
  });

  it('propagates database errors', async () => {
    const dbError = new Error('DB down');
    Cage.findById.mockRejectedValue(dbError);

    await expect(cageService.getCageById(CAGE_ID)).rejects.toBe(dbError);
  });
});

describe('updateCage', () => {
  it('updates non-structural fields atomically when not Deleted', async () => {
    const data = { label: 'A-99' };
    const updated = sampleCage(data);
    Cage.findOneAndUpdate.mockResolvedValue(updated);

    const result = await cageService.updateCage(CAGE_ID, data);

    expect(Cage.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: CAGE_ID, status: { $ne: 'Deleted' } },
      data,
      {
        returnDocument: 'after',
        runValidators: true,
      }
    );
    expect(result).toBe(updated);
  });

  it('updates structural fields atomically only when status is Available', async () => {
    const data = { isIsolated: true, gridRow: 2, gridCol: 3 };
    const updated = sampleCage(data);
    Cage.findOneAndUpdate.mockResolvedValue(updated);

    const result = await cageService.updateCage(CAGE_ID, data);

    expect(Cage.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: CAGE_ID, status: 'Available' },
      data,
      { returnDocument: 'after', runValidators: true }
    );
    expect(result).toBe(updated);
  });

  it('throws 409 when updating structural fields of an Occupied cage', async () => {
    Cage.findOneAndUpdate.mockResolvedValue(null);
    Cage.findById.mockResolvedValue(sampleCage({ status: 'Occupied' }));

    await expectServiceError(
      cageService.updateCage(CAGE_ID, { gridRow: 3 }),
      409,
      'Không thể sửa cấu hình hoặc di chuyển tọa độ chuồng đang có thú cưng (Occupied)'
    );
  });

  it('throws 400 when attempting to manually update status', async () => {
    await expectServiceError(
      cageService.updateCage(CAGE_ID, { status: 'Available' }),
      400,
      'Không được phép cập nhật thủ công trạng thái chuồng; hệ thống tự động đổi Available/Occupied khi gán hoặc trả chuồng'
    );
  });

  it('throws a 404 ServiceError when the cage does not exist', async () => {
    Cage.findOneAndUpdate.mockResolvedValue(null);

    await expectServiceError(
      cageService.updateCage(CAGE_ID, { label: 'A-404' }),
      404,
      'Không tìm thấy chuồng'
    );
  });

  it('throws a 409 ServiceError when the new label already exists', async () => {
    Cage.findOneAndUpdate.mockRejectedValue({ code: 11000 });

    await expectServiceError(
      cageService.updateCage(CAGE_ID, { label: 'A-02' }),
      409,
      'Nhãn chuồng đã tồn tại'
    );
  });

  it('rethrows unexpected errors unchanged', async () => {
    const dbError = new Error('DB down');
    Cage.findOneAndUpdate.mockRejectedValue(dbError);

    await expect(cageService.updateCage(CAGE_ID, { size: 'L' })).rejects.toBe(dbError);
  });
});

describe('canCageAccommodatePet (BR-11)', () => {
  it('cho phép thú cưng có cân nặng nằm trong giới hạn kích thước chuồng (S <= 5kg, M <= 15kg, L <= 30kg, XL > 30kg)', () => {
    expect(cageService.canCageAccommodatePet('S', 4.5, false, false).allowed).toBe(true);
    expect(cageService.canCageAccommodatePet('M', 12, false, false).allowed).toBe(true);
    expect(cageService.canCageAccommodatePet('L', 25, false, false).allowed).toBe(true);
    expect(cageService.canCageAccommodatePet('XL', 45, false, false).allowed).toBe(true);
  });

  it('từ chối khi thú cưng nặng vượt quá tải trọng của chuồng', () => {
    const res = cageService.canCageAccommodatePet('S', 8.5, false, false);
    expect(res.allowed).toBe(false);
    expect(res.reason).toMatch(/Chuồng cỡ S/);
  });

  it('từ chối khi cờ cách ly không khớp (thú cần cách ly phải vào chuồng isIsolated = true)', () => {
    const res1 = cageService.canCageAccommodatePet('M', 10, false, true);
    expect(res1.allowed).toBe(false);
    expect(res1.reason).toMatch(/chuồng cách ly/);

    const res2 = cageService.canCageAccommodatePet('M', 10, true, false);
    expect(res2.allowed).toBe(false);
  });
});