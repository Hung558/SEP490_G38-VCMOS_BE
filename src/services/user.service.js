const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const nodemailer = require('nodemailer');
const User = require('../models/User');

const OTP_TTL_MS = 5 * 60 * 1000; // Mã OTP có hiệu lực trong 5 phút

// Tạo lỗi có kèm mã HTTP để controller biết trả status nào
const httpError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// Chỉ lấy các field được phép hiển thị (passwordHash và OTP đã có select: false trong model)
const PROFILE_FIELDS = 'code fullName phone email isEmailVerified role status createdAt';

const STAFF_ROLES = ['Veterinarian', 'Groomer'];
// Không trả email/passwordHash/OTP; chỉ thông tin cần để hiển thị/chọn nhân viên
const STAFF_FIELDS = 'code fullName role status';

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Gửi email OTP thật nếu đã cấu hình EMAIL_USER và EMAIL_PASS,
// ngược lại (môi trường dev/test chưa cấu hình Gmail) thì in ra console và báo chưa gửi mail thật.
const sendOtpEmail = async (toEmail, otp, purposeTitle = 'xác thực địa chỉ email') => {
  const emailUser = process.env.EMAIL_USER;
  const emailPass = process.env.EMAIL_PASS;

  if (!emailUser || !emailPass || process.env.NODE_ENV === 'test') {
    if (process.env.NODE_ENV !== 'test') {
      console.log(`[DEV EMAIL OTP - ${purposeTitle}] Gửi tới ${toEmail} - Mã OTP: ${otp}`);
    }
    return false;
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: emailUser, pass: emailPass },
  });

  await transporter.sendMail({
    from: `"VCMOS Veterinary Clinic" <${emailUser}>`,
    to: toEmail,
    subject: `[VCMOS] Mã OTP ${purposeTitle}`,
    text: `Mã OTP ${purposeTitle} tại VCMOS của bạn là: ${otp}. Mã có hiệu lực trong 5 phút.`,
    html: `
      <div style="font-family: Arial, sans-serif; background-color: #f4f7f6; padding: 32px 16px;">
        <div style="max-width: 520px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0;">
          <div style="background-color: #0d9488; padding: 24px; text-align: center; color: #ffffff;">
            <div style="font-size: 28px; margin-bottom: 4px;">🐾</div>
            <h2 style="margin: 0; font-size: 20px; letter-spacing: 0.5px;">PHÒNG KHÁM THÚ Y VCMOS</h2>
            <p style="margin: 4px 0 0; font-size: 13px; opacity: 0.9;">Hệ thống Quản lý & Chăm sóc Thú cưng</p>
          </div>
          <div style="padding: 28px 24px; color: #1e293b; line-height: 1.6;">
            <p style="margin-top: 0;">Xin chào,</p>
            <p>Bạn vừa yêu cầu <strong>${purposeTitle}</strong> cho tài khoản tại <strong>Phòng khám Thú y VCMOS</strong>. Vui lòng sử dụng mã OTP dưới đây để hoàn tất:</p>
            <div style="margin: 24px 0; padding: 18px; background-color: #f0fdfa; border: 2px dashed #0d9488; border-radius: 10px; text-align: center;">
              <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #0f766e;">${otp}</span>
            </div>
            <p style="font-size: 13.5px; color: #64748b; margin-bottom: 0;">
              ⏳ Mã xác thực có hiệu lực trong vòng <strong>5 phút</strong>. Tuyệt đối không chia sẻ mã này cho bất kỳ ai.
            </p>
          </div>
          <div style="background-color: #f8fafc; padding: 14px 24px; text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px solid #e2e8f0;">
            Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email này.<br/>
            © VCMOS Veterinary Clinic Management System
          </div>
        </div>
      </div>
    `,
  });

  return true;
};

// Hàm dùng chung để sinh OTP 6 số, lưu bản băm vào DB và gửi mail
const createAndSendOtp = async (userId, toEmail, purposeTitle) => {
  const otp = String(crypto.randomInt(100000, 1000000)); // 6 chữ số từ 100000 đến 999999
  const emailOtpHash = await bcrypt.hash(otp, 10);
  const emailOtpExpiresAt = new Date(Date.now() + OTP_TTL_MS);

  await User.findByIdAndUpdate(userId, {
    $set: { emailOtpHash, emailOtpExpiresAt },
  });

  const sentViaEmail = await sendOtpEmail(toEmail, otp, purposeTitle);
  return { sentViaEmail, devToken: sentViaEmail ? undefined : otp };
};

