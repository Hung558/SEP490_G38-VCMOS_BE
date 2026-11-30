const crypto = require('crypto');
const Room = require('../models/Room');
const User = require('../models/User');
const Service = require('../models/Service');
const SubtaskRequest = require('../models/SubtaskRequest');

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // BR-24: bỏ 0/O/1/I
const CODE_LENGTH = 6;
const MAX_CODE_RETRIES = 5;
const CLINICAL_STAFF_ROLES = ['Groomer', 'Veterinarian'];

const ROOM_POPULATE = [
  { path: 'staffIds', select: 'code fullName role status' },
  { path: 'serviceIds', select: 'code name category requiredRole status' },
];

// 2 phòng mặc định khi hệ thống mới khởi chạy (Admin có thể tắt sang Inactive nếu không dùng)
const DEFAULT_ROOMS = [
  {
    name: 'Grooming Room',
    allowedRole: 'Groomer',
    staffIds: [],
    serviceIds: [],
    status: 'Active',
  },
  {
    name: 'Paraclinical Room',
    allowedRole: 'Veterinarian',
    staffIds: [],
    serviceIds: [],
    status: 'Active',
  },
];

const httpError = (statusCode, message) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const generateRoomCode = () => {
  let suffix = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    suffix += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  }
  return `RM-${suffix}`;
};

const isDuplicateFieldError = (err, fieldName) =>
  err &&
  err.code === 11000 &&
  Boolean(err.keyPattern?.[fieldName] || String(err.message || '').includes(fieldName));

const resolveRequiredRoleForService = (service) => {
  if (!service) return null;
  if (service.requiredRole === 'Veterinarian' || service.requiredRole === 'Groomer') {
    return service.requiredRole;
  }
  return service.category === 'Grooming' ? 'Groomer' : 'Veterinarian';
};

/**
 * Kiểm tra nhân sự có quyền xem hàng đợi & nhận việc trong phòng hay không:
 * - Nếu phòng có danh sách staffIds cụ thể (> 0): CHỈ nhân sự thuộc danh sách đó mới được truy cập.
 * - Nếu phòng để staffIds rỗng ([]): mở theo allowedRole (nếu có), hoặc mở cho mọi Bác sĩ/Groomer.
 */
const canStaffAccessRoom = (room, staff) => {
  if (!room || !staff) return false;
  const staffIdStr = String(staff._id || staff.id);
  const assignedStaffIds = Array.isArray(room.staffIds)
    ? room.staffIds.map((s) => String(s._id || s))
    : [];

  if (assignedStaffIds.length > 0) {
    return assignedStaffIds.includes(staffIdStr);
  }

  if (room.allowedRole) {
    return room.allowedRole === staff.role;
  }

  return CLINICAL_STAFF_ROLES.includes(staff.role);
};

/**
 * Kiểm tra hợp lệ danh sách nhân sự (staffIds) và dịch vụ (serviceIds) khi Admin tạo/sửa phòng,
 * đồng thời đảm bảo nhân sự và dịch vụ trong cùng 1 phòng luôn đồng nhất vai trò (Veterinarian hoặc Groomer).
 * Trả về vai trò hiệu lực (resolvedAllowedRole) để tự suy ra khi Admin không truyền allowedRole.
 */
