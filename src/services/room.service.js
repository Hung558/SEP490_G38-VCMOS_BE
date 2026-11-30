const crypto = require('crypto');
const Room = require('../models/Room');
const SubtaskRequest = require('../models/SubtaskRequest');

const { defaultAllowedRoleForRoomType } = Room;

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // BR-24: bỏ 0/O/1/I
const CODE_LENGTH = 6;
const MAX_CODE_RETRIES = 5;

const DEFAULT_ROOMS = [
  {
    name: 'Grooming Room',
    roomType: 'Grooming',
    allowedRole: 'Groomer',
    status: 'Active',
  },
  {
    name: 'Paraclinical Room',
    roomType: 'Paraclinical',
    allowedRole: 'Veterinarian',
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

/**
 * Tạo phòng với cơ chế tự sinh mã RM-XXXXXX (retry tối đa 5 lần nếu trùng mã ngẫu nhiên).
 */
const createRoomWithGeneratedCode = async ({ name, roomType, allowedRole, status = 'Active' }) => {
  const effectiveAllowedRole = allowedRole || defaultAllowedRoleForRoomType(roomType);

  for (let attempt = 1; attempt <= MAX_CODE_RETRIES; attempt++) {
    try {
      const created = await Room.create({
        code: generateRoomCode(),
        name: name.trim(),
        roomType,
        allowedRole: effectiveAllowedRole,
        status,
      });
      return created.toObject();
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
 * Đảm bảo hệ thống luôn có sẵn 2 phòng mặc định (Grooming Room & Paraclinical Room) khi DB chưa có dữ liệu phòng.
 */
const ensureDefaultRooms = async () => {
  const results = [];
  for (const def of DEFAULT_ROOMS) {
    const existingAny = await Room.findOne({ roomType: def.roomType }).sort({ createdAt: 1 }).lean();
    if (existingAny) {
      results.push(existingAny);
      continue;
    }
    try {
      const created = await createRoomWithGeneratedCode(def);
      results.push(created);
    } catch (err) {
      // Nếu 2 tiến trình gọi đồng thời và trùng tên/room -> đọc lại bản ghi vừa tạo
      if (err.statusCode === 409) {
        const refetched = await Room.findOne({ roomType: def.roomType }).sort({ createdAt: 1 }).lean();
        if (refetched) results.push(refetched);
      } else {
        throw err;
      }
    }
  }
  return results;
};

/**
 * Lấy phòng Active mặc định theo loại phòng ('Grooming' | 'Paraclinical').
 * - Nếu chưa có bất kỳ phòng nào thuộc loại đó trong DB -> tự khởi tạo phòng mặc định Active.
 * - Nếu đã có phòng nhưng Admin đã tắt hết sang Inactive -> trả null.
 */
const getDefaultRoomByType = async (roomType) => {
  if (!['Grooming', 'Paraclinical'].includes(roomType)) return null;

  const activeRoom = await Room.findOne({ roomType, status: 'Active' })
    .sort({ createdAt: 1 })
    .lean();
  if (activeRoom) return activeRoom;

  const anyRoomOfType = await Room.exists({ roomType });
  if (anyRoomOfType) return null;

  const defaultDef = DEFAULT_ROOMS.find((d) => d.roomType === roomType);
  if (!defaultDef) return null;

  try {
    return await createRoomWithGeneratedCode(defaultDef);
  } catch (err) {
    if (err.statusCode === 409) {
      return Room.findOne({ roomType, status: 'Active' }).sort({ createdAt: 1 }).lean();
    }
    throw err;
  }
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
 * GET /api/rooms — Danh sách phòng chuyên dụng (lọc theo roomType, status, allowedRole, search)
 */
const listRooms = async ({ roomType, status, allowedRole, search } = {}) => {
  const filter = {};
  if (roomType) filter.roomType = roomType;
  if (status) filter.status = status;
  if (allowedRole) filter.allowedRole = allowedRole;

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: regex }, { code: regex }];
  }

  return Room.find(filter).sort({ roomType: 1, name: 1, createdAt: 1 }).lean();
};

/**
 * POST /api/rooms — Admin tạo phòng chuyên dụng mới
 */
const createRoom = async ({ name, roomType, allowedRole, status = 'Active' }) => {
  const trimmedName = name.trim();
  const duplicate = await Room.exists({
    name: new RegExp(`^${escapeRegex(trimmedName)}$`, 'i'),
  });
  if (duplicate) {
    throw httpError(409, `Tên phòng "${trimmedName}" đã tồn tại`);
  }

  return createRoomWithGeneratedCode({
    name: trimmedName,
    roomType,
    allowedRole,
    status,
  });
};

/**
 * PATCH /api/rooms/:id — Admin cập nhật thông tin phòng chuyên dụng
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

  if (payload.roomType !== undefined) {
    fieldsToSet.roomType = payload.roomType;
    if (payload.allowedRole === undefined && payload.roomType !== existing.roomType) {
      fieldsToSet.allowedRole = defaultAllowedRoleForRoomType(payload.roomType);
    }
  }

  if (payload.allowedRole !== undefined) {
    fieldsToSet.allowedRole = payload.allowedRole;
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
    ).lean();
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
  ).lean();
};

module.exports = {
  DEFAULT_ROOMS,
  generateRoomCode,
  ensureDefaultRooms,
  getDefaultRoomByType,
  listRooms,
  createRoom,
  updateRoom,
  updateRoomStatus,
};
