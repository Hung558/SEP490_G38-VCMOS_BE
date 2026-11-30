const mongoose = require('mongoose');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret_key';
const TEST_MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/vcmos_test';

const app = require('../server');
const User = require('../src/models/User');
const Pet = require('../src/models/Pet');
const Cage = require('../src/models/Cage');
const AppointmentOrder = require('../src/models/AppointmentOrder');
const CageAssignment = require('../src/models/CageAssignment');

let adminUser;
let receptionUser;
let ownerUser;
let petDoc;
let adminToken;
let receptionToken;

const signToken = (user) =>
  jwt.sign({ id: user._id.toString(), role: user.role }, process.env.JWT_SECRET, { expiresIn: '1d' });

beforeAll(async () => {
  await mongoose.connect(TEST_MONGO_URI);
  await mongoose.connection.db.dropDatabase();
  await Promise.all([User.syncIndexes(), Cage.syncIndexes()]);

  const passwordHash = await bcrypt.hash('123456', 10);
  [adminUser, receptionUser, ownerUser] = await User.create([
    { code: 'USR-CAGE01', fullName: 'Admin Cage', phone: '0909000001', passwordHash, role: 'Admin', status: 'Active' },
    { code: 'USR-CAGE02', fullName: 'Reception Cage', phone: '0909000002', passwordHash, role: 'Receptionist', status: 'Active' },
    { code: 'USR-CAGE03', fullName: 'Owner Cage', phone: '0909000003', passwordHash, role: 'PetOwner', status: 'Active' },
  ]);

  petDoc = await Pet.create({
    code: 'PET-CAGE01',
    ownerId: ownerUser._id,
    name: 'Milo',
    species: 'Dog',
    breed: 'Poodle',
    weight: 6.5,
  });

  adminToken = signToken(adminUser);
  receptionToken = signToken(receptionUser);
});

