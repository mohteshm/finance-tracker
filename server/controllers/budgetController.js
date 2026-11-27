const Budget = require('../models/Budget');
const Transaction = require('../models/Transaction');
const { toMinorUnits, fromMinorUnits } = require('../utils/money');

function parseBudgetPeriod(value) {
  if (typeof value !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
    const error = new Error('month must use YYYY-MM format');
    error.statusCode = 400;
    throw error;
  }
  const [year, month] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, 1));
}

function budgetPeriodLabel(periodStart) {
  return periodStart.toISOString().slice(0, 7);
}

async function getBudgets(req, res, next) {
  try {
    const periodStart = parseBudgetPeriod(
      req.query.month || new Date().toISOString().slice(0, 7),
    );
    const periodEnd = new Date(Date.UTC(
      periodStart.getUTCFullYear(),
      periodStart.getUTCMonth() + 1,
      1,
    ));
    const [budgets, totals] = await Promise.all([
      Budget.find({ user: req.user._id, periodStart }).sort({ category: 1 }).lean(),
      Transaction.aggregate([
        {
          $match: {
            user: req.user._id,
            type: 'expense',
            date: { $gte: periodStart, $lt: periodEnd },
          },
        },
        {
          $group: {
            _id: { $toLower: '$category' },
            spentCents: { $sum: '$amountCents' },
          },
        },
      ]),
    ]);
    const spentByCategory = new Map(totals.map((entry) => [entry._id, entry.spentCents]));

    return res.json({
      month: budgetPeriodLabel(periodStart),
      budgets: budgets.map((budget) => {
        const spentCents = spentByCategory.get(budget.category) || 0;
        const remainingCents = budget.amountCents - spentCents;
        return {
          id: budget._id,
          category: budget.category,
          amount: fromMinorUnits(budget.amountCents),
          spent: fromMinorUnits(spentCents),
          remaining: fromMinorUnits(remainingCents),
          percentUsed: Math.round((spentCents / budget.amountCents) * 10000) / 100,
          overBudget: remainingCents < 0,
        };
      }),
    });
  } catch (error) {
    return next(error);
  }
}

async function createBudget(req, res, next) {
  try {
    const { category, amount, month } = req.body;
    const amountCents = toMinorUnits(amount);
    if (
      typeof category !== 'string' ||
      !category.trim() ||
      category.trim().length > 80 ||
      amountCents === null
    ) {
      return res.status(400).json({ message: 'A category and positive amount with at most two decimal places are required' });
    }
    const periodStart = parseBudgetPeriod(month || new Date().toISOString().slice(0, 7));
    const budget = await Budget.create({
      user: req.user._id,
      category: category.trim().toLowerCase(),
      amountCents,
      periodStart,
    });
    return res.status(201).json({
      id: budget._id,
      category: budget.category,
      amount: fromMinorUnits(budget.amountCents),
      month: budgetPeriodLabel(budget.periodStart),
    });
  } catch (error) {
    return next(error);
  }
}

async function updateBudget(req, res, next) {
  try {
    const updates = {};
    if (Object.prototype.hasOwnProperty.call(req.body, 'category')) {
      if (
        typeof req.body.category !== 'string' ||
        !req.body.category.trim() ||
        req.body.category.trim().length > 80
      ) {
        return res.status(400).json({ message: 'category must be a non-empty string of at most 80 characters' });
      }
      updates.category = req.body.category.trim().toLowerCase();
    }
    if (Object.prototype.hasOwnProperty.call(req.body, 'amount')) {
      const amountCents = toMinorUnits(req.body.amount);
      if (amountCents === null) {
        return res.status(400).json({ message: 'amount must be positive and have at most two decimal places' });
      }
      updates.amountCents = amountCents;
    }
    if (Object.prototype.hasOwnProperty.call(req.body, 'month')) {
      updates.periodStart = parseBudgetPeriod(req.body.month);
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: 'Provide category, amount, or month to update' });
    }

    const budget = await Budget.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      updates,
      { new: true, runValidators: true },
    );
    if (!budget) {
      return res.status(404).json({ message: 'Budget not found' });
    }
    return res.json({
      id: budget._id,
      category: budget.category,
      amount: fromMinorUnits(budget.amountCents),
      month: budgetPeriodLabel(budget.periodStart),
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteBudget(req, res, next) {
  try {
    const budget = await Budget.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!budget) {
      return res.status(404).json({ message: 'Budget not found' });
    }
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
}

module.exports = { getBudgets, createBudget, updateBudget, deleteBudget };
