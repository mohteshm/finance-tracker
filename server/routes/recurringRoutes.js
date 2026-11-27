const express = require('express');
const {
  createRecurringTransaction,
  deleteRecurringTransaction,
  listRecurringTransactions,
  updateRecurringTransaction,
} = require('../controllers/recurringController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);
router.route('/').get(listRecurringTransactions).post(createRecurringTransaction);
router.route('/:id').patch(updateRecurringTransaction).delete(deleteRecurringTransaction);

module.exports = router;
