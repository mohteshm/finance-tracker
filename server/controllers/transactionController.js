const Transaction = require('../models/Transaction');
const { parseTransactionQuery } = require('../utils/transactionQuery');
const { csvCell } = require('../utils/csv');
const { toMinorUnits, formatMinorUnits } = require('../utils/money');

async function listTransactions(req, res, next) {
  try {
    const { filter, page, limit } = parseTransactionQuery(req.query, req.user._id);
    const [items, total] = await Promise.all([
      Transaction.find(filter)
        .sort({ date: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Transaction.countDocuments(filter),
    ]);

    return res.json({
      items,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
}

async function exportTransactions(req, res, next) {
  try {
    const { filter } = parseTransactionQuery(req.query, req.user._id, { pagination: false });
    const maxRows = 10000;
    const transactions = await Transaction.find(filter)
      .sort({ date: -1, _id: -1 })
      .limit(maxRows + 1)
      .lean();

    if (transactions.length > maxRows) {
      return res.status(413).json({
        message: `Export is limited to ${maxRows} transactions; narrow the filters`,
      });
    }

    const rows = [
      ['date', 'type', 'category', 'description', 'amount'],
      ...transactions.map((transaction) => [
        new Date(transaction.date).toISOString(),
        transaction.type,
        transaction.category,
        transaction.description,
        formatMinorUnits(transaction.amountCents),
      ]),
    ];
    const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');

    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="transactions.csv"',
      'Cache-Control': 'no-store',
    });
    return res.send(`\uFEFF${csv}`);
  } catch (error) {
    return next(error);
  }
}

async function createTransaction(req, res, next) {
  try {
    const { amount, type, category, description, date } = req.body;
    const amountCents = toMinorUnits(amount);
    if (amountCents === null) {
      return res.status(400).json({ message: 'amount must be positive and have at most two decimal places' });
    }
    const transaction = await Transaction.create({
      user: req.user._id,
      amountCents,
      type,
      category,
      description,
      date,
    });
    return res.status(201).json(transaction);
  } catch (error) {
    return next(error);
  }
}

async function getTransaction(req, res, next) {
  try {
    const transaction = await Transaction.findOne({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!transaction) {
      return res.status(404).json({ message: 'Transaction not found' });
    }
    return res.json(transaction);
  } catch (error) {
    return next(error);
  }
}

async function updateTransaction(req, res, next) {
  try {
    const allowedFields = ['amount', 'type', 'category', 'description', 'date'];
    const updates = {};
    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        if (field === 'amount') {
          const amountCents = toMinorUnits(req.body.amount);
          if (amountCents === null) {
            return res.status(400).json({ message: 'amount must be positive and have at most two decimal places' });
          }
          updates.amountCents = amountCents;
        } else {
          updates[field] = req.body[field];
        }
      }
    }

    const transaction = await Transaction.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      updates,
      { new: true, runValidators: true },
    );
    if (!transaction) {
      return res.status(404).json({ message: 'Transaction not found' });
    }
    return res.json(transaction);
  } catch (error) {
    return next(error);
  }
}

async function deleteTransaction(req, res, next) {
  try {
    const transaction = await Transaction.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!transaction) {
      return res.status(404).json({ message: 'Transaction not found' });
    }
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  listTransactions,
  exportTransactions,
  createTransaction,
  getTransaction,
  updateTransaction,
  deleteTransaction,
};
