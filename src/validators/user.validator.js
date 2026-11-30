const { isValidObjectId } = require('mongoose');
const {
  PHONE_REGEX,
  EMAIL_REGEX,
  MAX_FULLNAME,
  MIN_PASSWORD,
  MAX_PASSWORD,
  isBlank,
} = require('./auth.validator');

const OTP_REGEX = /^\d{6}$/;

const STAFF_ROLES = ['Veterinarian', 'Groomer'];
const SHIFT_VALUES = ['MORNING', 'AFTERNOON', 'EVENING'];
const USER_STATUSES = ['Active', 'Inactive', 'Locked'];
const MAX_PAGE_SIZE = 100;
const MAX_SEARCH = 100;

const validatePasswordValue = (password) => {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
    return `Mật khẩu phải có ít nhất ${MIN_PASSWORD} ký tự`;
  }
  if (password.length > MAX_PASSWORD) {
    return `Mật khẩu không được vượt quá ${MAX_PASSWORD} ký tự`;
  }
  return null;
};

const validateUpdateMyProfile = ({ fullName, phone, email } = {}) => {
  const errors = {};

  if (isBlank(fullName)) errors.fullName = 'Họ tên là bắt buộc';
  else if (fullName.trim().length > MAX_FULLNAME) errors.fullName = `Họ tên không được vượt quá ${MAX_FULLNAME} ký tự`;

  if (isBlank(phone)) errors.phone = 'Số điện thoại là bắt buộc';
  else if (!PHONE_REGEX.test(phone.trim())) errors.phone = 'Số điện thoại phải gồm 10 số, bắt đầu bằng 0';

  if (email !== undefined && email !== null && email !== '') {
    if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) errors.email = 'Email không hợp lệ';
  }

  return { isValid: Object.keys(errors).length === 0, errors };
};

const validateVerifyMyEmail = ({ otp } = {}) => {
  const errors = {};

  if (isBlank(otp)) errors.otp = 'Vui lòng nhập mã xác thực';
  else if (!OTP_REGEX.test(otp.trim())) errors.otp = 'Mã xác thực phải gồm 6 chữ số';

  return { isValid: Object.keys(errors).length === 0, errors };
};

const validateForgotPassword = ({ email } = {}) => {
  const errors = {};

  if (isBlank(email)) errors.email = 'Email là bắt buộc';
  else if (!EMAIL_REGEX.test(email.trim())) errors.email = 'Email không hợp lệ';

  return { isValid: Object.keys(errors).length === 0, errors };
};

// Hỗ trợ nhận mã OTP qua field "otp" hoặc "token" (để khớp với ForgotPasswordForm bên FE)
const validateResetPassword = ({ email, otp, token, password } = {}) => {
  const errors = {};
  const otpValue = otp !== undefined ? otp : token;

  if (isBlank(email)) errors.email = 'Email là bắt buộc';
  else if (!EMAIL_REGEX.test(email.trim())) errors.email = 'Email không hợp lệ';

  if (isBlank(otpValue)) errors.otp = 'Vui lòng nhập mã xác thực';
  else if (!OTP_REGEX.test(otpValue.trim())) errors.otp = 'Mã xác thực phải gồm 6 chữ số';

  const passwordError = validatePasswordValue(password);
  if (passwordError) errors.password = passwordError;

  return { isValid: Object.keys(errors).length === 0, errors };
};

const validateChangeMyPassword = ({ otp, currentPassword, newPassword } = {}) => {
  const errors = {};

  if (isBlank(otp)) errors.otp = 'Vui lòng nhập mã xác thực';
  else if (!OTP_REGEX.test(otp.trim())) errors.otp = 'Mã xác thực phải gồm 6 chữ số';

  if (typeof currentPassword !== 'string' || !currentPassword) {
    errors.currentPassword = 'Vui lòng nhập mật khẩu hiện tại';
  }

  const newPasswordError = validatePasswordValue(newPassword);
  if (newPasswordError) {
    errors.newPassword = newPasswordError;
  } else if (currentPassword && newPassword === currentPassword) {
    errors.newPassword = 'Mật khẩu mới phải khác mật khẩu hiện tại';
  }

  return { isValid: Object.keys(errors).length === 0, errors };
};

const validateListStaff = ({
  role,
  status,
  search,
  workDate,
  date,
  shift,
  time,
  serviceId,
  includeWorkload,
  page,
  limit,
} = {}) => {
  const errors = {};

  if (role !== undefined && !STAFF_ROLES.includes(role)) {
    errors.role = `Vai trò phải là một trong: ${STAFF_ROLES.join(', ')}`;
  }
  if (status !== undefined && !USER_STATUSES.includes(status)) {
    errors.status = `Trạng thái phải là một trong: ${USER_STATUSES.join(', ')}`;
  }
  if (search !== undefined && (typeof search !== 'string' || search.trim().length > MAX_SEARCH)) {
    errors.search = `Từ khoá tìm kiếm không được vượt quá ${MAX_SEARCH} ký tự`;
  }
  if (workDate !== undefined && (typeof workDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(workDate.trim()))) {
    errors.workDate = 'Ngày làm việc (workDate) phải đúng định dạng YYYY-MM-DD';
  }
  if (date !== undefined && (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date.trim()))) {
    errors.date = 'Ngày kiểm tra lịch (date) phải đúng định dạng YYYY-MM-DD';
  }
  if (shift !== undefined && (typeof shift !== 'string' || !SHIFT_VALUES.includes(shift.trim().toUpperCase()))) {
    errors.shift = `Ca làm việc (shift) phải là một trong: ${SHIFT_VALUES.join(', ')}`;
  }
  if (time !== undefined && (typeof time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time.trim()))) {
    errors.time = 'Giờ lọc ca (time) phải đúng định dạng HH:mm';
  }
  if (serviceId !== undefined && (typeof serviceId !== 'string' || !isValidObjectId(serviceId.trim()))) {
    errors.serviceId = 'Mã dịch vụ (serviceId) không hợp lệ';
  }
  if (
    includeWorkload !== undefined &&
    typeof includeWorkload !== 'boolean' &&
    includeWorkload !== 'true' &&
    includeWorkload !== 'false'
  ) {
    errors.includeWorkload = 'includeWorkload phải là true hoặc false';
  }
  if (page !== undefined && !/^\d+$/.test(page)) errors.page = 'page phải là số nguyên dương';
  else if (page !== undefined && Number(page) < 1) errors.page = 'page phải là số nguyên dương';

  if (limit !== undefined && (!/^\d+$/.test(limit) || Number(limit) < 1 || Number(limit) > MAX_PAGE_SIZE)) {
    errors.limit = `limit phải từ 1 đến ${MAX_PAGE_SIZE}`;
  }

  return { isValid: Object.keys(errors).length === 0, errors };
};

const validateStaffIdParam = (staffId) => {
  if (typeof staffId !== 'string' || !isValidObjectId(staffId.trim())) {
    return { isValid: false, errors: { staffId: 'Mã nhân sự (staffId) không hợp lệ' } };
  }
  return { isValid: true, errors: {} };
};

module.exports = {
  validateUpdateMyProfile,
  validateVerifyMyEmail,
  validateForgotPassword,
  validateResetPassword,
  validateChangeMyPassword,
  validateListStaff,
  validateStaffIdParam,
};
