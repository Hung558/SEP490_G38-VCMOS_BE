const express = require('express');
const { protect, authorize } = require('../middlewares/auth.middleware');
const controller = require('../controllers/appointmentOrder.controller');
const walkInRoutes = require('./walkIn.routes');

const router = express.Router();

// Walk-in routes (/api/appointment-orders/walk-in/*)
router.use('/walk-in', walkInRoutes);

// Every route requires a logged-in user.
router.use(protect);

// Pet owner routes
router.post('/online', authorize('PetOwner'), controller.createOnlineBooking);
router.get('/me', authorize('PetOwner'), controller.listMyOnlineBooking);
router.get('/me/:id', authorize('PetOwner'), controller.getMyOnlineBookingById);

// Admin / Receptionist routes
router.get('/', authorize('Admin', 'Receptionist'), controller.listAllBooking);

// Admin kích hoạt thủ công JOB-01 đánh dấu quá hạn Overdue (UC-23, BR-08)
router.post('/flag-overdue', authorize('Admin'), controller.triggerFlagOverdue);

// Receptionist routes
router.patch('/:id/check-in', authorize('Receptionist'), controller.checkInBooking);

// Receptionist đổi ngày/giờ hẹn của lịch hẹn đang Booked
router.patch('/:id/reschedule', authorize('Receptionist'), controller.rescheduleBooking);

// PetOwner / Receptionist cancel appointment order (UC-18, BR-07)
router.patch('/:id/cancel', authorize('PetOwner', 'Receptionist'), controller.cancelBooking);

module.exports = router;