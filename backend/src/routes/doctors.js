const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const { Op } = require('sequelize');
const {
  User, DoctorProfile, PatientProfile, Availability,
  Appointment, Consultation, CareRequest, CallRequest, Vital,
} = require('../models');
const { auth, requireClinician } = require('../middleware/auth');
const priority = require('../services/priority');

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, path.join(__dirname, '../uploads')),
    filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
});

// GET /doctors/me — doctor's own profile
router.get('/me', auth, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: { exclude: ['otp', 'otpExpiry'] },
      include: [
        { model: DoctorProfile, as: 'doctorProfile' },
        { model: Availability, as: 'availability' },
      ],
    });
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /doctors/me/profile — update doctor profile
router.patch('/me/profile', auth, upload.single('profilePhoto'), async (req, res) => {
  try {
    const fields = ['specialization', 'qualifications', 'registrationNo', 'experience', 'bio', 'consultationFee', 'currency', 'languages'];
    const data = {};
    fields.forEach((f) => { if (req.body[f] !== undefined) data[f] = req.body[f]; });

    if (req.body.name) await req.user.update({ name: req.body.name });
    if (req.body.email) await req.user.update({ email: req.body.email });
    if (req.file) await req.user.update({ profilePhoto: `/uploads/${req.file.filename}` });

    let profile = await DoctorProfile.findOne({ where: { userId: req.user.id } });
    if (profile) await profile.update(data);
    else profile = await DoctorProfile.create({ userId: req.user.id, ...data });
    res.json(profile);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /doctors/me/availability — set weekly schedule
router.put('/me/availability', auth, requireClinician, async (req, res) => {
  try {
    const { schedule } = req.body;
    await Availability.destroy({ where: { doctorId: req.user.id } });
    await Availability.bulkCreate(schedule.map((s) => ({ ...s, doctorId: req.user.id })));
    res.json({ message: 'Availability updated' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /doctors/me/appointments — this clinician's diary
router.get('/me/appointments', auth, requireClinician, async (req, res) => {
  try {
    const appointments = await Appointment.findAll({
      where: { doctorId: req.user.id },
      include: [{ model: User, as: 'patient', attributes: ['id', 'name', 'phone', 'email'] }],
      order: [['scheduledAt', 'ASC']],
    });
    res.json(appointments);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /doctors/me/patients
 *
 * The clinician's patient list — the view that replaced patients browsing
 * doctors. Everyone this clinician has seen or been assigned, plus the
 * unclaimed escalations waiting for someone to pick up, each carrying the
 * priority the engine computed and the reasons behind it.
 *
 * Sorted highest need first. Query: ?q= free text, ?band=critical|high|medium|low,
 * ?scope=mine|all (all includes the unclaimed pool, which is the default).
 */
router.get('/me/patients', auth, requireClinician, async (req, res) => {
  try {
    const { q, band, scope = 'all' } = req.query;
    const doctorId = req.user.id;

    // ── Who belongs on this list ──
    const [appts, consults, assigned, pool] = await Promise.all([
      Appointment.findAll({ where: { doctorId }, attributes: ['patientId', 'scheduledAt', 'status'] }),
      Consultation.findAll({ where: { doctorId }, attributes: ['patientId', 'createdAt', 'diagnosis'] }),
      CareRequest.findAll({ where: { assignedDoctorId: doctorId }, attributes: ['patientId'] }),
      scope === 'mine'
        ? Promise.resolve([])
        : CareRequest.findAll({ where: { status: 'awaiting_doctor', assignedDoctorId: null }, attributes: ['patientId'] }),
    ]);

    const patientIds = [...new Set([
      ...appts.map((a) => a.patientId),
      ...consults.map((c) => c.patientId),
      ...assigned.map((a) => a.patientId),
      ...pool.map((p) => p.patientId),
    ])].filter(Boolean);

    if (!patientIds.length) return res.json([]);

    const patients = await User.findAll({
      where: { id: { [Op.in]: patientIds }, role: 'patient' },
      attributes: ['id', 'name', 'phone', 'email', 'profilePhoto', 'isOnline', 'language'],
      include: [{ model: PatientProfile, as: 'patientProfile' }],
    });

    // ── Everything that decides their place in the list ──
    const [requests, vitals, offers] = await Promise.all([
      CareRequest.findAll({
        where: { patientId: { [Op.in]: patientIds } },
        order: [['createdAt', 'DESC']],
      }),
      Vital.findAll({
        where: { patientId: { [Op.in]: patientIds } },
        order: [['recordedAt', 'DESC']],
      }),
      CallRequest.findAll({
        where: { patientId: { [Op.in]: patientIds }, doctorId, status: { [Op.in]: ['pending', 'accepted'] } },
        order: [['proposedAt', 'ASC']],
      }),
    ]);

    // Rescore the live ones so the ranking reflects today, not when it was written
    const liveRequests = requests.filter((r) => ['awaiting_doctor', 'doctor_assigned', 'agent_active'].includes(r.status));
    await Promise.all(liveRequests.map((r) => priority.rescore(r).catch(() => {})));

    const byPatient = (arr, key = 'patientId') => arr.reduce((acc, item) => {
      (acc[item[key]] = acc[item[key]] || []).push(item);
      return acc;
    }, {});

    const reqByPatient    = byPatient(requests);
    const vitalsByPatient = byPatient(vitals);
    const offerByPatient  = byPatient(offers);
    const apptByPatient   = byPatient(appts);
    const consByPatient   = byPatient(consults);

    let rows = patients.map((p) => {
      const theirs = (reqByPatient[p.id] || []);
      const open = theirs.find((r) => ['awaiting_doctor', 'doctor_assigned'].includes(r.status))
                || theirs.find((r) => r.status === 'agent_active');
      const theirAppts = apptByPatient[p.id] || [];
      const upcoming = theirAppts
        .filter((a) => new Date(a.scheduledAt) > new Date() && !['cancelled', 'no_show'].includes(a.status))
        .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))[0];
      const lastSeen = theirAppts
        .filter((a) => a.status === 'completed')
        .sort((a, b) => new Date(b.scheduledAt) - new Date(a.scheduledAt))[0];

      const flaggedVitals = (vitalsByPatient[p.id] || []).filter((v) => v.status && v.status !== 'normal');

      return {
        patient: p,
        // Priority comes from the open request. Someone with nothing open sits
        // at the bottom of the list by design — they are not waiting on anyone.
        priorityScore: open?.priorityScore ?? 0,
        priorityBand: open?.priorityBand ?? 'low',
        priorityReasons: open?.priorityReasons ?? [],
        worldContext: open?.worldContext || '',
        openRequest: open
          ? {
              id: open.id,
              chiefComplaint: open.chiefComplaint,
              complaint: open.complaint,
              status: open.status,
              triageLevel: open.triageLevel,
              resolvedByAgent: open.resolvedByAgent,
              escalationReason: open.escalationReason,
              agentSummary: open.agentSummary,
              createdAt: open.createdAt,
            }
          : null,
        counts: {
          requests: theirs.length,
          resolvedByAgent: theirs.filter((r) => r.resolvedByAgent).length,
          consultations: (consByPatient[p.id] || []).length,
          appointments: theirAppts.length,
          flaggedVitals: flaggedVitals.length,
        },
        upcomingAppointment: upcoming || null,
        lastSeenAt: lastSeen?.scheduledAt || null,
        pendingOffer: (offerByPatient[p.id] || []).find((o) => o.status === 'pending') || null,
        isMine: theirAppts.length > 0 || (consByPatient[p.id] || []).length > 0
                || theirs.some((r) => r.assignedDoctorId === doctorId),
      };
    });

    if (band) rows = rows.filter((r) => r.priorityBand === band);
    if (scope === 'mine') rows = rows.filter((r) => r.isMine);

    if (q) {
      const needle = String(q).toLowerCase();
      rows = rows.filter((r) =>
        (r.patient.name || '').toLowerCase().includes(needle) ||
        (r.patient.phone || '').toLowerCase().includes(needle) ||
        (r.openRequest?.complaint || '').toLowerCase().includes(needle) ||
        (r.openRequest?.chiefComplaint || '').toLowerCase().includes(needle) ||
        (r.patient.patientProfile?.existingConditions || '').toLowerCase().includes(needle));
    }

    // Highest need first; among equals, whoever has waited longest.
    rows.sort((a, b) =>
      b.priorityScore - a.priorityScore ||
      new Date(a.openRequest?.createdAt || 8640000000000) - new Date(b.openRequest?.createdAt || 8640000000000));

    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /doctors — the clinician directory.
 *
 * Clinician-only, and that is the point. A patient browsing a list of doctors
 * was the access-control problem this release exists to fix: patients reach
 * care through the Iris agent, and a doctor offers them a call.
 */
router.get('/', auth, requireClinician, async (req, res) => {
  try {
    const doctors = await User.findAll({
      where: { role: { [Op.in]: ['doctor', 'nurse', 'health_worker'] }, credentialStatus: 'approved' },
      attributes: ['id', 'name', 'email', 'profilePhoto', 'isOnline'],
      include: [{ model: DoctorProfile, as: 'doctorProfile' }],
    });
    res.json(doctors);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
