const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { Op } = require('sequelize');
const { Appointment, User, DoctorProfile, Availability, Payment } = require('../models');
const { auth } = require('../middleware/auth');

// GET /appointments/slots/:doctorId?date=YYYY-MM-DD
// Returns available 30-min slots for a doctor on a given date
router.get('/slots/:doctorId', auth, async (req, res) => {
  try {
    const { date } = req.query;
    if (!date) return res.status(400).json({ error: 'date required (YYYY-MM-DD)' });

    const day = new Date(date);
    const dayOfWeek = day.getDay();

    const avail = await Availability.findOne({
      where: { doctorId: req.params.doctorId, dayOfWeek, isOff: false },
    });

    if (!avail) return res.json({ slots: [] });

    // Build all slots
    const slots = [];
    const [startH, startM] = avail.startTime.split(':').map(Number);
    const [endH, endM] = avail.endTime.split(':').map(Number);
    let cursor = startH * 60 + startM;
    const end = endH * 60 + endM;

    while (cursor + avail.slotMinutes <= end) {
      const hh = String(Math.floor(cursor / 60)).padStart(2, '0');
      const mm = String(cursor % 60).padStart(2, '0');
      slots.push(`${hh}:${mm}`);
      cursor += avail.slotMinutes;
    }

    // Remove already booked slots
    const startOfDay = new Date(date + 'T00:00:00');
    const endOfDay   = new Date(date + 'T23:59:59');
    const booked = await Appointment.findAll({
      where: {
        doctorId: req.params.doctorId,
        scheduledAt: { [Op.between]: [startOfDay, endOfDay] },
        status: { [Op.notIn]: ['cancelled'] },
      },
    });

    const bookedTimes = booked.map((a) => {
      const d = new Date(a.scheduledAt);
      return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
    });

    const available = slots.filter((s) => !bookedTimes.includes(s));
    res.json({ slots: available, bookedTimes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /appointments — list for current user
router.get('/', auth, async (req, res) => {
  try {
    const where = req.user.role === 'patient'
      ? { patientId: req.user.id }
      : { doctorId: req.user.id };

    const appointments = await Appointment.findAll({
      where,
      include: [
        { model: User, as: 'patient', attributes: ['id','name','phone','email'] },
        { model: User, as: 'doctor', attributes: ['id','name'], include: [{ model: DoctorProfile, as: 'doctorProfile' }] },
      ],
      order: [['scheduledAt', 'ASC']],
    });
    res.json(appointments);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /appointments — patient books a slot
router.post('/', auth, async (req, res) => {
  try {
    const { doctorId, scheduledAt, consultationType, reason, symptoms, triageLevel } = req.body;

    // Lock check — ensure slot not already taken
    const conflict = await Appointment.findOne({
      where: {
        doctorId,
        scheduledAt: new Date(scheduledAt),
        status: { [Op.notIn]: ['cancelled'] },
      },
    });
    if (conflict) return res.status(409).json({ error: 'That slot was just taken. Please choose another.' });

    const doctor = await User.findByPk(doctorId, { include: [{ model: DoctorProfile, as: 'doctorProfile' }] });
    const fee = doctor?.doctorProfile?.consultationFee || 0;

    const appointment = await Appointment.create({
      patientId: req.user.id,
      doctorId,
      scheduledAt: new Date(scheduledAt),
      consultationType: consultationType || 'video',
      status: 'confirmed',
      reason,
      symptoms,
      triageLevel: triageLevel || 'routine',
      roomId: uuidv4(),
    });

    // Create pending payment record
    if (fee > 0) {
      await Payment.create({
        appointmentId: appointment.id,
        patientId: req.user.id,
        doctorId,
        amount: fee,
        currency: doctor?.doctorProfile?.currency || 'USD',
        status: 'pending',
      });
    }

    const full = await Appointment.findByPk(appointment.id, {
      include: [
        { model: User, as: 'patient', attributes: ['id','name','phone'] },
        { model: User, as: 'doctor', attributes: ['id','name'], include: [{ model: DoctorProfile, as: 'doctorProfile' }] },
      ],
    });
    res.status(201).json(full);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /appointments/:id — update status (confirm, cancel, reschedule)
router.patch('/:id', auth, async (req, res) => {
  try {
    const { status, scheduledAt, cancellationNote } = req.body;
    const apt = await Appointment.findByPk(req.params.id);
    if (!apt) return res.status(404).json({ error: 'Appointment not found' });

    const updates = {};
    if (status) updates.status = status;
    if (scheduledAt) updates.scheduledAt = new Date(scheduledAt);
    if (cancellationNote) updates.cancellationNote = cancellationNote;

    await apt.update(updates);
    res.json(apt);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /appointments/doctors — list all verified doctors
router.get('/doctors/list', auth, async (req, res) => {
  try {
    const doctors = await User.findAll({
      where: { role: 'doctor', credentialStatus: 'approved' },
      attributes: ['id','name','email','profilePhoto'],
      include: [{ model: DoctorProfile, as: 'doctorProfile' }],
    });
    res.json(doctors);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
