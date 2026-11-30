const express = require('express');
const subtaskRequestController = require('../controllers/subtaskRequest.controller');
const { protect, authorize } = require('../middlewares/auth.middleware');
const { uploadSubtaskResultPhoto } = require('../middlewares/upload.middleware');

const router = express.Router();

router.use(protect);

// 1. Bác sĩ chính chỉ định cận lâm sàng / dịch vụ phụ vào hàng đợi chung của phòng chuyên dụng (UC-33)
router.post(
  '/',
  authorize('Veterinarian'),
  subtaskRequestController.createSubtask
);

// 2a. Hàng đợi chung của phòng chuyên dụng (Pending, assignedStaffId: null) cho nhân sự đúng vai trò
router.get(
  '/room-queue',
  authorize('Veterinarian', 'Groomer'),
  subtaskRequestController.getRoomQueue
);

// 2b. Danh sách Sub-task nhân sự đã nhận (hỗ trợ thêm ?scope=room|myAssigned|all, ?roomId, ?search)
router.get(
  '/my-queue',
  authorize('Veterinarian', 'Groomer'),
  subtaskRequestController.getMyQueue
);

// 3. Xem danh sách Sub-task của 1 ca khám (theo dõi kết quả hoặc chủ nuôi hợp lệ theo BR-23)
router.get(
  '/service/:appointmentServiceId',
  authorize('Veterinarian', 'Groomer', 'Receptionist', 'Admin', 'PetOwner'),
  subtaskRequestController.getByAppointmentServiceId
);

// 4. Xem chi tiết 1 Sub-task
router.get(
  '/:id',
  authorize('Veterinarian', 'Groomer', 'Receptionist', 'Admin', 'PetOwner'),
  subtaskRequestController.getById
);

// 5a. Nhân sự nhận việc nguyên tử từ hàng đợi phòng (Pending -> InProgress, gán assignedStaffId + claimedAt)
router.post(
  '/:id/claim',
  authorize('Veterinarian', 'Groomer'),
  subtaskRequestController.claimSubtask
);

// 5b. Nhân sự bắt đầu thực hiện Sub-task (tương thích ngược; tự động claim nếu đang Pending chưa gán)
router.patch(
  '/:id/start',
  authorize('Veterinarian', 'Groomer'),
  subtaskRequestController.startSubtask
);

// 6. Nhân sự đã Claim trả kết quả (text / ảnh resultImage trên Cloudinary) và hoàn tất (Completed)
router.patch(
  '/:id/complete',
  authorize('Veterinarian', 'Groomer'),
  uploadSubtaskResultPhoto,
  subtaskRequestController.completeSubtask
);

// 7. Bác sĩ đã tạo hủy Sub-task khi còn Pending
router.delete(
  '/:id',
  authorize('Veterinarian'),
  subtaskRequestController.deletePendingSubtask
);

module.exports = router;
