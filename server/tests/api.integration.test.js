const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');

process.env.JWT_SECRET = 'integration-test-secret-with-at-least-32-characters';
process.env.CLIENT_ORIGIN = 'http://localhost:5173'

const { app } = require('../server');
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const Budget = require('../models/Budget');
const RecurringTransaction = require('../models/RecurringTransaction');
const { migrateAmountFields } = require('../scripts/migrate-amounts-to-cents');
const { processDueRecurringTransactions } = require('../utils/processRecurringTransactions');

let mongoServer;

before(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([
    User.init(),
    Transaction.init(),
    Budget.init(),
    RecurringTransaction.init(),
  ]);
});

after(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

test('authenticated finance APIs support transactions, analytics, budgets, and recurrence', async () => {
  const preflight = await request(app)
    .options('/api/transactions')
    .set('Origin', 'http://localhost:5173')
    .set('Access-Control-Request-Method', 'GET')
    .set('Access-Control-Request-Headers', 'authorization');
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers['access-control-allow-origin'], 'http://localhost:5173');

  const health = await request(app).get('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.status, 'ok');

  const unauthorized = await request(app).get('/api/transactions');
  assert.equal(unauthorized.status, 401);

  const registration = await request(app)
    .post('/api/auth/register')
    .send({ name: 'API Tester', email: 'api@example.test', password: 'secure-password-123' });
  assert.equal(registration.status, 201);
  assert.ok(registration.body.token);
  assert.equal(Object.prototype.hasOwnProperty.call(registration.body.user, 'password'), false);

  const token = registration.body.token;
  const api = request(app);
  const login = await api
    .post('/api/auth/login')
    .send({ email: 'API@example.test', password: 'secure-password-123' });
  assert.equal(login.status, 200);
  assert.ok(login.body.token);
  const invalidLogin = await api
    .post('/api/auth/login')
    .send({ email: 'api@example.test', password: 'incorrect-password' });
  assert.equal(invalidLogin.status, 401);
  const duplicateRegistration = await api
    .post('/api/auth/register')
    .send({ name: 'API Tester', email: 'api@example.test', password: 'secure-password-123' });
  assert.equal(duplicateRegistration.status, 409);

  const today = new Date().toISOString().slice(0, 10);
  const expense = await api
    .post('/api/transactions')
    .set('Authorization', `Bearer ${token}`)
    .send({
      amount: 35,
      type: 'expense',
      category: 'Food',
      description: '=SUM(1,2)',
      date: new Date().toISOString(),
    });
  assert.equal(expense.status, 201);

  const income = await api
    .post('/api/transactions')
    .set('Authorization', `Bearer ${token}`)
    .send({
      amount: 500,
      type: 'income',
      category: 'Salary',
      description: 'Monthly pay',
      date: new Date().toISOString(),
    });
  assert.equal(income.status, 201);

  for (const amount of [0.1, 0.2]) {
    const fractionalIncome = await api
      .post('/api/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({ amount, type: 'income', category: 'Interest', date: new Date().toISOString() });
    assert.equal(fractionalIncome.status, 201);
    assert.equal(fractionalIncome.body.amount, amount);
  }
  const subCentAmount = await api
    .post('/api/transactions')
    .set('Authorization', `Bearer ${token}`)
    .send({ amount: 1.001, type: 'income', category: 'Invalid', date: new Date().toISOString() });
  assert.equal(subCentAmount.status, 400);

  const fetchedExpense = await api
    .get(`/api/transactions/${expense.body._id}`)
    .set('Authorization', `Bearer ${token}`);
  assert.equal(fetchedExpense.status, 200);

  const updatedExpense = await api
    .patch(`/api/transactions/${expense.body._id}`)
    .set('Authorization', `Bearer ${token}`)
    .send({ amount: 40 });
  assert.equal(updatedExpense.status, 200);
  assert.equal(updatedExpense.body.amount, 40);

  const page = await api
    .get(`/api/transactions?type=expense&category=food&from=${today}&to=${today}&page=1&limit=1`)
    .set('Authorization', `Bearer ${token}`);
  assert.equal(page.status, 200);
  assert.equal(page.body.items.length, 1);
  assert.equal(page.body.pagination.total, 1);

  const invalidDate = await api
    .get('/api/transactions?from=2026-02-30')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(invalidDate.status, 400);

  const analytics = await api
    .get('/api/transactions/analytics')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(analytics.status, 200);
  assert.equal(analytics.body.totals.income, 500.3);
  assert.equal(analytics.body.totals.expenses, 40);
  assert.equal(analytics.body.totals.balance, 460.3);

  const csv = await api
    .get('/api/transactions/export.csv?type=expense')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(csv.status, 200);
  assert.match(csv.headers['content-type'], /text\/csv/);
  assert.match(csv.text, /"'=SUM\(1,2\)"/);

  const month = today.slice(0, 7);
  const budget = await api
    .post('/api/budgets')
    .set('Authorization', `Bearer ${token}`)
    .send({ category: 'food', amount: 100, month });
  assert.equal(budget.status, 201);

  const budgetProgress = await api
    .get(`/api/budgets?month=${month}`)
    .set('Authorization', `Bearer ${token}`);
  assert.equal(budgetProgress.status, 200);
  assert.equal(budgetProgress.body.budgets[0].spent, 40);
  assert.equal(budgetProgress.body.budgets[0].remaining, 60);

  const updatedBudget = await api
    .patch(`/api/budgets/${budget.body.id}`)
    .set('Authorization', `Bearer ${token}`)
    .send({ amount: 120 });
  assert.equal(updatedBudget.status, 200);
  assert.equal(updatedBudget.body.amount, 120);

  const deletedIncome = await api
    .delete(`/api/transactions/${income.body._id}`)
    .set('Authorization', `Bearer ${token}`);
  assert.equal(deletedIncome.status, 204);

  const startDate = new Date();
  startDate.setUTCDate(startDate.getUTCDate() - 2);
  const recurrence = await api
    .post('/api/recurring')
    .set('Authorization', `Bearer ${token}`)
    .send({
      amount: 12,
      type: 'expense',
      category: 'Subscription',
      frequency: 'daily',
      startDate: startDate.toISOString().slice(0, 10),
      endDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    });
  assert.equal(recurrence.status, 201);

  const recurringList = await api
    .get('/api/recurring')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(recurringList.status, 200);
  assert.equal(recurringList.body.length, 1);

  await processDueRecurringTransactions();
  const generatedCount = await Transaction.countDocuments({
    recurringRule: recurrence.body._id,
  });
  assert.equal(generatedCount, 3);

  await processDueRecurringTransactions();
  const countAfterSecondRun = await Transaction.countDocuments({
    recurringRule: recurrence.body._id,
  });
  assert.equal(countAfterSecondRun, generatedCount);

  const currentRule = await api
    .get('/api/recurring')
    .set('Authorization', `Bearer ${token}`);
  const nextRunAt = currentRule.body[0].nextRunAt;
  const changedFrequency = await api
    .patch(`/api/recurring/${recurrence.body._id}`)
    .set('Authorization', `Bearer ${token}`)
    .send({ frequency: 'weekly' });
  assert.equal(changedFrequency.status, 200);
  assert.equal(changedFrequency.body.nextRunAt, nextRunAt);

  const updatedRule = await api
    .patch(`/api/recurring/${recurrence.body._id}`)
    .set('Authorization', `Bearer ${token}`)
    .send({ isActive: false });
  assert.equal(updatedRule.status, 200);
  assert.equal(updatedRule.body.isActive, false);

  const deletedBudget = await api
    .delete(`/api/budgets/${budget.body.id}`)
    .set('Authorization', `Bearer ${token}`);
  assert.equal(deletedBudget.status, 204);

  const deletedRule = await api
    .delete(`/api/recurring/${recurrence.body._id}`)
    .set('Authorization', `Bearer ${token}`);
  assert.equal(deletedRule.status, 204);

  const secondUser = await api
    .post('/api/auth/register')
    .send({ name: 'Other User', email: 'other@example.test', password: 'different-password-123' });
  assert.equal(secondUser.status, 201);

  const isolatedTransactions = await api
    .get('/api/transactions')
    .set('Authorization', `Bearer ${secondUser.body.token}`);
  assert.equal(isolatedTransactions.status, 200);
  assert.equal(isolatedTransactions.body.pagination.total, 0);
});

test('amount migration validates records before changing any of them', async () => {
  const user = new mongoose.Types.ObjectId();
  const records = await Transaction.collection.insertMany([
    { user, amount: 1.25, type: 'expense', category: 'Food', date: new Date() },
    { user, amount: 1.001, type: 'expense', category: 'Food', date: new Date() },
  ]);
  const [validId, invalidId] = Object.values(records.insertedIds);

  await assert.rejects(migrateAmountFields(), /cannot be represented in cents/);
  const unchanged = await Transaction.collection.findOne({ _id: validId });
  assert.equal(unchanged.amount, 1.25);
  assert.equal(unchanged.amountCents, undefined);

  await Transaction.collection.deleteOne({ _id: invalidId });
  await migrateAmountFields();
  const migrated = await Transaction.collection.findOne({ _id: validId });
  assert.equal(migrated.amountCents, 125);
  assert.equal(migrated.amount, undefined);
});