afterEach(async () => {
  await Promise.all([
    CageAssignment.deleteMany({}),
    AppointmentOrder.deleteMany({}),
    Cage.deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
});

describe('Cage API — Sơ đồ chuồng theo tọa độ lưới (zone, isIsolated, gridRow, gridCol)', () => {
  it('Admin tạo chuồng kèm zone, gridRow, gridCol, maxWeightKg thành công', async () => {
    const res = await request(app)
      .post('/api/cages')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        label: 'NT-01',
        size: 'L',
        zone: 'InpatientWard',
        maxWeightKg: 25,
        isIsolated: false,
        gridRow: 1,
        gridCol: 2,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.label).toBe('NT-01');
    expect(res.body.data.zone).toBe('InpatientWard');
    expect(res.body.data.maxWeightKg).toBe(25);
    expect(res.body.data.gridRow).toBe(1);
    expect(res.body.data.gridCol).toBe(2);
    expect(res.body.data.status).toBe('Available');
  });

  it('Trả 400 nếu thiếu zone/gridRow/gridCol hoặc giá trị không hợp lệ', async () => {
    const missingGrid = await request(app)
      .post('/api/cages')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ label: 'H-01', size: 'M', zone: 'Holding' });
    expect(missingGrid.status).toBe(400);

    const badZone = await request(app)
      .post('/api/cages')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ label: 'NT-BAD', size: 'M', zone: 'InvalidZone', gridRow: 1, gridCol: 1 });
    expect(badZone.status).toBe(400);

    const badGrid = await request(app)
      .post('/api/cages')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ label: 'NT-BAD2', size: 'M', zone: 'InpatientWard', gridRow: 0, gridCol: 1.5 });
    expect(badGrid.status).toBe(400);
  });

  it('Chặn trùng tọa độ (zone, isIsolated, gridRow, gridCol) trả 409 nhưng cho phép cùng (gridRow, gridCol) ở khu khác', async () => {
    const first = await request(app)
      .post('/api/cages')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ label: 'H-01', size: 'M', zone: 'Holding', isIsolated: false, gridRow: 1, gridCol: 1 });
    expect(first.status).toBe(201);

    // Trùng tọa độ trong cùng khu Holding -> 409
    const dupCoord = await request(app)
      .post('/api/cages')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ label: 'H-02', size: 'M', zone: 'Holding', isIsolated: false, gridRow: 1, gridCol: 1 });
    expect(dupCoord.status).toBe(409);
    expect(dupCoord.body.message).toMatch(/gridRow, gridCol/i);

    // Cùng tọa độ (1,1) nhưng ở khu InpatientWard -> 201 hợp lệ
    const otherZone = await request(app)
      .post('/api/cages')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ label: 'NT-01', size: 'L', zone: 'InpatientWard', isIsolated: false, gridRow: 1, gridCol: 1 });
    expect(otherZone.status).toBe(201);

    // Cùng tọa độ (1,1) ở Holding nhưng isIsolated=true -> 201 hợp lệ
    const isoZone = await request(app)
      .post('/api/cages')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ label: 'ISO-01', size: 'M', zone: 'Holding', isIsolated: true, gridRow: 1, gridCol: 1 });
    expect(isoZone.status).toBe(201);
  });

  it('Admin sửa/di chuyển chuồng Available thành công, nhưng CHẶN (409) khi sửa cấu trúc/tọa độ chuồng Occupied', async () => {
    const [freeCage, busyCage] = await Cage.create([
      { label: 'C-10', size: 'M', zone: 'Holding', maxWeightKg: 12, gridRow: 1, gridCol: 1, status: 'Available' },
      { label: 'C-11', size: 'M', zone: 'Holding', maxWeightKg: 12, gridRow: 1, gridCol: 2, status: 'Occupied' },
    ]);

    const okRes = await request(app)
      .patch(`/api/cages/${freeCage._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ zone: 'InpatientWard', maxWeightKg: null, gridRow: 2, gridCol: 3 });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.zone).toBe('InpatientWard');
    expect(okRes.body.data.maxWeightKg).toBeNull();
    expect(okRes.body.data.gridRow).toBe(2);
    expect(okRes.body.data.gridCol).toBe(3);

    // Chặn sửa tọa độ / zone / size khi chuồng đang Occupied -> 409
    const blockedMove = await request(app)
      .patch(`/api/cages/${busyCage._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ gridRow: 3, gridCol: 4 });
    expect(blockedMove.status).toBe(409);

    const blockedZone = await request(app)
      .patch(`/api/cages/${busyCage._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ zone: 'InpatientWard' });
    expect(blockedZone.status).toBe(409);

    // Chặn Admin tự sửa thủ công status của chuồng đang có thú cưng (Occupied -> Available) -> 400
    const blockedStatusFlip = await request(app)
      .patch(`/api/cages/${busyCage._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Available' });
    expect(blockedStatusFlip.status).toBe(400);

    // Chặn tạo chuồng mới với status = 'Occupied' -> 400
    const blockedCreateOccupied = await request(app)
      .post('/api/cages')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        label: 'C-BAD-OCC',
        size: 'M',
        zone: 'Holding',
        gridRow: 4,
        gridCol: 4,
        status: 'Occupied',
      });
    expect(blockedCreateOccupied.status).toBe(400);
  });

  it('GET /api/cages/layout trả về đúng 2 khu (holding, inpatient), trong mỗi khu tách riêng tiểu khu normal & isolated kèm maxRow/maxCol và activeAssignment', async () => {
    const [h1, h2, hIso, nt1, ntIso] = await Cage.create([
      { label: 'H-02', size: 'M', zone: 'Holding', isIsolated: false, gridRow: 2, gridCol: 3, status: 'Available' },
      { label: 'H-01', size: 'S', zone: 'Holding', isIsolated: false, gridRow: 1, gridCol: 1, status: 'Occupied' },
      { label: 'H-ISO-01', size: 'M', zone: 'Holding', isIsolated: true, gridRow: 1, gridCol: 2, status: 'Available' },
      { label: 'NT-01', size: 'L', zone: 'InpatientWard', isIsolated: false, gridRow: 1, gridCol: 2, status: 'Available' },
      { label: 'NT-ISO-01', size: 'M', zone: 'InpatientWard', isIsolated: true, gridRow: 2, gridCol: 1, status: 'Available' },
    ]);

    const order = await AppointmentOrder.create({
      code: 'APT-CGL001',
      petId: petDoc._id,
      ownerId: ownerUser._id,
      date: '2026-11-30',
      derivedStatus: 'CheckedIn',
      checkedInAt: new Date(),
    });
    await CageAssignment.create({
      cageId: h2._id,
      orderId: order._id,
      assignedById: receptionUser._id,
      assignedAt: new Date(),
      releasedAt: null,
    });

    const res = await request(app)
      .get('/api/cages/layout')
      .set('Authorization', `Bearer ${receptionToken}`);

    expect(res.status).toBe(200);
    const { zones, totalCages } = res.body.data;
    expect(totalCages).toBe(5);
    expect(Object.keys(zones).sort()).toEqual(['holding', 'inpatient']);
    expect(zones.isolation).toBeUndefined();

    // Holding: tổng 3 chuồng (normal: H-01 (1,1), H-02 (2,3); isolated: H-ISO-01 (1,2))
    expect(zones.holding.maxRow).toBe(2);
    expect(zones.holding.maxCol).toBe(3);
    expect(zones.holding.cages).toHaveLength(3);
    expect(zones.holding.normal.cages.map((c) => c.label)).toEqual(['H-01', 'H-02']);
    expect(zones.holding.normal.maxRow).toBe(2);
    expect(zones.holding.normal.maxCol).toBe(3);
    expect(zones.holding.normal.cages[0].activeAssignment).toMatchObject({
      orderCode: 'APT-CGL001',
      pet: expect.objectContaining({ name: 'Milo', code: 'PET-CAGE01' }),
    });
    expect(zones.holding.normal.cages[1].activeAssignment).toBeNull();
    expect(zones.holding.isolated.cages.map((c) => c.label)).toEqual(['H-ISO-01']);
    expect(zones.holding.isolated.maxRow).toBe(1);
    expect(zones.holding.isolated.maxCol).toBe(2);

    // Inpatient: tổng 2 chuồng (normal: NT-01 (1,2); isolated: NT-ISO-01 (2,1))
    expect(zones.inpatient.maxRow).toBe(2);
    expect(zones.inpatient.maxCol).toBe(2);
    expect(zones.inpatient.cages).toHaveLength(2);
    expect(zones.inpatient.normal.cages.map((c) => c.label)).toEqual(['NT-01']);
    expect(zones.inpatient.normal.maxRow).toBe(1);
    expect(zones.inpatient.normal.maxCol).toBe(2);
    expect(zones.inpatient.isolated.cages.map((c) => c.label)).toEqual(['NT-ISO-01']);
    expect(zones.inpatient.isolated.maxRow).toBe(2);
    expect(zones.inpatient.isolated.maxCol).toBe(1);

    expect(h1._id && hIso._id && nt1._id && ntIso._id).toBeTruthy();
  });

  it('DELETE /api/cages/:id xóa mềm (status=Deleted) chuồng trống kể cả khi đã có lịch sử cũ, ẩn khỏi danh sách/layout, nhả nhãn & tọa độ để tạo mới, và chặn chuồng đang Occupied (409)', async () => {
    const [unusedCage, usedCage, occupiedCage] = await Cage.create([
      { label: 'DEL-01', size: 'S', zone: 'Holding', gridRow: 1, gridCol: 1, status: 'Available' },
      { label: 'DEL-02', size: 'S', zone: 'Holding', gridRow: 1, gridCol: 2, status: 'Available' },
      { label: 'DEL-03', size: 'S', zone: 'Holding', gridRow: 1, gridCol: 3, status: 'Occupied' },
    ]);

    const doneOrder = await AppointmentOrder.create({
      code: 'APT-CGDEL1',
      petId: petDoc._id,
      ownerId: ownerUser._id,
      date: '2026-11-30',
      derivedStatus: 'Done',
      checkedInAt: new Date(),
    });
    await CageAssignment.create({
      cageId: usedCage._id,
      orderId: doneOrder._id,
      assignedById: receptionUser._id,
      assignedAt: new Date(),
      releasedAt: new Date(),
    });

    // Đơn Booked tương lai đang giữ chỗ dự kiến vào unusedCage -> phải tự gỡ reservedCageId về null khi xóa mềm
    const futureBookedOrder = await AppointmentOrder.create({
      code: 'APT-CGDEL2',
      petId: petDoc._id,
      ownerId: ownerUser._id,
      date: '2026-12-15',
      derivedStatus: 'Booked',
      reservedCageId: unusedCage._id,
    });

    // 1. Xóa mềm chuồng nhập thừa chưa từng dùng -> 200, giữ bản ghi status='Deleted' trong DB
    const okDel = await request(app)
      .delete(`/api/cages/${unusedCage._id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(okDel.status).toBe(200);
    expect(okDel.body.data.status).toBe('Deleted');
    expect(okDel.body.data.deletedAt).toBeTruthy();

    const clearedBooked = await AppointmentOrder.findById(futureBookedOrder._id).lean();
    expect(clearedBooked.reservedCageId).toBeNull();

    // 2. Xóa mềm chuồng trống đã có lịch sử cũ (đã giải phóng) -> 200, vẫn bảo toàn bản ghi DB cho kiểm toán BR-22
    const histDel = await request(app)
      .delete(`/api/cages/${usedCage._id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(histDel.status).toBe(200);
    expect(histDel.body.data.status).toBe('Deleted');
    const stillInDb = await Cage.findById(usedCage._id).lean();
    expect(stillInDb).toBeTruthy();
    expect(stillInDb.status).toBe('Deleted');

    // 3. Chuồng đã xóa mềm không còn hiện trong GET /api/cages, GET /api/cages/layout và GET/PATCH/DELETE /:id trả 404
    const listRes = await request(app)
      .get('/api/cages')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items.map((c) => c.label)).toEqual(['DEL-03']);

    const layoutRes = await request(app)
      .get('/api/cages/layout')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(layoutRes.status).toBe(200);
    expect(layoutRes.body.data.totalCages).toBe(1);

    const getDeletedRes = await request(app)
      .get(`/api/cages/${unusedCage._id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(getDeletedRes.status).toBe(404);

    const patchDeletedRes = await request(app)
      .patch(`/api/cages/${unusedCage._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ label: 'DEL-01-NEW' });
    expect(patchDeletedRes.status).toBe(404);

    const delAgainRes = await request(app)
      .delete(`/api/cages/${unusedCage._id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delAgainRes.status).toBe(404);

    // 4. Sau khi xóa mềm, Admin có thể tạo lại chuồng mới dùng đúng nhãn & tọa độ cũ (1, 1)
    const recreateRes = await request(app)
      .post('/api/cages')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ label: 'DEL-01', size: 'M', zone: 'Holding', gridRow: 1, gridCol: 1 });
    expect(recreateRes.status).toBe(201);
    expect(recreateRes.body.data.status).toBe('Available');

    // 5. Vẫn chặn xóa mềm chuồng đang Occupied -> 409
    const occDel = await request(app)
      .delete(`/api/cages/${occupiedCage._id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(occDel.status).toBe(409);
  });

  it('Lọc danh sách chuồng theo ?zone=InpatientWard và chặn Receptionist tạo chuồng (403)', async () => {
    await Cage.create([
      { label: 'H-01', size: 'S', zone: 'Holding', gridRow: 1, gridCol: 1 },
      { label: 'NT-01', size: 'M', zone: 'InpatientWard', gridRow: 1, gridCol: 1 },
      { label: 'NT-02', size: 'L', zone: 'InpatientWard', isIsolated: true, gridRow: 1, gridCol: 1 },
    ]);

    const resWard = await request(app)
      .get('/api/cages?zone=InpatientWard')
      .set('Authorization', `Bearer ${receptionToken}`);
    expect(resWard.status).toBe(200);
    expect(resWard.body.data.items).toHaveLength(2);

    const forbidden = await request(app)
      .post('/api/cages')
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ label: 'NT-99', size: 'M', zone: 'InpatientWard', gridRow: 2, gridCol: 2 });
    expect(forbidden.status).toBe(403);
  });
});
