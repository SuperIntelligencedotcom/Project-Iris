const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { Consultation, User, Patient, Prescription, Message } = require('../models');
const { auth, requireVerified } = require('../middleware/auth');

// GET /consultations — list for current user
router.get('/', auth, async (req, res) => {
  try {
    const where = req.user.role === 'patient'
      ? { patientId: req.user.id }
      : { doctorId: req.user.id };

    const consultations = await Consultation.findAll({
      where,
      include: [
        { model: User, as: 'patient', attributes: ['id', 'name', 'phone'] },
        { model: User, as: 'doctor', attributes: ['id', 'name', 'specialization'] },
      ],
      order: [['createdAt', 'DESC']],
    });
    res.json(consultations);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /consultations — patient starts a new consultation
router.post('/', auth, async (req, res) => {
  try {
    const { symptoms, preferredDoctorId } = req.body;

    // Find an available doctor if none specified
    let doctorId = preferredDoctorId;
    if (!doctorId) {
      const doctor = await User.findOne({ where: { role: 'doctor', credentialStatus: 'approved', isOnline: true } });
      if (!doctor) {
        // No one online — still create so it queues
        const anyDoctor = await User.findOne({ where: { role: 'doctor', credentialStatus: 'approved' } });
        doctorId = anyDoctor?.id;
      } else {
        doctorId = doctor.id;
      }
    }

    if (!doctorId) return res.status(503).json({ error: 'No doctors available. Try again soon.' });

    const consultation = await Consultation.create({
      patientId: req.user.id,
      doctorId,
      symptoms,
      status: 'waiting',
      roomId: uuidv4(),
    });

    const full = await Consultation.findByPk(consultation.id, {
      include: [
        { model: User, as: 'patient', attributes: ['id', 'name', 'phone'] },
        { model: User, as: 'doctor', attributes: ['id', 'name', 'specialization'] },
      ],
    });

    res.status(201).json(full);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /consultations/:id — full detail with messages and prescriptions
router.get('/:id', auth, async (req, res) => {
  try {
    const consultation = await Consultation.findByPk(req.params.id, {
      include: [
        { model: User, as: 'patient', attributes: ['id', 'name', 'phone'] },
        { model: User, as: 'doctor', attributes: ['id', 'name', 'specialization', 'licenseNumber'] },
        { model: Message },
        { model: Prescription },
      ],
    });
    if (!consultation) return res.status(404).json({ error: 'Not found' });
    res.json(consultation);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /consultations/:id — update status/notes/diagnosis
router.patch('/:id', auth, requireVerified, async (req, res) => {
  try {
    const { status, notes, diagnosis, mode } = req.body;
    const consultation = await Consultation.findByPk(req.params.id);
    if (!consultation) return res.status(404).json({ error: 'Not found' });

    const updates = {};
    if (status) updates.status = status;
    if (notes) updates.notes = notes;
    if (diagnosis) updates.diagnosis = diagnosis;
    if (mode) updates.mode = mode;
    if (status === 'active' && !consultation.startTime) updates.startTime = new Date();
    if (status === 'completed') updates.endTime = new Date();

    await consultation.update(updates);
    res.json(consultation);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /consultations/patient/:patientId/history — full history (for doctors)
router.get('/patient/:patientId/history', auth, requireVerified, async (req, res) => {
  try {
    const consultations = await Consultation.findAll({
      where: { patientId: req.params.patientId },
      include: [
        { model: User, as: 'doctor', attributes: ['id', 'name', 'specialization'] },
        { model: Prescription },
        { model: Message },
      ],
      order: [['createdAt', 'DESC']],
    });
    const patient = await User.findByPk(req.params.patientId, {
      include: [{ model: Patient }],
    });
    res.json({ patient, consultations });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
