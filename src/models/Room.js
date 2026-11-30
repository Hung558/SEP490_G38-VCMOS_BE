const mongoose = require('mongoose');

const ROOM_TYPES = ['Grooming', 'Paraclinical'];
const ROOM_ALLOWED_ROLES = ['Groomer', 'Veterinarian'];
const ROOM_STATUSES = ['Active', 'Inactive'];

const defaultAllowedRoleForRoomType = (roomType) =>
  roomType === 'Grooming' ? 'Groomer' : 'Veterinarian';

const roomSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true, unique: true },
    roomType: {
      type: String,
      enum: ROOM_TYPES,
      required: true,
    },
    allowedRole: {
      type: String,
      enum: ROOM_ALLOWED_ROLES,
      required: true,
      default: function defaultAllowedRole() {
        return defaultAllowedRoleForRoomType(this.roomType);
      },
    },
    status: {
      type: String,
      enum: ROOM_STATUSES,
      default: 'Active',
    },
  },
  { timestamps: true }
);

roomSchema.index({ roomType: 1, status: 1 });
roomSchema.index({ allowedRole: 1, status: 1 });

module.exports = mongoose.model('Room', roomSchema, 'rooms');
module.exports.ROOM_TYPES = ROOM_TYPES;
module.exports.ROOM_ALLOWED_ROLES = ROOM_ALLOWED_ROLES;
module.exports.ROOM_STATUSES = ROOM_STATUSES;
module.exports.defaultAllowedRoleForRoomType = defaultAllowedRoleForRoomType;
