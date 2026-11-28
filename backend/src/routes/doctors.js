const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const { User, DoctorProfile, Availability, Appointment, Consultation } = require('../models');
const { auth, requireVerified } = require('../middleware/auth');

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, path.join(__dirname, '../uploads')),
    filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
});

// GET /doctors/me — doctor's own profile
router.get('/me', auth, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: { exclude: ['otp','otpExpiry'] },
      include: [
        { model: DoctorProfile, as: 'doctorProfile' },
        { model: Availability, as: 'availability' },
      ],
    });
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /doctors/me/profile — update doctor profile
router.patch('/me/profile', auth, upload.single('profilePhoto'), async (req, res) => {
  try {
    const fields = ['specialization','qualifications','registrationNo','experience','bio','consultationFee','currency','languages'];
    const data = {};
    fields.forEach((f) => { if (req.body[f] !== undefined) data[f] = req.body[f]; });

    // Update user name/email if provided
    if (req.body.name) await req.user.update({ name: req.body.name });
    if (req.body.email) await req.user.update({ email: req.body.email });
    if (req.file) {
      await req.user.update({ profilePhoto: `/uploads/${req.file.filename}` });
    }

    let profile = await DoctorProfile.findOne({ where: { userId: req.user.id } });
    if (profile) {
      await profile.update(data);
    } else {
      profile = await DoctorProfile.create({ userId: req.user.id, ...data });
    }
    res.json(profile);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /doctors/me/availability — set weekly schedule
router.put('/me/availability', auth, async (req, res) => {
  try {
    const { schedule } = req.body;
    // schedule: [{ dayOfWeek, startTime, endTime, slotMinutes, isOff }]
    await Availability.destroy({ where: { doctorId: req.user.id } });
    const rows = schedule.map((s) => ({ ...s, doctorId: req.user.id }));
    await Availability.bulkCreate(rows);
    res.json({ message: 'Availability updated' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /doctors/me/appointments — upcoming appointments
router.get('/me/appointments', auth, async (req, res) => {
  try {
    const appointments = await Appointment.findAll({
      where: { doctorId: req.user.id },
      include: [{ model: User, as: 'patient', attributes: ['id','name','phone','email'] }],
      order: [['scheduledAt','ASC']],
    });
    res.json(appointments);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /doctors — list all verified doctors (for booking)
router.get('/', auth, async (req, res) => {
  try {
    const doctors = await User.findAll({
      where: { role: 'doctor', credentialStatus: 'approved' },
      attributes: ['id','name','email','profilePhoto','isOnline'],
      include: [{ model: DoctorProfile, as: 'doctorProfile' }],
    });
    res.json(doctors);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
