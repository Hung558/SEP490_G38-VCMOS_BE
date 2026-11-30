// Test luồng Sub-task Cận lâm sàng & Dịch vụ phụ theo Phòng chuyên dụng (Shared Room Queue + SUB-XXXXXX + Atomic Claim)
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret';

jest.setTimeout(15000);

const mockUploadStream = jest.fn();
const mockDestroy = jest.fn().mockResolvedValue({ result: 'ok' });

jest.mock('../src/config/cloudinary', () => ({
  uploader: {
    upload_stream: (...args) => mockUploadStream(...args),
    destroy: (...args) => mockDestroy(...args),
  },
}));

const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const app = require('../server');

const User = require('../src/models/User');
const Pet = require('../src/models/Pet');
const Service = require('../src/models/Service');
const Room = require('../src/models/Room');
const AppointmentOrder = require('../src/models/AppointmentOrder');
const AppointmentService = require('../src/models/AppointmentService');
const MedicalRecord = require('../src/models/MedicalRecord');
const SubtaskRequest = require('../src/models/SubtaskRequest');

const TEST_URI = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/vcmos_test';

let mainVetToken;
let labVetToken;
let labVet2Token;
let groomerToken;
let receptionistToken;
let ownerToken;
let otherOwnerToken;

let mainVetUser;
let labVetUser;
let labVet2User;
let groomerUser;
let ownerUser;
let otherOwnerUser;
let petDoc;
let examService;
let paraclinicalRoom;
let groomingRoom;
let inactiveRoom;
let orderDoc;
let mainApptService;
let waitingApptService;

const signToken = (user) =>
  jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1d' });

const SAMPLE_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

