const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { Op } = require('sequelize');
const {
  CallRequest, CareRequest, Appointment, Availability, User, DoctorProfile, Payment, CallbackTask,
} = require('../models');
const { auth, requireClinician, requirePatient } = require('../middleware/auth');
const { audit, metric } = require('../services/audit');
const { emit } = require('../utils/socket');

/**
 * Calls.
 *
 * The direction here is fixed and enforced server-side: a clinician offers a
 * call, a patient answers it. A patient has no endpoint that creates one.
 *
 * A decline is not a dead end. The system answers it by finding the
 * clinician's next free slot and sending a fresh offer automatically, so the
 * patient never lands in a calendar and the clinician never has to chase.
 */

const MAX_ATTEMPTS = 4;          // after this, a human picks up the thread
const MIN_LEAD_MINUTES = 45;     // never propose something imminent

/**
 * How far past a declined time to start looking, by attempt number.
 *
 * Offering 08:30 to someone who just said 08:00 does not work for them is not
 * a second option, it is the same option. Each refusal moves the search into
 * a genuinely different part of the week: later the same day, then the next
 * day, then two days out.
 */
const RETRY_OFFSETS_HOURS = [0, 5, 26, 50];

/** Which part of the day a time falls in, so a retry can land in a new one. */
function daypart(date) {
  const h = date.getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

// ─── Slot finding ─────────────────────────────────────────────────────────────

/**
 * The clinician's next free slot after `after`, from their weekly
 * availability, skipping anything already booked or already offered.
 *
 * Walks forward day by day rather than querying, because availability is
 * stored per weekday and the exclusions come from two tables.
 */
async function nextFreeSlot(doctorId, after = new Date(), horizonDays = 21, avoidDaypart = null) {
  const availability = await Availability.findAll({ where: { doctorId, isOff: false } });
  const byDay = {};
  availability.forEach((a) => { byDay[a.dayOfWeek] = a; });

  const from = new Date(Math.max(after.getTime(), Date.now() + MIN_LEAD_MINUTES * 60000));

  // Everything already committed or offered in the window
  const horizonEnd = new Date(from.getTime() + horizonDays * 864e5);
  const [booked, offered] = await Promise.all([
    Appointment.findAll({
      where: {
        doctorId,
        scheduledAt: { [Op.between]: [from, horizonEnd] },
        status: { [Op.notIn]: ['cancelled', 'no_show'] },
      },
    }),
    CallRequest.findAll({
      where: {
        doctorId,
        proposedAt: { [Op.between]: [from, horizonEnd] },
        status: { [Op.in]: ['pending', 'accepted'] },
      },
    }),
  ]);
  const taken = new Set([
    ...booked.map((b) => new Date(b.scheduledAt).getTime()),
    ...offered.map((o) => new Date(o.proposedAt).getTime()),
  ]);

  for (let d = 0; d < horizonDays; d++) {
    const day = new Date(from.getTime() + d * 864e5);
    const avail = byDay[day.getDay()];
    if (!avail) continue;

    const [sh, sm] = (avail.startTime || '09:00').split(':').map(Number);
    const [eh, em] = (avail.endTime || '17:00').split(':').map(Number);
    const step = avail.slotMinutes || 30;

    for (let mins = sh * 60 + sm; mins + step <= eh * 60 + em; mins += step) {
      const slot = new Date(day);
      slot.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
      if (slot <= from) continue;
      if (taken.has(slot.getTime())) continue;
      // On the same day as a declined slot, skip the part of the day they
      // already turned down — "I am at work in the morning" stays true at 09:30.
      if (avoidDaypart && d === 0 && daypart(slot) === avoidDaypart) continue;
      return slot;
    }
  }

  // Everything in the preferred part of the day was taken; take anything.
  if (avoidDaypart) return nextFreeSlot(doctorId, after, horizonDays, null);

  // No published availability, or a fully booked three weeks: fall back to
  // the next working morning so the patient still gets a concrete time.
  const fallback = new Date(from.getTime() + 864e5);
  fallback.setHours(9, 0, 0, 0);
  while ([0, 6].includes(fallback.getDay())) fallback.setDate(fallback.getDate() + 1);
  return fallback;
}

/** Shared include for returning a call with both names attached. */
const WITH_PEOPLE = [
  { model: User, as: 'patient', attributes: ['id', 'name', 'phone'] },
  { model: User, as: 'doctor', attributes: ['id', 'name'], include: [{ model: DoctorProfile, as: 'doctorProfile' }] },
  { model: CareRequest, as: 'careRequest', attributes: ['id', 'chiefComplaint', 'priorityBand', 'triageLevel'] },
];

const full = (id) => CallRequest.findByPk(id, { include: WITH_PEOPLE });

// ─── Clinician: offer a call ──────────────────────────────────────────────────

/**
 * POST /calls — clinician offers a call.
 * `proposedAt` is optional; left out, the system picks their next free slot.
 */
router.post('/', auth, requireClinician, async (req, res) => {
  try {
    const { patientId, careRequestId, proposedAt, mode, note, durationMinutes } = req.body;
    if (!patientId) return res.status(400).json({ error: 'patientId required' });

    const patient = await User.findByPk(patientId);
    if (!patient || patient.role !== 'patient') return res.status(404).json({ error: 'Patient not found' });

    const when = proposedAt ? new Date(proposedAt) : await nextFreeSlot(req.user.id);
    if (Number.isNaN(when.getTime())) return res.status(400).json({ error: 'Invalid time' });

    const call = await CallRequest.create({
      careRequestId: careRequestId || null,
      patientId,
      doctorId: req.user.id,
      proposedAt: when,
      durationMinutes: durationMinutes || 30,
      mode: ['video', 'voice', 'text'].includes(mode) ? mode : 'video',
      note: note || null,
      roomId: uuidv4(),
    });

    if (careRequestId) {
      const cr = await CareRequest.findByPk(careRequestId);
      if (cr && !cr.assignedDoctorId) await cr.update({ assignedDoctorId: req.user.id, status: 'doctor_assigned' });
    }

    const payload = (await full(call.id)).toJSON();
    emit('call:offered', payload, { toUser: patientId, toClinicians: true });
    res.status(201).json(payload);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Both sides: list ─────────────────────────────────────────────────────────

/** GET /calls/mine — a patient's offers, or a clinician's outstanding ones. */
router.get('/mine', auth, async (req, res) => {
  try {
    const where = req.user.role === 'patient'
      ? { patientId: req.user.id }
      : { doctorId: req.user.id };

    const rows = await CallRequest.findAll({
      where,
      include: WITH_PEOPLE,
      order: [['proposedAt', 'ASC']],
      limit: 100,
    });
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Patient: accept ──────────────────────────────────────────────────────────

/** PATCH /calls/:id/accept — the patient takes the offered time. */
router.patch('/:id/accept', auth, requirePatient, async (req, res) => {
  try {
    const call = await CallRequest.findByPk(req.params.id);
    if (!call) return res.status(404).json({ error: 'Not found' });
    if (call.patientId !== req.user.id) return res.status(403).json({ error: 'Not your call' });
    if (call.status !== 'pending') return res.status(409).json({ error: `This offer is already ${call.status}` });

    const doctor = await User.findByPk(call.doctorId, { include: [{ model: DoctorProfile, as: 'doctorProfile' }] });

    const appointment = await Appointment.create({
      patientId: call.patientId,
      doctorId: call.doctorId,
      scheduledAt: call.proposedAt,
      durationMinutes: call.durationMinutes,
      consultationType: call.mode,
      status: 'confirmed',
      reason: call.note || 'Clinician-initiated call',
      roomId: call.roomId,
      triageLevel: 'routine',
    });

    const fee = doctor?.doctorProfile?.consultationFee || 0;
    if (fee > 0) {
      await Payment.create({
        appointmentId: appointment.id,
        patientId: call.patientId,
        doctorId: call.doctorId,
        amount: fee,
        currency: doctor?.doctorProfile?.currency || 'USD',
        status: 'pending',
      });
    }

    await call.update({ status: 'accepted', appointmentId: appointment.id, respondedAt: new Date() });

    const payload = (await full(call.id)).toJSON();
    emit('call:accepted', { ...payload, appointment }, { toUser: call.doctorId, toClinicians: true });
    res.json({ call: payload, appointment });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Patient: decline → the system proposes again ─────────────────────────────

/**
 * PATCH /calls/:id/decline
 *
 * The patient says no. They are not asked to choose a replacement; the
 * system finds the clinician's next free slot and sends a new offer, and the
 * response carries it so the patient sees the new time immediately.
 */
router.patch('/:id/decline', auth, requirePatient, async (req, res) => {
  try {
    const call = await CallRequest.findByPk(req.params.id);
    if (!call) return res.status(404).json({ error: 'Not found' });
    if (call.patientId !== req.user.id) return res.status(403).json({ error: 'Not your call' });
    if (call.status !== 'pending') return res.status(409).json({ error: `This offer is already ${call.status}` });

    const { reason } = req.body;
    await call.update({ status: 'declined', declineReason: reason || null, respondedAt: new Date() });

    // Exhausted the automatic attempts — hand it back as a tracked callback,
    // with a due time the patient can be shown and the clinician must clear.
    if (call.attempt >= MAX_ATTEMPTS) {
      const dueAt = new Date(Date.now() + 24 * 36e5);
      const task = await CallbackTask.create({
        callRequestId: call.id,
        patientId: call.patientId,
        doctorId: call.doctorId,
        dueAt,
        note: reason || 'Four offered times declined — agree a time directly',
      });
      await call.update({ handoffDueAt: dueAt, handoffStatus: 'open' });
      await audit(req.user, 'call.handoff_created', { callId: call.id, taskId: task.id, dueAt }, { id: call.id, type: 'CallRequest' });
      await metric('call_handoff', { patientId: call.patientId, language: req.user.language, data: { callId: call.id, attempt: call.attempt } });
      emit('call:declined-final', { callId: call.id, taskId: task.id, patientId: call.patientId, doctorId: call.doctorId, dueAt },
        { toUser: call.doctorId, toClinicians: true });
      return res.json({
        call,
        replacement: null,
        handoff: { id: task.id, dueAt },
        message:
          'That is four times now, so we will stop guessing. Your doctor has been given a ' +
          'callback task and will contact you directly. We expect them to call within 24 hours.',
      });
    }

    // Look well past the slot they turned down, so the next offer is a real
    // alternative rather than half an hour later on the same morning.
    const declined = new Date(call.proposedAt);
    const offsetHours = RETRY_OFFSETS_HOURS[Math.min(call.attempt, RETRY_OFFSETS_HOURS.length - 1)];
    const after = new Date(Math.max(declined.getTime() + offsetHours * 36e5, Date.now()));
    const when = await nextFreeSlot(call.doctorId, after, 21, daypart(declined));

    const replacement = await CallRequest.create({
      careRequestId: call.careRequestId,
      patientId: call.patientId,
      doctorId: call.doctorId,
      proposedAt: when,
      durationMinutes: call.durationMinutes,
      mode: call.mode,
      note: call.note,
      attempt: call.attempt + 1,
      autoProposed: true,
      roomId: uuidv4(),
    });
    await call.update({ supersededById: replacement.id });

    const payload = (await full(replacement.id)).toJSON();
    emit('call:offered', payload, { toUser: call.patientId, toClinicians: true });

    res.json({
      call,
      replacement: payload,
      message: `No problem. We have put you forward for ${when.toLocaleString('en-GB', {
        weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
      })} instead.`,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Clinician: withdraw ──────────────────────────────────────────────────────

/** PATCH /calls/:id/cancel — the clinician withdraws an offer. */
router.patch('/:id/cancel', auth, requireClinician, async (req, res) => {
  try {
    const call = await CallRequest.findByPk(req.params.id);
    if (!call) return res.status(404).json({ error: 'Not found' });
    if (call.doctorId !== req.user.id) return res.status(403).json({ error: 'Not your call' });
    await call.update({ status: 'cancelled', respondedAt: new Date() });
    emit('call:cancelled', { callId: call.id }, { toUser: call.patientId });
    res.json(call);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Callback handoffs ────────────────────────────────────────────────────────

/** Open callback promises for the logged-in clinician. */
router.get('/handoffs', auth, requireClinician, async (req, res) => {
  try {
    const rows = await CallbackTask.findAll({
      where: { doctorId: req.user.id, status: 'open' },
      include: [{ model: User, as: 'patient', attributes: ['id', 'name', 'phone'] }],
      order: [['dueAt', 'ASC']],
    });
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** PATCH /calls/handoffs/:id/done — close the promise once contact happened. */
router.patch('/handoffs/:id/done', auth, requireClinician, async (req, res) => {
  try {
    const task = await CallbackTask.findByPk(req.params.id);
    if (!task) return res.status(404).json({ error: 'Not found' });
    if (task.doctorId !== req.user.id) return res.status(403).json({ error: 'Not your callback' });
    await task.update({ status: 'done', completedAt: new Date() });
    await CallRequest.update({ handoffStatus: 'done' }, { where: { id: task.callRequestId } });
    await audit(req.user, 'call.handoff_done', { taskId: task.id }, { id: task.id, type: 'CallbackTask' });
    emit('call:handoff-done', { taskId: task.id, patientId: task.patientId }, { toUser: task.patientId });
    res.json(task);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
module.exports.nextFreeSlot = nextFreeSlot;
module.exports.daypart = daypart;
module.exports.MAX_ATTEMPTS = MAX_ATTEMPTS;
