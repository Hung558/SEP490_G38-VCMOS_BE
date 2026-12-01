const userService = require('../services/user.service');
const {
  validateUpdateMyProfile,
  validateVerifyMyEmail,
  validateForgotPassword,
  validateResetPassword,
  validateChangeMyPassword,
  validateListStaff,
  validateStaffIdParam,
} = require('../validators/user.validator');

// Lấy id từ token (req.user do protect gán), không nhận id từ client để chống xem profile người khác
const getMyProfile = async (req, res) => {
  try {
    const user = await userService.getMyProfile(req.user.id);
    res.status(200).json({ user });
  } catch (err) {
    res.status(err.statusCode || 500).json({ message: err.message });
  }
};

const updateMyProfile = async (req, res) => {
  try {
    // Express 5: request không gửi body JSON thì req.body là undefined → dùng {} để validator trả 400
    const body = req.body || {};
    const { fullName, phone, email } = body;

    const { isValid, errors } = validateUpdateMyProfile({ fullName, phone, email });
    if (!isValid) {
      return res.status(400).json({ message: 'Dữ liệu không hợp lệ', errors });
    }

    const user = await userService.updateMyProfile(req.user.id, fullName, phone, email);
    res.status(200).json({ user });
  } catch (err) {
    res.status(err.statusCode || 500).json({ message: err.message });
  }
};

const sendMyEmailOtp = async (req, res) => {
  try {
    const { devToken } = await userService.sendMyEmailOtp(req.user.id);
    const response = { message: 'Mã xác thực đã được gửi tới email của bạn' };
    if (devToken) response.devToken = devToken;

    res.status(200).json(response);
  } catch (err) {
    res.status(err.statusCode || 500).json({ message: err.message });
  }
};

const verifyMyEmail = async (req, res) => {
  try {
    const body = req.body || {};
    const { isValid, errors } = validateVerifyMyEmail(body);
    if (!isValid) {
      return res.status(400).json({ message: 'Dữ liệu không hợp lệ', errors });
    }

    const user = await userService.verifyMyEmail(req.user.id, body.otp);
    res.status(200).json({ message: 'Xác thực email thành công', user });
  } catch (err) {
    res.status(err.statusCode || 500).json({ message: err.message });
  }
};

const forgotPassword = async (req, res) => {
  try {
    const body = req.body || {};
    const { isValid, errors } = validateForgotPassword(body);
    if (!isValid) {
      return res.status(400).json({ message: 'Dữ liệu không hợp lệ', errors });
    }

    const { devToken } = await userService.forgotPassword(body.email);
    const response = { message: 'Mã OTP khôi phục mật khẩu đã được gửi tới email của bạn' };
    if (devToken) response.devToken = devToken;

    res.status(200).json(response);
  } catch (err) {
    res.status(err.statusCode || 500).json({ message: err.message });
  }
};

const resetPassword = async (req, res) => {
  try {
    const body = req.body || {};
    const { isValid, errors } = validateResetPassword(body);
    if (!isValid) {
      return res.status(400).json({ message: 'Dữ liệu không hợp lệ', errors });
    }

    const otpValue = body.otp !== undefined ? body.otp : body.token;
    await userService.resetPassword(body.email, otpValue, body.password);
    res.status(200).json({ message: 'Đặt lại mật khẩu thành công' });
  } catch (err) {
    res.status(err.statusCode || 500).json({ message: err.message });
  }
};

const sendChangePasswordOtp = async (req, res) => {
  try {
    const { devToken } = await userService.sendChangePasswordOtp(req.user.id);
    const response = { message: 'Mã OTP đổi mật khẩu đã được gửi tới email của bạn' };
    if (devToken) response.devToken = devToken;

    res.status(200).json(response);
  } catch (err) {
    res.status(err.statusCode || 500).json({ message: err.message });
  }
};

const changeMyPassword = async (req, res) => {
  try {
    const body = req.body || {};
    const { isValid, errors } = validateChangeMyPassword(body);
    if (!isValid) {
      return res.status(400).json({ message: 'Dữ liệu không hợp lệ', errors });
    }

    await userService.changeMyPassword(req.user.id, body.currentPassword, body.newPassword, body.otp);
    res.status(200).json({ message: 'Đổi mật khẩu thành công' });
  } catch (err) {
    res.status(err.statusCode || 500).json({ message: err.message });
  }
};

const listStaff = async (req, res) => {
  try {
    const query = req.query || {};
    const { isValid, errors } = validateListStaff(query);
    if (!isValid) {
      return res.status(400).json({ message: 'Dữ liệu không hợp lệ', errors });
    }

    let includeWorkload = false;
    if (query.includeWorkload !== undefined) {
      includeWorkload = query.includeWorkload === true || query.includeWorkload === 'true';
    } else if (
      req.user?.role === 'Receptionist' &&
      (query.role === 'Veterinarian' || query.role === 'Groomer' || Boolean(query.serviceId))
    ) {
      includeWorkload = true;
    }

    const result = await userService.listStaff({
      role: query.role,
      status: query.status,
      search: query.search,
      workDate: query.workDate ? query.workDate.trim() : undefined,
      date: query.date ? query.date.trim() : undefined,
      shift: query.shift ? query.shift.trim().toUpperCase() : undefined,
      time: query.time ? query.time.trim() : undefined,
      serviceId: query.serviceId ? query.serviceId.trim() : undefined,
      includeWorkload,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined,
    });

    res.status(200).json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ message: err.message });
  }
};

const getStaffQueueDetail = async (req, res) => {
  try {
    const { isValid, errors } = validateStaffIdParam(req.params.staffId);
    if (!isValid) {
      return res.status(400).json({ message: 'Dữ liệu không hợp lệ', errors });
    }

    const data = await userService.getStaffQueueDetail(req.params.staffId.trim());
    return res.status(200).json({
      message: 'Lấy chi tiết hàng đợi của nhân sự thành công',
      data,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ message: err.message });
  }
};

module.exports = {
  getMyProfile,
  updateMyProfile,
  sendMyEmailOtp,
  verifyMyEmail,
  forgotPassword,
  resetPassword,
  sendChangePasswordOtp,
  changeMyPassword,
  listStaff,
  getStaffQueueDetail,
};
