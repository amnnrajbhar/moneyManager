const express = require('express');
const UserBalance = require('../models/UserBalance');
const auth = require('../middleware/auth');

const router = express.Router();

// Get the user's opening balance
router.get('/', auth, async (req, res) => {
  try {
    const userBalance = await UserBalance.findOne({ userId: req.user._id });
    res.json({ openingBalance: userBalance ? userBalance.openingBalance : 0 });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Set the user's opening balance
router.put('/', auth, async (req, res) => {
  try {
    const openingBalance = Number(req.body.openingBalance);
    if (!Number.isFinite(openingBalance)) {
      return res.status(400).json({ message: 'openingBalance must be a number' });
    }

    const userBalance = await UserBalance.findOneAndUpdate(
      { userId: req.user._id },
      { openingBalance: Math.round(openingBalance * 100) / 100, updatedAt: new Date() },
      { upsert: true, new: true }
    );
    res.json({ openingBalance: userBalance.openingBalance });
  } catch (error) {
    res.status(400).json({ message: 'Error updating balance' });
  }
});

module.exports = router;
