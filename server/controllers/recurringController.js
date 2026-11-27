const RecurringTransaction = require('../models/RecurringTransaction');
const { toMinorUnits } = require('../utils/money');

const frequencies = ['daily', 'weekly', 'monthly', 'yearly'];
const transactionTypes = ['income', 'expense'];

function parseDate(value, field, required = false) {
  if (value === undefined || value === null || value === '') {
    if (required) {
      const error = new Error(`${field} is required`);
      error.statusCode = 400;
      throw error;
    }
    return null;
  }
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2}))?$/.test(value) ||
    Number.isNaN(Date.parse(value))
  ) {
    const error = new Error(`${field} must be a valid date`);
    error.statusCode = 400;
    throw error;
  }
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  const dateOnly = new Date(Date.UTC(year, month - 1, day));
  if (
    dateOnly.getUTCFullYear() !== year ||
    dateOnly.getUTCMonth() !== month - 1 ||
    dateOnly.getUTCDate() !== day
  ) {
    const error = new Error(`${field} must be a valid date`);
    error.statusCode = 400;
    throw error;
  }
  const date = new Date(value);
  if (field === 'endDate' && value.length === 10) {
    date.setUTCHours(23, 59, 59, 999);
  }
  return date;
}

async function listRecurringTransactions(req, res, next) {
  try {
    const items = await RecurringTransaction.find({ user: req.user._id }).sort({ nextRunAt: 1 });
    return res.json(items);
  } catch (error) {
    return next(error);
  }
}

async function createRecurringTransaction(req, res, next) {
  try {
    const { amount, type, category, description, frequency } = req.body;
    const amountCents = toMinorUnits(amount);
    const startDate = parseDate(req.body.startDate, 'startDate', true);
    const endDate = parseDate(req.body.endDate, 'endDate');

    if (amountCents === null) {
      return res.status(400).json({ message: 'amount must be positive and have at most two decimal places' });
    }
    if (!transactionTypes.includes(type)) {
      return res.status(400).json({ message: 'type must be income or expense' });
    }
    if (typeof category !== 'string' || !category.trim() || category.trim().length > 80) {
      return res.status(400).json({ message: 'category must be a non-empty string of at most 80 characters' });
    }
    if (!frequencies.includes(frequency)) {
      return res.status(400).json({ message: `frequency must be one of: ${frequencies.join(', ')}` });
    }
    if (endDate && endDate < startDate) {
      return res.status(400).json({ message: 'endDate must be on or after startDate' });
    }
    if (description !== undefined && (typeof description !== 'string' || description.length > 500)) {
      return res.status(400).json({ message: 'description must be a string of at most 500 characters' });
    }

    const rule = await RecurringTransaction.create({
      user: req.user._id,
      amountCents,
      type,
      category: category.trim(),
      description,
      frequency,
      startDate,
      anchorDay: startDate.getUTCDate(),
      anchorMonth: startDate.getUTCMonth(),
      endDate,
      nextRunAt: startDate,
    });
    return res.status(201).json(rule);
  } catch (error) {
    return next(error);
  }
}

async function updateRecurringTransaction(req, res, next) {
  try {
    const updates = {};
    const body = req.body;
    const fields = ['amount', 'type', 'category', 'description', 'frequency', 'startDate', 'endDate', 'isActive'];

    for (const field of fields) {
      if (!Object.prototype.hasOwnProperty.call(body, field)) {
        continue;
      }
      if (field === 'amount') {
        const amountCents = toMinorUnits(body.amount);
        if (amountCents === null) {
          return res.status(400).json({ message: 'amount must be positive and have at most two decimal places' });
        }
        updates.amountCents = amountCents;
      } else if (field === 'type') {
        if (!transactionTypes.includes(body.type)) {
          return res.status(400).json({ message: 'type must be income or expense' });
        }
        updates.type = body.type;
      } else if (field === 'category') {
        if (typeof body.category !== 'string' || !body.category.trim() || body.category.trim().length > 80) {
          return res.status(400).json({ message: 'category must be a non-empty string of at most 80 characters' });
        }
        updates.category = body.category.trim();
      } else if (field === 'description') {
        if (typeof body.description !== 'string' || body.description.length > 500) {
          return res.status(400).json({ message: 'description must be a string of at most 500 characters' });
        }
        updates.description = body.description;
      } else if (field === 'frequency') {
        if (!frequencies.includes(body.frequency)) {
          return res.status(400).json({ message: `frequency must be one of: ${frequencies.join(', ')}` });
        }
        updates.frequency = body.frequency;
      } else if (field === 'startDate' || field === 'endDate') {
        updates[field] = parseDate(body[field], field, field === 'startDate');
      } else {
        if (typeof body.isActive !== 'boolean') {
          return res.status(400).json({ message: 'isActive must be a boolean' });
        }
        updates.isActive = body.isActive;
      }
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: 'Provide at least one supported field to update' });
    }

    const rule = await RecurringTransaction.findOne({ _id: req.params.id, user: req.user._id });
    if (!rule) {
      return res.status(404).json({ message: 'Recurring transaction not found' });
    }
    if (updates.startDate) {
      updates.nextRunAt = updates.startDate;
      updates.lastRunAt = null;
      updates.anchorDay = updates.startDate.getUTCDate();
      updates.anchorMonth = updates.startDate.getUTCMonth();
    }
    const nextEndDate = Object.prototype.hasOwnProperty.call(updates, 'endDate')
      ? updates.endDate
      : rule.endDate;
    const nextStartDate = updates.startDate || rule.startDate;
    if (nextEndDate && nextEndDate < nextStartDate) {
      return res.status(400).json({ message: 'endDate must be on or after startDate' });
    }

    Object.assign(rule, updates);
    await rule.save();
    return res.json(rule);
  } catch (error) {
    return next(error);
  }
}

async function deleteRecurringTransaction(req, res, next) {
  try {
    const rule = await RecurringTransaction.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!rule) {
      return res.status(404).json({ message: 'Recurring transaction not found' });
    }
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  listRecurringTransactions,
  createRecurringTransaction,
  updateRecurringTransaction,
  deleteRecurringTransaction,
};
