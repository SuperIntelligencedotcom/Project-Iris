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

// Generate a 6-digit OTP
function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// Send OTP via Africa's Talking (SMS) or just log in dev
async function sendOTP(phone, otp) {
  if (process.env.AT_API_KEY && process.env.AT_USERNAME) {
    try {
      const AfricasTalking = require('africastalking');
      const at = AfricasTalking({ apiKey: process.env.AT_API_KEY, username: process.env.AT_USERNAME });
      await at.SMS.send({ to: [phone], message: `Your Telemedicine OTP is: ${otp}. Valid for 10 minutes.`, from: process.env.AT_SENDER_ID });
    } catch (err) {
      console.error('SMS send error:', err.message);
    }
  } else {
    // Dev mode: log to console
    console.log(`\n📱 OTP for ${phone}: ${otp}\n`);
  }
}

// POST /auth/request-otp
router.post('/request-otp', async (req, res) => {
  try {
    const { phone } = req.body;
    if (!phone) return res.status(400).json({ error: 'Phone number required' });

    const otp = generateOTP();
    const otpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 min

    let user = await User.findOne({ where: { phone } });
    if (!user) {
      user = await User.create({ phone, name: 'New User', otp, otpExpiry });
    } else {
      await user.update({ otp, otpExpiry });
    }

    await sendOTP(phone, otp);
    res.json({ message: 'OTP sent', isNewUser: !user.name || user.name === 'New User' });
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
    if (user.otp !== otp) return res.status(400).json({ error: 'Invalid OTP' });
    if (new Date() > user.otpExpiry) return res.status(400).json({ error: 'OTP expired' });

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
