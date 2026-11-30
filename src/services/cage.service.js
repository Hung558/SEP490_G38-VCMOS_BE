const Cage = require('../models/Cage');

const STRUCTURAL_CAGE_FIELDS = ['zone', 'isIsolated', 'size', 'maxWeightKg', 'gridRow', 'gridCol'];

class ServiceError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.name = 'ServiceError';
    this.statusCode = statusCode;
  }
}

// Chuyển lỗi trùng unique index MongoDB (11000) thành lỗi nghiệp vụ 409 rõ ràng
const handleError = (err) => {
  if (err instanceof ServiceError) throw err;
  if (err.code === 11000) {
    const isGridDuplicate =
      Boolean(err.keyPattern && (err.keyPattern.gridRow || err.keyPattern.gridCol)) ||
      String(err.message || '').includes('gridRow');
    if (isGridDuplicate) {
      throw new ServiceError(
        'Vị trí ô (gridRow, gridCol) trong khu vực này đã có chuồng khác',
        409
      );
    }
    throw new ServiceError('Nhãn chuồng đã tồn tại', 409);
  }
  throw err;
};

/**
 * Create a cage.
 * Luôn ép status = 'Available' ở tầng server để không bao giờ tạo chuồng ở trạng thái Occupied/Deleted thủ công.
 */
async function createCage(data) {
  try {
    return await Cage.create({ ...data, status: 'Available' });
  } catch (err) {
    handleError(err);
  }
}

/**
 * List cages with optional filters and pagination.
 * Mặc định ẩn các chuồng đã xóa mềm (status: 'Deleted'), trừ khi client lọc rõ ?status=Deleted.
 * filters: { status, size, zone, isIsolated }
 * options: { page = 1, limit = 20, sort = 'label' }
 */
