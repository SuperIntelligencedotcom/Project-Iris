const { AuditLog, MetricEvent } = require('../models');

/**
 * Clinical governance helpers.
 *
 * audit() writes an attributable record for anything that changes care.
 * metric() writes an anonymous product event used by /api/admin/impact.
 * Both are best-effort: an analytics/write failure must never break triage.
 */
async function audit(actor, action, detail = {}, subject = null) {
  try {
    await AuditLog.create({
      actorId: actor?.id || null,
      actorRole: actor?.role || (actor === 'system' ? 'system' : null),
      action,
      subjectId: subject?.id || subject?.userId || null,
      subjectType: subject?.type || null,
      detail,
    });
  } catch (err) {
    console.warn('Audit write failed:', err.message);
  }
}

async function metric(kind, { patientId, careRequestId, language, data = {} } = {}) {
  try {
    await MetricEvent.create({ kind, patientId, careRequestId, language, data });
  } catch (err) {
    console.warn('Metric write failed:', err.message);
  }
}

module.exports = { audit, metric };
