const mongoose = require('mongoose');
const { serializeAmount } = require('../utils/money');

const budgetSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    category: { type: String, required: true, trim: true, lowercase: true, maxlength: 80 },
    periodStart: { type: Date, required: true },
    amountCents: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger,
    },
  },
  { timestamps: true, toJSON: { transform: serializeAmount } },
);

budgetSchema.index({ user: 1, periodStart: 1, category: 1 }, { unique: true });

module.exports = mongoose.model('Budget', budgetSchema);