// Kiểm tra mã OTP có khớp và còn hạn không
const assertValidOtp = async (user, otp) => {
  if (!user.emailOtpHash || !user.emailOtpExpiresAt || user.emailOtpExpiresAt < new Date()) {
    throw httpError(400, 'Mã xác thực không hợp lệ hoặc đã hết hạn');
  }
  const isOtpCorrect = await bcrypt.compare(otp.trim(), user.emailOtpHash);
  if (!isOtpCorrect) {
    throw httpError(400, 'Mã xác thực không hợp lệ hoặc đã hết hạn');
  }
};

const getMyProfile = async (userId) => {
  const user = await User.findById(userId).select(PROFILE_FIELDS).lean();

  // Token vẫn hợp lệ nhưng tài khoản đã bị xoá khỏi DB
  if (!user) {
    throw httpError(404, 'Không tìm thấy người dùng');
  }

  return user;
};

// Cập nhật thông tin cá nhân:
// - Email gửi rỗng hoặc null thì xoá email khỏi document (để không đụng partial unique index).
// - Nếu người dùng đổi sang email khác hoặc xoá email thì đặt lại isEmailVerified = false.
const updateMyProfile = async (userId, fullName, phone, email) => {
  const currentUser = await User.findById(userId).select('email').lean();
  if (!currentUser) {
    throw httpError(404, 'Không tìm thấy người dùng');
  }

  const fieldsToSet = {
    fullName: fullName.trim(),
    phone: phone.trim(),
  };

  const trimmedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const updateQuery = { $set: fieldsToSet };

  if (trimmedEmail) {
    fieldsToSet.email = trimmedEmail;
    // Đổi sang địa chỉ email mới → bắt xác thực lại
    if (trimmedEmail !== currentUser.email) {
      fieldsToSet.isEmailVerified = false;
      updateQuery.$unset = { emailOtpHash: 1, emailOtpExpiresAt: 1 };
    }
  } else if (email !== undefined) {
    fieldsToSet.isEmailVerified = false;
    updateQuery.$unset = { email: 1, emailOtpHash: 1, emailOtpExpiresAt: 1 };
  }

  try {
    const user = await User.findByIdAndUpdate(userId, updateQuery, { returnDocument: 'after' })
      .select(PROFILE_FIELDS)
      .lean();

    return user;
  } catch (error) {
    // Trùng phone hoặc email với tài khoản khác (unique index chặn)
    if (error.code === 11000) {
      const duplicateField = Object.keys(error.keyPattern || {})[0];
      const label = duplicateField === 'email' ? 'Email' : 'Số điện thoại';
      throw httpError(409, `${label} đã được sử dụng`);
    }
    throw error;
  }
};

// Bước 1 xác thực email: gửi OTP 6 số tới email đang lưu trong profile
const sendMyEmailOtp = async (userId) => {
  const user = await User.findById(userId).select('email isEmailVerified').lean();
  if (!user) {
    throw httpError(404, 'Không tìm thấy người dùng');
  }
  if (!user.email) {
    throw httpError(400, 'Tài khoản chưa cập nhật địa chỉ email');
  }
  if (user.isEmailVerified) {
    throw httpError(400, 'Email này đã được xác thực');
  }

  return createAndSendOtp(userId, user.email, 'xác thực địa chỉ email');
};

// Bước 2 xác thực email: kiểm tra mã OTP 6 số, đúng và còn hạn thì bật isEmailVerified = true
const verifyMyEmail = async (userId, otp) => {
  const user = await User.findById(userId)
    .select('+emailOtpHash +emailOtpExpiresAt email isEmailVerified')
    .lean();

  if (!user) {
    throw httpError(404, 'Không tìm thấy người dùng');
  }
  if (!user.email) {
    throw httpError(400, 'Tài khoản chưa cập nhật địa chỉ email');
  }
  if (user.isEmailVerified) {
    throw httpError(400, 'Email này đã được xác thực');
  }

  await assertValidOtp(user, otp);

  const updatedUser = await User.findByIdAndUpdate(
    userId,
    {
      $set: { isEmailVerified: true },
      $unset: { emailOtpHash: 1, emailOtpExpiresAt: 1 },
    },
    { returnDocument: 'after' }
  )
    .select(PROFILE_FIELDS)
    .lean();

  return updatedUser;
};

