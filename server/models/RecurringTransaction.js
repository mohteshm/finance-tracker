const mongoose = require('mongoose');
const { serializeAmount } = require('../utils/money');

const recurringTransactionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    amountCents: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger,
    },
    type: { type: String, enum: ['income', 'expense'], required: true },
    category: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    frequency: {
      type: String,
      enum: ['daily', 'weekly', 'monthly', 'yearly'],
      required: true,
    },
    startDate: { type: Date, required: true },
    anchorDay: { type: Number, required: true, min: 1, max: 31 },
    anchorMonth: { type: Number, required: true, min: 0, max: 11 },
    endDate: { type: Date, default: null },
    nextRunAt: { type: Date, required: true },
    lastRunAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: { transform: serializeAmount } },
);

recurringTransactionSchema.index({ isActive: 1, nextRunAt: 1 });

module.exports = mongoose.model('RecurringTransaction', recurringTransactionSchema);
