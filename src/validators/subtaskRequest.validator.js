const { isValidObjectId } = require('mongoose');

const SUBTASK_STATUSES = ['Pending', 'InProgress', 'Completed'];
const SUBTASK_QUEUE_SCOPES = ['room', 'myAssigned', 'all'];
const MAX_TASK_TYPE_LENGTH = 200;
const MAX_INSTRUCTIONS_LENGTH = 2000;
const MAX_RESULT_TEXT_LENGTH = 3000;
const MAX_SEARCH_LENGTH = 100;

const CREATE_ALLOWED_FIELDS = ['appointmentServiceId', 'serviceId', 'roomId', 'taskType', 'instructions'];
const COMPLETE_ALLOWED_FIELDS = ['resultText'];

const isBlank = (value) =>
  value === undefined || value === null || (typeof value === 'string' && value.trim() === '');

const isPlainObject = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/**
 * Kiểm tra tham số ObjectId trên URL (id, appointmentServiceId).
 */
const validateObjectIdParam = (id, fieldLabel = 'ID') => {
  if (isBlank(id) || typeof id !== 'string' || !isValidObjectId(id.trim())) {
    return {
      isValid: false,
      errors: { id: `${fieldLabel} không hợp lệ` },
      value: null,
    };
  }
  return {
    isValid: true,
    errors: {},
    value: id.trim(),
  };
};

/**
 * Kiểm tra dữ liệu khi Bác sĩ chính tạo yêu cầu cận lâm sàng / dịch vụ phụ (POST /api/subtask-requests).
 * Đẩy vào hàng đợi chung của Phòng chuyên dụng (không chọn đích danh assignedStaffId).
 */
const validateCreateSubtaskPayload = (body = {}) => {
  if (!isPlainObject(body)) {
    return {
      isValid: false,
      errors: { body: 'Dữ liệu tạo yêu cầu cận lâm sàng / dịch vụ phụ không hợp lệ' },
      value: null,
    };
  }

  const errors = {};

  // Chặn các trường nhạy cảm hoặc không hợp lệ (status, requestedById, assignedStaffId, completedAt...)
  const unknownFields = Object.keys(body).filter((field) => !CREATE_ALLOWED_FIELDS.includes(field));
  if (unknownFields.length > 0) {
    errors.fields = `Không được truyền các trường: ${unknownFields.join(', ')}`;
  }

  if (
    isBlank(body.appointmentServiceId) ||
    typeof body.appointmentServiceId !== 'string' ||
    !isValidObjectId(body.appointmentServiceId.trim())
  ) {
    errors.appointmentServiceId = 'Mã dịch vụ lịch hẹn (appointmentServiceId) không hợp lệ';
  }

  if (
    !isBlank(body.serviceId) &&
    (typeof body.serviceId !== 'string' || !isValidObjectId(body.serviceId.trim()))
  ) {
    errors.serviceId = 'Mã dịch vụ (serviceId) không hợp lệ';
  }

  if (
    !isBlank(body.roomId) &&
    (typeof body.roomId !== 'string' || !isValidObjectId(body.roomId.trim()))
  ) {
    errors.roomId = 'Mã phòng chuyên dụng (roomId) không hợp lệ';
  }

  let cleanTaskType = '';
  if (isBlank(body.taskType) || typeof body.taskType !== 'string') {
    errors.taskType = 'Loại công việc (taskType) là bắt buộc';
  } else {
    cleanTaskType = body.taskType.trim();
    if (cleanTaskType.length > MAX_TASK_TYPE_LENGTH) {
      errors.taskType = `Loại công việc tối đa ${MAX_TASK_TYPE_LENGTH} ký tự`;
    }
  }

  let cleanInstructions = '';
  if (body.instructions !== undefined && body.instructions !== null) {
    if (typeof body.instructions !== 'string') {
      errors.instructions = 'Hướng dẫn thực hiện (instructions) phải là chuỗi văn bản';
    } else {
      cleanInstructions = body.instructions.trim();
      if (cleanInstructions.length > MAX_INSTRUCTIONS_LENGTH) {
        errors.instructions = `Hướng dẫn thực hiện tối đa ${MAX_INSTRUCTIONS_LENGTH} ký tự`;
      }
    }
  }

  if (Object.keys(errors).length > 0) {
    return { isValid: false, errors, value: null };
  }

  return {
    isValid: true,
    errors: {},
    value: {
      appointmentServiceId: body.appointmentServiceId.trim(),
      serviceId: !isBlank(body.serviceId) ? body.serviceId.trim() : null,
      roomId: !isBlank(body.roomId) ? body.roomId.trim() : null,
      taskType: cleanTaskType,
      instructions: cleanInstructions,
    },
  };
};

