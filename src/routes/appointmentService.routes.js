const express = require('express');
const { protect, authorize } = require('../middlewares/auth.middleware');
const { uploadGroomingNotePhotos } = require('../middlewares/upload.middleware');
const {
  createOnlineAppointmentServiceController,
  createReceptionAppointmentServiceController,
  createOnlineBookingController,
  getAppointmentServicesByOrderIdController,
  assignStaffToAppointmentServiceController,
  getAppointmentServicesByAssignedStaffIdController,
  cancelAppointmentServiceController,
  startAppointmentServiceController,
  completeAppointmentServiceController,
  createGroomingNoteController,
  getMyGroomingNotesController,
  getGroomingNoteByServiceIdController,
} = require('../controllers/appointmentService.controller');

const router = express.Router();

// PetOwner đặt lịch online
router.post('/online', protect, authorize('PetOwner'), createOnlineAppointmentServiceController);
router.post('/online-booking', protect, authorize('PetOwner'), createOnlineBookingController);

// Lễ tân / Admin xem danh sách dịch vụ của 1 đơn hẹn (?orderId=...)
router.get('/', protect, authorize('Receptionist', 'Admin'), getAppointmentServicesByOrderIdController);

// Lễ tân thêm dịch vụ vào lịch hẹn của thú cưng đang ở phòng khám (đơn WaitOwner quay lại InProgress)
router.post('/', protect, authorize('Receptionist'), createReceptionAppointmentServiceController);

// Lễ tân phân công Bác sĩ / Groomer cho dịch vụ trong lịch hẹn
router.patch('/:id/assign-staff', protect, authorize('Receptionist'), assignStaffToAppointmentServiceController);

// Bác sĩ / Groomer xem danh sách dịch vụ được phân công cho chính mình (?status=...)
router.get('/my-queue', protect, authorize('Veterinarian', 'Groomer'), getAppointmentServicesByAssignedStaffIdController);

// Bác sĩ / Groomer bắt đầu thực hiện 1 dịch vụ trong lịch hẹn (status -> InProgress)
router.patch('/:id/start', protect, authorize('Veterinarian', 'Groomer'), startAppointmentServiceController);

// Groomer hoàn thành 1 dịch vụ được phân công cho mình (status -> Done)
router.patch('/:id/complete', protect, authorize('Groomer'), completeAppointmentServiceController);

// PetOwner / Lễ tân hủy 1 dịch vụ lẻ trong lịch hẹn (UC-18, BR-07)
router.patch('/:id/cancel', protect, authorize('PetOwner', 'Receptionist'), cancelAppointmentServiceController);

// Groomer xem danh sách ghi chú chăm sóc của chính mình
router.get('/my-grooming-notes', protect, authorize('Groomer'), getMyGroomingNotesController);

// Groomer tạo / xem ghi chú chăm sóc của 1 dịch vụ được phân công cho mình
// multipart/form-data: beforeNote, afterNote, recommendations + file beforePhoto, afterPhoto (Cloudinary)
router.post(
  '/:id/grooming-note',
  protect,
  authorize('Groomer'),
  uploadGroomingNotePhotos,
  createGroomingNoteController
);
router.get('/:id/grooming-note', protect, authorize('Groomer'), getGroomingNoteByServiceIdController);

module.exports = router;