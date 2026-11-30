const crypto = require('crypto');
const SubtaskRequest = require('../models/SubtaskRequest');
const AppointmentService = require('../models/AppointmentService');
const AppointmentOrder = require('../models/AppointmentOrder');
const MedicalRecord = require('../models/MedicalRecord');
const Service = require('../models/Service');
const Room = require('../models/Room');
const User = require('../models/User');
const cloudinary = require('../config/cloudinary');
const { resolveServiceRequiredRole } = require('./service.service');
const { canStaffAccessRoom, getDefaultRoomByRole } = require('./room.service');

const SUBTASK_STAFF_ROLES = ['Veterinarian', 'Groomer'];
const SUBTASK_CLOUDINARY_FOLDER = 'subtask-results';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // BR-24: bỏ 0/O/1/I
const CODE_LENGTH = 6;
const MAX_CODE_RETRIES = 5;

const SUBTASK_POPULATE = [
  { path: 'requestedById', select: 'code fullName role' },
  { path: 'assignedStaffId', select: 'code fullName role' },
  { path: 'serviceId', select: 'code name category requiredRole defaultRoomId' },
  { path: 'roomId', select: 'code name allowedRole staffIds serviceIds status' },
  {
    path: 'appointmentServiceId',
    select: 'orderId serviceId sequenceNo status isEmergency',
    populate: [
      { path: 'serviceId', select: 'code name category requiredRole' },
      {
        path: 'orderId',
        select: 'code date derivedStatus petId ownerId note',
        populate: [
          { path: 'petId', select: 'code name species breed weight photoUrl' },
          { path: 'ownerId', select: 'code fullName phone' },
        ],
      },
    ],
  },
];

const httpError = (statusCode, message, errors) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (errors) err.errors = errors;
  return err;
};

const generateSubtaskCode = () => {
  let suffix = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    suffix += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  }
  return `SUB-${suffix}`;
};

const isDuplicateCodeError = (err) =>
  err &&
  err.code === 11000 &&
  Boolean(err.keyPattern?.code || String(err.message || '').includes('code'));

const uploadResultImageBuffer = (buffer, folder) =>
  new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream({ folder, resource_type: 'image' }, (err, result) =>
        err ? reject(err) : resolve(result)
      )
      .end(buffer);
  });

const deleteCloudinaryImage = async (publicId) => {
  if (!publicId) return;
  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
  } catch (err) {
    console.error(`Failed to delete Cloudinary subtask image "${publicId}":`, err.message);
  }
};

const findPopulatedSubtaskById = (subtaskId) =>
  SubtaskRequest.findById(subtaskId).populate(SUBTASK_POPULATE).lean();

const matchesSearch = (subtask, keyword) => {
  if (!keyword) return true;
  const q = keyword.toLowerCase();
  const pet = subtask.appointmentServiceId?.orderId?.petId;
  const candidates = [
    subtask.code,
    subtask.taskType,
    subtask.instructions,
    pet?.name,
    pet?.code,
    subtask.appointmentServiceId?.orderId?.code,
  ];
  return candidates.some((val) => typeof val === 'string' && val.toLowerCase().includes(q));
};

/**
 * 1. Bác sĩ chính tạo yêu cầu cận lâm sàng / dịch vụ phụ (UC-33, POST /api/subtask-requests)
 * - Đẩy vào hàng đợi chung của Phòng chuyên dụng (roomId) với status='Pending', assignedStaffId=null.
 * - Tự sinh mã SUB-XXXXXX theo chuẩn BR-24.
 */