/**
 * Kiểm tra query lọc hàng đợi Sub-task (room-queue / my-queue).
 */
const validateListSubtasksQuery = (query = {}) => {
  if (!isPlainObject(query)) {
    return {
      isValid: false,
      errors: { query: 'Tham số truy vấn không hợp lệ' },
      value: null,
    };
  }

  const errors = {};
  const value = {};

  if (!isBlank(query.status)) {
    if (typeof query.status !== 'string' || !SUBTASK_STATUSES.includes(query.status.trim())) {
      errors.status = `Trạng thái phải thuộc một trong các giá trị: ${SUBTASK_STATUSES.join(', ')}`;
    } else {
      value.status = query.status.trim();
    }
  }

  if (!isBlank(query.roomId)) {
    if (typeof query.roomId !== 'string' || !isValidObjectId(query.roomId.trim())) {
      errors.roomId = 'Mã phòng (roomId) không hợp lệ';
    } else {
      value.roomId = query.roomId.trim();
    }
  }

  if (!isBlank(query.scope)) {
    if (typeof query.scope !== 'string' || !SUBTASK_QUEUE_SCOPES.includes(query.scope.trim())) {
      errors.scope = `Phạm vi xem (scope) phải thuộc một trong: ${SUBTASK_QUEUE_SCOPES.join(', ')}`;
    } else {
      value.scope = query.scope.trim();
    }
  }

  if (!isBlank(query.search)) {
    if (typeof query.search !== 'string' || query.search.trim().length > MAX_SEARCH_LENGTH) {
      errors.search = `Từ khóa tìm kiếm tối đa ${MAX_SEARCH_LENGTH} ký tự`;
    } else {
      value.search = query.search.trim();
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    value: Object.keys(errors).length === 0 ? value : null,
  };
};

const validateListMySubtasksQuery = validateListSubtasksQuery;

/**
 * Kiểm tra dữ liệu khi nhân sự trả kết quả & hoàn tất Sub-task (PATCH /api/subtask-requests/:id/complete).
 * Hỗ trợ kết quả chữ (resultText), ảnh kết quả (resultImage qua multer) hoặc cả hai.
 */
const validateCompleteSubtaskPayload = (body, file) => {
  const safeBody = body === undefined || body === null ? {} : body;
  if (!isPlainObject(safeBody)) {
    return {
      isValid: false,
      errors: { body: 'Dữ liệu hoàn tất yêu cầu không hợp lệ' },
      value: null,
    };
  }

  const errors = {};

  // Ảnh phải đi qua file upload resultImage để BE chủ động upload Cloudinary, không nhận URL tự nhập
  const unknownFields = Object.keys(safeBody).filter(
    (field) => !COMPLETE_ALLOWED_FIELDS.includes(field)
  );
  if (unknownFields.length > 0) {
    errors.fields = `Không được truyền các trường: ${unknownFields.join(', ')}`;
  }

  let cleanResultText;
  if (safeBody.resultText !== undefined && safeBody.resultText !== null) {
    if (typeof safeBody.resultText !== 'string') {
      errors.resultText = 'Kết quả thực hiện (resultText) phải là chuỗi văn bản';
    } else {
      const trimmed = safeBody.resultText.trim();
      if (trimmed.length > MAX_RESULT_TEXT_LENGTH) {
        errors.resultText = `Kết quả thực hiện tối đa ${MAX_RESULT_TEXT_LENGTH} ký tự`;
      } else if (trimmed) {
        cleanResultText = trimmed;
      }
    }
  }

  const resultImageFile =
    file && Buffer.isBuffer(file.buffer) && file.buffer.length > 0 ? file : null;

  if (!cleanResultText && !resultImageFile && !errors.resultText) {
    errors.result = 'Vui lòng nhập kết quả thực hiện (resultText) hoặc tải lên ảnh kết quả (resultImage)';
  }

  if (Object.keys(errors).length > 0) {
    return { isValid: false, errors, value: null };
  }

  return {
    isValid: true,
    errors: {},
    value: {
      resultText: cleanResultText,
      resultImageFile,
    },
  };
};

module.exports = {
  SUBTASK_STATUSES,
  SUBTASK_QUEUE_SCOPES,
  validateObjectIdParam,
  validateCreateSubtaskPayload,
  validateListSubtasksQuery,
  validateListMySubtasksQuery,
  validateCompleteSubtaskPayload,
};
