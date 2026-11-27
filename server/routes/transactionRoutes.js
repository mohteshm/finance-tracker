const express = require('express');
const {
  createTransaction,
  deleteTransaction,
  exportTransactions,
  getTransaction,
  listTransactions,
  updateTransaction,
} = require('../controllers/transactionController');
const { getAnalytics } = require('../controllers/analyticsController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);
router.get('/analytics', getAnalytics);
router.get('/export.csv', exportTransactions);
router.route('/').get(listTransactions).post(createTransaction);
router.route('/:id').get(getTransaction).patch(updateTransaction).delete(deleteTransaction);

module.exports = router;