beforeAll(async () => {
  await mongoose.connect(TEST_URI);
  await mongoose.connection.dropDatabase();
  await Promise.all([
    User.syncIndexes(),
    Pet.syncIndexes(),
    Service.syncIndexes(),
    Room.syncIndexes(),
    AppointmentOrder.syncIndexes(),
    AppointmentService.syncIndexes(),
    MedicalRecord.syncIndexes(),
    SubtaskRequest.syncIndexes(),
  ]);

  const passwordHash = await bcrypt.hash('password123', 10);

  let receptionist;
  [mainVetUser, labVetUser, labVet2User, groomerUser, receptionist, ownerUser, otherOwnerUser] =
    await User.create([
      {
        code: 'USR-SUBV01',
        fullName: 'BS. Nguyễn Minh Tâm',
        phone: '0922000001',
        passwordHash,
        role: 'Veterinarian',
        status: 'Active',
      },
      {
        code: 'USR-SUBV02',
        fullName: 'BS. Phạm Lan Anh',
        phone: '0922000002',
        passwordHash,
        role: 'Veterinarian',
        status: 'Active',
      },
      {
        code: 'USR-SUBV03',
        fullName: 'BS. Trần Quốc Việt',
        phone: '0922000004',
        passwordHash,
        role: 'Veterinarian',
        status: 'Active',
      },
      {
        code: 'USR-SUBG01',
        fullName: 'KTV. Trần Thanh Tùng',
        phone: '0922000003',
        passwordHash,
        role: 'Groomer',
        status: 'Active',
      },
      {
        code: 'USR-SUBR01',
        fullName: 'Lễ Tân Thu Trang',
        phone: '0922000005',
        passwordHash,
        role: 'Receptionist',
        status: 'Active',
      },
      {
        code: 'USR-SUBO01',
        fullName: 'Chủ Nuôi Hoàng Nam',
        phone: '0922000006',
        passwordHash,
        role: 'PetOwner',
        status: 'Active',
      },
      {
        code: 'USR-SUBO02',
        fullName: 'Chủ Nuôi Khác',
        phone: '0922000007',
        passwordHash,
        role: 'PetOwner',
        status: 'Active',
      },
    ]);

  mainVetToken = signToken(mainVetUser);
  labVetToken = signToken(labVetUser);
  labVet2Token = signToken(labVet2User);
  groomerToken = signToken(groomerUser);
  receptionistToken = signToken(receptionist);
  ownerToken = signToken(ownerUser);
  otherOwnerToken = signToken(otherOwnerUser);

  [paraclinicalRoom, groomingRoom, inactiveRoom] = await Room.create([
    {
      code: 'RM-LAB001',
      name: 'Paraclinical Room',
      roomType: 'Paraclinical',
      allowedRole: 'Veterinarian',
      status: 'Active',
    },
    {
      code: 'RM-SPA001',
      name: 'Grooming Room',
      roomType: 'Grooming',
      allowedRole: 'Groomer',
      status: 'Active',
    },
    {
      code: 'RM-OFF001',
      name: 'Phòng X-Quang Bảo Trì',
      roomType: 'Paraclinical',
      allowedRole: 'Veterinarian',
      status: 'Inactive',
    },
  ]);

  petDoc = await Pet.create({
    code: 'PET-SUB001',
    ownerId: ownerUser._id,
    name: 'Bông',
    species: 'Dog',
    breed: 'Poodle',
    weight: 4.5,
  });

  examService = await Service.create({
    code: 'SRV-SUB001',
    name: 'Khám nội tổng quát',
    category: 'Examination',
    basePrice: 150000,
    status: 'Active',
  });

  orderDoc = await AppointmentOrder.create({
    code: 'ORD-SUB001',
    petId: petDoc._id,
    ownerId: ownerUser._id,
    date: '2026-11-13',
    note: 'Thú cưng nôn nhẹ buổi sáng',
    derivedStatus: 'InProgress',
    checkedInAt: new Date(),
  });

  [mainApptService, waitingApptService] = await AppointmentService.create([
    {
      orderId: orderDoc._id,
      serviceId: examService._id,
      assignedStaffId: mainVetUser._id,
      sequenceNo: 1,
      status: 'InProgress',
      queueNo: 1,
      enqueueAt: new Date(),
      dequeueAt: new Date(),
    },
    {
      orderId: orderDoc._id,
      serviceId: examService._id,
      assignedStaffId: mainVetUser._id,
      sequenceNo: 2,
      status: 'Waiting',
      queueNo: 2,
      enqueueAt: new Date(),
    },
  ]);

  await MedicalRecord.create({
    appointmentServiceId: mainApptService._id,
    petId: petDoc._id,
    subjectiveNote: 'Khách báo nôn khan',
    objectiveNote: 'Nhiệt độ 38.6 độ C',
    assessment: 'Theo dõi viêm dạ dày, cần xét nghiệm máu',
    plan: 'Chờ kết quả xét nghiệm trước khi chốt đơn',
    status: 'Draft',
  });
});

