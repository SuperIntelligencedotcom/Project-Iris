const express = require('express');
const router = express.Router();
const { User, Appointment, Payment, Consultation, DoctorProfile, sequelize } = require('../models');
const { auth, requireRole } = require('../middleware/auth');

// GET /admin/pending-credentials — list all medical staff awaiting verification
router.get('/pending-credentials', auth, requireRole('admin'), async (req, res) => {
  try {
    const users = await User.findAll({
      where: { credentialStatus: 'pending' },
      attributes: ['id', 'name', 'phone', 'role', 'email', 'credentialUrl', 'createdAt'],
      include: [{ model: DoctorProfile, as: 'doctorProfile', required: false,
                  attributes: ['specialization', 'registrationNo', 'experience'] }],
    });
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /admin/verify/:userId — approve or reject credential
router.patch('/verify/:userId', auth, requireRole('admin'), async (req, res) => {
  try {
    const { status } = req.body; // 'approved' or 'rejected'
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Status must be approved or rejected' });
    }
    const user = await User.findByPk(req.params.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    await user.update({ credentialStatus: status, verified: status === 'approved' });
    res.json({ message: `User ${status}`, user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /admin/users — all users
router.get('/users', auth, requireRole('admin'), async (req, res) => {
  try {
    const users = await User.findAll({ attributes: { exclude: ['otp', 'otpExpiry'] } });
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /admin/stats
 *
 * Everything the admin dashboard needs in one request: headline counts with
 * a week-on-week change, the specialty split for the donut, and a weekly
 * series for the trend chart.
 */
router.get('/stats', auth, requireRole('admin'), async (req, res) => {
  try {
    const DAY = 86400000;
    const now = Date.now();
    const weekAgo = new Date(now - 7 * DAY);
    const twoWeeksAgo = new Date(now - 14 * DAY);

    const [users, appointments, payments, consultations, docProfiles] = await Promise.all([
      User.findAll(),
      Appointment.findAll(),
      Payment.findAll(),
      Consultation.findAll(),
      DoctorProfile.findAll(),
    ]);

    const isDoctor = (u) => ['doctor', 'nurse', 'health_worker'].includes(u.role);
    const since = (rows, from, to, field = 'createdAt') =>
      rows.filter((r) => {
        const d = new Date(r[field]).getTime();
        return d >= from.getTime() && (!to || d < to.getTime());
      }).length;

    /** Percentage change between the last 7 days and the 7 before that. */
    const delta = (rows, field = 'createdAt') => {
      const recent = since(rows, weekAgo, null, field);
      const prior = since(rows, twoWeeksAgo, weekAgo, field);
      if (!prior) return recent ? 100 : 0;
      return Number((((recent - prior) / prior) * 100).toFixed(1));
    };

    const paid = payments.filter((p) => p.status === 'paid');
    const revenue = paid.reduce((sum, p) => sum + (p.amount || 0), 0);

    // Specialty split — what the donut shows
    const specCounts = {};
    appointments.forEach((a) => {
      const prof = docProfiles.find((d) => d.userId === a.doctorId);
      const spec = (prof?.specialization || 'General').split(/[&,]/)[0].trim();
      specCounts[spec] = (specCounts[spec] || 0) + 1;
    });
    const departments = Object.entries(specCounts)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);

    // Eight weeks of booked vs completed, for the line chart
    const weeks = [];
    for (let w = 7; w >= 0; w--) {
      const start = new Date(now - (w + 1) * 7 * DAY);
      const end = new Date(now - w * 7 * DAY);
      const inWeek = appointments.filter((a) => {
        const d = new Date(a.scheduledAt).getTime();
        return d >= start.getTime() && d < end.getTime();
      });
      weeks.push({
        label: `${start.getDate()}/${start.getMonth() + 1}`,
        booked: inWeek.length,
        completed: inWeek.filter((a) => a.status === 'completed').length,
      });
    }

    res.json({
      totals: {
        doctors:      { value: users.filter(isDoctor).length,            change: delta(users.filter(isDoctor)) },
        patients:     { value: users.filter((u) => u.role === 'patient').length, change: delta(users.filter((u) => u.role === 'patient')) },
        appointments: { value: appointments.length,                      change: delta(appointments, 'scheduledAt') },
        revenue:      { value: Math.round(revenue),                      change: delta(paid), currency: 'USD' },
      },
      pendingApprovals: users.filter((u) => isDoctor(u) && u.credentialStatus === 'pending').length,
      activeNow: consultations.filter((c) => c.status === 'active').length,
      departments,
      weeks,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