async function getCages(filters = {}, options = {}) {
  const { page = 1, limit = 20, sort = 'label' } = options;
  const queryFilter =
    filters.status !== undefined ? { ...filters } : { ...filters, status: { $ne: 'Deleted' } };

  const [items, total] = await Promise.all([
    Cage.find(queryFilter)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Cage.countDocuments(queryFilter),
  ]);

  return {
    items,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

/**
 * Lấy sơ đồ chuồng theo 2 khu vực thực tế:
 * - holding: zone='Holding' (khu chuồng chờ — bên trong tách riêng tiểu khu normal và isolated)
 * - inpatient: zone='InpatientWard' (khu nội trú — bên trong tách riêng tiểu khu normal và isolated)
 * Mỗi khu và tiểu khu đều có { maxRow, maxCol, cages } sắp xếp gridRow ASC, gridCol ASC, kèm activeAssignment nếu đang Occupied.
 * Luôn bỏ qua các chuồng đã xóa mềm (status: 'Deleted').
 */
async function getCageLayout() {
  const CageAssignment = require('../models/CageAssignment');
  const InpatientRecord = require('../models/InpatientRecord');

  const [allCages, openAssignments, openInpatients] = await Promise.all([
    Cage.find({ status: { $ne: 'Deleted' } }).sort({ gridRow: 1, gridCol: 1, label: 1 }).lean(),
    CageAssignment.find({ releasedAt: null })
      .select('_id cageId orderId assignedAt')
      .populate({
        path: 'orderId',
        select: 'code date derivedStatus petId',
        populate: { path: 'petId', select: 'code name species breed weight' },
      })
      .lean(),
    InpatientRecord.find({ status: 'Admitted' })
      .select('_id cageId orderId petId admittedAt')
      .populate('petId', 'code name species breed weight')
      .populate('orderId', 'code date derivedStatus')
      .lean(),
  ]);

  const assignmentByCageId = new Map();
  for (const assign of openAssignments) {
    const cageKey = String(assign.cageId);
    const order = assign.orderId && typeof assign.orderId === 'object' ? assign.orderId : null;
    const pet = order && order.petId && typeof order.petId === 'object' ? order.petId : null;
    assignmentByCageId.set(cageKey, {
      assignmentId: assign._id,
      orderId: order ? order._id : assign.orderId || null,
      orderCode: order ? order.code : null,
      assignedAt: assign.assignedAt || null,
      pet: pet
        ? {
            _id: pet._id,
            code: pet.code,
            name: pet.name,
            species: pet.species,
            breed: pet.breed,
            weight: pet.weight,
          }
        : null,
    });
  }

  for (const inp of openInpatients) {
    const cageKey = String(inp.cageId);
    if (assignmentByCageId.has(cageKey)) continue;
    const order = inp.orderId && typeof inp.orderId === 'object' ? inp.orderId : null;
    const pet = inp.petId && typeof inp.petId === 'object' ? inp.petId : null;
    assignmentByCageId.set(cageKey, {
      assignmentId: null,
      inpatientRecordId: inp._id,
      orderId: order ? order._id : inp.orderId || null,
      orderCode: order ? order.code : null,
      assignedAt: inp.admittedAt || null,
      pet: pet
        ? {
            _id: pet._id,
            code: pet.code,
            name: pet.name,
            species: pet.species,
            breed: pet.breed,
            weight: pet.weight,
          }
        : null,
    });
  }

  const enrichedCages = allCages.map((cage) => ({
    ...cage,
    activeAssignment:
      cage.status === 'Occupied' ? assignmentByCageId.get(String(cage._id)) || null : null,
  }));

  const buildSubGrid = (cages) => {
    let maxRow = 0;
    let maxCol = 0;
    for (const c of cages) {
      if (typeof c.gridRow === 'number' && c.gridRow > maxRow) maxRow = c.gridRow;
      if (typeof c.gridCol === 'number' && c.gridCol > maxCol) maxCol = c.gridCol;
    }
    return { maxRow, maxCol, cages };
  };

  const buildZoneGrid = (cages) => {
    const normalCages = cages.filter((c) => !c.isIsolated);
    const isolatedCages = cages.filter((c) => Boolean(c.isIsolated));
    return {
      ...buildSubGrid(cages),
      normal: buildSubGrid(normalCages),
      isolated: buildSubGrid(isolatedCages),
    };
  };

  const holdingCages = enrichedCages.filter((c) => c.zone === 'Holding');
  const inpatientCages = enrichedCages.filter((c) => c.zone === 'InpatientWard');

  return {
    totalCages: enrichedCages.length,
    zones: {
      holding: buildZoneGrid(holdingCages),
      inpatient: buildZoneGrid(inpatientCages),
    },
    cages: enrichedCages,
  };
}

/**
 * Get a single cage by id (bỏ qua chuồng đã xóa mềm).
 */
async function getCageById(id) {
  const cage = await Cage.findById(id);
  if (!cage || cage.status === 'Deleted') throw new ServiceError('Không tìm thấy chuồng', 404);
  return cage;
}

/**
 * Update a cage by id.
 * - Chuồng đã xóa mềm (Deleted) không thể cập nhật (404).
 * - Nếu thay đổi cấu trúc/tọa độ (zone, isIsolated, size, maxWeightKg, gridRow, gridCol):
 *   cập nhật nguyên tử với điều kiện status = 'Available' để chặn sửa chuồng đang có thú cưng (409).
 */
async function updateCage(id, data) {
  if (data && data.status !== undefined) {
    throw new ServiceError(
      'Không được phép cập nhật thủ công trạng thái chuồng; hệ thống tự động đổi Available/Occupied khi gán hoặc trả chuồng',
      400
    );
  }

  const modifiesStructure = STRUCTURAL_CAGE_FIELDS.some((field) => data[field] !== undefined);

  try {
    if (modifiesStructure && typeof Cage.findOneAndUpdate === 'function') {
      const updated = await Cage.findOneAndUpdate(
        { _id: id, status: 'Available' },
        data,
        { returnDocument: 'after', runValidators: true }
      );
      if (updated) return updated;

      const existing = await Cage.findById(id);
      if (!existing || existing.status === 'Deleted') {
        throw new ServiceError('Không tìm thấy chuồng', 404);
      }
      throw new ServiceError(
        'Không thể sửa cấu hình hoặc di chuyển tọa độ chuồng đang có thú cưng (Occupied)',
        409
      );
    }

    const cage = await Cage.findOneAndUpdate(
      { _id: id, status: { $ne: 'Deleted' } },
      data,
      { returnDocument: 'after', runValidators: true }
    );
    if (!cage) throw new ServiceError('Không tìm thấy chuồng', 404);
    return cage;
  } catch (err) {
    handleError(err);
  }
}

/**
 * Admin xóa mềm chuồng khỏi sơ đồ (status -> 'Deleted', deletedAt = now):
 * - Giữ nguyên bản ghi trong DB để bảo toàn lịch sử phân công / nội trú cũ (BR-22),
 *   đồng thời nhả nhãn chuồng và tọa độ lưới nhờ partial unique index.
 * - Chặn (409) nếu chuồng đang có thú cưng (Occupied hoặc còn CageAssignment/InpatientRecord đang mở).
 * - Gỡ reservedCageId khỏi các lịch hẹn Booked chưa check-in để tránh lỗi khi khách đến check-in.
 */
async function deleteCage(id) {
  const CageAssignment = require('../models/CageAssignment');
  const InpatientRecord = require('../models/InpatientRecord');
  const AppointmentOrder = require('../models/AppointmentOrder');

  const existing = await Cage.findById(id).lean();
  if (!existing || existing.status === 'Deleted') {
    throw new ServiceError('Không tìm thấy chuồng', 404);
  }
  if (existing.status === 'Occupied') {
    throw new ServiceError('Không thể xóa chuồng đang có thú cưng (Occupied)', 409);
  }

  const [hasOpenAssignment, hasActiveInpatient] = await Promise.all([
    CageAssignment.exists({ cageId: id, releasedAt: null }),
    InpatientRecord.exists({ cageId: id, status: 'Admitted' }),
  ]);

  if (hasOpenAssignment || hasActiveInpatient) {
    throw new ServiceError('Không thể xóa chuồng đang có thú cưng lưu giữ hoặc nội trú', 409);
  }

  const deleted = await Cage.findOneAndUpdate(
    { _id: id, status: 'Available' },
    { $set: { status: 'Deleted', deletedAt: new Date() } },
    { returnDocument: 'after' }
  ).lean();

  if (!deleted) {
    throw new ServiceError('Chuồng vừa chuyển trạng thái hoặc đã bị xóa, không thể thực hiện', 409);
  }

  // Gỡ giữ chỗ dự kiến trên các đơn Booked chưa check-in để tránh gán nhầm chuồng đã xóa mềm
  await AppointmentOrder.updateMany(
    { reservedCageId: id, derivedStatus: 'Booked' },
    { $set: { reservedCageId: null } }
  );

  return deleted;
}

// Tải trọng tối đa theo kích thước chuồng (BR-11: S <= 5kg, M: 5-15kg, L: 15-30kg, XL: > 30kg)
const CAGE_MAX_WEIGHT_BY_SIZE = {
  S: 5,
  M: 15,
  L: 30,
  XL: Infinity,
};

const CAGE_SIZE_ORDER = ['S', 'M', 'L', 'XL'];

/**
 * Thứ tự ưu tiên cỡ chuồng phù hợp theo cân nặng (chọn cỡ vừa vặn nhỏ nhất trước để tránh lãng phí chuồng lớn).
 * Nếu chưa có cân nặng thì ưu tiên từ nhỏ đến lớn: S -> M -> L -> XL.
 */
function getPreferredCageSizeOrder(petWeight) {
  if (typeof petWeight !== 'number' || !Number.isFinite(petWeight) || petWeight <= 0) {
    return [...CAGE_SIZE_ORDER];
  }
  if (petWeight <= CAGE_MAX_WEIGHT_BY_SIZE.S) return ['S', 'M', 'L', 'XL'];
  if (petWeight <= CAGE_MAX_WEIGHT_BY_SIZE.M) return ['M', 'L', 'XL'];
  if (petWeight <= CAGE_MAX_WEIGHT_BY_SIZE.L) return ['L', 'XL'];
  return ['XL'];
}

/**
 * Kiểm tra chuồng có phù hợp với cân nặng thú cưng và yêu cầu cách ly hay không (BR-11).
 * @param {string} cageSize - 'S' | 'M' | 'L' | 'XL'
 * @param {number} [petWeight] - Cân nặng thú cưng (kg)
 * @param {boolean} [isIsolated=false] - Cờ chuồng cách ly
 * @param {boolean} [requiresIsolation=false] - Thú cưng có cần cách ly không
 * @param {number} [maxWeightKg] - Tải trọng tối đa riêng của chuồng (nếu có cấu hình)
 * @returns {{ allowed: boolean, reason?: string }}
 */
function canCageAccommodatePet(
  cageSize,
  petWeight,
  isIsolated = false,
  requiresIsolation = false,
  maxWeightKg = null
) {
  if (requiresIsolation !== undefined && requiresIsolation !== null) {
    if (Boolean(isIsolated) !== Boolean(requiresIsolation)) {
      return {
        allowed: false,
        reason: requiresIsolation
          ? 'Thú cưng nghi nhiễm bệnh truyền nhiễm bắt buộc phải xếp vào chuồng cách ly (isIsolated = true)'
          : 'Thú cưng thông thường không được xếp vào chuồng cách ly (isIsolated = false)',
      };
    }
  }

  if (typeof petWeight === 'number' && Number.isFinite(petWeight) && petWeight > 0 && cageSize) {
    const limit =
      typeof maxWeightKg === 'number' && maxWeightKg > 0
        ? maxWeightKg
        : CAGE_MAX_WEIGHT_BY_SIZE[cageSize];

    if (limit !== undefined && petWeight > limit) {
      return {
        allowed: false,
        reason: `Chuồng cỡ ${cageSize} (tối đa ${limit}kg) không phù hợp với thú cưng nặng ${petWeight}kg`,
      };
    }
  }

  return { allowed: true };
}

module.exports = {
  ServiceError,
  CAGE_MAX_WEIGHT_BY_SIZE,
  getPreferredCageSizeOrder,
  canCageAccommodatePet,
  createCage,
  getCages,
  getCageLayout,
  getCageById,
  updateCage,
  deleteCage,
};