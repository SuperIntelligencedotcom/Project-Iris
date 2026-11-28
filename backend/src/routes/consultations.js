const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { Consultation, User, PatientProfile, Prescription, Message, Referral } = require('../models');
const { auth, requireVerified } = require('../middleware/auth');

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, path.join(__dirname, '../uploads')),
    filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
});

// GET /consultations
router.get('/', auth, async (req, res) => {
  try {
    const where = req.user.role === 'patient' ? { patientId: req.user.id } : { doctorId: req.user.id };
    const consultations = await Consultation.findAll({
      where,
      include: [
        { model: User, as: 'patient', attributes: ['id','name','phone'] },
        { model: User, as: 'doctor', attributes: ['id','name'] },
      ],
      order: [['createdAt','DESC']],
    });
    res.json(consultations);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /consultations
router.post('/', auth, async (req, res) => {
  try {
    const { appointmentId, patientId, doctorId, symptoms, roomId } = req.body;
    const consultation = await Consultation.create({
      appointmentId: appointmentId || null,
      patientId: patientId || req.user.id,
      doctorId: doctorId || req.body.doctorId,
      symptoms,
      status: 'waiting',
      roomId: roomId || uuidv4(),
    });
    res.status(201).json(consultation);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /consultations/:id
router.get('/:id', auth, async (req, res) => {
  try {
    const consultation = await Consultation.findByPk(req.params.id, {
      include: [
        { model: User, as: 'patient', attributes: ['id','name','phone'], include: [{ model: PatientProfile, as: 'patientProfile' }] },
        { model: User, as: 'doctor', attributes: ['id','name'] },
        { model: Message },
        { model: Prescription },
        { model: Referral },
      ],
    });
    if (!consultation) return res.status(404).json({ error: 'Not found' });
    res.json(consultation);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /consultations/:id
router.patch('/:id', auth, async (req, res) => {
  try {
    const consultation = await Consultation.findByPk(req.params.id);
    if (!consultation) return res.status(404).json({ error: 'Not found' });
    const allowed = ['status','mode','symptoms','examinationFindings','diagnosis','treatmentPlan','clinicalNotes','followUpDate','followUpNotes','outcome'];
    const updates = {};
    allowed.forEach((f) => { if (req.body[f] !== undefined) updates[f] = req.body[f]; });
    if (updates.status === 'active' && !consultation.startTime) updates.startTime = new Date();
    if (updates.status === 'completed') updates.endTime = new Date();
    await consultation.update(updates);
    res.json(consultation);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /consultations/:id/upload — file/image sharing in consult
router.post('/:id/upload', auth, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file' });
    res.json({ fileUrl: `/uploads/${req.file.filename}`, fileName: req.file.originalname });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
