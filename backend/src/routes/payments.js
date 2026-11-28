const express = require('express');
const router = express.Router();
const { Payment, Appointment, User, DoctorProfile } = require('../models');
const { auth } = require('../middleware/auth');

// GET /payments — list for current user
router.get('/', auth, async (req, res) => {
  try {
    const where = req.user.role === 'patient'
      ? { patientId: req.user.id }
      : { doctorId: req.user.id };
    const payments = await Payment.findAll({ where, order: [['createdAt','DESC']] });
    res.json(payments);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /payments/demo-pay — mark a payment as paid (demo, no real Stripe)
router.post('/demo-pay', auth, async (req, res) => {
  try {
    const { paymentId, method } = req.body;
    const payment = await Payment.findByPk(paymentId);
    if (!payment) return res.status(404).json({ error: 'Payment not found' });
    await payment.update({
      status: 'paid',
      method: method || 'card',
      receiptUrl: `/receipts/${payment.id}`,
    });
    res.json(payment);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /payments/:id/insurance — mark insurance claimed
router.patch('/:id/insurance', auth, async (req, res) => {
  try {
    const payment = await Payment.findByPk(req.params.id);
    if (!payment) return res.status(404).json({ error: 'Not found' });
    await payment.update({ insuranceClaimed: true });
    res.json(payment);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