const createSubtaskRequest = async (requesterId, payload) => {
  const { appointmentServiceId, serviceId, roomId, taskType, instructions } = payload;

  const appointmentService = await AppointmentService.findById(appointmentServiceId)
    .select('orderId assignedStaffId status scheduledStart')
    .lean();

  if (!appointmentService) {
    throw httpError(404, 'Không tìm thấy dịch vụ lịch hẹn');
  }

  if (
    !appointmentService.assignedStaffId ||
    String(appointmentService.assignedStaffId) !== String(requesterId)
  ) {
    throw httpError(403, 'Bạn không phải là bác sĩ được phân công phụ trách ca khám này');
  }

  if (appointmentService.status !== 'InProgress') {
    throw httpError(
      409,
      'Chỉ có thể tạo yêu cầu cận lâm sàng / dịch vụ phụ khi ca khám chính đang thực hiện (InProgress)'
    );
  }

  const medicalRecord = await MedicalRecord.findOne({ appointmentServiceId })
    .select('status')
    .lean();
  if (medicalRecord && medicalRecord.status === 'Finalized') {
    throw httpError(409, 'Bệnh án của ca khám này đã được khóa (Finalized), không thể tạo thêm yêu cầu');
  }

  let requestedService = null;
  let expectedRole = null;
  if (serviceId) {
    requestedService = await Service.findById(serviceId)
      .select('name category requiredRole defaultRoomId status')
      .lean();
    if (!requestedService) {
      throw httpError(404, 'Không tìm thấy dịch vụ được chỉ định cho công việc phụ');
    }
    if (requestedService.status !== 'Active') {
      throw httpError(400, `Dịch vụ "${requestedService.name}" hiện không hoạt động`);
    }
    expectedRole = resolveServiceRequiredRole(requestedService);
  }

  // Xác định phòng chuyên dụng: ưu tiên roomId truyền lên -> phòng Active có gán serviceId trong room.serviceIds
  // -> service.defaultRoomId -> phòng mặc định theo vai trò (Groomer / Veterinarian)
  let targetRoom = null;
  if (roomId) {
    targetRoom = await Room.findById(roomId).lean();
    if (!targetRoom) {
      throw httpError(404, 'Không tìm thấy phòng chuyên dụng được chọn');
    }
    if (targetRoom.status !== 'Active') {
      throw httpError(400, `Phòng "${targetRoom.name}" hiện không ở trạng thái hoạt động (Active)`);
    }
    if (requestedService) {
      const roomServiceIds = Array.isArray(targetRoom.serviceIds)
        ? targetRoom.serviceIds.map(String)
        : [];
      if (roomServiceIds.length > 0 && !roomServiceIds.includes(String(requestedService._id))) {
        throw httpError(
          400,
          `Dịch vụ "${requestedService.name}" chưa được cấu hình cho phòng "${targetRoom.name}"`
        );
      }
      if (
        roomServiceIds.length === 0 &&
        expectedRole &&
        targetRoom.allowedRole &&
        targetRoom.allowedRole !== expectedRole
      ) {
        throw httpError(
          400,
          `Dịch vụ "${requestedService.name}" yêu cầu vai trò ${expectedRole}, không khớp với phòng "${targetRoom.name}" (${targetRoom.allowedRole})`
        );
      }
    }
  } else if (requestedService) {
    const mappedRoom = await Room.findOne({
      serviceIds: requestedService._id,
      status: 'Active',
    })
      .sort({ createdAt: 1 })
      .lean();
    if (mappedRoom) {
      targetRoom = mappedRoom;
    } else if (requestedService.defaultRoomId) {
      const svcRoom = await Room.findById(requestedService.defaultRoomId).lean();
      if (svcRoom && svcRoom.status === 'Active') {
        targetRoom = svcRoom;
      }
    }
  }

  if (!targetRoom) {
    const inferredRole =
      expectedRole === 'Groomer' || requestedService?.category === 'Grooming'
        ? 'Groomer'
        : 'Veterinarian';
    targetRoom = await getDefaultRoomByRole(inferredRole);
  }

  if (!targetRoom) {
    throw httpError(400, 'Hiện không có phòng chuyên dụng đang hoạt động để tiếp nhận công việc này');
  }

  for (let attempt = 1; attempt <= MAX_CODE_RETRIES; attempt++) {
    try {
      const created = await SubtaskRequest.create({
        code: generateSubtaskCode(),
        appointmentServiceId,
        serviceId: serviceId || null,
        roomId: targetRoom._id,
        requestedById: requesterId,
        assignedStaffId: null,
        claimedAt: null,
        taskType,
        instructions,
        status: 'Pending',
        completedAt: null,
      });

      return findPopulatedSubtaskById(created._id);
    } catch (err) {
      if (isDuplicateCodeError(err)) continue;
      throw err;
    }
  }

  throw httpError(500, 'Không thể sinh mã yêu cầu cận lâm sàng, vui lòng thử lại');
};

