const express = require('express');
const { Op } = require('sequelize');
const {
  CareRequest, CallRequest, CallbackTask, MetricEvent, AuditLog, User,
} = require('../models');
const { auth, requireRole } = require('../middleware/auth');
const { metric } = require('../services/audit');

const router = express.Router();

const ALLOWED = new Set([
  'first_reply', 'outcome', 'reopen', 'emergency', 'call_handoff',
  'degradation', 'offline_queued', 'offline_synced',
]);

/** Client-side signals (connection quality, offline sync) that the server cannot observe. */
router.post('/metrics', auth, async (req, res) => {
  const { kind, careRequestId, data } = req.body || {};
  if (!ALLOWED.has(kind)) return res.status(400).json({ error: 'Unknown event' });
  await metric(kind, {
    patientId: req.user.role === 'patient' ? req.user.id : null,
    careRequestId: careRequestId || null,
    language: req.user.language,
    data: data && typeof data === 'object' ? data : {},
  });
  res.status(201).json({ ok: true });
});

function median(numbers) {
  if (!numbers.length) return null;
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/**
 * GET /api/admin/impact
 * Every headline number in the submission, computed from real rows.
 */
router.get('/admin/impact', auth, requireRole('admin'), async (_req, res) => {
  try {
    const [requests, calls, handoffs, events, users] = await Promise.all([
      CareRequest.findAll(),
      CallRequest.findAll(),
      CallbackTask.findAll(),
      MetricEvent.findAll(),
      User.findAll({ attributes: ['id', 'language'] }),
    ]);

    const languageById = Object.fromEntries(users.map((u) => [u.id, u.language || 'en']));
    const elapsed = (a, b) => (b && a ? new Date(b) - new Date(a) : null);

    const firstGuidance = requests.map((r) => elapsed(r.createdAt, r.firstReplyAt)).filter((n) => n != null && n >= 0);
    const timeToOutcome = requests.map((r) => elapsed(r.createdAt, r.outcomeAt)).filter((n) => n != null && n >= 0);

    const byLanguage = {};
    requests.forEach((r) => {
      const lang = languageById[r.patientId] || 'en';
      byLanguage[lang] ||= { total: 0, resolvedByAgent: 0, escalated: 0 };
      byLanguage[lang].total += 1;
      if (r.resolvedByAgent) byLanguage[lang].resolvedByAgent += 1;
      if (r.status === 'awaiting_doctor' || r.status === 'doctor_assigned') byLanguage[lang].escalated += 1;
    });

    const degradation = {};
    events.filter((e) => e.kind === 'degradation').forEach((e) => {
      const to = e.data?.to || 'unknown';
      degradation[to] = (degradation[to] || 0) + 1;
    });

    const autoOffers = calls.filter((c) => c.autoProposed);
    res.json({
      care: {
        total: requests.length,
        resolvedByAgent: requests.filter((r) => r.resolvedByAgent).length,
        escalated: requests.filter((r) => ['awaiting_doctor', 'doctor_assigned'].includes(r.status)).length,
        emergency: requests.filter((r) => r.triageLevel === 'emergency').length,
        reopened: requests.filter((r) => (r.reopenCount || 0) > 0).length,
        medianFirstGuidanceMs: median(firstGuidance),
        medianOutcomeMs: median(timeToOutcome),
        byLanguage,
      },
      calls: {
        offered: calls.length,
        accepted: calls.filter((c) => c.status === 'accepted').length,
        declined: calls.filter((c) => c.status === 'declined').length,
        autoProposed: autoOffers.length,
        autoAccepted: autoOffers.filter((c) => c.status === 'accepted').length,
        handoffsOpen: handoffs.filter((h) => h.status === 'open').length,
        handoffsDone: handoffs.filter((h) => h.status === 'done').length,
      },
      connectivity: { degradation, offlineQueued: events.filter((e) => e.kind === 'offline_queued').length },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** Last 100 governance decisions, newest first. */
router.get('/admin/audit', auth, requireRole('admin'), async (_req, res) => {
  try {
    const rows = await AuditLog.findAll({ order: [['at', 'DESC']], limit: 100 });
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
