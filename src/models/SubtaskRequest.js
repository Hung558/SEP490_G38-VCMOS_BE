const mongoose = require('mongoose');

const subtaskRequestSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, trim: true, uppercase: true },
    appointmentServiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'AppointmentService', required: true },
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', default: null },
    roomId: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
    requestedById: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    assignedStaffId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    claimedAt: { type: Date, default: null },
    taskType: String,
    instructions: String,
    resultText: String,
    resultImageUrl: String,
    status: { type: String, enum: ['Pending', 'InProgress', 'Completed'], default: 'Pending' },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

subtaskRequestSchema.index({ roomId: 1, status: 1, createdAt: 1 });
subtaskRequestSchema.index({ assignedStaffId: 1, status: 1 });
subtaskRequestSchema.index({ appointmentServiceId: 1 });

module.exports = mongoose.model('SubtaskRequest', subtaskRequestSchema, 'subtask_requests');
