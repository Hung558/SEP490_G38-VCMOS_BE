const mongoose = require('mongoose');

const ROOM_ALLOWED_ROLES = ['Groomer', 'Veterinarian'];
const ROOM_STATUSES = ['Active', 'Inactive'];

const roomSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true, unique: true },
    // Vai trò mặc định của phòng (tùy chọn; dùng khi không chỉ định danh sách staffIds cụ thể, vd 2 phòng mặc định)
    allowedRole: {
      type: String,
      enum: [...ROOM_ALLOWED_ROLES, null],
      default: null,
    },
    // Danh sách nhân sự phụ trách phòng (quan hệ nhiều-nhiều: 1 nhân sự có thể thuộc nhiều phòng).
    // Nếu rỗng [] -> mở cho toàn bộ nhân sự Active khớp allowedRole (hoặc mọi Bác sĩ/Groomer nếu allowedRole = null).
    staffIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    // Danh sách dịch vụ được thực hiện tại phòng (quan hệ nhiều-nhiều: giúp tự định tuyến Subtask theo dịch vụ)
    serviceIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Service' }],
      default: [],
    },
    status: {
      type: String,
      enum: ROOM_STATUSES,
      default: 'Active',
    },
  },
  { timestamps: true }
);

roomSchema.index({ status: 1 });
roomSchema.index({ allowedRole: 1, status: 1 });
roomSchema.index({ staffIds: 1, status: 1 });
roomSchema.index({ serviceIds: 1, status: 1 });

module.exports = mongoose.model('Room', roomSchema, 'rooms');
module.exports.ROOM_ALLOWED_ROLES = ROOM_ALLOWED_ROLES;
module.exports.ROOM_STATUSES = ROOM_STATUSES;
