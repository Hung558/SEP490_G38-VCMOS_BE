const {
  scheduleFlagOverdueJob,
  runFlagOverdueWithRetry,
} = require('./flagOverdueAppointments.job');

/**
 * Khởi chạy toàn bộ tiến trình ngầm (Background Jobs) khi server chạy trực tiếp.
 * - JOB-01: Chạy định kỳ mỗi 5 phút (Asia/Ho_Chi_Minh) để đánh dấu Overdue các đơn Booked chưa check-in
 *   khi đã quá giờ hẹn 30 phút (hoặc thuộc các ngày trước đó).
 * - Khi server vừa khởi động: quét bù ngay tại thời điểm hiện tại (now) để xử lý các đơn quá hạn 30 phút
 *   trong lúc server tạm tắt mà vẫn bảo toàn các đơn chưa tới hạn.
 */
const startBackgroundJobs = () => {
  const overdueTask = scheduleFlagOverdueJob();

  // Quét bù bất đồng bộ ngay sau khi DB kết nối theo đúng quy tắc 30 phút mới
  runFlagOverdueWithRetry({
    now: new Date(),
    includePastDates: true,
    maxRetries: 2,
    retryDelayMs: 5000,
  }).catch(() => {
    // Lỗi đã được ghi log trong job, không làm gián đoạn quá trình khởi động server
  });

  return { overdueTask };
};

module.exports = {
  startBackgroundJobs,
};
