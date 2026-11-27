const mongoose = require('mongoose');
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const Budget = require('../models/Budget');
const RecurringTransaction = require('../models/RecurringTransaction');

async function connectDB() {
  const { MONGODB_URI } = process.env;

  if (!MONGODB_URI) {
    throw new Error('MONGODB_URI is not configured');
  }

  await mongoose.connect(MONGODB_URI);
  await Promise.all([
    User.init(),
    Transaction.init(),
    Budget.init(),
    RecurringTransaction.init(),
  ]);
  console.log('MongoDB connected');
}

module.exports = connectDB;
