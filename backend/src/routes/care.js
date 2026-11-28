const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const {
  CareRequest, CallRequest, User, PatientProfile, Consultation,
  Prescription, Referral, TestResult, Vital,
} = require('../models');
const { auth, requireClinician, requirePatient } = require('../middleware/auth');
const priority = require('../services/priority');
const { audit, metric } = require('../services/audit');
const { emit } = require('../utils/socket');

/**
 * Care requests, the patient's only way in.
 *
 * A patient cannot browse doctors and cannot book a slot. They describe the
 * problem, the Iris agent works it, and a doctor becomes involved only if the
 * agent escalates. Everything a clinician reads from here is ordered by the
 * priority engine rather than by when it arrived.
 */

const PATIENT_FIELDS = ['id', 'name', 'phone', 'email', 'profilePhoto', 'language'];

// ─── Patient side ─────────────────────────────────────────────────────────────

/** POST /care-requests, leave a complaint. This is the front door. */
router.post('/', auth, requirePatient, async (req, res) => {
  try {
    const { complaint } = req.body;
    if (!complaint || !complaint.trim()) {
      return res.status(400).json({ error: 'Tell us what is going on first' });
    }

    const cr = await CareRequest.create({
      patientId: req.user.id,
      complaint: complaint.trim(),
      chiefComplaint: complaint.trim().slice(0, 160),
      conversation: [],
      status: 'agent_active',
    });

    // Score immediately, an emergency in the first sentence should not wait
    // for the conversation to finish before it shows up in a queue.
    await priority.rescore(cr);
    res.status(201).json(cr);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * PATCH /care-requests/:id, the patient's own request only.
 * Carries the agent conversation and its outcome. The client may say what the
 * agent concluded; it may never set a priority, that is computed here.
 */
router.patch('/:id', auth, async (req, res) => {
  try {
    const cr = await CareRequest.findByPk(req.params.id);
    if (!cr) return res.status(404).json({ error: 'Not found' });
    if (cr.patientId !== req.user.id) return res.status(403).json({ error: 'Not your request' });

    const {
      conversation, agentAdvice, agentSummary, chiefComplaint,
      triageLevel, resolve, escalate, escalationReason, patientFeedback,
      adviceIds, adviceEvidence, rulingOut, agentCategory, verification, safetyBlockers,
    } = req.body;

    const updates = {};
    if (Array.isArray(conversation)) updates.conversation = conversation;
    if (agentAdvice   !== undefined) updates.agentAdvice = agentAdvice;
    // The advice given, and what it was based on. Recorded so a later visit
    // can avoid repeating it, and so the doctor sees what was already said.
    if (Array.isArray(adviceIds))      updates.adviceIds = adviceIds.slice(0, 20);
    if (Array.isArray(adviceEvidence)) updates.adviceEvidence = adviceEvidence.slice(0, 20);
    if (Array.isArray(rulingOut))      updates.rulingOut = rulingOut.slice(0, 12);
    if (agentCategory)                 updates.agentCategory = String(agentCategory).slice(0, 60);
    if (verification && typeof verification === 'object') updates.verification = verification;
    if (Array.isArray(safetyBlockers)) updates.safetyBlockers = safetyBlockers.slice(0, 12);
    if (agentSummary  !== undefined) updates.agentSummary = agentSummary;
    if (chiefComplaint)              updates.chiefComplaint = String(chiefComplaint).slice(0, 160);
    if (['routine', 'urgent', 'emergency'].includes(triageLevel)) updates.triageLevel = triageLevel;
    if (patientFeedback) updates.patientFeedback = patientFeedback;

    if (resolve) {
      updates.status = 'resolved_by_agent';
      updates.resolvedByAgent = true;
    }
    if (escalate) {
      updates.status = 'awaiting_doctor';
      updates.resolvedByAgent = false;
      updates.escalationReason = escalationReason || 'Patient asked for a doctor';
    }

    // Instrumentation is written here, never trusted from the client.
    const hadAgentReply = (cr.conversation || []).some((m) => m.role === 'assistant');
    const broughtReply = Array.isArray(conversation) && conversation.some((m) => m.role === 'assistant');
    if (!cr.firstReplyAt && broughtReply && !hadAgentReply) updates.firstReplyAt = new Date();
    if (!cr.outcomeAt && (resolve || escalate)) updates.outcomeAt = new Date();

    await cr.update(updates);
    const scored = await priority.rescore(cr);

    if (broughtReply && !hadAgentReply) {
      metric('first_reply', { patientId: cr.patientId, careRequestId: cr.id, language: req.user.language });
    }
    if (resolve || escalate) {
      metric('outcome', {
        patientId: cr.patientId,
        careRequestId: cr.id,
        language: req.user.language,
        data: { outcome: resolve ? 'resolved_by_agent' : 'escalated', triageLevel: updates.triageLevel || cr.triageLevel },
      });
      audit(req.user, resolve ? 'care.resolved_by_agent' : 'care.escalated', {
        careRequestId: cr.id, triageLevel: updates.triageLevel || cr.triageLevel,
      }, { id: cr.id, type: 'CareRequest' });
    }

    // A doctor's queue should not need a refresh to learn someone escalated.
    if (escalate) {
      emit('care:escalated', {
        careRequestId: cr.id,
        patientId: cr.patientId,
        band: scored.band,
        score: scored.score,
      });
    }

    res.json(cr);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** GET /care-requests/mine, a patient's own history of complaints. */
router.get('/mine', auth, requirePatient, async (req, res) => {
  try {
    const rows = await CareRequest.findAll({
      where: { patientId: req.user.id },
      include: [{ model: User, as: 'assignedDoctor', attributes: ['id', 'name'] }],
      order: [['createdAt', 'DESC']],
    });
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Clinician side ───────────────────────────────────────────────────────────

/**
 * GET /care-requests/queue, the prioritised work list.
 *
 * Highest need first, always. Supports ?q= free-text search across the
 * complaint and the patient's name, ?band=critical|high|medium|low and
 * ?status=. Rescoring happens on read so that waiting time and a changed
 * world picture are reflected without a cron job.
 */
router.get('/queue', auth, requireClinician, async (req, res) => {
  try {
    const { q, band, status } = req.query;

    const where = {
      status: status
        ? status
        : { [Op.in]: ['awaiting_doctor', 'doctor_assigned'] },
    };

    let rows = await CareRequest.findAll({
      where,
      include: [{ model: User, as: 'patient', attributes: PATIENT_FIELDS, include: [{ model: PatientProfile, as: 'patientProfile' }] }],
      order: [['createdAt', 'ASC']],
      limit: 300,
    });

    // Refresh the scores, then sort by them. Sequelize cannot sort on a value
    // that depends on today's world signals, so this is deliberate.
    await Promise.all(rows.map((r) => priority.rescore(r).catch(() => {})));
    rows = rows.map((r) => r.toJSON());

    if (band) rows = rows.filter((r) => r.priorityBand === band);

    if (q) {
      const needle = String(q).toLowerCase();
      rows = rows.filter((r) =>
        (r.complaint || '').toLowerCase().includes(needle) ||
        (r.chiefComplaint || '').toLowerCase().includes(needle) ||
        (r.agentSummary || '').toLowerCase().includes(needle) ||
        (r.patient?.name || '').toLowerCase().includes(needle));
    }

    rows.sort((a, b) =>
      b.priorityScore - a.priorityScore ||
      new Date(a.createdAt) - new Date(b.createdAt));

    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /care-requests/:id/brief, everything a doctor needs before the call.
 * The agent transcript, the priority reasoning, and the full medical history
 * in one response, so the pre-call screen is a single request.
 */
router.get('/:id/brief', auth, requireClinician, async (req, res) => {
  try {
    const cr = await CareRequest.findByPk(req.params.id, {
      include: [{ model: User, as: 'patient', attributes: PATIENT_FIELDS, include: [{ model: PatientProfile, as: 'patientProfile' }] }],
    });
    if (!cr) return res.status(404).json({ error: 'Not found' });

    const scored = await priority.rescore(cr);
    const patientId = cr.patientId;

    const [consultations, testResults, vitals, prescriptions, priorRequests] = await Promise.all([
      Consultation.findAll({
        where: { patientId },
        include: [{ model: User, as: 'doctor', attributes: ['id', 'name'] }, { model: Prescription }, { model: Referral }],
        order: [['createdAt', 'DESC']], limit: 25,
      }),
      TestResult.findAll({ where: { patientId }, order: [['date', 'DESC']], limit: 25 }),
      Vital.findAll({ where: { patientId }, order: [['recordedAt', 'DESC']], limit: 60 }),
      Prescription.findAll({ where: { patientId }, order: [['createdAt', 'DESC']], limit: 25 }),
      CareRequest.findAll({
        where: { patientId, id: { [Op.ne]: cr.id } },
        order: [['createdAt', 'DESC']], limit: 10,
      }),
    ]);

    res.json({
      careRequest: cr,
      priority: scored,
      history: { consultations, testResults, vitals, prescriptions, priorRequests },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** POST /care-requests/:id/claim, a clinician takes ownership. */
router.post('/:id/claim', auth, requireClinician, async (req, res) => {
  try {
    const cr = await CareRequest.findByPk(req.params.id);
    if (!cr) return res.status(404).json({ error: 'Not found' });
    if (cr.assignedDoctorId && cr.assignedDoctorId !== req.user.id) {
      return res.status(409).json({ error: 'Another clinician has already taken this one' });
    }
    await cr.update({ assignedDoctorId: req.user.id, status: 'doctor_assigned' });
    emit('care:claimed', { careRequestId: cr.id, doctorId: req.user.id });
    res.json(cr);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** PATCH /care-requests/:id/close, clinician closes a finished case. */
router.patch('/:id/close', auth, requireClinician, async (req, res) => {
  try {
    const cr = await CareRequest.findByPk(req.params.id);
    if (!cr) return res.status(404).json({ error: 'Not found' });
    await cr.update({ status: 'closed' });
    res.json(cr);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Failed advice and emergencies ────────────────────────────────────────────

/**
 * POST /care-requests/:id/reopen
 * "This did not help" returns to the SAME case with its transcript intact.
 * A second failure is an automatic escalation, not another loop of advice.
 */
router.post('/:id/reopen', auth, requirePatient, async (req, res) => {
  try {
    const cr = await CareRequest.findByPk(req.params.id);
    if (!cr) return res.status(404).json({ error: 'Not found' });
    if (cr.patientId !== req.user.id) return res.status(403).json({ error: 'Not your request' });
    if (!['resolved_by_agent', 'closed'].includes(cr.status)) {
      return res.status(409).json({ error: 'This case is still open' });
    }

    const reopenCount = (cr.reopenCount || 0) + 1;
    const conversation = Array.isArray(cr.conversation) ? [...cr.conversation] : [];
    conversation.push({ role: 'user', content: 'The advice did not help. I still need help.', at: new Date().toISOString() });

    const updates = { reopenCount, conversation, outcomeAt: null };
    if (reopenCount >= 2) {
      updates.status = 'awaiting_doctor';
      updates.escalationReason = 'The patient said the advice did not help twice';
      updates.resolvedByAgent = false;
    } else {
      updates.status = 'agent_active';
    }

    await cr.update(updates);
    await priority.rescore(cr);
    await audit(req.user, 'care.reopened', { careRequestId: cr.id, reopenCount }, { id: cr.id, type: 'CareRequest' });
    await metric('reopen', { patientId: cr.patientId, careRequestId: cr.id, language: req.user.language, data: { reopenCount, escalated: reopenCount >= 2 } });

    if (reopenCount >= 2) {
      emit('care:escalated', { careRequestId: cr.id, patientId: cr.patientId, reason: updates.escalationReason, source: 'reopen' });
    }
    res.json(cr);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /care-requests/:id/emergency
 * Patient-facing escape hatch. The advice is immediate and local; the same
 * action raises an unmissable, ack-required alert for clinicians.
 */
router.post('/:id/emergency', auth, requirePatient, async (req, res) => {
  try {
    const cr = await CareRequest.findByPk(req.params.id);
    if (!cr) return res.status(404).json({ error: 'Not found' });
    if (cr.patientId !== req.user.id) return res.status(403).json({ error: 'Not your request' });

    const profile = await PatientProfile.findOne({ where: { userId: req.user.id } });
    const emergencyNumber = String(req.body.emergencyNumber || profile?.emergencyNumber || '112').slice(0, 20);
    await cr.update({
      triageLevel: 'emergency',
      status: 'awaiting_doctor',
      escalationReason: 'Patient or Iris reported an emergency — acknowledgement required',
      resolvedByAgent: false,
      outcomeAt: cr.outcomeAt || new Date(),
      emergencyNumber,
      nearestHospital: profile?.nearestHospital || null,
    });
    await priority.rescore(cr);

    await audit(req.user, 'care.emergency_raised', { careRequestId: cr.id, emergencyNumber }, { id: cr.id, type: 'CareRequest' });
    await metric('emergency', { patientId: cr.patientId, careRequestId: cr.id, language: req.user.language });
    emit('care:emergency', {
      careRequestId: cr.id,
      patientId: cr.patientId,
      patientName: req.user.name,
      emergencyNumber,
      nearestHospital: profile?.nearestHospital || null,
    });
    res.json({ careRequest: cr, emergencyNumber, nearestHospital: profile?.nearestHospital || null });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** Clinicians see emergencies that nobody has acknowledged yet. */
router.get('/emergencies/pending', auth, requireClinician, async (_req, res) => {
  try {
    const rows = await CareRequest.findAll({
      where: { triageLevel: 'emergency', emergencyAckAt: null, status: { [Op.notIn]: ['closed'] } },
      include: [{ model: User, as: 'patient', attributes: PATIENT_FIELDS }],
      order: [['createdAt', 'DESC']],
      limit: 50,
    });
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** PATCH /care-requests/:id/emergency/ack — a named clinician takes the alert. */
router.patch('/:id/emergency/ack', auth, requireClinician, async (req, res) => {
  try {
    const cr = await CareRequest.findByPk(req.params.id);
    if (!cr) return res.status(404).json({ error: 'Not found' });
    if (cr.emergencyAckAt) return res.status(409).json({ error: 'Already acknowledged' });
    await cr.update({ emergencyAckAt: new Date(), emergencyAckBy: req.user.id });
    await audit(req.user, 'care.emergency_acknowledged', { careRequestId: cr.id }, { id: cr.id, type: 'CareRequest' });
    emit('care:emergency-acknowledged', { careRequestId: cr.id, by: req.user.name });
    res.json(cr);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** GET /care-requests/:id — the patient's own request (used to watch an alert).
 *  Defined last so it can never shadow a named route such as /queue. */
router.get('/:id', auth, requirePatient, async (req, res) => {
  try {
    const cr = await CareRequest.findByPk(req.params.id);
    if (!cr) return res.status(404).json({ error: 'Not found' });
    if (cr.patientId !== req.user.id) return res.status(403).json({ error: 'Not your request' });
    res.json(cr);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
