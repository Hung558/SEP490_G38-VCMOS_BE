const roomService = require('../services/room.service');
const {
  validateRoomIdParam,
  validateListRoomsQuery,
  validateCreateRoomPayload,
  validateUpdateRoomPayload,
  validateUpdateRoomStatusPayload,
} = require('../validators/room.validator');

const handleError = (res, err) => {
  if (err && err.statusCode) {
    const response = { message: err.message };
    if (err.errors) response.errors = err.errors;
    return res.status(err.statusCode).json(response);
  }
  console.error('Room controller error:', err);
  return res.status(500).json({ message: 'Lỗi máy chủ khi xử lý phòng chuyên dụng' });
};

const listRooms = async (req, res) => {
  try {
    const check = validateListRoomsQuery(req.query || {});
    if (!check.isValid) {
      return res.status(400).json({ message: 'Tham số lọc phòng không hợp lệ', errors: check.errors });
    }
    const data = await roomService.listRooms(check.value);
    return res.status(200).json({
      message: 'Lấy danh sách phòng chuyên dụng thành công',
      data,
    });
  } catch (err) {
    return handleError(res, err);
  }
};

const getRoomById = async (req, res) => {
  try {
    const idCheck = validateRoomIdParam(req.params.id);
    if (!idCheck.isValid) {
      return res.status(400).json({ message: 'ID phòng không hợp lệ', errors: idCheck.errors });
    }
    const data = await roomService.getRoomById(idCheck.value);
    return res.status(200).json({
      message: 'Lấy chi tiết phòng chuyên dụng thành công',
      data,
    });
  } catch (err) {
    return handleError(res, err);
  }
};

const createRoom = async (req, res) => {
  try {
    const check = validateCreateRoomPayload(req.body);
    if (!check.isValid) {
      return res.status(400).json({ message: 'Dữ liệu tạo phòng không hợp lệ', errors: check.errors });
    }
    const data = await roomService.createRoom(check.value);
    return res.status(201).json({
      message: 'Tạo phòng chuyên dụng thành công',
      data,
    });
  } catch (err) {
    return handleError(res, err);
  }
};

const updateRoom = async (req, res) => {
  try {
    const idCheck = validateRoomIdParam(req.params.id);
    if (!idCheck.isValid) {
      return res.status(400).json({ message: 'ID phòng không hợp lệ', errors: idCheck.errors });
    }
    const bodyCheck = validateUpdateRoomPayload(req.body);
    if (!bodyCheck.isValid) {
      return res.status(400).json({ message: 'Dữ liệu cập nhật phòng không hợp lệ', errors: bodyCheck.errors });
    }
    const data = await roomService.updateRoom(idCheck.value, bodyCheck.value);
    return res.status(200).json({
      message: 'Cập nhật phòng chuyên dụng thành công',
      data,
    });
  } catch (err) {
    return handleError(res, err);
  }
};

const updateRoomStatus = async (req, res) => {
  try {
    const idCheck = validateRoomIdParam(req.params.id);
    if (!idCheck.isValid) {
      return res.status(400).json({ message: 'ID phòng không hợp lệ', errors: idCheck.errors });
    }
    const bodyCheck = validateUpdateRoomStatusPayload(req.body);
    if (!bodyCheck.isValid) {
      return res.status(400).json({ message: 'Trạng thái phòng không hợp lệ', errors: bodyCheck.errors });
    }
    const data = await roomService.updateRoomStatus(idCheck.value, bodyCheck.value.status);
    return res.status(200).json({
      message: 'Cập nhật trạng thái phòng thành công',
      data,
    });
  } catch (err) {
    return handleError(res, err);
  }
};

module.exports = {
  listRooms,
  getRoomById,
  createRoom,
  updateRoom,
  updateRoomStatus,
};
