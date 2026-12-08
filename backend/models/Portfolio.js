const mongoose = require('mongoose');

const portfolioSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  name: {
    type: String,
    required: true
  },
  type: {
    type: String,
    enum: ['stocks', 'mutual_funds', 'bonds', 'crypto', 'other'],
    required: true
  },
  quantity: {
    type: Number,
    required: true
  },
  buyPrice: {
    type: Number,
    required: true
  },
  currentPrice: {
    type: Number,
    required: true
  },
  date: {
    type: Date,
    default: Date.now
  },
  // When currentPrice was last set, so the app can flag stale prices.
  // No schema default on purpose: Mongoose would fill it into old documents
  // on read and make never-updated prices look fresh. Set it in the routes.
  priceUpdatedAt: {
    type: Date
  }
});

portfolioSchema.index({ userId: 1 });

module.exports = mongoose.model('Portfolio', portfolioSchema);