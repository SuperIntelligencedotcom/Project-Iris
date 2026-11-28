const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const { User, PatientProfile, Consultation, Prescription, Referral, TestResult, Payment, Appointment, Vital } = require('../models');
const { auth, canReadPatient } = require('../middleware/auth');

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
/**
 * GET /patients/me/vitals
 *
 * Latest reading of each kind, plus the series behind it so the dashboard
 * can draw a trend rather than a lone number.
 */
router.get('/me/vitals', auth, async (req, res) => {
  try {
    const rows = await Vital.findAll({
      where: { patientId: req.user.id },
      order: [['recordedAt', 'ASC']],
    });

    const byKind = {};
    rows.forEach((v) => {
      (byKind[v.kind] = byKind[v.kind] || []).push({
        value: v.value, secondary: v.secondary, display: v.display,
        status: v.status, recordedAt: v.recordedAt,
      });
    });

    const LABELS = {
      blood_pressure: { label: 'Blood pressure', unit: 'mmHg' },
      blood_sugar:    { label: 'Blood sugar',    unit: 'mmol/L' },
      weight:         { label: 'Weight',         unit: 'kg' },
      heart_rate:     { label: 'Heart rate',     unit: 'bpm' },
      oxygen:         { label: 'Oxygen',         unit: '%' },
      temperature:    { label: 'Temperature',    unit: '°C' },
    };

    res.json(Object.entries(byKind).map(([kind, series]) => {
      const latest = series[series.length - 1];
      const previous = series[series.length - 2];
      return {
        kind,
        label: LABELS[kind]?.label || kind,
        unit: LABELS[kind]?.unit || '',
        display: latest.display,
        status: latest.status,
        // Which way it is moving, so the tile can say so in words
        direction: !previous ? 'steady'
          : latest.value > previous.value ? 'up'
          : latest.value < previous.value ? 'down' : 'steady',
        recordedAt: latest.recordedAt,
        series: series.map((s) => ({ v: s.value, at: s.recordedAt })),
      };
    }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Reading another person's record is clinician-only; a patient reaching here
// with someone else's UUID gets a 403 rather than their chart.
router.get('/:patientId', auth, canReadPatient, async (req, res) => {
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
router.get('/:patientId/full-history', auth, canReadPatient, async (req, res) => {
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
