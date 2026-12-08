const express = require('express');
const mongoose = require('mongoose');
const Transaction = require('../models/Transaction');
const auth = require('../middleware/auth');
const { cleanTransaction, cleanRepayment } = require('../validation');
const { upgradeLegacySettlement, repaidAmount, outstandingAmount, refreshSettled } = require('../loans');

const router = express.Router();

// Get transactions (optionally one month: ?month=1-12&year=YYYY)
router.get('/', auth, async (req, res) => {
  try {
    const filter = { userId: req.user._id };

    if (req.query.month || req.query.year) {
      const month = Number(req.query.month);
      const year = Number(req.query.year);
      if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year)) {
        return res.status(400).json({ message: 'month must be 1-12 and year a number' });
      }
      // Dates are stored as calendar days at UTC midnight, so use UTC bounds
      // and "< first day of next month" so the last day is fully included.
      filter.date = {
        $gte: new Date(Date.UTC(year, month - 1, 1)),
        $lt: new Date(Date.UTC(year, month, 1))
      };
    }

    const transactions = await Transaction.find(filter).sort({ date: -1, createdAt: -1 });
    res.json(transactions);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Add transaction
router.post('/', auth, async (req, res) => {
  try {
    const { value, error } = await cleanTransaction(req.body, req.user._id);
    if (error) return res.status(400).json({ message: error });

    const transaction = await Transaction.create({ ...value, userId: req.user._id });
    res.status(201).json(transaction);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Update transaction (changes are merged onto the saved one, then fully re-checked)
router.put('/:id', auth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Transaction not found' });
    }
    const transaction = await Transaction.findOne({ _id: req.params.id, userId: req.user._id });
    if (!transaction) {
      return res.status(404).json({ message: 'Transaction not found' });
    }

    const merged = { ...transaction.toObject(), ...req.body };
    const { value, error } = await cleanTransaction(merged, req.user._id);
    if (error) return res.status(400).json({ message: error });

    if (value.type === 'Borrowed') {
      upgradeLegacySettlement(transaction);
      const repaid = repaidAmount(transaction);
      if (value.amount < repaid) {
        return res.status(400).json({ message: `₹${repaid} has already been repaid, so the amount can't be lower than that` });
      }
    }

    transaction.set(value);
    if (value.type === 'Borrowed') {
      refreshSettled(transaction);
    } else {
      // No longer a loan: drop loan-only data
      transaction.person = undefined;
      transaction.repayments = [];
      transaction.settled = false;
      transaction.settledAt = undefined;
    }
    await transaction.save();

    res.json(transaction);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

/** Loads one of the user's loans, or sends the error response and returns null. */
async function findLoan(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(404).json({ message: 'Loan not found' });
    return null;
  }
  const loan = await Transaction.findOne({ _id: req.params.id, userId: req.user._id });
  if (!loan) {
    res.status(404).json({ message: 'Loan not found' });
    return null;
  }
  if (loan.type !== 'Borrowed') {
    res.status(400).json({ message: 'Only loans can have repayments' });
    return null;
  }
  upgradeLegacySettlement(loan);
  return loan;
}

// Record a (partial) repayment: { amount, date, note? }
router.post('/:id/repayments', auth, async (req, res) => {
  try {
    const loan = await findLoan(req, res);
    if (!loan) return;

    const { value, error } = cleanRepayment(req.body);
    if (error) return res.status(400).json({ message: error });

    const left = outstandingAmount(loan);
    if (left === 0) {
      return res.status(400).json({ message: 'This loan is already fully paid back' });
    }
    if (value.amount > left) {
      return res.status(400).json({ message: `Only ₹${left} is left on this loan` });
    }
    if (value.date.toISOString().slice(0, 10) < loan.date.toISOString().slice(0, 10)) {
      return res.status(400).json({ message: 'A repayment cannot be before the loan date' });
    }

    loan.repayments.push(value);
    refreshSettled(loan);
    await loan.save();
    res.status(201).json(loan);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Remove a repayment (e.g. entered by mistake)
router.delete('/:id/repayments/:repaymentId', auth, async (req, res) => {
  try {
    const loan = await findLoan(req, res);
    if (!loan) return;

    const repayment = loan.repayments.id(req.params.repaymentId);
    if (!repayment) return res.status(404).json({ message: 'Repayment not found' });

    repayment.deleteOne();
    refreshSettled(loan);
    await loan.save();
    res.json(loan);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete transaction
router.delete('/:id', auth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Transaction not found' });
    }
    const transaction = await Transaction.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id
    });

    if (!transaction) {
      return res.status(404).json({ message: 'Transaction not found' });
    }

    res.json({ message: 'Transaction deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