// Quên mật khẩu - Bước 1: gửi OTP tới email ĐÃ XÁC THỰC
const forgotPassword = async (email) => {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('email isEmailVerified status').lean();

  if (!user) {
    throw httpError(404, 'Không tìm thấy tài khoản với email này');
  }
  if (!user.isEmailVerified) {
    throw httpError(400, 'Email này chưa được xác thực nên không thể dùng để khôi phục mật khẩu');
  }
  if (user.status === 'Locked') {
    throw httpError(403, 'Tài khoản đã bị khoá, vui lòng liên hệ quản trị viên');
  }

  return createAndSendOtp(user._id, user.email, 'khôi phục mật khẩu');
};

// Quên mật khẩu - Bước 2: kiểm tra OTP và đặt mật khẩu mới
const resetPassword = async (email, otp, newPassword) => {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail })
    .select('+emailOtpHash +emailOtpExpiresAt isEmailVerified')
    .lean();

  if (!user) {
    throw httpError(404, 'Không tìm thấy tài khoản với email này');
  }
  if (!user.isEmailVerified) {
    throw httpError(400, 'Email này chưa được xác thực');
  }

  await assertValidOtp(user, otp);

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await User.findByIdAndUpdate(user._id, {
    $set: { passwordHash },
    $unset: { emailOtpHash: 1, emailOtpExpiresAt: 1 },
  });
};

// Đổi mật khẩu khi đang đăng nhập - Bước 1: gửi OTP về email ĐÃ XÁC THỰC của mình
const sendChangePasswordOtp = async (userId) => {
  const user = await User.findById(userId).select('email isEmailVerified').lean();
  if (!user) {
    throw httpError(404, 'Không tìm thấy người dùng');
  }
  if (!user.email || !user.isEmailVerified) {
    throw httpError(400, 'Bạn cần xác thực địa chỉ email trước khi đổi mật khẩu');
  }

  return createAndSendOtp(userId, user.email, 'đổi mật khẩu');
};

// Đổi mật khẩu khi đang đăng nhập - Bước 2: kiểm tra mật khẩu cũ + OTP rồi lưu mật khẩu mới
const changeMyPassword = async (userId, currentPassword, newPassword, otp) => {
  const user = await User.findById(userId)
    .select('+passwordHash +emailOtpHash +emailOtpExpiresAt email isEmailVerified')
    .lean();

  if (!user) {
    throw httpError(404, 'Không tìm thấy người dùng');
  }
  if (!user.email || !user.isEmailVerified) {
    throw httpError(400, 'Bạn cần xác thực địa chỉ email trước khi đổi mật khẩu');
  }
  if (!user.passwordHash || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw httpError(400, 'Mật khẩu hiện tại không chính xác');
  }

  await assertValidOtp(user, otp);

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await User.findByIdAndUpdate(userId, {
    $set: { passwordHash },
    $unset: { emailOtpHash: 1, emailOtpExpiresAt: 1 },
  });
};

const DEFAULT_WORKLOAD_DURATION_MINUTES = 30;

// Tổng hợp độ đông hàng đợi thời gian thực cho 1 bác sĩ từ danh sách ca InProgress/Waiting
const buildWorkloadSummary = (activeServices = []) => {
  let inProgressCount = 0;
  let waitingCount = 0;
  let estimatedWaitMinutes = 0;

  for (const svc of activeServices) {
    if (svc.status === 'InProgress') inProgressCount += 1;
    else if (svc.status === 'Waiting') waitingCount += 1;

    const rawDuration = svc.serviceId?.defaultDuration;
    const duration =
      typeof rawDuration === 'number' && Number.isFinite(rawDuration) && rawDuration > 0
        ? rawDuration
        : DEFAULT_WORKLOAD_DURATION_MINUTES;
    estimatedWaitMinutes += duration;
  }

  const totalActiveCount = inProgressCount + waitingCount;
  let workloadStatus = 'Free';
  if (totalActiveCount >= 3) workloadStatus = 'Busy';
  else if (totalActiveCount >= 1) workloadStatus = 'InExam';

  return {
    inProgressCount,
    waitingCount,
    totalActiveCount,
    estimatedWaitMinutes,
    workloadStatus,
  };
};

