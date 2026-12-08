const mongoose = require('mongoose');

const repaymentSchema = new mongoose.Schema({
  amount: {
    type: Number,
    required: true,
    min: 0.01
  },
  date: {
    type: Date,
    required: true
  },
  note: {
    type: String,
    default: ''
  }
}, { timestamps: true });

const transactionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0.01
  },
  category: {
    type: String,
    required: true
  },
  type: {
    type: String,
    enum: ['income', 'expense', 'Borrowed'],
    required: true
  },
  person: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Person',
    required: function() {
      return this.type === 'Borrowed';
    }
  },
  date: {
    type: Date,
    required: true
  },
  note: {
    type: String,
    default: ''
  },
  // Loans only (type 'Borrowed'): money paid back so far, in parts.
  // Each repayment moves cash on its own date.
  repayments: {
    type: [repaymentSchema],
    default: []
  },
  // Derived from repayments (kept for fast queries): fully paid back, and when.
  // Old loans may have settled=true with no repayments: treated as one full
  // repayment on settledAt (see loans.js).
  settled: {
    type: Boolean,
    default: false
  },
  settledAt: {
    type: Date
  }
}, { timestamps: true });

transactionSchema.index({ userId: 1, date: -1 });

module.exports = mongoose.model('Transaction', transactionSchema);