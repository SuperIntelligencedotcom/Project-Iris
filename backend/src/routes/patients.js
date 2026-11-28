const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const { User, PatientProfile, Consultation, Prescription, Referral, TestResult, Payment, Appointment } = require('../models');
const { auth } = require('../middleware/auth');

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, path.join(__dirname, '../uploads')),
    filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
});

// GET /patients/me — full profile
router.get('/me', auth, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: { exclude: ['otp','otpExpiry'] },
      include: [{ model: PatientProfile, as: 'patientProfile' }],
    });
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /patients/me — update personal details
router.patch('/me', auth, async (req, res) => {
  try {
    const { name, email, language, consentGiven } = req.body;
    const updates = {};
    if (name) updates.name = name;
    if (email) updates.email = email;
    if (language) updates.language = language;
    if (consentGiven !== undefined) {
      updates.consentGiven = consentGiven;
      if (consentGiven) updates.consentDate = new Date();
    }
    await req.user.update(updates);
    res.json(req.user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /patients/me/profile — update medical profile
router.patch('/me/profile', auth, async (req, res) => {
  try {
    const fields = ['dateOfBirth','gender','address','emergencyContact','emergencyPhone',
      'bloodType','allergies','existingConditions','currentMedications',
      'previousOperations','relevantHistory','insuranceProvider','insuranceNumber',
      'nearestHospital','latitude','longitude'];

    let profile = await PatientProfile.findOne({ where: { userId: req.user.id } });
    const data = {};
    fields.forEach((f) => { if (req.body[f] !== undefined) data[f] = req.body[f]; });

    if (profile) {
      await profile.update(data);
    } else {
      profile = await PatientProfile.create({ userId: req.user.id, ...data });
    }
    res.json(profile);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /patients/me/records — full medical records
router.get('/me/records', auth, async (req, res) => {
  try {
    const consultations = await Consultation.findAll({
      where: { patientId: req.user.id },
      include: [
        { model: require('../models').User, as: 'doctor', attributes: ['id','name'] },
        { model: Prescription },
        { model: Referral },
      ],
      order: [['createdAt','DESC']],
    });
    const testResults = await TestResult.findAll({ where: { patientId: req.user.id }, order: [['date','DESC']] });
    res.json({ consultations, testResults });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /patients/me/prescriptions
router.get('/me/prescriptions', auth, async (req, res) => {
  try {
    const prescriptions = await Prescription.findAll({
      where: { patientId: req.user.id },
      order: [['createdAt','DESC']],
    });
    res.json(prescriptions);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /patients/me/payments
router.get('/me/payments', auth, async (req, res) => {
  try {
    const payments = await Payment.findAll({
      where: { patientId: req.user.id },
      order: [['createdAt','DESC']],
    });
    res.json(payments);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /patients/me/test-results — patient uploads test result
router.post('/me/test-results', auth, upload.single('file'), async (req, res) => {
  try {
    const { testName, result, date, consultationId } = req.body;
    const testResult = await TestResult.create({
      patientId: req.user.id,
      consultationId: consultationId || null,
      testName,
      result,
      date: date || new Date().toISOString().slice(0,10),
      fileUrl: req.file ? `/uploads/${req.file.filename}` : null,
      uploadedBy: req.user.id,
    });
    res.status(201).json(testResult);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /patients/:patientId — doctor views a patient
router.get('/:patientId', auth, async (req, res) => {
  try {
    const patient = await User.findByPk(req.params.patientId, {
      attributes: { exclude: ['otp','otpExpiry'] },
      include: [{ model: PatientProfile, as: 'patientProfile' }],
    });
    if (!patient) return res.status(404).json({ error: 'Patient not found' });
    res.json(patient);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /patients/:patientId/full-history — doctor views full history
router.get('/:patientId/full-history', auth, async (req, res) => {
  try {
    const consultations = await Consultation.findAll({
      where: { patientId: req.params.patientId },
      include: [
        { model: require('../models').User, as: 'doctor', attributes: ['id','name'] },
        { model: Prescription },
        { model: Referral },
      ],
      order: [['createdAt','DESC']],
    });
    const testResults = await TestResult.findAll({ where: { patientId: req.params.patientId } });
    const patient = await User.findByPk(req.params.patientId, {
      include: [{ model: PatientProfile, as: 'patientProfile' }],
      attributes: { exclude: ['otp','otpExpiry'] },
    });
    res.json({ patient, consultations, testResults });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
