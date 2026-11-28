/**
 * Priority engine.
 *
 * Turns a care request into a single score and a band, so a doctor's list can
 * be read top to bottom and the person who needs attention first is at the
 * top. Every point added carries a human-readable reason, because a clinician
 * will not trust a ranking they cannot interrogate.
 *
 * Score is 0 to 100. The inputs, in rough order of weight:
 *
 *   red flags        0 to 45  explicit emergency language in the complaint
 *   agent triage     0 to 20  what the Iris agent concluded
 *   vitals           0 to 20  most recent readings outside safe range
 *   world signals    0 to 30  what is circulating right now (worldHealth.js)
 *   vulnerability    0 to 14  age, pregnancy, comorbidities, allergies
 *   waiting          0 to 10  how long they have been unanswered
 *   escalation       0 to 8   the agent gave up rather than resolved it
 */

const { Vital, PatientProfile } = require('../models');
const world = require('./worldHealth');
const { mentionsAffirmatively } = require('./negation');
const redflags = require('./redflags');
const concepts = require('./concepts');

// ─── Red flags ────────────────────────────────────────────────────────────────
// The patterns themselves live in services/redflags.js, shared with the agent,
// so the thing that stops a conversation and the thing that tops the queue can
// never drift apart.

const TRIAGE_POINTS = { emergency: 20, urgent: 12, routine: 0 };

/**
 * Concept weights.
 *
 * The red-flag patterns only fire on a qualified phrase: "bleeding heavily",
 * "won't stop bleeding". A patient who wrote "I was bleeding" scored nothing,
 * so once the safety gate began escalating them correctly they arrived in the
 * queue ranked below a mild headache. Escalating someone correctly and then
 * burying them is still a failure.
 *
 * These score the concept itself, unqualified, from services/concepts.js.
 */
const CONCEPT_POINTS = {
  self_harm: 34,
  consciousness: 30,
  neuro_deficit: 30,
  chest_symptoms: 30,
  breathing_difficulty: 30,
  bleeding: 28,
  dehydration: 26,
  infant: 24,
  trauma: 20,
  severe_pain: 18,
  immunosuppression: 18,
  pregnancy: 16,
  systemic_alarm: 16,
  fever_persistent: 14,
};

/** The combined ceiling for red flags and concepts together. */
const ALARM_CEILING = 50;

/**
 * Score the clinical concepts present. Reported apart from the red flags so a
 * clinician can see which of the two put someone where they are.
 */
function scoreConcepts(text) {
  const found = concepts.detectAll(text)
    .map((c) => ({ ...c, points: CONCEPT_POINTS[c.key] || 0 }))
    .filter((c) => c.points > 0)
    .sort((a, b) => b.points - a.points);

  if (!found.length) return { points: 0, reasons: [] };

  // The worst sets the floor; the rest add a little.
  const points = Math.min(ALARM_CEILING, found[0].points + (found.length - 1) * 4);
  return {
    points,
    reasons: found.slice(0, 3).map((c) => ({
      kind: 'concept',
      label: `${c.label}${c.cues.length ? ` ("${c.cues[0]}")` : ''}`,
      points: c.points,
    })),
  };
}

// Safe ranges for the vitals we store. Outside these, the reading contributes.
const VITAL_RULES = {
  blood_pressure: { high: 160, critical: 180, lowBound: 90,  label: 'Blood pressure' },
  blood_sugar:    { high: 14,  critical: 20,  lowBound: 3.5, label: 'Blood sugar' },
  heart_rate:     { high: 110, critical: 130, lowBound: 50,  label: 'Heart rate' },
  oxygen:         { low: 94,   criticalLow: 90,               label: 'Oxygen saturation' },
  temperature:    { high: 38.5, critical: 39.5, lowBound: 35, label: 'Temperature' },
};

