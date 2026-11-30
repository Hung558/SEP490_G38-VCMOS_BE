const cron = require('node-cron');
const AppointmentOrder = require('../models/AppointmentOrder');
const AppointmentService = require('../models/AppointmentService');

const DEFAULT_OVERDUE_CRON = '*/5 * * * *'; // Chạy mỗi 5 phút theo giờ Việt Nam (Asia/Ho_Chi_Minh)
const DEFAULT_OVERDUE_GRACE_MINUTES = 30; // Quá 30 phút kể từ giờ hẹn mà chưa check-in -> Overdue
const CLINIC_TIMEZONE = 'Asia/Ho_Chi_Minh';
const DEFAULT_MAX_RETRIES = 3; // SRS 6.1: thử lại tối đa 3 lần khi DB tạm gián đoạn
const DEFAULT_RETRY_DELAY_MS = 30000; // 30 giây giữa mỗi lần thử lại
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Trả về chuỗi ngày YYYY-MM-DD theo múi giờ phòng khám (Asia/Ho_Chi_Minh).
 */
const getDateStringVN = (dateObj = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: CLINIC_TIMEZONE }).format(dateObj);

/**
 * Trả về chuỗi ngày hôm qua YYYY-MM-DD theo giờ Việt Nam.
 */
const getYesterdayStringVN = (now = new Date()) =>
  getDateStringVN(new Date(now.getTime() - 24 * 60 * 60 * 1000));

