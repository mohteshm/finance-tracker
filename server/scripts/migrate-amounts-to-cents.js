require('dotenv').config();

const mongoose = require('mongoose');
const Budget = require('../models/Budget');
const RecurringTransaction = require('../models/RecurringTransaction');
const Transaction = require('../models/Transaction');
const connectDB = require('../config/db');
const { toMinorUnits } = require('../utils/money');

const models = [Transaction, Budget, RecurringTransaction];

async function migrateAmountFields() {
  const pendingWrites = [];

  for (const model of models) {
    const records = await model.collection.find({ amount: { $exists: true } }).toArray();
    const operations = records.map((record) => {
      const amountCents = toMinorUnits(record.amount);
      if (amountCents === null) {
        throw new Error(
          `${model.collection.name} document ${record._id} has an amount that cannot be represented in cents`,
        );
      }
      return {
        updateOne: {
          filter: { _id: record._id, amount: { $exists: true } },
          update: { $set: { amountCents }, $unset: { amount: '' } },
        },
      };
    });
    pendingWrites.push({ collection: model.collection, operations });
  }

  for (const { collection, operations } of pendingWrites) {
    for (let index = 0; index < operations.length; index += 500) {
      await collection.bulkWrite(operations.slice(index, index + 500), { ordered: true });
    }
    console.log(`Migrated ${operations.length} documents in ${collection.collectionName}`);
  }
}

async function runMigration() {
  await connectDB();
  await migrateAmountFields();
}

if (require.main === module) {
  runMigration()
    .catch((error) => {
      console.error('Amount migration failed:', error.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      await mongoose.disconnect();
    });
}

module.exports = { migrateAmountFields };