beforeEach(() => {
  mockUploadStream.mockReset();
  mockDestroy.mockClear();
  mockUploadStream.mockImplementation((options, callback) => ({
    end: () =>
      callback(null, {
        secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/subtask-results/blood-test.png',
        public_id: 'subtask-results/mock-id',
      }),
  }));
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe('PB-10: Sub-task Cận lâm sàng / Dịch vụ phụ theo Phòng chuyên dụng (/api/subtask-requests)', () => {
  let createdLabSubtaskId;
  let createdLabSubtaskCode;
  let createdGroomerSubtaskId;

  describe('1. POST /api/subtask-requests (Bác sĩ chính đẩy Sub-task vào Phòng chuyên dụng)', () => {
    it('chặn role không phải Veterinarian tạo Sub-task (403)', async () => {
      const res = await request(app)
        .post('/api/subtask-requests')
        .set('Authorization', `Bearer ${receptionistToken}`)
        .send({
          appointmentServiceId: String(mainApptService._id),
          roomId: String(paraclinicalRoom._id),
          taskType: 'Xét nghiệm máu',
        });

      expect(res.status).toBe(403);
    });

    it('trả về 400 kèm errors khi dữ liệu đầu vào thiếu hoặc truyền assignedStaffId/status nhạy cảm', async () => {
      const res = await request(app)
        .post('/api/subtask-requests')
        .set('Authorization', `Bearer ${mainVetToken}`)
        .send({
          appointmentServiceId: 'khong-hop-le',
          assignedStaffId: String(labVetUser._id),
          taskType: '   ',
          status: 'Completed',
        });

      expect(res.status).toBe(400);
      expect(res.body.errors.appointmentServiceId).toBeDefined();
      expect(res.body.errors.taskType).toBeDefined();
      expect(res.body.errors.fields).toBeDefined();
    });

    it('chặn bác sĩ khác không phụ trách ca khám chính tạo Sub-task (403)', async () => {
      const res = await request(app)
        .post('/api/subtask-requests')
        .set('Authorization', `Bearer ${labVetToken}`)
        .send({
          appointmentServiceId: String(mainApptService._id),
          roomId: String(paraclinicalRoom._id),
          taskType: 'Siêu âm ổ bụng',
        });

      expect(res.status).toBe(403);
    });

    it('chặn tạo Sub-task khi ca khám chính chưa InProgress (409) hoặc chọn phòng Inactive (400)', async () => {
      const waitingRes = await request(app)
        .post('/api/subtask-requests')
        .set('Authorization', `Bearer ${mainVetToken}`)
        .send({
          appointmentServiceId: String(waitingApptService._id),
          roomId: String(paraclinicalRoom._id),
          taskType: 'Siêu âm ổ bụng',
        });
      expect(waitingRes.status).toBe(409);

      const inactiveRoomRes = await request(app)
        .post('/api/subtask-requests')
        .set('Authorization', `Bearer ${mainVetToken}`)
        .send({
          appointmentServiceId: String(mainApptService._id),
          roomId: String(inactiveRoom._id),
          taskType: 'Chụp X-Quang',
        });
      expect(inactiveRoomRes.status).toBe(400);
    });

    it('tạo Sub-task vào Paraclinical Room và Grooming Room thành công (201) kèm mã SUB-XXXXXX, assignedStaffId=null', async () => {
      const labRes = await request(app)
        .post('/api/subtask-requests')
        .set('Authorization', `Bearer ${mainVetToken}`)
        .send({
          appointmentServiceId: String(mainApptService._id),
          taskType: 'Xét nghiệm sinh hóa máu',
          instructions: 'Kiểm tra men gan ALT và ure',
        });

      expect(labRes.status).toBe(201);
      expect(labRes.body.data.code).toMatch(/^SUB-[A-Z2-9]{6}$/);
      expect(labRes.body.data.status).toBe('Pending');
      expect(labRes.body.data.assignedStaffId).toBeNull();
      expect(labRes.body.data.roomId._id).toBe(String(paraclinicalRoom._id));
      expect(labRes.body.data.requestedById._id).toBe(String(mainVetUser._id));
      expect(labRes.body.data.appointmentServiceId.orderId.petId.name).toBe('Bông');
      createdLabSubtaskId = labRes.body.data._id;
      createdLabSubtaskCode = labRes.body.data.code;

      const groomerRes = await request(app)
        .post('/api/subtask-requests')
        .set('Authorization', `Bearer ${mainVetToken}`)
        .send({
          appointmentServiceId: String(mainApptService._id),
          roomId: String(groomingRoom._id),
          taskType: 'Cạo lông vùng bụng trước siêu âm',
          instructions: 'Cạo sạch vùng bụng dưới nhẹ nhàng',
        });

      expect(groomerRes.status).toBe(201);
      expect(groomerRes.body.data.code).toMatch(/^SUB-[A-Z2-9]{6}$/);
      expect(groomerRes.body.data.status).toBe('Pending');
      expect(groomerRes.body.data.assignedStaffId).toBeNull();
      expect(groomerRes.body.data.roomId._id).toBe(String(groomingRoom._id));
      createdGroomerSubtaskId = groomerRes.body.data._id;
    });
  });

  describe('2. Xem hàng đợi phòng (/room-queue), tìm theo SUB-XXXXXX & kiểm tra BR-23', () => {
    it('nhân sự thấy đúng hàng đợi phòng theo vai trò, tìm được theo code SUB-XXXXXX và chặn lọc sai phòng (403)', async () => {
      const labQueueRes = await request(app)
        .get(`/api/subtask-requests/room-queue?search=${createdLabSubtaskCode}`)
        .set('Authorization', `Bearer ${labVetToken}`);

      expect(labQueueRes.status).toBe(200);
      expect(labQueueRes.body.data).toHaveLength(1);
      expect(labQueueRes.body.data[0]._id).toBe(createdLabSubtaskId);
      expect(labQueueRes.body.data[0].appointmentServiceId.orderId.note).toBe(
        'Thú cưng nôn nhẹ buổi sáng'
      );

      // Groomer chỉ thấy việc trong Grooming Room, không thấy việc Paraclinical Room
      const groomQueueRes = await request(app)
        .get('/api/subtask-requests/room-queue')
        .set('Authorization', `Bearer ${groomerToken}`);
      expect(groomQueueRes.status).toBe(200);
      expect(groomQueueRes.body.data.map((x) => x._id)).toEqual([createdGroomerSubtaskId]);

      // Groomer cố xem Paraclinical Room -> 403
      const wrongRoomRes = await request(app)
        .get(`/api/subtask-requests/room-queue?roomId=${paraclinicalRoom._id}`)
        .set('Authorization', `Bearer ${groomerToken}`);
      expect(wrongRoomRes.status).toBe(403);

      const badQueryRes = await request(app)
        .get('/api/subtask-requests/my-queue?status=InvalidStatus')
        .set('Authorization', `Bearer ${labVetToken}`);
      expect(badQueryRes.status).toBe(400);
      expect(badQueryRes.body.errors.status).toBeDefined();
    });

    it('cho phép bác sĩ và đúng chủ nuôi xem Sub-task theo ca khám / chi tiết, chặn chủ nuôi khác (BR-23)', async () => {
      const listVetRes = await request(app)
        .get(`/api/subtask-requests/service/${mainApptService._id}`)
        .set('Authorization', `Bearer ${mainVetToken}`);
      expect(listVetRes.status).toBe(200);
      expect(listVetRes.body.data).toHaveLength(2);

      const listOwnerRes = await request(app)
        .get(`/api/subtask-requests/service/${mainApptService._id}`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(listOwnerRes.status).toBe(200);

      const listOtherOwnerRes = await request(app)
        .get(`/api/subtask-requests/service/${mainApptService._id}`)
        .set('Authorization', `Bearer ${otherOwnerToken}`);
      expect(listOtherOwnerRes.status).toBe(403);

      const detailOtherOwnerRes = await request(app)
        .get(`/api/subtask-requests/${createdLabSubtaskId}`)
        .set('Authorization', `Bearer ${otherOwnerToken}`);
      expect(detailOtherOwnerRes.status).toBe(403);
    });
  });

  describe('3. Nhận việc nguyên tử (Claim), trả kết quả (Cloudinary) & gỡ chốt chặn MSG26', () => {
    it('chặn bác sĩ chính hoàn tất ca khám khi Sub-task vẫn đang Pending theo MSG26 (409)', async () => {
      const res = await request(app)
        .post(`/api/medical-records/service/${mainApptService._id}/complete`)
        .set('Authorization', `Bearer ${mainVetToken}`)
        .send({});

      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/Sub-task/i);
    });

    it('chặn nhân sự sai vai trò Claim (403) và chặn nộp kết quả khi chưa Claim (409)', async () => {
      const wrongRoleClaim = await request(app)
        .post(`/api/subtask-requests/${createdLabSubtaskId}/claim`)
        .set('Authorization', `Bearer ${groomerToken}`);
      expect(wrongRoleClaim.status).toBe(403);

      const completeUnclaimed = await request(app)
        .patch(`/api/subtask-requests/${createdLabSubtaskId}/complete`)
        .set('Authorization', `Bearer ${labVetToken}`)
        .send({ resultText: 'Chưa claim đã nộp' });
      expect(completeUnclaimed.status).toBe(409);
    });

    it('Race condition: 2 Bác sĩ đồng thời Claim cùng 1 Subtask SUB-XXXXXX -> đúng 1 thành công (200) và 1 trả 409', async () => {
      const [r1, r2] = await Promise.all([
        request(app)
          .post(`/api/subtask-requests/${createdLabSubtaskId}/claim`)
          .set('Authorization', `Bearer ${labVetToken}`),
        request(app)
          .post(`/api/subtask-requests/${createdLabSubtaskId}/claim`)
          .set('Authorization', `Bearer ${labVet2Token}`),
      ]);

      const statuses = [r1.status, r2.status].sort((a, b) => a - b);
      expect(statuses).toEqual([200, 409]);

      const winnerRes = r1.status === 200 ? r1 : r2;
      const winnerToken = r1.status === 200 ? labVetToken : labVet2Token;
      const loserToken = r1.status === 200 ? labVet2Token : labVetToken;

      expect(winnerRes.body.data.status).toBe('InProgress');
      expect(winnerRes.body.data.claimedAt).toBeTruthy();

      // Người thua không được phép nộp kết quả thay người thắng -> 403
      const loserComplete = await request(app)
        .patch(`/api/subtask-requests/${createdLabSubtaskId}/complete`)
        .set('Authorization', `Bearer ${loserToken}`)
        .send({ resultText: 'Nộp hộ' });
      expect(loserComplete.status).toBe(403);

      // Chặn hoàn tất nếu thiếu text & ảnh (400) và chặn sai định dạng ảnh (400)
      const emptyRes = await request(app)
        .patch(`/api/subtask-requests/${createdLabSubtaskId}/complete`)
        .set('Authorization', `Bearer ${winnerToken}`)
        .send({});
      expect(emptyRes.status).toBe(400);

      const badMimeRes = await request(app)
        .patch(`/api/subtask-requests/${createdLabSubtaskId}/complete`)
        .set('Authorization', `Bearer ${winnerToken}`)
        .attach('resultImage', Buffer.from('not-an-image'), {
          filename: 'note.txt',
          contentType: 'text/plain',
        });
      expect(badMimeRes.status).toBe(400);

      // Lỗi Cloudinary -> 502 và giữ nguyên InProgress
      mockUploadStream.mockImplementationOnce((options, callback) => ({
        end: () => callback(new Error('Cloudinary timeout')),
      }));
      const failCloudRes = await request(app)
        .patch(`/api/subtask-requests/${createdLabSubtaskId}/complete`)
        .set('Authorization', `Bearer ${winnerToken}`)
        .field('resultText', 'ALT 42 U/L')
        .attach('resultImage', SAMPLE_PNG_BUFFER, {
          filename: 'blood.png',
          contentType: 'image/png',
        });
      expect(failCloudRes.status).toBe(502);

      // Người thắng hoàn tất kèm ảnh Cloudinary -> 200
      const completeLabRes = await request(app)
        .patch(`/api/subtask-requests/${createdLabSubtaskId}/complete`)
        .set('Authorization', `Bearer ${winnerToken}`)
        .field('resultText', 'ALT 42 U/L, Ure bình thường')
        .attach('resultImage', SAMPLE_PNG_BUFFER, {
          filename: 'blood.png',
          contentType: 'image/png',
        });
      expect(completeLabRes.status).toBe(200);
      expect(completeLabRes.body.data.status).toBe('Completed');
      expect(completeLabRes.body.data.resultImageUrl).toBe(
        'https://res.cloudinary.com/demo/image/upload/v1/subtask-results/blood-test.png'
      );

      // Hoàn tất lại -> 409
      const repeatRes = await request(app)
        .patch(`/api/subtask-requests/${createdLabSubtaskId}/complete`)
        .set('Authorization', `Bearer ${winnerToken}`)
        .send({ resultText: 'Cập nhật lại' });
      expect(repeatRes.status).toBe(409);

      // Groomer claim + hoàn tất Sub-task ở Grooming Room
      const groomClaim = await request(app)
        .post(`/api/subtask-requests/${createdGroomerSubtaskId}/claim`)
        .set('Authorization', `Bearer ${groomerToken}`);
      expect(groomClaim.status).toBe(200);

      const completeGroomerRes = await request(app)
        .patch(`/api/subtask-requests/${createdGroomerSubtaskId}/complete`)
        .set('Authorization', `Bearer ${groomerToken}`)
        .send({ resultText: 'Đã cạo sạch vùng bụng dưới, da không trầy xước' });
      expect(completeGroomerRes.status).toBe(200);
      expect(completeGroomerRes.body.data.status).toBe('Completed');
    });

    it('khi toàn bộ Sub-task đã Completed, bác sĩ chính hoàn tất ca khám chính thành công (200)', async () => {
      const completeExamRes = await request(app)
        .post(`/api/medical-records/service/${mainApptService._id}/complete`)
        .set('Authorization', `Bearer ${mainVetToken}`)
        .send({});

      expect(completeExamRes.status).toBe(200);
      expect(completeExamRes.body.appointmentService.status).toBe('Done');
      expect(completeExamRes.body.appointmentOrder.derivedStatus).toBe('InProgress');
    });
  });

  describe('4. DELETE /api/subtask-requests/:id & kiểm tra khớp phòng theo serviceId', () => {
    let pendingSubtaskToDeleteId;

    beforeAll(async () => {
      await AppointmentService.findByIdAndUpdate(waitingApptService._id, {
        $set: { status: 'InProgress', dequeueAt: new Date() },
      });

      const createRes = await request(app)
        .post('/api/subtask-requests')
        .set('Authorization', `Bearer ${mainVetToken}`)
        .send({
          appointmentServiceId: String(waitingApptService._id),
          taskType: 'Test nhanh Parvo',
        });
      expect(createRes.status).toBe(201);
      pendingSubtaskToDeleteId = createRes.body.data._id;
    });

    it('chặn người khác hủy Sub-task (403) và chặn hủy Sub-task đã Completed (409)', async () => {
      const forbiddenRes = await request(app)
        .delete(`/api/subtask-requests/${pendingSubtaskToDeleteId}`)
        .set('Authorization', `Bearer ${labVetToken}`);
      expect(forbiddenRes.status).toBe(403);

      const completedDeleteRes = await request(app)
        .delete(`/api/subtask-requests/${createdLabSubtaskId}`)
        .set('Authorization', `Bearer ${mainVetToken}`);
      expect(completedDeleteRes.status).toBe(409);
    });

    it('bác sĩ chính hủy Sub-task còn Pending thành công (200)', async () => {
      const deleteRes = await request(app)
        .delete(`/api/subtask-requests/${pendingSubtaskToDeleteId}`)
        .set('Authorization', `Bearer ${mainVetToken}`);
      expect(deleteRes.status).toBe(200);

      const found = await SubtaskRequest.findById(pendingSubtaskToDeleteId).lean();
      expect(found).toBeNull();
    });

    it('kiểm tra khớp vai trò giữa serviceId và roomId (400 khi lệch vai trò, 201 khi tự suy ra Grooming Room)', async () => {
      const groomingSubSvc = await Service.create({
        code: 'SRV-SUBG01',
        name: 'Cắt tỉa vệ sinh vùng bệnh',
        category: 'Grooming',
        requiredRole: 'Groomer',
        defaultRoomId: groomingRoom._id,
        basePrice: 90000,
        status: 'Active',
      });

      // Truyền dịch vụ Grooming nhưng ép vào Paraclinical Room (Veterinarian) -> 400
      const mismatchRes = await request(app)
        .post('/api/subtask-requests')
        .set('Authorization', `Bearer ${mainVetToken}`)
        .send({
          appointmentServiceId: String(waitingApptService._id),
          serviceId: String(groomingSubSvc._id),
          roomId: String(paraclinicalRoom._id),
          taskType: 'Cắt tỉa vệ sinh',
        });
      expect(mismatchRes.status).toBe(400);

      // Không truyền roomId -> tự động gắn vào defaultRoomId (Grooming Room)
      const matchRes = await request(app)
        .post('/api/subtask-requests')
        .set('Authorization', `Bearer ${mainVetToken}`)
        .send({
          appointmentServiceId: String(waitingApptService._id),
          serviceId: String(groomingSubSvc._id),
          taskType: 'Cắt tỉa vệ sinh',
        });
      expect(matchRes.status).toBe(201);
      expect(matchRes.body.data.roomId._id).toBe(String(groomingRoom._id));
      expect(matchRes.body.data.serviceId.requiredRole).toBe('Groomer');
    });
  });
});
