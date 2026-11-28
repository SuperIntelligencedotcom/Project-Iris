const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const { User } = require('../models');

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, '../uploads')),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

const DEMO_OTP = '123456';

// POST /auth/request-otp — always sets demo OTP silently
router.post('/request-otp', async (req, res) => {
  try {
    const { phone } = req.body;
    if (!phone) return res.status(400).json({ error: 'Phone number required' });

    let user = await User.findOne({ where: { phone } });
    const isNewUser = !user || !user.name || user.name === 'New User';

    if (!user) {
      user = await User.create({ phone, name: 'New User', otp: DEMO_OTP, otpExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000) });
    } else {
      await user.update({ otp: DEMO_OTP, otpExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000) });
    }

    res.json({ message: 'ok', isNewUser });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /auth/verify-otp
router.post('/verify-otp', async (req, res) => {
  try {
    const { phone, otp } = req.body;
    const user = await User.findOne({ where: { phone } });

    if (!user) return res.status(404).json({ error: 'User not found' });
    if (otp !== DEMO_OTP) return res.status(400).json({ error: 'Invalid code' });

    await user.update({ otp: null, otpExpiry: null });

    const token = jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET || 'dev_secret', { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, name: user.name, role: user.role, language: user.language, credentialStatus: user.credentialStatus } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /auth/complete-profile  (called after first login)
router.post('/complete-profile', upload.single('credential'), async (req, res) => {
  try {
    const { phone, name, role, language, specialization, licenseNumber } = req.body;
    const user = await User.findOne({ where: { phone } });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const updateData = { name, role: role || 'patient', language: language || 'en' };
    if (specialization) updateData.specialization = specialization;
    if (licenseNumber) updateData.licenseNumber = licenseNumber;

    // If medical role, require credential upload
    if (['doctor', 'nurse', 'health_worker'].includes(role)) {
      if (req.file) {
        updateData.credentialUrl = req.file.path;
        updateData.credentialStatus = 'pending';
      } else if (!user.credentialUrl) {
        return res.status(400).json({ error: 'Medical credential document required' });
      }
    } else {
      updateData.credentialStatus = 'approved'; // patients don't need verification
    }

    await user.update(updateData);
    const token = jwt.sign({ id: user.id, role: updateData.role }, process.env.JWT_SECRET || 'dev_secret', { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, name, role: updateData.role, language: updateData.language, credentialStatus: updateData.credentialStatus } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
