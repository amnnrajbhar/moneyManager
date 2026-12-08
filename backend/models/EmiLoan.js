const mongoose = require('mongoose');

// A bank loan repaid by monthly EMIs (home, car, personal, ...).
// Balances are not stored: they are replayed from the terms + entries (see emi.js).
const entrySchema = new mongoose.Schema({
  // emi / prepayment (your money) · credit (e.g. PMAY subsidy, not your money)
  // rate (floating rate change) · sync (match the bank's figures)
  kind: { type: String, enum: ['emi', 'prepayment', 'credit', 'rate', 'sync'], required: true },
  amount: {
    type: Number,
    min: 0.01,
    required: function () { return ['emi', 'prepayment', 'credit'].includes(this.kind); }
  },
  date: { type: Date, required: true },
  // prepayment/credit: reduce_tenure | reduce_emi · rate: keep_emi | keep_tenure
  mode: { type: String, enum: ['reduce_tenure', 'reduce_emi', 'keep_emi', 'keep_tenure'] },
  // rate + sync
  rate: { type: Number, min: 0, max: 60 },
  // sync only: what the bank shows
  balance: { type: Number, min: 0 },
  emi: { type: Number, min: 0 },
  remaining: { type: Number, min: 0, max: 600 },
  emisPaid: { type: Number, min: 0 },
  interestPaid: { type: Number, min: 0 },
  nextDue: { type: Date },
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