function scoreRedFlags(text) {
  const found = redflags.detect(text);
  if (!found.length) return { points: 0, reasons: [] };
  // The worst flag sets the floor; further flags add a little, capped.
  const points = Math.min(45, found[0].points + (found.length - 1) * 3);
  return {
    points,
    reasons: found.slice(0, 3).map((f) => ({ kind: 'red_flag', label: f.label, points: f.points })),
  };
}

function scoreVitals(vitals) {
  let points = 0;
  const reasons = [];

  // One reading per kind, the most recent.
  const latest = {};
  (vitals || []).forEach((v) => {
    if (!latest[v.kind] || new Date(v.recordedAt) > new Date(latest[v.kind].recordedAt)) latest[v.kind] = v;
  });

  Object.entries(latest).forEach(([kind, v]) => {
    const rule = VITAL_RULES[kind];
    if (!rule || v.value == null) return;
    const value = Number(v.value);
    let p = 0;
    let how = '';

    if (rule.criticalLow != null && value <= rule.criticalLow) { p = 20; how = 'critically low'; }
    else if (rule.low != null && value < rule.low)             { p = 10; how = 'low'; }
    else if (rule.critical != null && value >= rule.critical)  { p = 20; how = 'critically high'; }
    else if (rule.high != null && value >= rule.high)          { p = 10; how = 'high'; }
    else if (rule.lowBound != null && value <= rule.lowBound)  { p = 12; how = 'low'; }

    if (p > 0) {
      points += p;
      reasons.push({ kind: 'vital', label: `${rule.label} ${how} (${v.display || value}${v.unit || ''})`, points: p });
    }
  });

  return { points: Math.min(20, points), reasons };
}

function scoreVulnerability(profile, complaint) {
  let points = 0;
  const reasons = [];
  if (!profile) return { points, reasons };

  // Age
  if (profile.dateOfBirth) {
    const age = Math.floor((Date.now() - new Date(profile.dateOfBirth)) / (365.25 * 864e5));
    if (age >= 0 && age < 5)   { points += 8; reasons.push({ kind: 'vulnerability', label: `Child under 5 (${age})`, points: 8 }); }
    else if (age >= 70)        { points += 7; reasons.push({ kind: 'vulnerability', label: `Age ${age}`, points: 7 }); }
    else if (age >= 60)        { points += 4; reasons.push({ kind: 'vulnerability', label: `Age ${age}`, points: 4 }); }
  }

  // Comorbidity load, each named chronic condition raises the floor.
  const conditions = (profile.existingConditions || '').toLowerCase();
  const CHRONIC = ['diabet', 'hypertens', 'hiv', 'asthma', 'copd', 'sickle', 'kidney', 'heart failure', 'cancer', 'epilep', 'tubercul'];
  const hits = CHRONIC.filter((k) => conditions.includes(k));
  if (hits.length) {
    const p = Math.min(6, hits.length * 3);
    points += p;
    reasons.push({ kind: 'vulnerability', label: `${hits.length} chronic condition${hits.length === 1 ? '' : 's'} on file`, points: p });
  }

  // Pregnancy, from either side
  const pregnant = /pregnan/.test(conditions) || /pregnan/.test((complaint || '').toLowerCase());
  if (pregnant) { points += 6; reasons.push({ kind: 'vulnerability', label: 'Pregnancy', points: 6 }); }

  return { points: Math.min(14, points), reasons };
}

function scoreWaiting(createdAt) {
  if (!createdAt) return { points: 0, reasons: [] };
  const hours = (Date.now() - new Date(createdAt)) / 36e5;
  // Nothing should sit unanswered. Waiting earns priority slowly, then faster.
  const points = Math.min(10, Math.round((hours / 24) * 6));
  if (points <= 0) return { points: 0, reasons: [] };
  const label = hours < 48 ? `Waiting ${Math.round(hours)}h` : `Waiting ${Math.round(hours / 24)} days`;
  return { points, reasons: [{ kind: 'waiting', label, points }] };
}

function bandFor(score) {
  if (score >= 60) return 'critical';
  if (score >= 38) return 'high';
  if (score >= 18) return 'medium';
  return 'low';
}

