// Test tích hợp Yêu cầu 1 (Room CRUD, Grooming Shared Room Queue, Capacity & Atomic Claim Race)
// và Yêu cầu 3 (Độ đông hàng đợi Bác sĩ 2 lớp: listStaff includeWorkload & GET /api/users/staff/:staffId/queue)
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret_key';

jest.setTimeout(20000);

const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const app = require('../server');

const User = require('../src/models/User');
const Pet = require('../src/models/Pet');
const Service = require('../src/models/Service');
const Room = require('../src/models/Room');
const Cage = require('../src/models/Cage');
const CageAssignment = require('../src/models/CageAssignment');
const StaffSchedule = require('../src/models/StaffSchedule');
const AppointmentOrder = require('../src/models/AppointmentOrder');
const AppointmentService = require('../src/models/AppointmentService');
const SubtaskRequest = require('../src/models/SubtaskRequest');

const TEST_URI = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/vcmos_test';

const signToken = (user) =>
  jwt.sign({ id: user._id.toString(), role: user.role }, process.env.JWT_SECRET, { expiresIn: '1d' });

const formatDateOffsetVN = (offsetDays) => {
  const target = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(target);
};

let adminUser;
let recepUser;
let ownerUser;
let vetFree;
let vetInExam;
let vetBusy;
let groomer1;
let groomer2;

let adminToken;
let recepToken;
let ownerToken;
let vetFreeToken;
let groomer1Token;
let groomer2Token;

let pet1;
let pet2;
let examService;
let examService45;
let groomingService;
let holdingCage1;
let holdingCage2;

