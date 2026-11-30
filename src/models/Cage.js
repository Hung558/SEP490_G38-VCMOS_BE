const mongoose = require('mongoose');

const cageSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, unique: true, trim: true },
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
    status: { type: String, enum: ['Available', 'Occupied'], default: 'Available' },
  },
  { timestamps: true }
);

// Tránh 2 chuồng trùng cùng 1 ô lưới trong cùng khu vực (Holding / InpatientWard / Cách ly)
cageSchema.index({ zone: 1, isIsolated: 1, gridRow: 1, gridCol: 1 }, { unique: true });

module.exports = mongoose.model('Cage', cageSchema, 'cages');
