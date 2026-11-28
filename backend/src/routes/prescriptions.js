const express = require('express');
const router = express.Router();
const { Prescription, Consultation, User } = require('../models');
const { auth, requireVerified } = require('../middleware/auth');

// POST /prescriptions — doctor creates prescription
router.post('/', auth, requireVerified, async (req, res) => {
  try {
    const { consultationId, medications, instructions, validUntil } = req.body;
    const consultation = await Consultation.findByPk(consultationId);
    if (!consultation) return res.status(404).json({ error: 'Consultation not found' });

    const prescription = await Prescription.create({
      consultationId,
      patientId: consultation.patientId,
      doctorId: req.user.id,
      medications,
      instructions,
      validUntil,
    });
    res.status(201).json(prescription);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /prescriptions/:id — get single prescription with doctor + patient info
router.get('/:id', auth, async (req, res) => {
  try {
    const prescription = await Prescription.findByPk(req.params.id, {
      include: [
        { model: Consultation },
      ],
    });
    if (!prescription) return res.status(404).json({ error: 'Not found' });

    const doctor = await User.findByPk(prescription.doctorId, { attributes: ['name', 'specialization', 'licenseNumber'] });
    const patient = await User.findByPk(prescription.patientId, { attributes: ['name', 'phone'] });

    res.json({ ...prescription.toJSON(), doctor, patient });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /prescriptions/patient/:patientId — all prescriptions for patient
router.get('/patient/:patientId', auth, async (req, res) => {
  try {
    const prescriptions = await Prescription.findAll({
      where: { patientId: req.params.patientId },
      order: [['createdAt', 'DESC']],
    });
    res.json(prescriptions);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