/**
 * 2a. Xem hàng đợi phòng chuyên dụng (Shared Room Queue) hoặc công việc đã nhận (myAssigned)
 * - scope='room' (mặc định): các Subtask Pending (assignedStaffId=null) thuộc phòng có allowedRole === currentUser.role, FIFO.
 * - scope='myAssigned': các Subtask do chính currentUser đã claim (InProgress hoặc Completed).
 * - scope='all': gộp cả 2 nhóm trên.
 */
const listRoomSubtasks = async (currentUser, { roomId, search, scope = 'room', status } = {}) => {
  if (!SUBTASK_STAFF_ROLES.includes(currentUser.role)) {
    throw httpError(403, 'Chỉ Bác sĩ hoặc Groomer mới có quyền truy cập hàng đợi phòng chuyên dụng');
  }

  let allowedRoomIds = [];
  if (scope === 'room' || scope === 'all') {
    if (roomId) {
      const targetRoom = await Room.findById(roomId).lean();
      if (!targetRoom) {
        throw httpError(404, 'Không tìm thấy phòng chuyên dụng');
      }
      if (!canStaffAccessRoom(targetRoom, currentUser)) {
        throw httpError(403, 'Bạn không có quyền xem hàng đợi của phòng chuyên dụng này');
      }
      allowedRoomIds = [targetRoom._id];
    } else {
      const rooms = await Room.find({
        status: 'Active',
        $or: [
          { staffIds: currentUser.id },
          { staffIds: { $size: 0 }, allowedRole: currentUser.role },
          { staffIds: { $size: 0 }, allowedRole: null },
        ],
      })
        .select('_id')
        .lean();
      allowedRoomIds = rooms.map((r) => r._id);
    }
  }

  let filter;
  if (scope === 'room') {
    if (allowedRoomIds.length === 0) return [];
    filter = {
      roomId: { $in: allowedRoomIds },
      status: 'Pending',
      assignedStaffId: null,
    };
  } else if (scope === 'myAssigned') {
    filter = { assignedStaffId: currentUser.id };
    if (status) filter.status = status;
    if (roomId) filter.roomId = roomId;
  } else {
    const roomBranch =
      allowedRoomIds.length > 0
        ? { roomId: { $in: allowedRoomIds }, status: 'Pending', assignedStaffId: null }
        : null;
    const myBranch = { assignedStaffId: currentUser.id, ...(roomId ? { roomId } : {}) };
    filter = roomBranch ? { $or: [roomBranch, myBranch] } : myBranch;
    if (status) {
      filter = { $and: [filter, { status }] };
    }
  }

  const sortOrder =
    scope === 'myAssigned' && status === 'Completed'
      ? { completedAt: -1, createdAt: -1 }
      : { createdAt: 1 };

  const items = await SubtaskRequest.find(filter).populate(SUBTASK_POPULATE).sort(sortOrder).lean();
  return search ? items.filter((item) => matchesSearch(item, search)) : items;
};

/**
 * 2b. Hàng đợi Sub-task của nhân sự (GET /api/subtask-requests/my-queue)
 * - Mặc định trả về các Subtask đã nhận của chính mình (myAssigned), hỗ trợ thêm ?scope=room|myAssigned|all, ?roomId, ?search.
 */
const getMySubtaskQueue = async (currentUser, { status, roomId, search, scope = 'myAssigned' } = {}) => {
  return listRoomSubtasks(currentUser, { status, roomId, search, scope });
};

/**
 * 3. Xem danh sách Sub-task thuộc 1 ca khám (bác sĩ theo dõi kết quả, nhân sự phòng khám hoặc chủ nuôi hợp lệ theo BR-23)
 */
const getSubtasksByAppointmentServiceId = async (currentUser, appointmentServiceId) => {
  const appointmentService = await AppointmentService.findById(appointmentServiceId)
    .select('orderId')
    .lean();

  if (!appointmentService) {
    throw httpError(404, 'Không tìm thấy dịch vụ lịch hẹn');
  }

  if (currentUser.role === 'PetOwner') {
    const order = await AppointmentOrder.findById(appointmentService.orderId)
      .select('ownerId')
      .lean();
    if (!order || String(order.ownerId) !== String(currentUser.id)) {
      throw httpError(403, 'Bạn không có quyền xem yêu cầu cận lâm sàng của ca khám này');
    }
  }

  return SubtaskRequest.find({ appointmentServiceId })
    .populate(SUBTASK_POPULATE)
    .sort({ createdAt: 1 })
    .lean();
};

