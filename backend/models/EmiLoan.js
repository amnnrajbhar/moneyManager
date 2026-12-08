const mongoose = require('mongoose');

// A bank loan repaid by monthly EMIs (home, car, personal, ...).
// Balances are not stored: they are replayed from the terms + entries (see emi.js).
const entrySchema = new mongoose.Schema({
  kind: { type: String, enum: ['emi', 'prepayment'], required: true },
  amount: { type: Number, required: true, min: 0.01 },
  date: { type: Date, required: true },
  // Prepayments only: what to shrink afterwards
  mode: { type: String, enum: ['reduce_tenure', 'reduce_emi'] },
  // The expense created for this payment (keeps Cash balance correct)
  transactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction' },
  note: { type: String, default: '' }
}, { timestamps: true });

const emiLoanSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true, trim: true },
  type: {
    type: String,
    enum: ['home', 'car', 'personal', 'education', 'gold', 'other'],
    default: 'other'
  },
  lender: { type: String, default: '', trim: true },
  principal: { type: Number, required: true, min: 1 },
  annualRate: { type: Number, required: true, min: 0, max: 60 },
  tenureMonths: { type: Number, required: true, min: 1, max: 480 },
  /** Date of the first EMI. */
  startDate: { type: Date, required: true },
  /** EMIs paid before you started tracking here (no expenses created for them). */
  emisPaidBefore: { type: Number, default: 0, min: 0 },
  entries: { type: [entrySchema], default: [] }
}, { timestamps: true });

emiLoanSchema.index({ userId: 1 });

module.exports = mongoose.model('EmiLoan', emiLoanSchema);
