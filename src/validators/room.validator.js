const { isValidObjectId } = require('mongoose');

const ROOM_ALLOWED_ROLES = ['Groomer', 'Veterinarian'];
const ROOM_STATUSES = ['Active', 'Inactive'];
const MIN_ROOM_NAME = 2;
const MAX_ROOM_NAME = 100;

const isBlank = (value) =>
  value === undefined || value === null || (typeof value === 'string' && value.trim() === '');

const isPlainObject = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// Kiểm tra và loại bỏ ID trùng lặp trong mảng ObjectId (staffIds / serviceIds)
const parseObjectIdArray = (rawValue, fieldLabel) => {
  if (!Array.isArray(rawValue)) {
    return { error: `${fieldLabel} phải là một mảng danh sách ID` };
  }

  const uniqueIds = [];
  const seen = new Set();
  for (const item of rawValue) {
    if (typeof item !== 'string' || !isValidObjectId(item.trim())) {
      return { error: `${fieldLabel} chứa ID không hợp lệ` };
    }
    const cleanId = item.trim();
    if (!seen.has(cleanId)) {
      seen.add(cleanId);
      uniqueIds.push(cleanId);
    }
  }

  return { value: uniqueIds };
};

const validateRoomIdParam = (id) => {
  if (isBlank(id) || typeof id !== 'string' || !isValidObjectId(id.trim())) {
    return { isValid: false, errors: { id: 'ID phòng không hợp lệ' }, value: null };
  }
  return { isValid: true, errors: {}, value: id.trim() };
};

const validateListRoomsQuery = (query = {}) => {
  if (!isPlainObject(query)) {
    return { isValid: false, errors: { query: 'Tham số truy vấn không hợp lệ' }, value: null };
  }

  const errors = {};
  const value = {};

  if (!isBlank(query.status)) {
    if (typeof query.status !== 'string' || !ROOM_STATUSES.includes(query.status.trim())) {
      errors.status = `Trạng thái phòng phải là một trong: ${ROOM_STATUSES.join(', ')}`;
    } else {
      value.status = query.status.trim();
    }
  }

  if (!isBlank(query.allowedRole)) {
    if (
      typeof query.allowedRole !== 'string' ||
      !ROOM_ALLOWED_ROLES.includes(query.allowedRole.trim())
    ) {
      errors.allowedRole = `Vai trò cho phép phải là một trong: ${ROOM_ALLOWED_ROLES.join(', ')}`;
    } else {
      value.allowedRole = query.allowedRole.trim();
    }
  }

  if (!isBlank(query.staffId)) {
    if (typeof query.staffId !== 'string' || !isValidObjectId(query.staffId.trim())) {
      errors.staffId = 'ID nhân viên lọc (staffId) không hợp lệ';
    } else {
      value.staffId = query.staffId.trim();
    }
  }

  if (!isBlank(query.serviceId)) {
    if (typeof query.serviceId !== 'string' || !isValidObjectId(query.serviceId.trim())) {
      errors.serviceId = 'ID dịch vụ lọc (serviceId) không hợp lệ';
    } else {
      value.serviceId = query.serviceId.trim();
    }
  }

  if (!isBlank(query.search)) {
    if (typeof query.search !== 'string' || query.search.trim().length > MAX_ROOM_NAME) {
      errors.search = `Từ khóa tìm kiếm tối đa ${MAX_ROOM_NAME} ký tự`;
    } else {
      value.search = query.search.trim();
    }
  }

  return { isValid: Object.keys(errors).length === 0, errors, value };
};