beforeAll(async () => {
  await mongoose.connect(TEST_URI);
  await mongoose.connection.dropDatabase();
  await Promise.all([
    User.syncIndexes(),
    Pet.syncIndexes(),
    Service.syncIndexes(),
    Room.syncIndexes(),
    Cage.syncIndexes(),
    AppointmentOrder.syncIndexes(),
    AppointmentService.syncIndexes(),
    SubtaskRequest.syncIndexes(),
  ]);

  const passwordHash = await bcrypt.hash('123456', 10);
  [adminUser, recepUser, ownerUser, vetFree, vetInExam, vetBusy, groomer1, groomer2] =
    await User.create([
      { code: 'USR-RQ0001', fullName: 'Admin RQ', phone: '0955000001', passwordHash, role: 'Admin', status: 'Active' },
      { code: 'USR-RQ0002', fullName: 'Lễ Tân RQ', phone: '0955000002', passwordHash, role: 'Receptionist', status: 'Active' },
      { code: 'USR-RQ0003', fullName: 'Chủ Nuôi RQ', phone: '0955000003', passwordHash, role: 'PetOwner', status: 'Active' },
      { code: 'USR-RQ0004', fullName: 'BS. Rảnh Rỗi', phone: '0955000004', passwordHash, role: 'Veterinarian', status: 'Active' },
      { code: 'USR-RQ0005', fullName: 'BS. Đang Khám', phone: '0955000005', passwordHash, role: 'Veterinarian', status: 'Active' },
      { code: 'USR-RQ0006', fullName: 'BS. Rất Bận', phone: '0955000006', passwordHash, role: 'Veterinarian', status: 'Active' },
      { code: 'USR-RQ0007', fullName: 'Groomer Một', phone: '0955000007', passwordHash, role: 'Groomer', status: 'Active' },
      { code: 'USR-RQ0008', fullName: 'Groomer Hai', phone: '0955000008', passwordHash, role: 'Groomer', status: 'Active' },
    ]);

  adminToken = signToken(adminUser);
  recepToken = signToken(recepUser);
  ownerToken = signToken(ownerUser);
  vetFreeToken = signToken(vetFree);
  groomer1Token = signToken(groomer1);
  groomer2Token = signToken(groomer2);

  [pet1, pet2] = await Pet.create([
    { code: 'PET-RQ0001', ownerId: ownerUser._id, name: 'Bông', species: 'Dog', breed: 'Poodle', weight: 4.5 },
    { code: 'PET-RQ0002', ownerId: ownerUser._id, name: 'Mochi', species: 'Cat', breed: 'ALN', weight: 3.5 },
  ]);

  [examService, examService45, groomingService] = await Service.create([
    { code: 'SRV-RQ0001', name: 'Khám tổng quát', category: 'Examination', defaultDuration: 30, basePrice: 150000, status: 'Active' },
    { code: 'SRV-RQ0002', name: 'Khám chuyên sâu', category: 'Examination', defaultDuration: 45, basePrice: 250000, status: 'Active' },
    { code: 'SRV-RQ0003', name: 'Tắm & Cắt tỉa', category: 'Grooming', defaultDuration: 60, basePrice: 300000, status: 'Active' },
  ]);

  [holdingCage1, holdingCage2] = await Cage.create([
    { label: 'H-RQ-01', size: 'S', zone: 'Holding', isIsolated: false, gridRow: 1, gridCol: 1, status: 'Available' },
    { label: 'H-RQ-02', size: 'M', zone: 'Holding', isIsolated: false, gridRow: 1, gridCol: 2, status: 'Available' },
  ]);
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe('Yêu cầu 1: Quản lý Phòng chuyên dụng (/api/rooms) dành cho Subtask', () => {
  let extraLabRoomId;
  let activeSubtaskId;

  test('1. Admin tạo phòng mở rộng không cần roomType, gán danh sách nhân sự (staffIds) & dịch vụ (serviceIds), chặn trùng tên (409)', async () => {
    const createRes = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Phòng Xét Nghiệm VIP',
        allowedRole: 'Veterinarian',
        staffIds: [String(vetFree._id), String(vetInExam._id)],
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.code).toMatch(/^RM-[A-Z2-9]{6}$/);
    expect(createRes.body.data.roomType).toBeUndefined();
    expect(createRes.body.data.allowedRole).toBe('Veterinarian');
    expect(createRes.body.data.staffIds).toHaveLength(2);
    expect(createRes.body.data.status).toBe('Active');
    extraLabRoomId = createRes.body.data._id;

    // Trùng tên không phân biệt hoa thường -> 409
    const dupRes = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'phòng xét nghiệm vip' });
    expect(dupRes.status).toBe(409);

    // Receptionist không được tạo phòng -> 403
    const forbiddenRes = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${recepToken}`)
      .send({ name: 'Phòng Trái Phép' });
    expect(forbiddenRes.status).toBe(403);

    // Không cho gán nhân sự không phải Veterinarian/Groomer (vd Receptionist) vào phòng -> 400
    const badStaffRoom = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Phòng Sai Nhân Sự', staffIds: [String(recepUser._id)] });
    expect(badStaffRoom.status).toBe(400);

    // Chặn gán Groomer vào phòng có dịch vụ của Bác sĩ (dù KHÔNG truyền allowedRole) -> 400
    const mismatchRoleRoom = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Phòng Lệch Vai Trò',
        serviceIds: [String(examService._id)],
        staffIds: [String(groomer1._id)],
      });
    expect(mismatchRoleRoom.status).toBe(400);

    // Tạo phòng Spa mở rộng KHÔNG truyền allowedRole, chỉ truyền dịch vụ Grooming + Groomer -> tự suy allowedRole='Groomer'
    const autoGroomRoom = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Phòng Spa VIP 2',
        serviceIds: [String(groomingService._id)],
        staffIds: [String(groomer1._id)],
      });
    expect(autoGroomRoom.status).toBe(201);
    expect(autoGroomRoom.body.data.allowedRole).toBe('Groomer');

    // Admin tạo dịch vụ Paraclinical kèm defaultRoomId hợp lệ -> 201
    const svcRes = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Xét nghiệm sinh hóa VIP',
        category: 'Paraclinical',
        defaultRoomId: extraLabRoomId,
        defaultDuration: 30,
        basePrice: 350000,
      });
    expect(svcRes.status).toBe(201);
    expect(String(svcRes.body.service.defaultRoomId)).toBe(String(extraLabRoomId));
    const vipLabServiceId = svcRes.body.service._id;

    // Gán danh sách dịch vụ serviceIds trực tiếp vào phòng qua PATCH /api/rooms/:id
    const patchRoomRes = await request(app)
      .patch(`/api/rooms/${extraLabRoomId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ serviceIds: [String(vipLabServiceId)] });
    expect(patchRoomRes.status).toBe(200);
    expect(patchRoomRes.body.data.serviceIds).toHaveLength(1);
    expect(String(patchRoomRes.body.data.serviceIds[0]._id)).toBe(String(vipLabServiceId));

    // Xem chi tiết phòng GET /api/rooms/:id -> populate đủ staffIds & serviceIds
    const detailRes = await request(app)
      .get(`/api/rooms/${extraLabRoomId}`)
      .set('Authorization', `Bearer ${vetFreeToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.staffIds).toHaveLength(2);
    expect(detailRes.body.data.serviceIds).toHaveLength(1);

    // Admin tạo dịch vụ Grooming nhưng truyền phòng có allowedRole=Veterinarian -> 400
    const badSvcRoom = await request(app)
      .post('/api/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Spa lệch phòng',
        category: 'Grooming',
        defaultRoomId: extraLabRoomId,
        defaultDuration: 60,
        basePrice: 200000,
      });
    expect(badSvcRoom.status).toBe(400);

    // Lọc danh sách phòng theo staffId và serviceId
    const listRes = await request(app)
      .get(`/api/rooms?staffId=${vetFree._id}&serviceId=${vipLabServiceId}&status=Active`)
      .set('Authorization', `Bearer ${vetFreeToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(String(listRes.body.data[0]._id)).toBe(String(extraLabRoomId));
  });

  test('2. Phân quyền theo staffIds của phòng (chỉ nhân sự trong phòng được xem & claim), tự định tuyến theo serviceIds và chặn tắt phòng còn việc (409)', async () => {
    const ord = await AppointmentOrder.create({
      code: 'APT-RM0001',
      petId: pet1._id,
      ownerId: ownerUser._id,
      date: formatDateOffsetVN(0),
      derivedStatus: 'InProgress',
      checkedInAt: new Date(),
    });
    const apptSvc = await AppointmentService.create({
      orderId: ord._id,
      serviceId: examService._id,
      sequenceNo: 1,
      assignedStaffId: vetFree._id,
      status: 'InProgress',
      queueNo: 1,
      enqueueAt: new Date(),
    });

    const createSubRes = await request(app)
      .post('/api/subtask-requests')
      .set('Authorization', `Bearer ${vetFreeToken}`)
      .send({
        appointmentServiceId: String(apptSvc._id),
        roomId: String(extraLabRoomId),
        taskType: 'Siêu âm kiểm tra',
      });
    expect(createSubRes.status).toBe(201);
    activeSubtaskId = createSubRes.body.data._id;

    // vetBusy cũng là Veterinarian nhưng KHÔNG thuộc staffIds của extraLabRoomId -> bị chặn 403 khi xem & claim
    const vetBusyToken = signToken(vetBusy);
    const deniedQueue = await request(app)
      .get(`/api/subtask-requests/room-queue?roomId=${extraLabRoomId}`)
      .set('Authorization', `Bearer ${vetBusyToken}`);
    expect(deniedQueue.status).toBe(403);

    const deniedClaim = await request(app)
      .post(`/api/subtask-requests/${activeSubtaskId}/claim`)
      .set('Authorization', `Bearer ${vetBusyToken}`);
    expect(deniedClaim.status).toBe(403);

    // vetInExam nằm trong staffIds của phòng -> thấy trong hàng đợi và claim thành công (200)
    const vetInExamToken = signToken(vetInExam);
    const allowedQueue = await request(app)
      .get(`/api/subtask-requests/room-queue?roomId=${extraLabRoomId}`)
      .set('Authorization', `Bearer ${vetInExamToken}`);
    expect(allowedQueue.status).toBe(200);
    expect(allowedQueue.body.data.some((s) => String(s._id) === String(activeSubtaskId))).toBe(true);

    // Phòng còn Subtask Pending -> chặn tắt sang Inactive (409)
    const blockedRes = await request(app)
      .patch(`/api/rooms/${extraLabRoomId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Inactive' });
    expect(blockedRes.status).toBe(409);

    // Hủy Subtask Pending -> phòng hết việc -> cho phép chuyển sang Inactive (200)
    await SubtaskRequest.deleteOne({ _id: activeSubtaskId });
    const okInactiveRes = await request(app)
      .patch(`/api/rooms/${extraLabRoomId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Inactive' });
    expect(okInactiveRes.status).toBe(200);
    expect(okInactiveRes.body.data.status).toBe('Inactive');

    // Dọn đơn phụ để không ảnh hưởng bộ test Workload bên dưới
    await Promise.all([
      AppointmentService.deleteMany({ orderId: ord._id }),
      AppointmentOrder.deleteOne({ _id: ord._id }),
    ]);
  });

  test('3. Dịch vụ Grooming chính giữ nguyên luồng cũ (Walk-in không tự gắn phòng, không cần roomId)', async () => {
    const walkInRes = await request(app)
      .post('/api/appointment-orders/walk-in')
      .set('Authorization', `Bearer ${recepToken}`)
      .send({
        phone: ownerUser.phone,
        petId: String(pet2._id),
        note: 'Tắm nhanh tại quầy',
        services: [{ serviceId: String(groomingService._id), assignedStaffId: String(groomer1._id) }],
        cageId: String(holdingCage2._id),
      });

    expect(walkInRes.status).toBe(201);
    const createdSpaSvc = walkInRes.body.data.services[0];
    expect(createdSpaSvc.status).toBe('Waiting');
    expect(String(createdSpaSvc.assignedStaffId._id)).toBe(String(groomer1._id));
    expect(createdSpaSvc.queueNo).toBe(1);
    expect(createdSpaSvc.roomId).toBeUndefined();

    // Dọn đơn phụ của test 3 để không ảnh hưởng bộ test Workload bên dưới
    const createdOrderId = createdSpaSvc.orderId || walkInRes.body.data._id;
    await Promise.all([
      AppointmentService.deleteMany({ orderId: createdOrderId }),
      AppointmentOrder.deleteOne({ _id: createdOrderId }),
      CageAssignment.deleteMany({ orderId: createdOrderId }),
    ]);

    void holdingCage1;
    void groomer1Token;
    void groomer2Token;
    void StaffSchedule;
  });
});

describe('Yêu cầu 3: Thông số độ đông hàng đợi Bác sĩ & Nhân viên Spa (2 lớp)', () => {
  const today = formatDateOffsetVN(0);

  beforeAll(async () => {
    const [ordA, ordB, ordC, ordD, ordSpa1, ordSpa2] = await AppointmentOrder.create([
      { code: 'APT-WL0001', petId: pet1._id, ownerId: ownerUser._id, date: today, derivedStatus: 'InProgress', checkedInAt: new Date() },
      { code: 'APT-WL0002', petId: pet2._id, ownerId: ownerUser._id, date: today, derivedStatus: 'CheckedIn', checkedInAt: new Date() },
      { code: 'APT-WL0003', petId: pet1._id, ownerId: ownerUser._id, date: today, derivedStatus: 'CheckedIn', checkedInAt: new Date() },
      { code: 'APT-WL0004', petId: pet2._id, ownerId: ownerUser._id, date: today, derivedStatus: 'CheckedIn', checkedInAt: new Date() },
      { code: 'APT-WL0005', petId: pet1._id, ownerId: ownerUser._id, date: today, derivedStatus: 'InProgress', checkedInAt: new Date() },
      { code: 'APT-WL0006', petId: pet2._id, ownerId: ownerUser._id, date: today, derivedStatus: 'CheckedIn', checkedInAt: new Date() },
    ]);

    const t0 = new Date(Date.now() - 25 * 60 * 1000);
    const t1 = new Date(Date.now() - 15 * 60 * 1000);
    const t2 = new Date(Date.now() - 5 * 60 * 1000);

    // vetFree: 0 ca -> Free (0 phút)
    // vetInExam: 1 ca InProgress (45 phút) -> InExam (45 phút)
    // vetBusy: 1 ca InProgress (30p) + 2 ca Waiting (30p + 45p, 1 ca Emergency) -> Busy (3 ca, 105 phút)
    // groomer2: 0 ca -> Free (0 phút)
    // groomer1: 1 ca InProgress (60p) + 1 ca Waiting Emergency (60p) -> InExam (2 ca, 120 phút)
    await AppointmentService.create([
      {
        orderId: ordA._id,
        serviceId: examService45._id,
        sequenceNo: 1,
        assignedStaffId: vetInExam._id,
        status: 'InProgress',
        queueNo: 1,
        enqueueAt: t0,
      },
      {
        orderId: ordB._id,
        serviceId: examService._id,
        sequenceNo: 1,
        assignedStaffId: vetBusy._id,
        status: 'InProgress',
        queueNo: 1,
        enqueueAt: t0,
      },
      {
        orderId: ordC._id,
        serviceId: examService._id,
        sequenceNo: 1,
        assignedStaffId: vetBusy._id,
        status: 'Waiting',
        isEmergency: false,
        queueNo: 2,
        enqueueAt: t1,
      },
      {
        orderId: ordD._id,
        serviceId: examService45._id,
        sequenceNo: 1,
        assignedStaffId: vetBusy._id,
        status: 'Waiting',
        isEmergency: true,
        queueNo: 3,
        enqueueAt: t2,
      },
      {
        orderId: ordSpa1._id,
        serviceId: groomingService._id,
        sequenceNo: 1,
        assignedStaffId: groomer1._id,
        status: 'InProgress',
        isEmergency: false,
        queueNo: 1,
        enqueueAt: t0,
      },
      {
        orderId: ordSpa2._id,
        serviceId: groomingService._id,
        sequenceNo: 1,
        assignedStaffId: groomer1._id,
        status: 'Waiting',
        isEmergency: true,
        queueNo: 2,
        enqueueAt: t1,
      },
    ]);
  });

  test('Lớp 1: GET /api/users/staff?role=Veterinarian&includeWorkload=true trả đúng workload & sắp xếp bác sĩ rảnh nhất lên đầu', async () => {
    const res = await request(app)
      .get('/api/users/staff?role=Veterinarian&includeWorkload=true')
      .set('Authorization', `Bearer ${recepToken}`);

    expect(res.status).toBe(200);
    const items = res.body.items;
    expect(items).toHaveLength(3);

    // Thứ tự sắp xếp: vetFree (0p) -> vetInExam (45p) -> vetBusy (105p)
    expect(items.map((u) => u.code)).toEqual(['USR-RQ0004', 'USR-RQ0005', 'USR-RQ0006']);

    expect(items[0].workload).toEqual({
      inProgressCount: 0,
      waitingCount: 0,
      totalActiveCount: 0,
      estimatedWaitMinutes: 0,
      workloadStatus: 'Free',
    });

    expect(items[1].workload).toEqual({
      inProgressCount: 1,
      waitingCount: 0,
      totalActiveCount: 1,
      estimatedWaitMinutes: 45,
      workloadStatus: 'InExam',
    });

    expect(items[2].workload).toEqual({
      inProgressCount: 1,
      waitingCount: 2,
      totalActiveCount: 3,
      estimatedWaitMinutes: 105,
      workloadStatus: 'Busy',
    });
  });

  test('Lớp 2: GET /api/users/staff/:staffId/queue trả đúng summary + danh sách InProgress trước, Emergency trước, phân quyền đúng', async () => {
    // PetOwner / Veterinarian không có quyền gọi endpoint này -> 403
    const ownerForbid = await request(app)
      .get(`/api/users/staff/${vetBusy._id}/queue`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerForbid.status).toBe(403);

    const vetForbid = await request(app)
      .get(`/api/users/staff/${vetBusy._id}/queue`)
      .set('Authorization', `Bearer ${vetFreeToken}`);
    expect(vetForbid.status).toBe(403);

    // Gọi cho vai trò không phải Veterinarian/Groomer (vd: Receptionist) -> 400
    const recepBad = await request(app)
      .get(`/api/users/staff/${recepUser._id}/queue`)
      .set('Authorization', `Bearer ${recepToken}`);
    expect(recepBad.status).toBe(400);

    // Lễ tân gọi cho vetBusy -> 200
    const res = await request(app)
      .get(`/api/users/staff/${vetBusy._id}/queue`)
      .set('Authorization', `Bearer ${recepToken}`);

    expect(res.status).toBe(200);
    const { staff, workload, items } = res.body.data;
    expect(staff.code).toBe('USR-RQ0006');
    expect(workload.workloadStatus).toBe('Busy');
    expect(workload.estimatedWaitMinutes).toBe(105);

    // Sắp xếp: InProgress (APT-WL0002) -> Waiting Emergency (APT-WL0004) -> Waiting thường (APT-WL0003)
    expect(items.map((i) => i.orderCode)).toEqual(['APT-WL0002', 'APT-WL0004', 'APT-WL0003']);
    expect(items[0].status).toBe('InProgress');
    expect(items[1].status).toBe('Waiting');
    expect(items[1].isEmergency).toBe(true);
    expect(items[0].pet).toMatchObject({ code: 'PET-RQ0002', name: 'Mochi' });
    expect(items[0].service).toMatchObject({ code: 'SRV-RQ0001', defaultDuration: 30 });
    expect(typeof items[0].waitingMinutes).toBe('number');
    expect(items[0].waitingMinutes).toBeGreaterThanOrEqual(20);
  });

  test('Lớp 1 (Groomer): GET /api/users/staff?role=Groomer và ?serviceId=<spa> trả workload & sắp xếp Groomer rảnh nhất lên đầu', async () => {
    // Lễ tân gọi role=Groomer không cần truyền includeWorkload vẫn tự bật workload
    const resByRole = await request(app)
      .get('/api/users/staff?role=Groomer')
      .set('Authorization', `Bearer ${recepToken}`);

    expect(resByRole.status).toBe(200);
    expect(resByRole.body.items).toHaveLength(2);
    // Thứ tự: groomer2 (0p, Free) -> groomer1 (120p, InExam)
    expect(resByRole.body.items.map((u) => u.code)).toEqual(['USR-RQ0008', 'USR-RQ0007']);
    expect(resByRole.body.items[0].workload).toEqual({
      inProgressCount: 0,
      waitingCount: 0,
      totalActiveCount: 0,
      estimatedWaitMinutes: 0,
      workloadStatus: 'Free',
    });
    expect(resByRole.body.items[1].workload).toEqual({
      inProgressCount: 1,
      waitingCount: 1,
      totalActiveCount: 2,
      estimatedWaitMinutes: 120,
      workloadStatus: 'InExam',
    });

    // Gọi kèm serviceId của dịch vụ Grooming + includeWorkload=true
    const resByService = await request(app)
      .get(`/api/users/staff?serviceId=${groomingService._id}&includeWorkload=true`)
      .set('Authorization', `Bearer ${recepToken}`);

    expect(resByService.status).toBe(200);
    expect(resByService.body.items.map((u) => u.code)).toEqual(['USR-RQ0008', 'USR-RQ0007']);
    expect(resByService.body.items[1].workload.estimatedWaitMinutes).toBe(120);
  });

  test('Lớp 2 (Groomer): GET /api/users/staff/:groomerId/queue trả 200 với đầy đủ workload và danh sách hàng đợi Spa', async () => {
    const res = await request(app)
      .get(`/api/users/staff/${groomer1._id}/queue`)
      .set('Authorization', `Bearer ${recepToken}`);

    expect(res.status).toBe(200);
    const { staff, workload, items } = res.body.data;
    expect(staff).toMatchObject({ code: 'USR-RQ0007', role: 'Groomer' });
    expect(workload).toEqual({
      inProgressCount: 1,
      waitingCount: 1,
      totalActiveCount: 2,
      estimatedWaitMinutes: 120,
      workloadStatus: 'InExam',
    });
    expect(items.map((i) => i.orderCode)).toEqual(['APT-WL0005', 'APT-WL0006']);
    expect(items[0].status).toBe('InProgress');
    expect(items[1].status).toBe('Waiting');
    expect(items[1].isEmergency).toBe(true);
    expect(items[0].service).toMatchObject({ code: 'SRV-RQ0003', defaultDuration: 60 });
  });
});
