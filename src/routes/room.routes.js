const express = require('express');
const roomController = require('../controllers/room.controller');
const { protect, authorize } = require('../middlewares/auth.middleware');

const router = express.Router();

router.use(protect);

// Các vai trò nội bộ được xem danh sách phòng chuyên dụng (Spa & Cận lâm sàng)
router.get(
  '/',
  authorize('Admin', 'Receptionist', 'Veterinarian', 'Groomer'),
  roomController.listRooms
);
router.get(
  '/:id',
  authorize('Admin', 'Receptionist', 'Veterinarian', 'Groomer'),
  roomController.getRoomById
);

// Chỉ Admin được tạo, sửa và bật/tắt trạng thái phòng
router.post('/', authorize('Admin'), roomController.createRoom);
router.patch('/:id', authorize('Admin'), roomController.updateRoom);
router.patch('/:id/status', authorize('Admin'), roomController.updateRoomStatus);

module.exports = router;