/**
 * Score one care request. Reads the patient's vitals and profile itself so
 * callers only have to hand over the request.
 *
 * @returns {{score:number, band:string, reasons:Array, worldContext:string}}
 */
async function scoreCareRequest(careRequest) {
  const text = [
    careRequest.complaint,
    careRequest.chiefComplaint,
    careRequest.agentSummary,
    careRequest.escalationReason,
    ...(Array.isArray(careRequest.conversation)
      ? careRequest.conversation.filter((m) => m.role === 'user').map((m) => m.content)
      : []),
  ].filter(Boolean).join(' . ');

  const [vitals, profile] = await Promise.all([
    Vital.findAll({ where: { patientId: careRequest.patientId }, order: [['recordedAt', 'DESC']], limit: 40 }),
    PatientProfile.findOne({ where: { userId: careRequest.patientId } }),
  ]);

  const flags  = scoreRedFlags(text);
  const concept = scoreConcepts(text);
  const vits   = scoreVitals(vitals);
  const vuln   = scoreVulnerability(profile, text);
  // A case the agent closed is not waiting on a clinician, so it earns no
  // queue-age priority, otherwise old resolved cases drift up the list.
  const open = ['agent_active', 'awaiting_doctor', 'doctor_assigned'].includes(careRequest.status);
  const wait   = open ? scoreWaiting(careRequest.createdAt) : { points: 0, reasons: [] };

  const triagePoints = TRIAGE_POINTS[careRequest.triageLevel] || 0;
  const triageReasons = triagePoints
    ? [{ kind: 'triage', label: `Iris agent assessed as ${careRequest.triageLevel}`, points: triagePoints }]
    : [];

  // What is circulating right now, matched against this complaint.
  const region = [profile?.address, profile?.nearestHospital].filter(Boolean).join(' ');
  const matches = world.matchSignals(text, region);
  const worldPoints = Math.min(30, matches.reduce((sum, m) => sum + m.points, 0));
  const worldReasons = matches.slice(0, 2).map((m) => ({
    kind: 'world',
    label: `${m.condition} ${m.trend}, matches "${m.matched.slice(0, 2).join(', ')}"`,
    points: Math.round(m.points),
  }));

  const escalationPoints = careRequest.status === 'awaiting_doctor' && careRequest.escalationReason ? 8 : 0;
  const escalationReasons = escalationPoints
    ? [{ kind: 'escalation', label: 'Agent could not resolve it', points: escalationPoints }]
    : [];

  // Red flags and concepts describe the same kind of danger, so they share a
  // ceiling rather than stacking into a meaningless number.
  const alarm = Math.min(ALARM_CEILING, flags.points + concept.points);

  const score = Math.max(0, Math.min(100, Math.round(
    alarm + vits.points + vuln.points + wait.points + triagePoints + worldPoints + escalationPoints)));

  return {
    score,
    band: bandFor(score),
    reasons: [
      ...flags.reasons, ...concept.reasons, ...triageReasons, ...vits.reasons,
      ...worldReasons, ...vuln.reasons, ...escalationReasons, ...wait.reasons,
    ].sort((a, b) => b.points - a.points),
    worldContext: matches.length
      ? matches.slice(0, 2).map((m) => `${m.condition} (${m.trend}): ${m.note}`).join(' ')
      : '',
  };
}

/** Score and persist. Safe to call often; it only writes when it changes. */
async function rescore(careRequest) {
  const result = await scoreCareRequest(careRequest);
  if (
    careRequest.priorityScore !== result.score ||
    careRequest.priorityBand !== result.band ||
    careRequest.worldContext !== result.worldContext
  ) {
    await careRequest.update({
      priorityScore: result.score,
      priorityBand: result.band,
      priorityReasons: result.reasons,
      worldContext: result.worldContext,
      scoredAt: new Date(),
    });
  }
  return result;
}

module.exports = {
  scoreCareRequest, rescore, bandFor, scoreRedFlags, scoreConcepts,
  CONCEPT_POINTS, FLAGS: redflags.FLAGS,
};
