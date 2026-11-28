/**
 * Regression coverage for the six product improvements:
 * the emergency handover, reopened cases, callback promises, impact metrics,
 * explicit caregiver consent and language-aware offline advice.
 *
 * Run with: node --test test/improvements.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const jwt = require('jsonwebtoken');

process.env.SQLITE_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'iris-improve-')), 'test.db');
process.env.JWT_SECRET = 'test_secret';
delete process.env.OPENAI_API_KEY;

const { buildApp } = require('../src/app');
const { sequelize, User, PatientProfile, DoctorProfile, Availability } = require('../src/models');
const { offlineAgent } = require('../src/routes/ai');

let base;
let server;
const ids = {};
const tokens = {};

const sign = (user) => jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET);

async function call(method, url, { token, body } = {}) {
  const res = await fetch(`${base}${url}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch { /* empty body */ }
  return { status: res.status, body: json };
}

test.before(async () => {
  await sequelize.sync({ force: true });
  const [patient, caregiver, doctor, admin] = await User.bulkCreate([
    { phone: '+200000001', name: 'Ama', role: 'patient', language: 'am', consentGiven: true },
    { phone: '+200000002', name: 'Helper', role: 'patient', consentGiven: true },
    { phone: '+200000003', name: 'Dr Iris', role: 'doctor', credentialStatus: 'approved', consentGiven: true },
    { phone: '+200000004', name: 'Admin', role: 'admin', credentialStatus: 'approved', consentGiven: true },
  ], { returning: true });

  Object.assign(ids, { patient: patient.id, caregiver: caregiver.id, doctor: doctor.id, admin: admin.id });
  Object.assign(tokens, {
    patient: sign(patient), caregiver: sign(caregiver), doctor: sign(doctor), admin: sign(admin),
  });

  await PatientProfile.create({
    userId: patient.id, nearestHospital: 'District Hospital', emergencyPhone: '+200000099', emergencyNumber: '999',
  });
  await DoctorProfile.create({
    userId: doctor.id, specialization: 'General Practice', consultationFee: 10,
  });
  await Availability.bulkCreate([1, 2, 3, 4, 5].map((dayOfWeek) => ({
    doctorId: doctor.id, dayOfWeek, startTime: '09:00', endTime: '17:00', slotMinutes: 30,
  })));

  server = http.createServer(buildApp());
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${server.address().port}/api`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await sequelize.close();
});

async function newRequest(complaint = 'I have a sore throat') {
  const res = await call('POST', '/care-requests', {
    token: tokens.patient, body: { complaint },
  });
  assert.equal(res.status, 201);
  return res.body;
}

// ─── Language really reaches the clinical answer ──────────────────────────────

test('offline emergency advice is in the patient\'s language', () => {
  const amharic = offlineAgent([{ role: 'user', content: 'chest pain' }], 'am');
  assert.match(amharic.reply, /EMERGENCY:/);
  assert.match(amharic.reply, /አሁን እርዳታ/);

  const zulu = offlineAgent([{ role: 'user', content: 'chest pain' }], 'zu');
  assert.match(zulu.reply, /usizo manje/);
});

test('offline opening and resolution carry the chosen language', () => {
  const opening = offlineAgent([], 'fr');
  assert.match(opening.reply, /Bonjour/);
  // The playbook needs its few questions asked before it resolves.
  const conversation = [{ role: 'user', content: 'tension headache for three days' }];
  for (let i = 0; i < 4; i++) {
    conversation.push({ role: 'assistant', content: 'How long has this been going on?' });
    conversation.push({ role: 'user', content: 'three days' });
  }
  const resolved = offlineAgent(conversation, 'fr');
  assert.match(resolved.reply, /Voici ce que je ferais/);
});

// ─── Emergency handover ───────────────────────────────────────────────────────

test('an emergency carries local details and needs clinician acknowledgement', async () => {
  const cr = await newRequest();
  const raised = await call('POST', `/care-requests/${cr.id}/emergency`, {
    token: tokens.patient, body: { emergencyNumber: '999' },
  });
  assert.equal(raised.status, 200);
  assert.equal(raised.body.emergencyNumber, '999');
  assert.equal(raised.body.nearestHospital, 'District Hospital');

  const pending = await call('GET', '/care-requests/emergencies/pending', { token: tokens.doctor });
  assert.equal(pending.status, 200);
  assert.ok(pending.body.some((e) => e.id === cr.id));

  const denied = await call('GET', '/care-requests/emergencies/pending', { token: tokens.patient });
  assert.equal(denied.status, 403);

  const ack = await call('PATCH', `/care-requests/${cr.id}/emergency/ack`, { token: tokens.doctor });
  assert.equal(ack.status, 200);
  assert.ok(ack.body.emergencyAckAt);

  const after = await call('GET', '/care-requests/emergencies/pending', { token: tokens.doctor });
  assert.equal(after.body.some((e) => e.id === cr.id), false);

  const again = await call('PATCH', `/care-requests/${cr.id}/emergency/ack`, { token: tokens.doctor });
  assert.equal(again.status, 409);

  // With no client-supplied number, the patient's own country setting wins.
  const local = await newRequest();
  const defaulted = await call('POST', `/care-requests/${local.id}/emergency`, { token: tokens.patient });
  assert.equal(defaulted.body.emergencyNumber, '999');
});

test('a patient cannot acknowledge another patient\'s emergency', async () => {
  const cr = await newRequest();
  await call('POST', `/care-requests/${cr.id}/emergency`, { token: tokens.patient });
  const res = await call('PATCH', `/care-requests/${cr.id}/emergency/ack`, { token: tokens.caregiver });
  assert.equal(res.status, 403);
});

// ─── Reopened cases keep continuity ───────────────────────────────────────────

test('"did not help" keeps the transcript and a second failure escalates', async () => {
  const cr = await newRequest();
  await call('PATCH', `/care-requests/${cr.id}`, {
    token: tokens.patient,
    body: {
      conversation: [{ role: 'user', content: 'headache' }, { role: 'assistant', content: 'Try water and rest.' }],
      resolve: true,
    },
  });

  const first = await call('POST', `/care-requests/${cr.id}/reopen`, { token: tokens.patient });
  assert.equal(first.status, 200);
  assert.equal(first.body.reopenCount, 1);
  assert.equal(first.body.status, 'agent_active');
  assert.equal(first.body.conversation.length, 3);   // original two turns + the new one

  await call('PATCH', `/care-requests/${cr.id}`, {
    token: tokens.patient,
    body: { resolve: true },
  });
  const second = await call('POST', `/care-requests/${cr.id}/reopen`, { token: tokens.patient });
  assert.equal(second.status, 200);
  assert.equal(second.body.status, 'awaiting_doctor');
  assert.match(second.body.escalationReason, /did not help twice/);
});

test('a patient cannot reopen someone else\'s case', async () => {
  const cr = await newRequest();
  const res = await call('POST', `/care-requests/${cr.id}/reopen`, { token: tokens.caregiver });
  assert.equal(res.status, 403);
});

// ─── Four declines create a real callback task ────────────────────────────────

test('the fourth decline produces a tracked, due callback', async () => {
  const cr = await newRequest();
  const offered = await call('POST', '/calls', {
    token: tokens.doctor,
    body: { careRequestId: cr.id, patientId: ids.patient, mode: 'voice' },
  });
  assert.equal(offered.status, 201);
  let callId = offered.body.id;

  for (let i = 0; i < 4; i++) {
    const declined = await call('PATCH', `/calls/${callId}/decline`, {
      token: tokens.patient,
      body: { reason: i === 3 ? 'At work then' : undefined },
    });
    assert.equal(declined.status, 200);
    if (declined.body.replacement) callId = declined.body.replacement.id;
    else {
      assert.ok(declined.body.handoff?.dueAt);
      assert.match(declined.body.message, /24 hours/);
    }
  }

  const mine = await call('GET', '/calls/handoffs', { token: tokens.doctor });
  assert.equal(mine.status, 200);
  assert.equal(mine.body.length, 1);
  assert.equal(mine.body[0].note, 'At work then');

  const done = await call('PATCH', `/calls/handoffs/${mine.body[0].id}/done`, { token: tokens.doctor });
  assert.equal(done.status, 200);
  const after = await call('GET', '/calls/handoffs', { token: tokens.doctor });
  assert.equal(after.body.length, 0);
});

// ─── Impact numbers are computed, not hard-coded ──────────────────────────────

test('the impact dashboard reflects real outcomes', async () => {
  const res = await call('GET', '/admin/impact', { token: tokens.admin });
  assert.equal(res.status, 200);
  assert.ok(res.body.care.total >= 4);
  assert.ok(res.body.care.emergency >= 2);
  assert.ok(res.body.calls.handoffsDone >= 1);
  assert.ok(res.body.care.byLanguage.am, 'Amharic cases appear in the language split');
  const denied = await call('GET', '/admin/impact', { token: tokens.patient });
  assert.equal(denied.status, 403);
});

test('client telemetry only accepts known event kinds', async () => {
  const ok = await call('POST', '/metrics', {
    token: tokens.patient, body: { kind: 'degradation', data: { from: 'video', to: 'voice' } },
  });
  assert.equal(ok.status, 201);
  const bad = await call('POST', '/metrics', {
    token: tokens.patient, body: { kind: 'drop_database' },
  });
  assert.equal(bad.status, 400);
});

// ─── Shared-device consent ────────────────────────────────────────────────────

test('proxy access is explicit and revocable', async () => {
  const link = await call('POST', '/patients/caregivers', {
    token: tokens.patient, body: { phone: '+200000002' },
  });
  assert.equal(link.status, 201);
  assert.equal(link.body.link.status, 'active');

  const mine = await call('GET', '/patients/caregivers/mine', { token: tokens.patient });
  assert.equal(mine.body.length, 1);

  const households = await call('GET', '/patients/caregivers/households', { token: tokens.caregiver });
  assert.equal(households.status, 200);

  const revoke = await call('DELETE', `/patients/caregivers/${link.body.link.id}`, { token: tokens.patient });
  assert.equal(revoke.status, 200);
  const after = await call('GET', '/patients/caregivers/mine', { token: tokens.patient });
  assert.equal(after.body.length, 0);
});
