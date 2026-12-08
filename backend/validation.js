const mongoose = require('mongoose');

// Shared input checks. Each clean* function returns { value } or { error }.
// Only known fields are copied, so clients can never set userId, settled, etc.

const TRANSACTION_TYPES = ['income', 'expense', 'Borrowed'];
const LOAN_CATEGORIES = ['Borrowed Money', 'Lent Money'];
const PORTFOLIO_TYPES = ['stocks', 'mutual_funds', 'bonds', 'crypto', 'other'];
const MAX_AMOUNT = 1e12;

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

function toAmount(raw, { allowZero = false } = {}) {
  const n = typeof raw === 'string' ? Number(raw.replace(/,/g, '').trim()) : Number(raw);
  if (raw === '' || raw === null || raw === undefined || !Number.isFinite(n)) return null;
  if (allowZero ? n < 0 : n <= 0) return null;
  if (n > MAX_AMOUNT) return null;
  return round2(n);
}

function toDate(raw) {
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toText(raw, max) {
  if (raw === undefined || raw === null) return '';
  return String(raw).trim().slice(0, max);
}

/**
 * Validates a full transaction (for create, or existing + changes for update).
 * userId is used to make sure a linked person belongs to the same user.
 */
async function cleanTransaction(input, userId) {
  const type = input.type;
  if (!TRANSACTION_TYPES.includes(type)) {
    return { error: 'Type must be income, expense or Borrowed' };
  }

  const amount = toAmount(input.amount);
  if (amount === null) return { error: 'Amount must be a number greater than 0' };

  const category = toText(input.category, 100);
  if (!category) return { error: 'Category is required' };

  const isLoan = type === 'Borrowed';
  if (isLoan && !LOAN_CATEGORIES.includes(category)) {
    return { error: 'Loan category must be "Borrowed Money" or "Lent Money"' };
  }
  if (!isLoan && LOAN_CATEGORIES.includes(category)) {
    return { error: 'Use the Borrowed type for loans' };
  }

  const date = toDate(input.date);
  if (!date) return { error: 'A valid date is required' };

  const value = { type, amount, category, date, note: toText(input.note, 500) };

  if (isLoan) {
    const person = input.person ? String(input.person) : '';
    if (!mongoose.isValidObjectId(person)) return { error: 'Please choose who the loan is with' };
    const Person = mongoose.model('Person');
    if (!(await Person.exists({ _id: person, userId }))) return { error: 'Person not found' };
    value.person = person;
  }

  return { value };
}

function cleanPerson(input, { partial = false } = {}) {
  const value = {};
  if (!partial || input.name !== undefined) {
    value.name = toText(input.name, 100);
    if (!value.name) return { error: 'Name is required' };
  }
  if (!partial || input.relation !== undefined) {
    value.relation = toText(input.relation, 50);
    if (!value.relation) return { error: 'Relation is required' };
  }
  if (!partial || input.mobile !== undefined) {
    value.mobile = toText(input.mobile, 20);
    if (value.mobile && !/^\+?[\d\s-]{7,20}$/.test(value.mobile)) {
      return { error: 'Mobile number looks invalid' };
    }
  }
  return { value };
}

function cleanPortfolioItem(input) {
  const name = toText(input.name, 100);
  if (!name) return { error: 'Name is required' };
  if (!PORTFOLIO_TYPES.includes(input.type)) return { error: 'Invalid investment type' };

  const quantity = toAmount(input.quantity);
  if (quantity === null) return { error: 'Quantity must be greater than 0' };
  const buyPrice = toAmount(input.buyPrice, { allowZero: true });
  if (buyPrice === null) return { error: 'Buy price must be 0 or more' };
  const currentPrice = toAmount(input.currentPrice, { allowZero: true });
  if (currentPrice === null) return { error: 'Current price must be 0 or more' };

  const date = input.date ? toDate(input.date) : new Date();
  if (!date) return { error: 'Invalid date' };

  return { value: { name, type: input.type, quantity, buyPrice, currentPrice, date } };
}

function cleanRepayment(input) {
  const amount = toAmount(input.amount);
  if (amount === null) return { error: 'Repayment must be a number greater than 0' };
  const date = toDate(input.date);
  if (!date) return { error: 'A valid repayment date is required' };
  return { value: { amount, date, note: toText(input.note, 200) } };
}

const EMI_LOAN_TYPES = ['home', 'car', 'personal', 'education', 'gold', 'other'];

/** New EMI loan: terms are checked once and then fixed. */
function cleanEmiLoan(input) {
  const name = toText(input.name, 80);
  if (!name) return { error: 'Give the loan a name' };
  const type = EMI_LOAN_TYPES.includes(input.type) ? input.type : 'other';

  const principal = toAmount(input.principal);
  if (principal === null) return { error: 'Loan amount must be greater than 0' };

  const annualRate = Number(input.annualRate);
  if (!Number.isFinite(annualRate) || annualRate < 0 || annualRate > 60) {
    return { error: 'Interest rate must be between 0 and 60%' };
  }

  const tenureMonths = Number(input.tenureMonths);
  if (!Number.isInteger(tenureMonths) || tenureMonths < 1 || tenureMonths > 480) {
    return { error: 'Tenure must be 1 to 480 months (40 years)' };
  }

  const startDate = toDate(input.startDate);
  if (!startDate) return { error: 'Choose the first EMI date' };

  const emisPaidBefore = input.emisPaidBefore === undefined || input.emisPaidBefore === '' ? 0 : Number(input.emisPaidBefore);
  if (!Number.isInteger(emisPaidBefore) || emisPaidBefore < 0 || emisPaidBefore >= tenureMonths) {
    return { error: 'EMIs already paid must be a whole number below the tenure' };
  }

  return {
    value: {
      name, type, lender: toText(input.lender, 80), principal,
      annualRate: Math.round(annualRate * 1000) / 1000, tenureMonths, startDate, emisPaidBefore
    }
  };
}

/** A price: number >= 0, or null if invalid. */
const toPrice = (raw) => toAmount(raw, { allowZero: true });

module.exports = {
  cleanTransaction, cleanPerson, cleanPortfolioItem, cleanRepayment, cleanEmiLoan,
  toPrice, toAmount, toDate, toText, round2
};
