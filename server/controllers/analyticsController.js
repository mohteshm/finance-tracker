const Transaction = require('../models/Transaction');
const { fromMinorUnits } = require('../utils/money');
const { parseTransactionQuery } = require('../utils/transactionQuery');

async function getAnalytics(req, res, next) {
  try {
    const { filter, from, toExclusive } = parseTransactionQuery(
      req.query,
      req.user._id,
      { pagination: false, defaultCurrentMonth: true },
    );
    const [result = { totals: [], categories: [], monthly: [] }] = await Transaction.aggregate([
      { $match: filter },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                incomeCents: { $sum: { $cond: [{ $eq: ['$type', 'income'] }, '$amountCents', 0] } },
                expensesCents: { $sum: { $cond: [{ $eq: ['$type', 'expense'] }, '$amountCents', 0] } },
                transactionCount: { $sum: 1 },
              },
            },
          ],
          categories: [
            { $match: { type: 'expense' } },
            {
              $group: {
                _id: { $toLower: '$category' },
                amountCents: { $sum: '$amountCents' },
                count: { $sum: 1 },
              },
            },
            { $sort: { amountCents: -1 } },
          ],
          monthly: [
            {
              $group: {
                _id: { $dateToString: { format: '%Y-%m', date: '$date', timezone: 'UTC' } },
                incomeCents: { $sum: { $cond: [{ $eq: ['$type', 'income'] }, '$amountCents', 0] } },
                expensesCents: { $sum: { $cond: [{ $eq: ['$type', 'expense'] }, '$amountCents', 0] } },
              },
            },
            { $sort: { _id: 1 } },
          ],
        },
      },
    ]);
    const totals = result.totals[0] || { incomeCents: 0, expensesCents: 0, transactionCount: 0 };

    return res.json({
      period: {
        from: from ? from.toISOString().slice(0, 10) : null,
        to: toExclusive
          ? new Date(toExclusive.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
          : null,
      },
      totals: {
        income: fromMinorUnits(totals.incomeCents),
        expenses: fromMinorUnits(totals.expensesCents),
        balance: fromMinorUnits(totals.incomeCents - totals.expensesCents),
        transactionCount: totals.transactionCount,
      },
      expensesByCategory: result.categories.map((item) => ({
        category: item._id,
        amount: fromMinorUnits(item.amountCents),
        count: item.count,
      })),
      monthly: result.monthly.map((item) => ({
        month: item._id,
        income: fromMinorUnits(item.incomeCents),
        expenses: fromMinorUnits(item.expensesCents),
        balance: fromMinorUnits(item.incomeCents - item.expensesCents),
      })),
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { getAnalytics };