const validateRoomReferences = async ({ staffIds, serviceIds, allowedRole }) => {
  const loadedStaff = [];
  const loadedServices = [];

  if (Array.isArray(staffIds) && staffIds.length > 0) {
    const foundStaff = await User.find({ _id: { $in: staffIds } })
      .select('_id fullName role status')
      .lean();
    const staffMap = new Map(foundStaff.map((u) => [String(u._id), u]));

    for (const id of staffIds) {
      const user = staffMap.get(String(id));
      if (!user) {
        throw httpError(404, 'Không tìm thấy nhân viên được gán cho phòng');
      }
      if (!CLINICAL_STAFF_ROLES.includes(user.role)) {
        throw httpError(
          400,
          `Nhân sự "${user.fullName}" có vai trò ${user.role}, chỉ được gán Veterinarian hoặc Groomer vào phòng`
        );
      }
      if (user.status !== 'Active') {
        throw httpError(400, `Nhân sự "${user.fullName}" hiện không ở trạng thái hoạt động (Active)`);
      }
      loadedStaff.push(user);
    }
  }

  if (Array.isArray(serviceIds) && serviceIds.length > 0) {
    const foundServices = await Service.find({ _id: { $in: serviceIds } })
      .select('_id name category requiredRole status')
      .lean();
    const serviceMap = new Map(foundServices.map((s) => [String(s._id), s]));

    for (const id of serviceIds) {
      const svc = serviceMap.get(String(id));
      if (!svc) {
        throw httpError(404, 'Không tìm thấy dịch vụ được gán cho phòng');
      }
      if (svc.status !== 'Active') {
        throw httpError(400, `Dịch vụ "${svc.name}" hiện không ở trạng thái hoạt động (Active)`);
      }
      loadedServices.push(svc);
    }
  }

  // Xác định vai trò mục tiêu của phòng: ưu tiên allowedRole truyền lên -> suy từ dịch vụ -> suy từ nhân sự
  let targetRole = allowedRole || null;

  const serviceRoles = [
    ...new Set(loadedServices.map((svc) => resolveRequiredRoleForService(svc)).filter(Boolean)),
  ];
  if (serviceRoles.length > 1) {
    throw httpError(
      400,
      'Không thể gán chung dịch vụ của Bác sĩ (Veterinarian) và dịch vụ Spa (Groomer) vào cùng một phòng'
    );
  }
  if (!targetRole && serviceRoles.length === 1) {
    targetRole = serviceRoles[0];
  }

  const staffRoles = [...new Set(loadedStaff.map((u) => u.role))];
  if (staffRoles.length > 1) {
    throw httpError(
      400,
      'Không thể gán chung Bác sĩ (Veterinarian) và Groomer vào cùng một phòng'
    );
  }
  if (!targetRole && staffRoles.length === 1) {
    targetRole = staffRoles[0];
  }

  // Kiểm tra chéo: mọi dịch vụ và nhân sự trong phòng phải khớp tuyệt đối với targetRole
  if (targetRole) {
    for (const svc of loadedServices) {
      const expectedRole = resolveRequiredRoleForService(svc);
      if (expectedRole && expectedRole !== targetRole) {
        throw httpError(
          400,
          `Dịch vụ "${svc.name}" yêu cầu vai trò ${expectedRole}, không khớp với vai trò phòng (${targetRole})`
        );
      }
    }
    for (const user of loadedStaff) {
      if (user.role !== targetRole) {
        throw httpError(
          400,
          `Nhân sự "${user.fullName}" (${user.role}) không khớp với loại dịch vụ / vai trò của phòng (${targetRole})`
        );
      }
    }
  }

  return targetRole;
};

const findPopulatedRoomById = (roomId) =>
  Room.findById(roomId).populate(ROOM_POPULATE).lean();

/**
 * Tạo phòng với cơ chế tự sinh mã RM-XXXXXX (retry tối đa 5 lần nếu trùng mã ngẫu nhiên).
 */
const createRoomWithGeneratedCode = async ({
  name,
  allowedRole = null,
  staffIds = [],
  serviceIds = [],
  status = 'Active',
}) => {
  for (let attempt = 1; attempt <= MAX_CODE_RETRIES; attempt++) {
    try {
      const created = await Room.create({
        code: generateRoomCode(),
        name: name.trim(),
        allowedRole: allowedRole || null,
        staffIds,
        serviceIds,
        status,
      });
      return findPopulatedRoomById(created._id);
    } catch (err) {
      if (isDuplicateFieldError(err, 'code')) continue;
      if (err.code === 11000) {
        throw httpError(409, `Tên phòng "${name.trim()}" đã tồn tại`);
      }
      throw err;
    }
  }

  throw httpError(500, 'Không thể tạo mã phòng, vui lòng thử lại');
};

/**
 * Đảm bảo hệ thống luôn có sẵn 2 phòng mặc định (Grooming Room & Paraclinical Room) khi DB chưa có.
 * Nếu Admin đã tắt phòng mặc định sang Inactive thì giữ nguyên trạng thái Inactive đó.
 */
const ensureDefaultRooms = async () => {
  const results = [];
  for (const def of DEFAULT_ROOMS) {
    const existingAny = await Room.findOne({
      name: new RegExp(`^${escapeRegex(def.name)}$`, 'i'),
    })
      .sort({ createdAt: 1 })
      .lean();
    if (existingAny) {
      results.push(existingAny);
      continue;
    }
    try {
      const created = await createRoomWithGeneratedCode(def);
      results.push(created);
    } catch (err) {
      if (err.statusCode === 409) {
        const refetched = await Room.findOne({
          name: new RegExp(`^${escapeRegex(def.name)}$`, 'i'),
        })
          .sort({ createdAt: 1 })
          .lean();
        if (refetched) results.push(refetched);
      } else {
        throw err;
      }
    }
  }
  return results;
};