/**
 * 4. Xem chi tiết 1 Sub-task (kiểm tra quyền chủ nuôi theo BR-23)
 */
const getSubtaskRequestById = async (currentUser, subtaskId) => {
  const subtask = await findPopulatedSubtaskById(subtaskId);
  if (!subtask) {
    throw httpError(404, 'Không tìm thấy yêu cầu cận lâm sàng / dịch vụ phụ');
  }

  if (currentUser.role === 'PetOwner') {
    const ownerRef = subtask.appointmentServiceId?.orderId?.ownerId;
    const ownerId = ownerRef?._id || ownerRef;
    if (!ownerId || String(ownerId) !== String(currentUser.id)) {
      throw httpError(403, 'Bạn không có quyền truy cập yêu cầu cận lâm sàng này');
    }
  }

  return subtask;
};

/**
 * 5. Nhận việc nguyên tử từ hàng đợi phòng (POST /api/subtask-requests/:id/claim)
 * - Kiểm tra nhân sự Active và đúng vai trò allowedRole của phòng.
 * - Dùng findOneAndUpdate({ _id, status: 'Pending', assignedStaffId: null }) chống tranh chấp đồng thời (race condition).
 */
const claimSubtaskRequest = async (currentUser, subtaskId) => {
  const staff = await User.findById(currentUser.id).select('role status').lean();
  if (!staff || staff.status !== 'Active') {
    throw httpError(403, 'Tài khoản nhân sự hiện không ở trạng thái hoạt động (Active)');
  }

  const subtask = await SubtaskRequest.findById(subtaskId)
    .select('roomId status assignedStaffId')
    .populate('roomId', 'name allowedRole staffIds status')
    .lean();

  if (!subtask) {
    throw httpError(404, 'Không tìm thấy yêu cầu cận lâm sàng / dịch vụ phụ');
  }

  if (subtask.roomId && !canStaffAccessRoom(subtask.roomId, staff)) {
    throw httpError(
      403,
      `Bạn không thuộc danh sách nhân sự được phép nhận công việc trong phòng "${subtask.roomId.name}"`
    );
  }

  const claimed = await SubtaskRequest.findOneAndUpdate(
    { _id: subtaskId, status: 'Pending', assignedStaffId: null },
    {
      $set: {
        assignedStaffId: staff._id,
        claimedAt: new Date(),
        status: 'InProgress',
      },
    },
    { returnDocument: 'after' }
  );

  if (!claimed) {
    throw httpError(409, 'Công việc này đã được nhân viên khác nhận hoặc không còn ở trạng thái chờ');
  }

  return findPopulatedSubtaskById(subtaskId);
};

/**
 * 5b. Bắt đầu thực hiện Sub-task (PATCH /api/subtask-requests/:id/start):
 * - Nếu chưa có ai nhận (Pending, assignedStaffId: null) -> thực hiện Claim nguyên tử luôn.
 * - Nếu đã gán cho đúng staffId và đang Pending -> chuyển sang InProgress.
 */
const startSubtaskRequest = async (currentUser, subtaskId) => {
  const subtask = await SubtaskRequest.findById(subtaskId).select('assignedStaffId status').lean();
  if (!subtask) {
    throw httpError(404, 'Không tìm thấy yêu cầu cận lâm sàng / dịch vụ phụ');
  }

  if (!subtask.assignedStaffId && subtask.status === 'Pending') {
    return claimSubtaskRequest(currentUser, subtaskId);
  }

  if (String(subtask.assignedStaffId) !== String(currentUser.id)) {
    throw httpError(403, 'Bạn không phải là nhân sự đang phụ trách yêu cầu này');
  }

  if (subtask.status !== 'Pending') {
    throw httpError(
      409,
      `Chỉ có thể bắt đầu yêu cầu đang ở trạng thái Pending (hiện tại: "${subtask.status}")`
    );
  }

  const updated = await SubtaskRequest.findOneAndUpdate(
    { _id: subtaskId, assignedStaffId: currentUser.id, status: 'Pending' },
    { $set: { status: 'InProgress' } },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw httpError(409, 'Trạng thái yêu cầu vừa thay đổi, vui lòng thử lại');
  }

  return findPopulatedSubtaskById(subtaskId);
};

