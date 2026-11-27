const assert = require('node:assert/strict');
const test = require('node:test');
const { csvCell } = require('../utils/csv');
const { formatMinorUnits, fromMinorUnits, toMinorUnits } = require('../utils/money');
const { nextOccurrence } = require('../utils/recurrence');
const { parseTransactionQuery } = require('../utils/transactionQuery');

test('money conversion uses integer minor units and rejects sub-cent values', () => {
  assert.equal(toMinorUnits(0.1), 10);
  assert.equal(toMinorUnits(0.2), 20);
  assert.equal(fromMinorUnits(30), 0.3);
  assert.equal(formatMinorUnits(30), '0.30');
  assert.equal(toMinorUnits(1.001), null);
  assert.equal(toMinorUnits(Number.MAX_SAFE_INTEGER), null);
});

test('transaction query parsing supports inclusive UTC dates and bounded pagination', () => {
  const result = parseTransactionQuery(
    { from: '2026-02-01', to: '2026-02-28', page: '2', limit: '50', type: 'expense' },
    'user-id',
  );

  assert.equal(result.filter.user, 'user-id');
  assert.equal(result.filter.date.$gte.toISOString(), '2026-02-01T00:00:00.000Z');
  assert.equal(result.filter.date.$lt.toISOString(), '2026-03-01T00:00:00.000Z');
  assert.equal(result.filter.type, 'expense');
  assert.equal(result.page, 2);
  assert.equal(result.limit, 50);
});

test('transaction query rejects invalid dates, types, and excessive page sizes', () => {
  assert.throws(() => parseTransactionQuery({ from: '2026-02-30' }, 'user-id'), {
    statusCode: 400,
  });
  assert.throws(() => parseTransactionQuery({ type: 'transfer' }, 'user-id'), {
    statusCode: 400,
  });
  assert.throws(() => parseTransactionQuery({ limit: '101' }, 'user-id'), {
    statusCode: 400,
  });
});

test('monthly recurrence clamps at the last day of shorter months', () => {
  const next = nextOccurrence(new Date('2026-01-31T12:00:00.000Z'), 'monthly');
  assert.equal(next.toISOString(), '2026-02-28T12:00:00.000Z');
  const following = nextOccurrence(next, 'monthly', 31);
  assert.equal(following.toISOString(), '2026-03-31T12:00:00.000Z');
});

test('CSV cells escape quotes and neutralize spreadsheet formulas', () => {
  assert.equal(csvCell('=SUM(A1:A2)'), '"\'=SUM(A1:A2)"');
  assert.equal(csvCell('A "quote"'), '"A ""quote"""');
});
