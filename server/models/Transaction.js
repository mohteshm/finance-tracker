const mongoose = require('mongoose');
const { serializeAmount } = require('../utils/money');

const transactionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    amountCents: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger,
    },
    type: { type: String, enum: ['income', 'expense'], required: true },
    category: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    date: { type: Date, required: true, default: Date.now },
    recurringRule: { type: mongoose.Schema.Types.ObjectId, ref: 'RecurringTransaction' },
    recurrenceDate: { type: Date },
  },
  { timestamps: true, toJSON: { transform: serializeAmount } },
);

transactionSchema.index(
  { recurringRule: 1, recurrenceDate: 1 },
  { unique: true, partialFilterExpression: { recurringRule: { $exists: true } } },
);

module.exports = mongoose.model('Transaction', transactionSchema);
