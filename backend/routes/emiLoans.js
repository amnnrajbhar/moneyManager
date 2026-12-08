const express = require('express');
const mongoose = require('mongoose');
const EmiLoan = require('../models/EmiLoan');
const Transaction = require('../models/Transaction');
const auth = require('../middleware/auth');
const { cleanEmiLoan, toAmount, toDate, toText } = require('../validation');
const { replay, nextEmiAmount, emiFor, monthsFor } = require('../emi');

const router = express.Router();

async function findLoan(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(404).json({ message: 'Loan not found' });
    return null;
  }
  const loan = await EmiLoan.findOne({ _id: req.params.id, userId: req.user._id });
  if (!loan) res.status(404).json({ message: 'Loan not found' });
  return loan;
}

/** Creates the EMI expense so Cash balance and monthly spending stay correct. */
function createExpense(req, loan, amount, date, note) {
  return Transaction.create({
    userId: req.user._id,
    type: 'expense',
    category: 'EMI',
    amount,
    date,
    note
  });
}

// List loans
router.get('/', auth, async (req, res) => {
  try {
    const loans = await EmiLoan.find({ userId: req.user._id }).sort({ createdAt: -1 });
    res.json(loans);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Add a loan
router.post('/', auth, async (req, res) => {
  try {
    const { value, error } = cleanEmiLoan(req.body);
    if (error) return res.status(400).json({ message: error });
    const loan = await EmiLoan.create({ ...value, userId: req.user._id });
    res.status(201).json(loan);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Rename / change lender or type (terms stay fixed so history stays right)
router.put('/:id', auth, async (req, res) => {
  try {
    const loan = await findLoan(req, res);
    if (!loan) return;
    if (req.body.name !== undefined) {
      const name = toText(req.body.name, 80);
      if (!name) return res.status(400).json({ message: 'Give the loan a name' });
      loan.name = name;
    }
    if (req.body.lender !== undefined) loan.lender = toText(req.body.lender, 80);
    if (['home', 'car', 'personal', 'education', 'gold', 'other'].includes(req.body.type)) loan.type = req.body.type;
    await loan.save();
    res.json(loan);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete a loan (the EMI expenses already recorded stay: that money was really spent)
router.delete('/:id', auth, async (req, res) => {
  try {
    const loan = await findLoan(req, res);
    if (!loan) return;
    await loan.deleteOne();
    res.json({ message: 'Loan deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Pay the next EMI: { date } — the amount is worked out here from the schedule
router.post('/:id/emi', auth, async (req, res) => {
  try {
    const loan = await findLoan(req, res);
    if (!loan) return;

    const state = replay(loan);
    if (state.balance <= 0) return res.status(400).json({ message: 'This loan is already fully repaid' });

    const date = toDate(req.body.date) || new Date();
    const amount = nextEmiAmount(state);
    const number = state.emisPaid + 1;

    const expense = await createExpense(req, loan, amount, date, `${loan.name} · EMI ${number}`);
    loan.entries.push({ kind: 'emi', amount, date, transactionId: expense._id });
    try {
      await loan.save();
    } catch (err) {
      await Transaction.deleteOne({ _id: expense._id }); // keep both sides consistent
      throw err;
    }
    res.status(201).json(loan);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Prepay: { amount, date, mode: 'reduce_tenure' | 'reduce_emi', note? }
router.post('/:id/prepay', auth, async (req, res) => {
  try {
    const loan = await findLoan(req, res);
    if (!loan) return;

    const amount = toAmount(req.body.amount);
    if (amount === null) return res.status(400).json({ message: 'Prepayment must be greater than 0' });
    const mode = req.body.mode === 'reduce_emi' ? 'reduce_emi' : 'reduce_tenure';
    const date = toDate(req.body.date) || new Date();

    const state = replay(loan);
    if (state.balance <= 0) return res.status(400).json({ message: 'This loan is already fully repaid' });
    if (amount > state.balance) {
      return res.status(400).json({ message: `Only ₹${state.balance} is outstanding` });
    }

    const note = toText(req.body.note, 200);
    const expense = await createExpense(req, loan, amount, date, `${loan.name} · Prepayment${note ? ' · ' + note : ''}`);
    loan.entries.push({ kind: 'prepayment', amount, date, mode, note, transactionId: expense._id });
    try {
      await loan.save();
    } catch (err) {
      await Transaction.deleteOne({ _id: expense._id });
      throw err;
    }
    res.status(201).json(loan);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Subsidy / credit to the loan (e.g. PMAY): lowers principal, NOT an expense.
// { amount, date, mode: 'reduce_tenure' | 'reduce_emi', note? }
router.post('/:id/credit', auth, async (req, res) => {
  try {
    const loan = await findLoan(req, res);
    if (!loan) return;
    const amount = toAmount(req.body.amount);
    if (amount === null) return res.status(400).json({ message: 'Amount must be greater than 0' });
    const state = replay(loan);
    if (state.balance <= 0) return res.status(400).json({ message: 'This loan is already fully repaid' });
    if (amount > state.balance) return res.status(400).json({ message: `Only ₹${state.balance} is outstanding` });

    loan.entries.push({
      kind: 'credit',
      amount,
      date: toDate(req.body.date) || new Date(),
      mode: req.body.mode === 'reduce_emi' ? 'reduce_emi' : 'reduce_tenure',
      note: toText(req.body.note, 200)
    });
    await loan.save();
    res.status(201).json(loan);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Floating rate changed: { annualRate, date, mode: 'keep_emi' (tenure changes) | 'keep_tenure' (EMI changes) }
router.post('/:id/rate', auth, async (req, res) => {
  try {
    const loan = await findLoan(req, res);
    if (!loan) return;
    const rate = Number(req.body.annualRate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 60) {
      return res.status(400).json({ message: 'Interest rate must be between 0 and 60%' });
    }
    const mode = req.body.mode === 'keep_tenure' ? 'keep_tenure' : 'keep_emi';
    const state = replay(loan);
    if (mode === 'keep_emi' && !Number.isFinite(monthsFor(state.balance, state.emi, rate))) {
      return res.status(400).json({ message: 'At this rate the current EMI would not cover the interest. Choose "change EMI" instead.' });
    }
    loan.entries.push({ kind: 'rate', rate: Math.round(rate * 1000) / 1000, mode, date: toDate(req.body.date) || new Date() });
    await loan.save();
    res.status(201).json(loan);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Match the bank: { balance, annualRate, emi?, remaining?, nextDue?, emisPaid?, interestPaid?, date? }
// EMI or EMIs-left may be left out; the missing one is worked out from the others.
router.post('/:id/sync', auth, async (req, res) => {
  try {
    const loan = await findLoan(req, res);
    if (!loan) return;

    const balance = toAmount(req.body.balance, { allowZero: true });
    if (balance === null) return res.status(400).json({ message: 'Enter the outstanding principal from your bank' });
    if (balance > loan.principal * 1.5) return res.status(400).json({ message: 'Outstanding looks too high for this loan' });

    const rate = Number(req.body.annualRate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 60) {
      return res.status(400).json({ message: 'Interest rate must be between 0 and 60%' });
    }

    const optInt = (v, max) => {
      if (v === undefined || v === null || v === '') return undefined;
      const n = Number(v);
      return Number.isInteger(n) && n >= 0 && n <= max ? n : null;
    };
    let remaining = optInt(req.body.remaining, 600);
    if (remaining === null) return res.status(400).json({ message: 'EMIs left must be a whole number' });
    const emisPaid = optInt(req.body.emisPaid, 600);
    if (emisPaid === null) return res.status(400).json({ message: 'EMIs paid must be a whole number' });

    let emi;
    if (req.body.emi !== undefined && req.body.emi !== null && req.body.emi !== '') {
      emi = toAmount(req.body.emi);
      if (emi === null) return res.status(400).json({ message: 'EMI must be greater than 0' });
    }

    const current = replay(loan);
    if (balance > 0) {
      if (emi === undefined && remaining === undefined) emi = current.emi;
      if (emi === undefined) emi = emiFor(balance, rate, remaining);
      if (remaining === undefined) {
        remaining = monthsFor(balance, emi, rate);
        if (!Number.isFinite(remaining)) {
          return res.status(400).json({ message: "That EMI doesn't cover the monthly interest — check the EMI or rate" });
        }
      }
      if (remaining < 1) return res.status(400).json({ message: 'EMIs left must be at least 1' });
    } else {
      emi = 0;
      remaining = 0;
    }

    let interestPaid;
    if (req.body.interestPaid !== undefined && req.body.interestPaid !== null && req.body.interestPaid !== '') {
      interestPaid = toAmount(req.body.interestPaid, { allowZero: true });
      if (interestPaid === null) return res.status(400).json({ message: 'Interest paid must be 0 or more' });
    }

    loan.entries.push({
      kind: 'sync',
      date: toDate(req.body.date) || new Date(),
      balance,
      rate: Math.round(rate * 1000) / 1000,
      emi,
      remaining,
      emisPaid,
      interestPaid,
      nextDue: toDate(req.body.nextDue) || undefined,
      note: toText(req.body.note, 200)
    });
    await loan.save();
    res.status(201).json(loan);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Undo a payment: removes the entry and its expense
router.delete('/:id/entries/:entryId', auth, async (req, res) => {
  try {
    const loan = await findLoan(req, res);
    if (!loan) return;
    const entry = loan.entries.id(req.params.entryId);
    if (!entry) return res.status(404).json({ message: 'Payment not found' });

    const transactionId = entry.transactionId;
    entry.deleteOne();
    await loan.save();
    if (transactionId) {
      await Transaction.deleteOne({ _id: transactionId, userId: req.user._id });
    }
    res.json(loan);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
