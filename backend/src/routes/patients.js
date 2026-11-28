const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const {
  User, PatientProfile, Consultation, Prescription, Referral, TestResult,
  Payment, Appointment, Vital, CaregiverLink,
} = require('../models');
const { auth, canReadPatient, requirePatient } = require('../middleware/auth');
const { audit } = require('../services/audit');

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
      'emergencyNumber', 'bloodType','allergies','existingConditions','currentMedications',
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

// ─── Explicit caregiver / community-worker access ─────────────────────────────
// Never inferred from a shared phone. A patient nominates a by-phone account;
// the link is revocable and is the only way another account sees their record.

router.post('/caregivers', auth, requirePatient, async (req, res) => {
  try {
    const phone = String(req.body.phone || '').trim();
    if (!phone) return res.status(400).json({ error: 'Enter the caregiver phone number' });
    const caregiver = await User.findOne({ where: { phone } });
    if (!caregiver) return res.status(404).json({ error: 'No account with that phone number' });
    if (caregiver.id === req.user.id) return res.status(400).json({ error: 'You are already yourself' });

    const [link, created] = await CaregiverLink.findOrCreate({
      where: { patientId: req.user.id, caregiverId: caregiver.id },
      defaults: { status: 'active', note: String(req.body.note || '').slice(0, 120) },
    });
    if (!created) await link.update({ status: 'active' });

    const proxyFor = Array.isArray(caregiver.proxyFor) ? [...caregiver.proxyFor] : [];
    if (!proxyFor.includes(req.user.id)) {
      await caregiver.update({ proxyFor: [...proxyFor, req.user.id], proxyConsent: true });
    }
    await audit(req.user, 'caregiver.linked', { caregiverId: caregiver.id }, { id: req.user.id, type: 'CareRequest' });
    res.status(201).json({ link, caregiver: { id: caregiver.id, name: caregiver.name, phone: caregiver.phone } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/caregivers/mine', auth, requirePatient, async (req, res) => {
  try {
    const rows = await CaregiverLink.findAll({
      where: { patientId: req.user.id, status: 'active' },
      include: [{ model: User, as: 'caregiver', attributes: ['id', 'name', 'phone', 'role'] }],
    });
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/caregivers/:id', auth, requirePatient, async (req, res) => {
  try {
    const link = await CaregiverLink.findByPk(req.params.id);
    if (!link || link.patientId !== req.user.id) return res.status(404).json({ error: 'Not found' });
    await link.update({ status: 'revoked' });
    const caregiver = await User.findByPk(link.caregiverId);
    if (caregiver) {
      const remaining = (caregiver.proxyFor || []).filter((id) => id !== req.user.id);
      await caregiver.update({ proxyFor: remaining, proxyConsent: remaining.length > 0 });
    }
    await audit(req.user, 'caregiver.revoked', { linkId: link.id }, { id: link.id, type: 'CaregiverLink' });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * A nominated helper's assigned households, read-only.
 *
 * The filter below is the whole permission rule: it only ever returns links
 * where this account is the named caregiver. Role is irrelevant — a helper may
 * be a community health worker or simply another patient on a shared phone.
 */
router.get('/caregivers/households', auth, async (req, res) => {
  try {
    const rows = await CaregiverLink.findAll({
      where: { caregiverId: req.user.id, status: 'active' },
      include: [{ model: User, as: 'patient', attributes: ['id', 'name', 'phone', 'language'], include: [{ model: PatientProfile, as: 'patientProfile' }] }],
    });
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