const isValidDateString = (value) => {
  if (typeof value !== 'string' || !DATE_REGEX.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

/**
 * Đọc số phút ân hạn quá hạn (mặc định 30 phút, cho phép override qua OVERDUE_GRACE_MINUTES).
 */
const resolveGraceMinutes = (graceMinutes) => {
  if (graceMinutes !== undefined && graceMinutes !== null) {
    const parsed = Number(graceMinutes);
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  const envVal = Number(process.env.OVERDUE_GRACE_MINUTES);
  if (Number.isFinite(envVal) && envVal >= 0) return envVal;
  return DEFAULT_OVERDUE_GRACE_MINUTES;
};

/**
 * Chuyển cặp (YYYY-MM-DD, HH:mm) sang mốc thời gian Date theo múi giờ Asia/Ho_Chi_Minh (+07:00).
 */
const buildScheduledDateTimeVN = (dateStr, timeStr) => {
  if (!isValidDateString(dateStr) || typeof timeStr !== 'string' || !TIME_REGEX.test(timeStr.trim())) {
    return null;
  }
  return new Date(`${dateStr}T${timeStr.trim()}:00+07:00`);
};

/**
 * Kiểm tra một đơn Booked (checkedInAt: null) đã quá hạn check-in tại mốc `now` hay chưa:
 * - Đơn của các ngày trước hôm nay (date < todayVN): chắc chắn quá hạn.
 * - Đơn của ngày hôm nay (date === todayVN): quá hạn khi now >= scheduledDateTimeVN + graceMinutes.
 * - Đơn ngày tương lai (date > todayVN): không quá hạn.
 */
const isOrderOverdueAt = (order, { now, todayStr, graceMinutes, fallbackStartTime = null }) => {
  if (!order || !order.date) return false;
  if (order.date < todayStr) return true;
  if (order.date > todayStr) return false;

  const startTime =
    typeof order.slotStart === 'string' && TIME_REGEX.test(order.slotStart.trim())
      ? order.slotStart.trim()
      : fallbackStartTime;

  const scheduledDateTime = buildScheduledDateTimeVN(order.date, startTime);
  if (!scheduledDateTime) return false;

  const deadlineMs = scheduledDateTime.getTime() + graceMinutes * 60 * 1000;
  return now.getTime() >= deadlineMs;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * JOB-01 — Đánh dấu lịch hẹn quá hạn Overdue sau 30 phút kể từ giờ hẹn (UC-23, BR-08):
 * - Quét các AppointmentOrder ở trạng thái Booked, chưa Check-in (checkedInAt: null) có date <= targetDate.
 * - Đơn các ngày trước (< todayVN(now)) luôn quá hạn; đơn ngày hôm nay quá hạn khi quá giờ hẹn >= graceMinutes (mặc định 30 phút).
 * - Cập nhật nguyên tử (atomic) bằng findOneAndUpdate để bỏ qua an toàn nếu Lễ tân vừa Check-in đúng lúc job chạy.
 * - Chỉ chuyển dịch vụ đầu tiên còn Booked (sequenceNo nhỏ nhất) sang Overdue; KHÔNG huỷ đơn.
 * - Đơn đã CheckedIn không bao giờ bị đánh dấu Overdue.
 */
const flagOverdueAppointments = async ({
  now = new Date(),
  targetDate,
  includePastDates = true,
  graceMinutes,
} = {}) => {
  const effectiveNow = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(effectiveNow.getTime())) {
    const err = new Error('Thời điểm kiểm tra (now) không hợp lệ');
    err.statusCode = 400;
    throw err;
  }

  const todayStr = getDateStringVN(effectiveNow);
  const effectiveTargetDate = targetDate !== undefined ? targetDate : todayStr;
  if (!isValidDateString(effectiveTargetDate)) {
    const err = new Error('Ngày mục tiêu (date) phải có định dạng YYYY-MM-DD hợp lệ');
    err.statusCode = 400;
    throw err;
  }

  const effectiveGraceMinutes = resolveGraceMinutes(graceMinutes);

  const candidateFilter = {
    date: includePastDates ? { $lte: effectiveTargetDate } : effectiveTargetDate,
    derivedStatus: 'Booked',
    checkedInAt: null,
  };

  const candidates = await AppointmentOrder.find(candidateFilter)
    .select('_id code date slotStart')
    .sort({ date: 1, createdAt: 1 })
    .lean();

  // Với các đơn của ngày hôm nay nhưng slotStart bị null -> tải hàng loạt scheduledStart của dịch vụ đầu tiên (tránh N+1)
  const missingSlotOrderIds = candidates
    .filter((order) => order.date === todayStr && !order.slotStart)
    .map((order) => order._id);

  const fallbackStartMap = new Map();
  if (missingSlotOrderIds.length > 0) {
    const firstServices = await AppointmentService.find({
      orderId: { $in: missingSlotOrderIds },
      scheduledStart: { $ne: null },
    })
      .select('orderId sequenceNo scheduledStart')
      .sort({ sequenceNo: 1 })
      .lean();

    for (const svc of firstServices) {
      const key = String(svc.orderId);
      if (!fallbackStartMap.has(key) && typeof svc.scheduledStart === 'string' && TIME_REGEX.test(svc.scheduledStart.trim())) {
        fallbackStartMap.set(key, svc.scheduledStart.trim());
      }
    }
  }

  let flaggedCount = 0;
  let skippedCount = 0;
  let notDueYetCount = 0;
  const flaggedOrders = [];

  for (const order of candidates) {
    const overdue = isOrderOverdueAt(order, {
      now: effectiveNow,
      todayStr,
      graceMinutes: effectiveGraceMinutes,
      fallbackStartTime: fallbackStartMap.get(String(order._id)) || null,
    });

    if (!overdue) {
      notDueYetCount += 1;
      continue;
    }

    // Kiểm tra lại điều kiện Booked + chưa Check-in ngay lúc ghi để chống race condition với Lễ tân
    const updatedOrder = await AppointmentOrder.findOneAndUpdate(
      { _id: order._id, derivedStatus: 'Booked', checkedInAt: null },
      { $set: { derivedStatus: 'Overdue' } },
      { returnDocument: 'after' }
    ).lean();

    if (!updatedOrder) {
      skippedCount += 1;
      continue;
    }

    // BR-08: Chỉ đánh dấu Overdue cho dịch vụ đầu tiên (sequenceNo nhỏ nhất) còn ở trạng thái Booked
    const updatedFirstService = await AppointmentService.findOneAndUpdate(
      { orderId: order._id, status: 'Booked' },
      { $set: { status: 'Overdue' } },
      { sort: { sequenceNo: 1 }, returnDocument: 'after' }
    ).lean();

    flaggedCount += 1;
    flaggedOrders.push({
      orderId: updatedOrder._id,
      code: updatedOrder.code,
      date: updatedOrder.date,
      slotStart: updatedOrder.slotStart || fallbackStartMap.get(String(order._id)) || null,
      firstServiceId: updatedFirstService ? updatedFirstService._id : null,
    });
  }

  if (process.env.NODE_ENV !== 'test') {
    console.info(
      `[JOB-01 Overdue] targetDate=${effectiveTargetDate} graceMinutes=${effectiveGraceMinutes} scanned=${candidates.length} flagged=${flaggedCount} notDueYet=${notDueYetCount} skipped=${skippedCount}`
    );
  }

  return {
    targetDate: effectiveTargetDate,
    includePastDates,
    graceMinutes: effectiveGraceMinutes,
    scannedCount: candidates.length,
    flaggedCount,
    notDueYetCount,
    skippedCount,
    flaggedOrders,
  };
};

/**
 * Chạy JOB-01 kèm cơ chế thử lại tối đa 3 lần (mặc định cách nhau 30 giây) khi DB gián đoạn (SRS 6.1).
 */
const runFlagOverdueWithRetry = async ({
  now = new Date(),
  targetDate,
  includePastDates = true,
  graceMinutes,
  maxRetries = DEFAULT_MAX_RETRIES,
  retryDelayMs = DEFAULT_RETRY_DELAY_MS,
  runner = flagOverdueAppointments,
} = {}) => {
  let lastError = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await runner({ now, targetDate, includePastDates, graceMinutes });
    } catch (err) {
      lastError = err;
      if (process.env.NODE_ENV !== 'test') {
        console.error(
          `[JOB-01 Overdue] Lần thử ${attempt}/${maxRetries} thất bại: ${err.message}`
        );
      }
      if (attempt < maxRetries && retryDelayMs > 0) {
        await sleep(retryDelayMs);
      }
    }
  }

  if (process.env.NODE_ENV !== 'test') {
    console.error(
      `[JOB-01 Overdue][CRITICAL] Thất bại sau ${maxRetries} lần thử: ${lastError?.message}`
    );
  }
  throw lastError;
};

/**
 * Đăng ký lịch chạy tự động JOB-01 định kỳ mỗi 5 phút theo giờ Việt Nam (Asia/Ho_Chi_Minh).
 */
const scheduleFlagOverdueJob = () => {
  const configuredCron = (process.env.OVERDUE_JOB_CRON || DEFAULT_OVERDUE_CRON).trim();
  const cronExpression = cron.validate(configuredCron) ? configuredCron : DEFAULT_OVERDUE_CRON;

  const task = cron.schedule(
    cronExpression,
    async () => {
      try {
        await runFlagOverdueWithRetry({
          now: new Date(),
          includePastDates: true,
        });
      } catch {
        // Lỗi đã được ghi log CRITICAL trong runFlagOverdueWithRetry, không làm sập Express server
      }
    },
    { timezone: CLINIC_TIMEZONE }
  );

  if (process.env.NODE_ENV !== 'test') {
    console.info(
      `[JOB-01 Overdue] Đã đăng ký lịch chạy tự động (${cronExpression} - ${CLINIC_TIMEZONE}, grace=${resolveGraceMinutes()} phút)`
    );
  }

  return task;
};

module.exports = {
  DEFAULT_OVERDUE_CRON,
  DEFAULT_OVERDUE_GRACE_MINUTES,
  CLINIC_TIMEZONE,
  DEFAULT_MAX_RETRIES,
  DEFAULT_RETRY_DELAY_MS,
  getDateStringVN,
  getYesterdayStringVN,
  isValidDateString,
  resolveGraceMinutes,
  buildScheduledDateTimeVN,
  isOrderOverdueAt,
  flagOverdueAppointments,
  runFlagOverdueWithRetry,
  scheduleFlagOverdueJob,
};
