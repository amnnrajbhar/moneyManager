const express = require('express');
const mongoose = require('mongoose');
const Portfolio = require('../models/Portfolio');
const auth = require('../middleware/auth');
const { cleanPortfolioItem, toPrice } = require('../validation');

const router = express.Router();

// Get all portfolio items for user
router.get('/', auth, async (req, res) => {
  try {
    const portfolioItems = await Portfolio.find({ userId: req.user._id });
    res.json(portfolioItems);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Add new portfolio item
router.post('/', auth, async (req, res) => {
  try {
    const { value, error } = cleanPortfolioItem(req.body);
    if (error) return res.status(400).json({ message: error });

    const portfolioItem = await Portfolio.create({ ...value, userId: req.user._id, priceUpdatedAt: new Date() });
    res.status(201).json(portfolioItem);
  } catch (error) {
    console.error('Portfolio creation error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Quick price update: { currentPrice }
router.patch('/:id/price', auth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Investment not found' });
    }
    const currentPrice = toPrice(req.body.currentPrice);
    if (currentPrice === null) {
      return res.status(400).json({ message: 'Current price must be 0 or more' });
    }

    const item = await Portfolio.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { currentPrice, priceUpdatedAt: new Date() },
      { new: true }
    );
    if (!item) return res.status(404).json({ message: 'Investment not found' });
    res.json(item);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Full edit (all fields re-checked)
router.put('/:id', auth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Investment not found' });
    }
    const item = await Portfolio.findOne({ _id: req.params.id, userId: req.user._id });
    if (!item) return res.status(404).json({ message: 'Investment not found' });

    const { value, error } = cleanPortfolioItem({ ...item.toObject(), ...req.body });
    if (error) return res.status(400).json({ message: error });

    const priceChanged = value.currentPrice !== item.currentPrice;
    item.set(value);
    if (priceChanged) item.priceUpdatedAt = new Date();
    await item.save();

    res.json(item);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete portfolio item
router.delete('/:id', auth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Investment not found' });
    }
    const item = await Portfolio.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    if (!item) return res.status(404).json({ message: 'Investment not found' });
    res.json({ message: 'Portfolio item deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;