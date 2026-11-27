const express = require('express');
const {
  createBudget,
  deleteBudget,
  getBudgets,
  updateBudget,
} = require('../controllers/budgetController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);
router.route('/').get(getBudgets).post(createBudget);
router.route('/:id').patch(updateBudget).delete(deleteBudget);

module.exports = router;
