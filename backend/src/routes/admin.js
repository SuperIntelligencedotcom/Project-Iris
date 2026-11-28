const express = require('express');
const router = express.Router();
const { User } = require('../models');
const { auth, requireRole } = require('../middleware/auth');

// GET /admin/pending-credentials — list all medical staff awaiting verification
router.get('/pending-credentials', auth, requireRole('admin'), async (req, res) => {
  try {
    const users = await User.findAll({
      where: { credentialStatus: 'pending' },
      attributes: ['id', 'name', 'phone', 'role', 'specialization', 'licenseNumber', 'credentialUrl', 'createdAt'],
    });
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /admin/verify/:userId — approve or reject credential
router.patch('/verify/:userId', auth, requireRole('admin'), async (req, res) => {
  try {
    const { status } = req.body; // 'approved' or 'rejected'
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Status must be approved or rejected' });
    }
    const user = await User.findByPk(req.params.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    await user.update({ credentialStatus: status, verified: status === 'approved' });
    res.json({ message: `User ${status}`, user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /admin/users — all users
router.get('/users', auth, requireRole('admin'), async (req, res) => {
  try {
    const users = await User.findAll({ attributes: { exclude: ['otp', 'otpExpiry'] } });
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
