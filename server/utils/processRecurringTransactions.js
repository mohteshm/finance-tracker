const RecurringTransaction = require('../models/RecurringTransaction');
const Transaction = require('../models/Transaction');
const { nextOccurrence } = require('./recurrence');

async function processDueRecurringTransactions(now = new Date()) {
  const rules = await RecurringTransaction.find({
    isActive: true,
    nextRunAt: { $lte: now },
  })
    .sort({ nextRunAt: 1 })
    .limit(100);
  let processed = 0;

  for (const rule of rules) {
    let occurrence = new Date(rule.nextRunAt);
    let catchUpCount = 0;

    while (
      occurrence <= now &&
      (!rule.endDate || occurrence <= rule.endDate) &&
      catchUpCount < 100
    ) {
      try {
        await Transaction.updateOne(
          { recurringRule: rule._id, recurrenceDate: occurrence },
          {
            $setOnInsert: {
              user: rule.user,
              amountCents: rule.amountCents,
              type: rule.type,
              category: rule.category,
              description: rule.description,
              date: occurrence,
              recurringRule: rule._id,
              recurrenceDate: occurrence,
            },
          },
          { upsert: true },
        );
      } catch (error) {
        if (error.code !== 11000) {
          throw error;
        }
      }

      const nextRunAt = nextOccurrence(
        occurrence,
        rule.frequency,
        rule.anchorDay,
        rule.anchorMonth,
      );
      const finished = Boolean(rule.endDate && nextRunAt > rule.endDate);
      const update = await RecurringTransaction.updateOne(
        { _id: rule._id, nextRunAt: occurrence, isActive: true },
        {
          $set: {
            nextRunAt,
            lastRunAt: occurrence,
            ...(finished ? { isActive: false } : {}),
          },
        },
      );
      if (update.modifiedCount === 0) {
        break;
      }

      processed += 1;
      catchUpCount += 1;
      occurrence = nextRunAt;
      if (finished) {
        break;
      }
    }
  }

  return processed;
}

module.exports = { processDueRecurringTransactions };
