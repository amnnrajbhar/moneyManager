const express = require('express');
const mongoose = require('mongoose');
const Person = require('../models/Person');
const Transaction = require('../models/Transaction');
const auth = require('../middleware/auth');
const { cleanPerson } = require('../validation');

const router = express.Router();

// Get all people for user
router.get('/', auth, async (req, res) => {
  try {
    const people = await Person.find({ userId: req.user._id }).sort({ createdAt: -1 });
    res.json(people);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Add new person
router.post('/', auth, async (req, res) => {
  try {
    const { value, error } = cleanPerson(req.body);
    if (error) return res.status(400).json({ message: error });

    const person = await Person.create({ ...value, userId: req.user._id });
    res.status(201).json(person);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete person (blocked while they still have pending loans)
router.delete('/:id', auth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Person not found' });
    }
    const person = await Person.findOne({ _id: req.params.id, userId: req.user._id });
    if (!person) {
      return res.status(404).json({ message: 'Person not found' });
    }

    const pending = await Transaction.countDocuments({
      userId: req.user._id,
      person: person._id,
      type: 'Borrowed',
      settled: { $ne: true }
    });
    if (pending > 0) {
      return res.status(409).json({
        message: `${person.name} still has ${pending} pending loan${pending > 1 ? 's' : ''}. Settle or delete them first.`
      });
    }

    await person.deleteOne();
    res.json({ message: 'Person deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Update person
router.put('/:id', auth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Person not found' });
    }
    const { value, error } = cleanPerson(req.body, { partial: true });
    if (error) return res.status(400).json({ message: error });

    const person = await Person.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      value,
      { new: true, runValidators: true }
    );
    if (!person) {
      return res.status(404).json({ message: 'Person not found' });
    }
    res.json(person);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
