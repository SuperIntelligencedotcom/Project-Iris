const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { Op } = require('sequelize');
const { Appointment, User, DoctorProfile, Availability, Payment } = require('../models');
const { auth, requireClinician } = require('../middleware/auth');

// GET /appointments/slots/:doctorId?date=YYYY-MM-DD
// Available slots for a clinician on a given date.
// Clinician-only: a patient never picks a slot, so a patient never needs to
// see one — and a patient enumerating a doctor's diary was leaking the
// doctor's whereabouts for no benefit.
router.get('/slots/:doctorId', auth, requireClinician, async (req, res) => {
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

/**
 * POST /appointments — a clinician schedules a consultation.
 *
 * Patients do not book here. A patient's route to a call is: leave a
 * complaint, let the Iris agent work it, and accept the offer a clinician
 * sends (POST /calls, then PATCH /calls/:id/accept, which writes the
 * appointment). Blocking this is what makes that the only path.
 */
router.post('/', auth, requireClinician, async (req, res) => {
  try {
    const { patientId, doctorId: bodyDoctorId, scheduledAt, consultationType, reason, symptoms, triageLevel } = req.body;
    // A clinician books into their own diary unless an admin says otherwise.
    const doctorId = req.user.role === 'admin' ? bodyDoctorId : req.user.id;
    if (!patientId) return res.status(400).json({ error: 'patientId required' });
    if (!doctorId) return res.status(400).json({ error: 'doctorId required' });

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
      patientId,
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
        patientId,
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

    // Anyone with a UUID could previously cancel or move anyone's appointment.
    const involved = apt.patientId === req.user.id || apt.doctorId === req.user.id || req.user.role === 'admin';
    if (!involved) return res.status(403).json({ error: 'Not your appointment' });

    // A patient may cancel, and nothing else. Moving a time is the
    // clinician's call, offered through /calls.
    if (req.user.role === 'patient') {
      const allowed = !status || status === 'cancelled';
      if (!allowed || scheduledAt) {
        return res.status(403).json({ error: 'Ask your doctor to change the time — they will send you a new call offer.' });
      }
    }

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

// The patient-facing doctor directory that used to live here has been
// removed. Clinicians list clinicians at GET /doctors; patients do not list
// clinicians at all.

module.exports = router;
