/**
 * The access-control boundary, as executable rules.
 *
 * The product has one directional rule and it is easy to break by accident:
 *
 *   clinicians see lists of patients;  patients never see lists of clinicians
 *   clinicians offer calls;            patients only accept or decline them
 *
 * Every assertion below is a route that would otherwise quietly reopen one of
 * those holes. Run with: npm test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const jwt = require('jsonwebtoken');

// A throwaway database, chosen before the models module is first required.
process.env.SQLITE_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'iris-test-')), 'test.db');
process.env.JWT_SECRET = 'test_secret';
delete process.env.OPENAI_API_KEY;      // exercise the offline agent

const { buildApp } = require('../src/app');
const {
  sequelize, User, PatientProfile, DoctorProfile, Availability,
  CareRequest, CallRequest, Appointment,
} = require('../src/models');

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

  const [patient, other, doctor, nurse, admin] = await User.bulkCreate([
    { phone: '+100000001', name: 'Test Patient', role: 'patient', consentGiven: true },
    { phone: '+100000002', name: 'Other Patient', role: 'patient', consentGiven: true },
    { phone: '+100000003', name: 'Test Doctor', role: 'doctor', credentialStatus: 'approved', consentGiven: true },
    { phone: '+100000004', name: 'Test Nurse', role: 'nurse', credentialStatus: 'approved', consentGiven: true },
    { phone: '+100000005', name: 'Test Admin', role: 'admin', credentialStatus: 'approved', consentGiven: true },
  ], { returning: true });

  Object.assign(ids, {
    patient: patient.id, other: other.id, doctor: doctor.id, nurse: nurse.id, admin: admin.id,
  });
  Object.assign(tokens, {
    patient: sign(patient), other: sign(other), doctor: sign(doctor),
    nurse: sign(nurse), admin: sign(admin),
  });

  await PatientProfile.bulkCreate([
    { userId: patient.id, dateOfBirth: '1980-01-01', existingConditions: 'Hypertension' },
    { userId: other.id, dateOfBirth: '1990-01-01' },
  ]);
  await DoctorProfile.create({ userId: doctor.id, specialization: 'General Practice', consultationFee: 10 });
  // Weekday availability, so the decline path has somewhere to propose into.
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

// ─── Patients cannot enumerate clinicians ─────────────────────────────────────

test('a patient cannot list doctors', async () => {
  const res = await call('GET', '/doctors', { token: tokens.patient });
  assert.equal(res.status, 403);
});

test('a clinician can list doctors', async () => {
  const res = await call('GET', '/doctors', { token: tokens.doctor });
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body));
});

test('the old patient-facing doctor directory is gone', async () => {
  const res = await call('GET', '/appointments/doctors/list', { token: tokens.patient });
  assert.notEqual(res.status, 200, 'GET /appointments/doctors/list must not serve a doctor list');
});

test('a patient cannot read a doctor diary of free slots', async () => {
  const date = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  const res = await call('GET', `/appointments/slots/${ids.doctor}?date=${date}`, { token: tokens.patient });
  assert.equal(res.status, 403);
});

// ─── Clinicians see patients ──────────────────────────────────────────────────

test('a clinician gets a patient list, a patient cannot', async () => {
  const asDoctor = await call('GET', '/doctors/me/patients', { token: tokens.doctor });
  assert.equal(asDoctor.status, 200);
  assert.ok(Array.isArray(asDoctor.body));

  const asPatient = await call('GET', '/doctors/me/patients', { token: tokens.patient });
  assert.equal(asPatient.status, 403);
});

test('a nurse counts as a clinician', async () => {
  const res = await call('GET', '/doctors/me/patients', { token: tokens.nurse });
  assert.equal(res.status, 200);
});

test('a patient cannot read another patient record or history', async () => {
  const record = await call('GET', `/patients/${ids.other}`, { token: tokens.patient });
  assert.equal(record.status, 403);

  const history = await call('GET', `/patients/${ids.other}/full-history`, { token: tokens.patient });
  assert.equal(history.status, 403);
});

test('a patient can read their own record', async () => {
  const res = await call('GET', `/patients/${ids.patient}`, { token: tokens.patient });
  assert.equal(res.status, 200);
  assert.equal(res.body.id, ids.patient);
});

test('a clinician can read a patient record', async () => {
  const res = await call('GET', `/patients/${ids.patient}/full-history`, { token: tokens.doctor });
  assert.equal(res.status, 200);
  assert.ok(res.body.patient);
});

// ─── The patient's only way in ────────────────────────────────────────────────

test('a patient opens a care request; a doctor cannot open one for themselves', async () => {
  const mine = await call('POST', '/care-requests', {
    token: tokens.patient,
    body: { complaint: 'I have had a tight band headache for two days and I have not been drinking water.' },
  });
  assert.equal(mine.status, 201);
  assert.equal(mine.body.status, 'agent_active');
  ids.careRequest = mine.body.id;

  const theirs = await call('POST', '/care-requests', {
    token: tokens.doctor, body: { complaint: 'test' },
  });
  assert.equal(theirs.status, 403);
});

test('a care request is scored on arrival and the client cannot set its priority', async () => {
  const res = await call('PATCH', `/care-requests/${ids.careRequest}`, {
    token: tokens.patient,
    body: { priorityScore: 99, priorityBand: 'critical', triageLevel: 'routine' },
  });
  assert.equal(res.status, 200);
  assert.notEqual(res.body.priorityBand, 'critical', 'band must come from the engine, not the request body');
  assert.ok(res.body.priorityScore < 99);
});

test('a patient cannot touch another patient care request', async () => {
  const res = await call('PATCH', `/care-requests/${ids.careRequest}`, {
    token: tokens.other, body: { resolve: true },
  });
  assert.equal(res.status, 403);
});

test('the clinical queue is clinician-only and sorted highest need first', async () => {
  // An emergency and a routine complaint, so the ordering has something to do.
  const emergency = await call('POST', '/care-requests', {
    token: tokens.other,
    body: { complaint: 'My father has chest pain spreading to his arm and he is sweating badly.' },
  });
  assert.equal(emergency.status, 201);
  await call('PATCH', `/care-requests/${emergency.body.id}`, {
    token: tokens.other,
    body: { escalate: true, escalationReason: 'Cardiac red flag', triageLevel: 'emergency' },
  });
  await call('PATCH', `/care-requests/${ids.careRequest}`, {
    token: tokens.patient,
    body: { escalate: true, escalationReason: 'Patient asked for a doctor' },
  });

  const denied = await call('GET', '/care-requests/queue', { token: tokens.patient });
  assert.equal(denied.status, 403);

  const queue = await call('GET', '/care-requests/queue', { token: tokens.doctor });
  assert.equal(queue.status, 200);
  assert.ok(queue.body.length >= 2);

  const scores = queue.body.map((r) => r.priorityScore);
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a), 'queue must be sorted by priority, descending');
  assert.equal(queue.body[0].priorityBand, 'critical', 'the cardiac red flag belongs at the top');
});

test('queue search and band filter work', async () => {
  const search = await call('GET', '/care-requests/queue?q=chest', { token: tokens.doctor });
  assert.equal(search.status, 200);
  assert.ok(search.body.length >= 1);
  assert.ok(search.body.every((r) => JSON.stringify(r).toLowerCase().includes('chest')));

  const band = await call('GET', '/care-requests/queue?band=critical', { token: tokens.doctor });
  assert.ok(band.body.every((r) => r.priorityBand === 'critical'));
});

test('a clinician brief carries the transcript, the reasoning and the history', async () => {
  const res = await call('GET', `/care-requests/${ids.careRequest}/brief`, { token: tokens.doctor });
  assert.equal(res.status, 200);
  assert.ok(res.body.careRequest);
  assert.ok(Array.isArray(res.body.priority.reasons));
  assert.ok(res.body.history.consultations);
  assert.ok(res.body.history.vitals);

  const denied = await call('GET', `/care-requests/${ids.careRequest}/brief`, { token: tokens.patient });
  assert.equal(denied.status, 403);
});

// ─── Calls: offered by the clinician, answered by the patient ─────────────────

test('a patient cannot request a call', async () => {
  const res = await call('POST', '/calls', {
    token: tokens.patient,
    body: { patientId: ids.patient, careRequestId: ids.careRequest },
  });
  assert.equal(res.status, 403);
});

test('a clinician offers a call, and the system picks the time if none is given', async () => {
  const res = await call('POST', '/calls', {
    token: tokens.doctor,
    body: { patientId: ids.patient, careRequestId: ids.careRequest, note: 'To review your headache' },
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.status, 'pending');
  assert.ok(new Date(res.body.proposedAt) > new Date(), 'a proposed time must be in the future');
  ids.call = res.body.id;
});

test('a patient cannot book an appointment directly', async () => {
  const res = await call('POST', '/appointments', {
    token: tokens.patient,
    body: { doctorId: ids.doctor, scheduledAt: new Date(Date.now() + 864e5).toISOString() },
  });
  assert.equal(res.status, 403);
});

test('a patient cannot answer a call offered to someone else', async () => {
  const res = await call('PATCH', `/calls/${ids.call}/decline`, { token: tokens.other });
  assert.equal(res.status, 403);
});

test('declining is answered automatically with a different time', async () => {
  const res = await call('PATCH', `/calls/${ids.call}/decline`, {
    token: tokens.patient, body: { reason: 'I am at work then' },
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.call.status, 'declined');

  const next = res.body.replacement;
  assert.ok(next, 'a decline must produce a replacement offer, not a dead end');
  assert.equal(next.status, 'pending');
  assert.equal(next.attempt, 2);
  assert.equal(next.autoProposed, true);
  assert.notEqual(
    new Date(next.proposedAt).getTime(),
    new Date(res.body.call.proposedAt).getTime(),
    'the new time must actually differ from the one declined',
  );
  assert.match(res.body.message, /\d/, 'the patient is told the new time in words');
  ids.call2 = next.id;
});

test('the automatic re-proposal stops after four attempts', async () => {
  let current = ids.call2;
  const seen = [];
  for (let i = 0; i < 5; i++) {
    const res = await call('PATCH', `/calls/${current}/decline`, { token: tokens.patient });
    assert.equal(res.status, 200);
    seen.push(res.body.replacement?.attempt ?? null);
    if (!res.body.replacement) {
      assert.match(res.body.message, /contact you directly/i);
      return;
    }
    current = res.body.replacement.id;
  }
  assert.fail(`re-proposed forever: attempts ${seen.join(', ')}`);
});

test('accepting an offer creates the appointment', async () => {
  const offer = await call('POST', '/calls', {
    token: tokens.doctor, body: { patientId: ids.patient, mode: 'voice' },
  });
  assert.equal(offer.status, 201);

  const accepted = await call('PATCH', `/calls/${offer.body.id}/accept`, { token: tokens.patient });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.call.status, 'accepted');
  assert.ok(accepted.body.appointment.id);
  assert.equal(accepted.body.appointment.consultationType, 'voice');

  const appt = await Appointment.findByPk(accepted.body.appointment.id);
  assert.equal(appt.patientId, ids.patient);
  assert.equal(appt.doctorId, ids.doctor);

  // And it cannot be accepted twice.
  const again = await call('PATCH', `/calls/${offer.body.id}/accept`, { token: tokens.patient });
  assert.equal(again.status, 409);
});

test('a patient cannot move an appointment, only cancel it', async () => {
  const offer = await call('POST', '/calls', { token: tokens.doctor, body: { patientId: ids.patient } });
  const accepted = await call('PATCH', `/calls/${offer.body.id}/accept`, { token: tokens.patient });
  const apptId = accepted.body.appointment.id;

  const moved = await call('PATCH', `/appointments/${apptId}`, {
    token: tokens.patient, body: { scheduledAt: new Date(Date.now() + 5 * 864e5).toISOString() },
  });
  assert.equal(moved.status, 403);

  const cancelled = await call('PATCH', `/appointments/${apptId}`, {
    token: tokens.patient, body: { status: 'cancelled' },
  });
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.status, 'cancelled');
});

test('an uninvolved patient cannot cancel someone else appointment', async () => {
  const offer = await call('POST', '/calls', { token: tokens.doctor, body: { patientId: ids.patient } });
  const accepted = await call('PATCH', `/calls/${offer.body.id}/accept`, { token: tokens.patient });

  const res = await call('PATCH', `/appointments/${accepted.body.appointment.id}`, {
    token: tokens.other, body: { status: 'cancelled' },
  });
  assert.equal(res.status, 403);
});

// ─── Every route needs a token ────────────────────────────────────────────────

test('nothing is readable without a token', async () => {
  for (const url of [
    '/doctors', '/doctors/me/patients', '/care-requests/queue',
    '/care-requests/mine', '/calls/mine', `/patients/${ids.patient}`,
  ]) {
    const res = await call('GET', url);
    assert.equal(res.status, 401, `${url} must require a token`);
  }
});

// ─── A declined time must produce a real alternative ──────────────────────────
// Offering 08:30 to somebody who just said 08:00 does not work is the same
// offer with extra steps. Each refusal has to move into a different part of
// the week.

test('each re-proposal lands in a genuinely different part of the week', async () => {
  const first = await call('POST', '/calls', {
    token: tokens.doctor,
    body: { patientId: ids.patient, proposedAt: nextWeekday(9, 0).toISOString() },
  });
  assert.equal(first.status, 201);

  const times = [new Date(first.body.proposedAt)];
  let current = first.body.id;

  for (let i = 0; i < 3; i++) {
    const res = await call('PATCH', `/calls/${current}/decline`, {
      token: tokens.patient, body: { reason: 'I am at work then' },
    });
    assert.equal(res.status, 200);
    if (!res.body.replacement) break;
    times.push(new Date(res.body.replacement.proposedAt));
    current = res.body.replacement.id;
  }

  assert.ok(times.length >= 3, 'expected at least two re-proposals');

  for (let i = 1; i < times.length; i++) {
    const gapHours = (times[i] - times[i - 1]) / 36e5;
    assert.ok(gapHours >= 4,
      `offer ${i + 1} is only ${gapHours.toFixed(1)}h after the one declined — not a real alternative`);
    const sameDay = times[i].toDateString() === times[i - 1].toDateString();
    const samePart = daypartOf(times[i]) === daypartOf(times[i - 1]);
    assert.ok(!(sameDay && samePart),
      `offer ${i + 1} is the same part of the same day as the declined one`);
  }

  // And every offer is still inside the clinician's published hours.
  times.forEach((t) => {
    assert.ok(t.getHours() >= 9 && t.getHours() < 17, `${t.toISOString()} is outside 09:00–17:00`);
    assert.ok(![0, 6].includes(t.getDay()), `${t.toISOString()} falls at a weekend`);
  });
});

function daypartOf(d) {
  const h = d.getHours();
  return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
}

/** The next Mon–Fri at a given time, at least a day out. */
function nextWeekday(hour, minute) {
  const d = new Date(Date.now() + 864e5);
  d.setHours(hour, minute, 0, 0);
  while ([0, 6].includes(d.getDay())) d.setDate(d.getDate() + 1);
  return d;
}