/**
 * Lấy phòng Active mặc định theo vai trò ('Groomer' | 'Veterinarian').
 * - Nếu chưa có phòng nào cho vai trò đó (và chưa từng tạo phòng mặc định) -> tự khởi tạo phòng mặc định Active.
 * - Nếu đã có phòng nhưng Admin đã tắt hết sang Inactive -> trả null.
 */
const getDefaultRoomByRole = async (role) => {
  if (!CLINICAL_STAFF_ROLES.includes(role)) return null;

  const defaultDef = DEFAULT_ROOMS.find((d) => d.allowedRole === role);

  // Ưu tiên phòng mặc định đang Active, nếu không lấy phòng Active bất kỳ phù hợp vai trò
  if (defaultDef) {
    const activeDefault = await Room.findOne({
      name: new RegExp(`^${escapeRegex(defaultDef.name)}$`, 'i'),
      status: 'Active',
    }).lean();
    if (activeDefault) return activeDefault;
  }

  const activeByRole = await Room.findOne({ allowedRole: role, status: 'Active' })
    .sort({ createdAt: 1 })
    .lean();
  if (activeByRole) return activeByRole;

  // Nếu đã từng có phòng mặc định (hoặc phòng của role đó) nhưng Admin chủ động tắt Inactive -> không tự tạo lại
  const anyExisting = await Room.exists({
    $or: [
      { allowedRole: role },
      ...(defaultDef ? [{ name: new RegExp(`^${escapeRegex(defaultDef.name)}$`, 'i') }] : []),
    ],
  });
  if (anyExisting) return null;

  if (!defaultDef) return null;

  try {
    return await createRoomWithGeneratedCode(defaultDef);
  } catch (err) {
    if (err.statusCode === 409) {
      return Room.findOne({ allowedRole: role, status: 'Active' }).sort({ createdAt: 1 }).lean();
    }
    throw err;
  }
};

// Giữ helper tiện dụng ánh xạ nhóm dịch vụ ('Grooming' | 'Paraclinical') -> phòng mặc định theo vai trò
const getDefaultRoomByType = async (category) => {
  if (category === 'Grooming') return getDefaultRoomByRole('Groomer');
  if (category === 'Paraclinical') return getDefaultRoomByRole('Veterinarian');
  return null;
};

/**
 * Kiểm tra phòng còn Subtask đang chờ/đang làm hay không trước khi cho chuyển sang Inactive.
 */
const assertRoomHasNoActiveWork = async (roomId) => {
  const hasActiveSubtask = await SubtaskRequest.exists({
    roomId,
    status: { $in: ['Pending', 'InProgress'] },
  });

  if (hasActiveSubtask) {
    throw httpError(
      409,
      'Không thể chuyển phòng sang Inactive khi vẫn còn công việc cận lâm sàng / dịch vụ phụ đang chờ hoặc đang thực hiện'
    );
  }
};

/**
 * GET /api/rooms — Danh sách phòng chuyên dụng (lọc theo status, allowedRole, staffId, serviceId, search)
 */
const listRooms = async ({ status, allowedRole, staffId, serviceId, search } = {}) => {
  const filter = {};
  if (status) filter.status = status;
  if (allowedRole) filter.allowedRole = allowedRole;
  if (staffId) filter.staffIds = staffId;
  if (serviceId) filter.serviceIds = serviceId;

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: regex }, { code: regex }];
  }

  return Room.find(filter).populate(ROOM_POPULATE).sort({ name: 1, createdAt: 1 }).lean();
};

/**
 * GET /api/rooms/:id — Chi tiết 1 phòng chuyên dụng kèm danh sách nhân sự & dịch vụ
 */
const getRoomById = async (roomId) => {
  const room = await findPopulatedRoomById(roomId);
  if (!room) {
    throw httpError(404, 'Không tìm thấy phòng chuyên dụng');
  }
  return room;
};

/**
 * POST /api/rooms — Admin tạo phòng chuyên dụng mới (có thể chọn danh sách nhân viên staffIds và dịch vụ serviceIds)
 */