const validateCreateRoomPayload = (body = {}) => {
  if (!isPlainObject(body)) {
    return { isValid: false, errors: { body: 'Dữ liệu tạo phòng không hợp lệ' }, value: null };
  }

  const errors = {};
  const value = {};

  if (isBlank(body.name) || typeof body.name !== 'string') {
    errors.name = 'Tên phòng là bắt buộc';
  } else {
    const trimmed = body.name.trim();
    if (trimmed.length < MIN_ROOM_NAME || trimmed.length > MAX_ROOM_NAME) {
      errors.name = `Tên phòng phải từ ${MIN_ROOM_NAME} đến ${MAX_ROOM_NAME} ký tự`;
    } else {
      value.name = trimmed;
    }
  }

  if (body.allowedRole !== undefined && body.allowedRole !== null && body.allowedRole !== '') {
    if (
      typeof body.allowedRole !== 'string' ||
      !ROOM_ALLOWED_ROLES.includes(body.allowedRole.trim())
    ) {
      errors.allowedRole = `Vai trò cho phép phải là một trong: ${ROOM_ALLOWED_ROLES.join(', ')}`;
    } else {
      value.allowedRole = body.allowedRole.trim();
    }
  } else if (body.allowedRole === null || body.allowedRole === '') {
    value.allowedRole = null;
  }

  if (body.staffIds !== undefined) {
    const parsed = parseObjectIdArray(body.staffIds, 'Danh sách nhân viên (staffIds)');
    if (parsed.error) errors.staffIds = parsed.error;
    else value.staffIds = parsed.value;
  }

  if (body.serviceIds !== undefined) {
    const parsed = parseObjectIdArray(body.serviceIds, 'Danh sách dịch vụ (serviceIds)');
    if (parsed.error) errors.serviceIds = parsed.error;
    else value.serviceIds = parsed.value;
  }

  if (!isBlank(body.status)) {
    if (typeof body.status !== 'string' || !ROOM_STATUSES.includes(body.status.trim())) {
      errors.status = `Trạng thái phòng phải là một trong: ${ROOM_STATUSES.join(', ')}`;
    } else {
      value.status = body.status.trim();
    }
  }

  return { isValid: Object.keys(errors).length === 0, errors, value };
};

const validateUpdateRoomPayload = (body = {}) => {
  if (!isPlainObject(body)) {
    return { isValid: false, errors: { body: 'Dữ liệu cập nhật phòng không hợp lệ' }, value: null };
  }

  const errors = {};
  const value = {};

  if (body.name !== undefined) {
    if (typeof body.name !== 'string' || isBlank(body.name)) {
      errors.name = 'Tên phòng không được để trống';
    } else {
      const trimmed = body.name.trim();
      if (trimmed.length < MIN_ROOM_NAME || trimmed.length > MAX_ROOM_NAME) {
        errors.name = `Tên phòng phải từ ${MIN_ROOM_NAME} đến ${MAX_ROOM_NAME} ký tự`;
      } else {
        value.name = trimmed;
      }
    }
  }

  if (body.allowedRole !== undefined) {
    if (body.allowedRole === null || body.allowedRole === '') {
      value.allowedRole = null;
    } else if (
      typeof body.allowedRole !== 'string' ||
      !ROOM_ALLOWED_ROLES.includes(body.allowedRole.trim())
    ) {
      errors.allowedRole = `Vai trò cho phép phải là một trong: ${ROOM_ALLOWED_ROLES.join(', ')}`;
    } else {
      value.allowedRole = body.allowedRole.trim();
    }
  }

  if (body.staffIds !== undefined) {
    const parsed = parseObjectIdArray(body.staffIds, 'Danh sách nhân viên (staffIds)');
    if (parsed.error) errors.staffIds = parsed.error;
    else value.staffIds = parsed.value;
  }

  if (body.serviceIds !== undefined) {
    const parsed = parseObjectIdArray(body.serviceIds, 'Danh sách dịch vụ (serviceIds)');
    if (parsed.error) errors.serviceIds = parsed.error;
    else value.serviceIds = parsed.value;
  }

  if (body.status !== undefined) {
    if (typeof body.status !== 'string' || !ROOM_STATUSES.includes(body.status.trim())) {
      errors.status = `Trạng thái phòng phải là một trong: ${ROOM_STATUSES.join(', ')}`;
    } else {
      value.status = body.status.trim();
    }
  }

  if (Object.keys(errors).length === 0 && Object.keys(value).length === 0) {
    errors.body = 'Cần cung cấp ít nhất một trường để cập nhật phòng';
  }

  return { isValid: Object.keys(errors).length === 0, errors, value };
};

const validateUpdateRoomStatusPayload = (body = {}) => {
  if (!isPlainObject(body)) {
    return { isValid: false, errors: { body: 'Dữ liệu cập nhật trạng thái không hợp lệ' }, value: null };
  }

  const errors = {};
  if (isBlank(body.status) || typeof body.status !== 'string') {
    errors.status = 'Trạng thái phòng là bắt buộc';
  } else if (!ROOM_STATUSES.includes(body.status.trim())) {
    errors.status = `Trạng thái phòng phải là một trong: ${ROOM_STATUSES.join(', ')}`;
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    value: Object.keys(errors).length === 0 ? { status: body.status.trim() } : null,
  };
};

module.exports = {
  ROOM_ALLOWED_ROLES,
  ROOM_STATUSES,
  validateRoomIdParam,
  validateListRoomsQuery,
  validateCreateRoomPayload,
  validateUpdateRoomPayload,
  validateUpdateRoomStatusPayload,
};