// Danh sách nhân viên (Veterinarian, Groomer) khả dụng:
// - Lọc theo vai trò của serviceId (nếu truyền) hoặc role
// - Loại trừ nhân sự đã báo bận trong StaffSchedule theo (date/workDate, shift/time)
// - Nếu includeWorkload = true: tính tải thực tế cho từng Veterinarian / Groomer và sắp xếp người rảnh nhất lên đầu
// - Tìm theo tên/mã/SĐT và phân trang
const listStaff = async ({
  role,
  status = 'Active',
  search,
  workDate,
  date,
  shift,
  time,
  serviceId,
  includeWorkload = false,
  page = 1,
  limit = 10,
}) => {
  let effectiveRole = role || { $in: STAFF_ROLES };

  if (serviceId) {
    const Service = require('../models/Service');
    const { resolveServiceRequiredRole } = require('./service.service');
    const service = await Service.findById(serviceId).select('category requiredRole').lean();
    if (!service) {
      const error = new Error('Không tìm thấy dịch vụ');
      error.statusCode = 404;
      throw error;
    }
    const requiredRole = resolveServiceRequiredRole(service);
    if (role && role !== requiredRole) {
      return {
        items: [],
        pagination: { page, limit, total: 0, totalPages: 0 },
      };
    }
    effectiveRole = requiredRole;
  }

  const filter = {
    role: effectiveRole,
    status,
  };

  const targetDate = date || workDate;
  if (targetDate || shift) {
    const {
      todayVN,
      currentTimeVN,
      getShiftFromTime,
      findBusyStaffIds,
    } = require('./staffSchedule.service');

    const effectiveDate = targetDate || todayVN();
    const effectiveShift =
      shift ||
      (time
        ? getShiftFromTime(time)
        : effectiveDate === todayVN()
          ? getShiftFromTime(currentTimeVN())
          : undefined);

    const busyIds = await findBusyStaffIds({ date: effectiveDate, shift: effectiveShift });
    if (busyIds.length > 0) {
      filter._id = { $nin: busyIds };
    }
  }

  const keyword = typeof search === 'string' ? search.trim() : '';
  if (keyword) {
    const regex = new RegExp(escapeRegex(keyword), 'i');
    filter.$or = [{ fullName: regex }, { code: regex }, { phone: regex }];
  }

  const skip = (page - 1) * limit;

  if (!includeWorkload) {
    const [items, total] = await Promise.all([
      User.find(filter).select(STAFF_FIELDS).sort({ fullName: 1, _id: 1 }).skip(skip).limit(limit).lean(),
      User.countDocuments(filter),
    ]);

    return {
      items,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  // Khi cần tính độ đông hàng đợi: tải toàn bộ nhân sự khớp bộ lọc, tính workload rồi mới sort & phân trang
  const allMatched = await User.find(filter).select(STAFF_FIELDS).sort({ fullName: 1, _id: 1 }).lean();
  const total = allMatched.length;

  const clinicalStaffIds = allMatched
    .filter((u) => STAFF_ROLES.includes(u.role))
    .map((u) => u._id);
  const servicesByStaffId = new Map();

  if (clinicalStaffIds.length > 0) {
    const AppointmentService = require('../models/AppointmentService');
    const activeServices = await AppointmentService.find({
      assignedStaffId: { $in: clinicalStaffIds },
      status: { $in: ['InProgress', 'Waiting'] },
    })
      .select('assignedStaffId status serviceId')
      .populate('serviceId', 'defaultDuration')
      .lean();

    for (const svc of activeServices) {
      const key = String(svc.assignedStaffId);
      if (!servicesByStaffId.has(key)) servicesByStaffId.set(key, []);
      servicesByStaffId.get(key).push(svc);
    }
  }

  const enriched = allMatched.map((staff) => {
    if (!STAFF_ROLES.includes(staff.role)) return staff;
    const workload = buildWorkloadSummary(servicesByStaffId.get(String(staff._id)) || []);
    return { ...staff, workload };
  });

  // Sắp xếp nhân sự ít thời gian chờ và ít ca nhất lên đầu để lễ tân dễ điều phối
  enriched.sort((a, b) => {
    const waitA = a.workload ? a.workload.estimatedWaitMinutes : Number.MAX_SAFE_INTEGER;
    const waitB = b.workload ? b.workload.estimatedWaitMinutes : Number.MAX_SAFE_INTEGER;
    if (waitA !== waitB) return waitA - waitB;

    const countA = a.workload ? a.workload.totalActiveCount : Number.MAX_SAFE_INTEGER;
    const countB = b.workload ? b.workload.totalActiveCount : Number.MAX_SAFE_INTEGER;
    if (countA !== countB) return countA - countB;

    const nameCmp = String(a.fullName || '').localeCompare(String(b.fullName || ''), 'vi');
    if (nameCmp !== 0) return nameCmp;

    return String(a._id).localeCompare(String(b._id));
  });

  const pagedItems = enriched.slice(skip, skip + limit);

  return {
    items: pagedItems,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

// Lớp 2: Lễ tân / Admin xem chi tiết hàng đợi hiện tại (InProgress & Waiting) của 1 Bác sĩ hoặc Nhân viên Spa
const getStaffQueueDetail = async (staffId) => {
  const staff = await User.findById(staffId).select(STAFF_FIELDS).lean();
  if (!staff) {
    throw httpError(404, 'Không tìm thấy nhân sự');
  }
  if (!STAFF_ROLES.includes(staff.role)) {
    throw httpError(
      400,
      'Chỉ hỗ trợ xem chi tiết hàng đợi cho Bác sĩ thú y (Veterinarian) hoặc Nhân viên Spa (Groomer)'
    );
  }

  const AppointmentService = require('../models/AppointmentService');
  const activeServices = await AppointmentService.find({
    assignedStaffId: staff._id,
    status: { $in: ['InProgress', 'Waiting'] },
  })
    .select('orderId serviceId status isEmergency queueNo enqueueAt createdAt')
    .populate('serviceId', 'code name defaultDuration')
    .populate({
      path: 'orderId',
      select: 'code petId',
      populate: { path: 'petId', select: 'code name species breed' },
    })
    .lean();

  const workload = buildWorkloadSummary(activeServices);
  const nowMs = Date.now();

  // Sắp xếp: InProgress trước Waiting -> cấp cứu (isEmergency) trước -> vào hàng đợi sớm nhất trước (enqueueAt ASC)
  const sorted = [...activeServices].sort((a, b) => {
    const statusRankA = a.status === 'InProgress' ? 0 : 1;
    const statusRankB = b.status === 'InProgress' ? 0 : 1;
    if (statusRankA !== statusRankB) return statusRankA - statusRankB;

    const emA = a.isEmergency ? 1 : 0;
    const emB = b.isEmergency ? 1 : 0;
    if (emA !== emB) return emB - emA;

    const timeA = a.enqueueAt ? new Date(a.enqueueAt).getTime() : new Date(a.createdAt || 0).getTime();
    const timeB = b.enqueueAt ? new Date(b.enqueueAt).getTime() : new Date(b.createdAt || 0).getTime();
    return timeA - timeB;
  });

  const items = sorted.map((svc) => {
    const order = svc.orderId && typeof svc.orderId === 'object' ? svc.orderId : null;
    const pet = order && order.petId && typeof order.petId === 'object' ? order.petId : null;
    const serviceDoc = svc.serviceId && typeof svc.serviceId === 'object' ? svc.serviceId : null;
    const refTime = svc.enqueueAt || svc.createdAt;
    const waitingMinutes = refTime
      ? Math.max(0, Math.floor((nowMs - new Date(refTime).getTime()) / 60000))
      : 0;

    return {
      appointmentServiceId: svc._id,
      orderId: order ? order._id : svc.orderId || null,
      orderCode: order ? order.code : null,
      pet: pet
        ? {
            code: pet.code,
            name: pet.name,
            species: pet.species,
            breed: pet.breed,
          }
        : null,
      service: serviceDoc
        ? {
            code: serviceDoc.code,
            name: serviceDoc.name,
            defaultDuration:
              typeof serviceDoc.defaultDuration === 'number' && serviceDoc.defaultDuration > 0
                ? serviceDoc.defaultDuration
                : DEFAULT_WORKLOAD_DURATION_MINUTES,
          }
        : null,
      status: svc.status,
      isEmergency: Boolean(svc.isEmergency),
      queueNo: svc.queueNo ?? null,
      enqueueAt: svc.enqueueAt || null,
      waitingMinutes,
    };
  });

  return {
    staff,
    workload,
    items,
  };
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
  buildWorkloadSummary,
};