/**
 * 6. Nhân sự đã Claim trả kết quả (chữ và/hoặc ảnh Cloudinary) & hoàn tất Sub-task -> Completed (UC-34)
 * Khi tất cả Sub-task của ca khám đã Completed, bác sĩ chính mới được hoàn tất ca khám chính (MSG26).
 */
const completeSubtaskRequest = async (staffId, subtaskId, { resultText, resultImageFile }) => {
  const subtask = await SubtaskRequest.findById(subtaskId).select('assignedStaffId status').lean();
  if (!subtask) {
    throw httpError(404, 'Không tìm thấy yêu cầu cận lâm sàng / dịch vụ phụ');
  }

  if (!subtask.assignedStaffId) {
    throw httpError(409, 'Vui lòng nhận việc (Claim) từ hàng đợi phòng trước khi nộp kết quả');
  }

  if (String(subtask.assignedStaffId) !== String(staffId)) {
    throw httpError(403, 'Chỉ nhân sự đã nhận công việc này mới có quyền nộp kết quả');
  }

  if (subtask.status === 'Completed') {
    throw httpError(409, 'Yêu cầu cận lâm sàng / dịch vụ phụ này đã được hoàn tất trước đó');
  }

  if (subtask.status !== 'InProgress') {
    throw httpError(409, `Không thể hoàn tất yêu cầu đang ở trạng thái "${subtask.status}"`);
  }

  let uploadedImage = null;
  if (resultImageFile) {
    try {
      const folder = `${SUBTASK_CLOUDINARY_FOLDER}/${subtaskId}`;
      uploadedImage = await uploadResultImageBuffer(resultImageFile.buffer, folder);
    } catch (err) {
      throw httpError(502, 'Không thể tải ảnh kết quả lên, vui lòng thử lại sau');
    }
  }

  const updateFields = {
    status: 'Completed',
    completedAt: new Date(),
  };
  if (resultText !== undefined) {
    updateFields.resultText = resultText;
  }
  if (uploadedImage && uploadedImage.secure_url) {
    updateFields.resultImageUrl = uploadedImage.secure_url;
  }

  let updated;
  try {
    updated = await SubtaskRequest.findOneAndUpdate(
      { _id: subtaskId, assignedStaffId: staffId, status: 'InProgress' },
      { $set: updateFields },
      { returnDocument: 'after' }
    );
  } catch (err) {
    await deleteCloudinaryImage(uploadedImage?.public_id);
    throw err;
  }

  if (!updated) {
    await deleteCloudinaryImage(uploadedImage?.public_id);
    throw httpError(409, 'Yêu cầu cận lâm sàng / dịch vụ phụ này đã được hoàn tất trước đó');
  }

  return findPopulatedSubtaskById(subtaskId);
};

/**
 * 7. Bác sĩ đã tạo hủy yêu cầu Sub-task khi còn Pending và chưa có ai nhận (tránh kẹt chốt chặn MSG26)
 */
const deletePendingSubtaskRequest = async (requesterId, subtaskId) => {
  const subtask = await SubtaskRequest.findById(subtaskId).select('requestedById status assignedStaffId').lean();
  if (!subtask) {
    throw httpError(404, 'Không tìm thấy yêu cầu cận lâm sàng / dịch vụ phụ');
  }

  if (String(subtask.requestedById) !== String(requesterId)) {
    throw httpError(403, 'Chỉ bác sĩ đã tạo yêu cầu mới có quyền hủy yêu cầu này');
  }

  if (subtask.status !== 'Pending') {
    throw httpError(
      409,
      `Không thể hủy yêu cầu đang ở trạng thái "${subtask.status}"`
    );
  }

  const deleted = await SubtaskRequest.findOneAndDelete({
    _id: subtaskId,
    requestedById: requesterId,
    status: 'Pending',
  }).lean();

  if (!deleted) {
    throw httpError(409, 'Yêu cầu không còn ở trạng thái Pending để hủy');
  }

  return deleted;
};

module.exports = {
  generateSubtaskCode,
  createSubtaskRequest,
  listRoomSubtasks,
  getMySubtaskQueue,
  getSubtasksByAppointmentServiceId,
  getSubtaskRequestById,
  claimSubtaskRequest,
  startSubtaskRequest,
  completeSubtaskRequest,
  deletePendingSubtaskRequest,
};
