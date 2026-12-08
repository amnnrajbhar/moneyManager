const mongoose = require('mongoose');

// Cash the user had before their first recorded transaction.
// Current cash = openingBalance + all transaction cash flows.
const userBalanceSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
  },
  openingBalance: {
    type: Number,
    default: 0
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('UserBalance', userBalanceSchema);
