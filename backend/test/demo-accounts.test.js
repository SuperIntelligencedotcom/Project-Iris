/**
 * The sign-in list is never empty.
 *
 * The demo was shown on a database that had never been through seed.js, so
 * the only account on the sign-in screen was a nurse who had registered
 * herself and was still awaiting approval: nobody could sign in as a patient
 * or as a doctor and see the product at all.
 *
 * These assertions are the guarantee that replaced it — a patient and a
 * doctor, with history behind them, on every boot, without disturbing
 * anything already in the database.
 *
 * Run with: npm test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');

// A throwaway database, chosen before the models module is first required.
process.env.SQLITE_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'iris-demo-')), 'test.db');
process.env.JWT_SECRET = 'test_secret';

const { buildApp } = require('../src/app');
const {
  sequelize, User, PatientProfile, DoctorProfile, Availability,
  Appointment, Consultation, Prescription, Payment, TestResult, Vital, CareRequest,
} = require('../src/models');
const {
  ensureDemoAccounts, DEMO_PATIENT_PHONE, DEMO_DOCTOR_PHONE,
} = require('../src/services/demoAccounts');

let base;
let server;

test.before(async () => {
  await sequelize.sync({ force: true });
  server = http.createServer(buildApp());
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await sequelize.close();
});

test('an untouched database still offers a patient and a doctor to sign in as', async () => {
  assert.equal(await User.count(), 0, 'precondition: nothing seeded');

  await ensureDemoAccounts();

  const patient = await User.findOne({ where: { phone: DEMO_PATIENT_PHONE } });
  const doctor  = await User.findOne({ where: { phone: DEMO_DOCTOR_PHONE } });

  assert.ok(patient, 'a patient to sign in as');
  assert.equal(patient.role, 'patient');
  assert.ok(doctor, 'a doctor to sign in as');
  assert.equal(doctor.role, 'doctor');

  // Approved, or the doctor lands on the awaiting-approval screen and the
  // demo stops there.
  assert.equal(doctor.credentialStatus, 'approved');
  assert.equal(patient.credentialStatus, 'approved');

  // Consent already given: the consent gate is not what anybody opened the
  // demo to look at.
  assert.equal(patient.consentGiven, true);
});

test('both accounts come with something in them', async () => {
  const patient = await User.findOne({ where: { phone: DEMO_PATIENT_PHONE } });
  const doctor  = await User.findOne({ where: { phone: DEMO_DOCTOR_PHONE } });

  const profile = await PatientProfile.findOne({ where: { userId: patient.id } });
  assert.ok(profile?.existingConditions, 'the patient has a medical history');
  assert.ok(profile.allergies, 'and recorded allergies');

  const doctorProfile = await DoctorProfile.findOne({ where: { userId: doctor.id } });
  assert.ok(doctorProfile?.specialization, 'the doctor has a specialisation');
  assert.ok(await Availability.count({ where: { doctorId: doctor.id } }) > 0, 'and working hours');

  // Every screen the demo opens has to have something on it.
  const counts = {
    appointments:  await Appointment.count({ where: { patientId: patient.id } }),
    consultations: await Consultation.count({ where: { patientId: patient.id } }),
    prescriptions: await Prescription.count({ where: { patientId: patient.id } }),
    payments:      await Payment.count({ where: { patientId: patient.id } }),
    results:       await TestResult.count({ where: { patientId: patient.id } }),
    vitals:        await Vital.count({ where: { patientId: patient.id } }),
    careRequests:  await CareRequest.count({ where: { patientId: patient.id } }),
  };
  for (const [what, n] of Object.entries(counts)) {
    assert.ok(n > 0, `the patient has ${what}`);
  }

  // One appointment still ahead, so the dashboard opens on something.
  const upcoming = await Appointment.findAll({ where: { patientId: patient.id, status: 'confirmed' } });
  assert.ok(upcoming.length > 0, 'an appointment still to come');
  assert.ok(new Date(upcoming[0].scheduledAt) > new Date(), 'and it is in the future');

  // The doctor's own list is the same appointments, not a separate world.
  assert.ok(await Appointment.count({ where: { doctorId: doctor.id } }) > 0);
});

test('a second boot changes nothing', async () => {
  const before = {
    users: await User.count(),
    appointments: await Appointment.count(),
    vitals: await Vital.count(),
    payments: await Payment.count(),
  };

  await ensureDemoAccounts();
  await ensureDemoAccounts();

  assert.deepEqual({
    users: await User.count(),
    appointments: await Appointment.count(),
    vitals: await Vital.count(),
    payments: await Payment.count(),
  }, before, 'booting again must not duplicate the demo world');
});

test('an account somebody registered themselves is left alone', async () => {
  const theirs = await User.create({
    phone: '+254799999999', name: 'mainis', role: 'nurse', credentialStatus: 'pending',
  });

  await ensureDemoAccounts();

  const after = await User.findByPk(theirs.id);
  assert.equal(after.name, 'mainis');
  assert.equal(after.credentialStatus, 'pending', 'their approval state is not ours to change');
  assert.equal(await DoctorProfile.count({ where: { userId: theirs.id } }), 0);
});

test('the sign-in list shows them both, marked, and ahead of the rest', async () => {
  const res = await fetch(`${base}/api/auth/demo-accounts`);
  assert.equal(res.status, 200);
  const rows = await res.json();

  const patient = rows.find((r) => r.phone === DEMO_PATIENT_PHONE);
  const doctor  = rows.find((r) => r.phone === DEMO_DOCTOR_PHONE);

  assert.ok(patient, 'the patient is offered');
  assert.ok(doctor, 'the doctor is offered');
  assert.equal(patient.demo, true);
  assert.equal(doctor.demo, true);

  // The one-line hint under each name is what tells somebody which to pick.
  assert.ok(patient.detail, 'the patient row says what is inside');
  assert.ok(doctor.detail, 'the doctor row says what they practise');
  assert.equal(doctor.pending, false, 'an awaiting-approval doctor is no use here');

  // They lead the list rather than sitting below every seeded account.
  assert.equal(rows[0].demo, true);
});

test('signing in as either of them works with the demo code', async () => {
  for (const phone of [DEMO_PATIENT_PHONE, DEMO_DOCTOR_PHONE]) {
    const asked = await fetch(`${base}/api/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone }),
    });
    assert.equal(asked.status, 200);
    const { isNewUser } = await asked.json();
    assert.equal(isNewUser, false, 'they are an existing account, not a half-made one');

    const verified = await fetch(`${base}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, otp: '123456' }),
    });
    assert.equal(verified.status, 200);
    const { token, user } = await verified.json();
    assert.ok(token, 'a token comes back, so the app opens rather than asking for a profile');
    assert.ok(user.name);
  }
});