const createRoom = async ({
  name,
  allowedRole = null,
  staffIds = [],
  serviceIds = [],
  status = 'Active',
}) => {
  const trimmedName = name.trim();
  const duplicate = await Room.exists({
    name: new RegExp(`^${escapeRegex(trimmedName)}$`, 'i'),
  });
  if (duplicate) {
    throw httpError(409, `Tên phòng "${trimmedName}" đã tồn tại`);
  }

  const resolvedAllowedRole = await validateRoomReferences({ staffIds, serviceIds, allowedRole });

  return createRoomWithGeneratedCode({
    name: trimmedName,
    allowedRole: resolvedAllowedRole,
    staffIds,
    serviceIds,
    status,
  });
};

/**
 * PATCH /api/rooms/:id — Admin cập nhật tên, vai trò, danh sách nhân viên (staffIds), dịch vụ (serviceIds) hoặc trạng thái phòng
 */
const updateRoom = async (roomId, payload) => {
  const existing = await Room.findById(roomId).lean();
  if (!existing) {
    throw httpError(404, 'Không tìm thấy phòng chuyên dụng');
  }

  const fieldsToSet = {};

  if (payload.name !== undefined) {
    const trimmedName = payload.name.trim();
    const duplicate = await Room.exists({
      _id: { $ne: roomId },
      name: new RegExp(`^${escapeRegex(trimmedName)}$`, 'i'),
    });
    if (duplicate) {
      throw httpError(409, `Tên phòng "${trimmedName}" đã tồn tại`);
    }
    fieldsToSet.name = trimmedName;
  }

  const effectiveAllowedRole =
    payload.allowedRole !== undefined ? payload.allowedRole : existing.allowedRole;
  const effectiveStaffIds =
    payload.staffIds !== undefined ? payload.staffIds : (existing.staffIds || []).map(String);
  const effectiveServiceIds =
    payload.serviceIds !== undefined ? payload.serviceIds : (existing.serviceIds || []).map(String);

  let resolvedAllowedRole = effectiveAllowedRole;
  if (
    payload.allowedRole !== undefined ||
    payload.staffIds !== undefined ||
    payload.serviceIds !== undefined
  ) {
    resolvedAllowedRole = await validateRoomReferences({
      staffIds: effectiveStaffIds,
      serviceIds: effectiveServiceIds,
      allowedRole: effectiveAllowedRole,
    });
  }

  if (payload.allowedRole !== undefined || resolvedAllowedRole !== existing.allowedRole) {
    fieldsToSet.allowedRole = resolvedAllowedRole;
  }
  if (payload.staffIds !== undefined) {
    fieldsToSet.staffIds = payload.staffIds;
  }
  if (payload.serviceIds !== undefined) {
    fieldsToSet.serviceIds = payload.serviceIds;
  }

  if (payload.status !== undefined) {
    if (payload.status === 'Inactive' && existing.status !== 'Inactive') {
      await assertRoomHasNoActiveWork(roomId);
    }
    fieldsToSet.status = payload.status;
  }

  try {
    return await Room.findByIdAndUpdate(
      roomId,
      { $set: fieldsToSet },
      { returnDocument: 'after', runValidators: true }
    )
      .populate(ROOM_POPULATE)
      .lean();
  } catch (err) {
    if (err.code === 11000) {
      throw httpError(409, 'Tên phòng đã tồn tại');
    }
    throw err;
  }
};

/**
 * PATCH /api/rooms/:id/status — Admin bật/tắt trạng thái Active / Inactive của phòng
 */
const updateRoomStatus = async (roomId, status) => {
  const existing = await Room.findById(roomId).lean();
  if (!existing) {
    throw httpError(404, 'Không tìm thấy phòng chuyên dụng');
  }

  if (status === 'Inactive') {
    await assertRoomHasNoActiveWork(roomId);
  }

  return Room.findByIdAndUpdate(
    roomId,
    { $set: { status } },
    { returnDocument: 'after' }
  )
    .populate(ROOM_POPULATE)
    .lean();
};

module.exports = {
  DEFAULT_ROOMS,
  generateRoomCode,
  canStaffAccessRoom,
  ensureDefaultRooms,
  getDefaultRoomByRole,
  getDefaultRoomByType,
  listRooms,
  getRoomById,
  createRoom,
  updateRoom,
  updateRoomStatus,
};
