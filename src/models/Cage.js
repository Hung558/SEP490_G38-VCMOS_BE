const mongoose = require('mongoose');

const cageSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    size: { type: String, enum: ['S', 'M', 'L', 'XL'], required: true },
    maxWeightKg: { type: Number, default: null },
    zone: { type: String, enum: ['Holding', 'InpatientWard'], default: 'Holding' },
    isIsolated: { type: Boolean, default: false },
    gridRow: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Hàng lưới (gridRow) phải là số nguyên dương',
      },
    },
    gridCol: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Cột lưới (gridCol) phải là số nguyên dương',
      },
    },
    status: { type: String, enum: ['Available', 'Occupied', 'Deleted'], default: 'Available' },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Chỉ áp dụng unique cho chuồng đang hoạt động (Available / Occupied) để khi xóa mềm (Deleted)
// có thể tái sử dụng lại nhãn chuồng hoặc tọa độ lưới đó mà vẫn giữ nguyên bản ghi lịch sử (BR-22).
const ACTIVE_CAGE_FILTER = { status: { $in: ['Available', 'Occupied'] } };

cageSchema.index({ label: 1 }, { unique: true, partialFilterExpression: ACTIVE_CAGE_FILTER });
cageSchema.index(
  { zone: 1, isIsolated: 1, gridRow: 1, gridCol: 1 },
  { unique: true, partialFilterExpression: ACTIVE_CAGE_FILTER }
);

module.exports = mongoose.model('Cage', cageSchema, 'cages');
