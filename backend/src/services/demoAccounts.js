/**
 * The two accounts the sign-in list can always offer.
 *
 * `seed.js` builds the whole demo world, but it is a manual step and it opens
 * with `sync({ force: true })`, so it cannot be run against a database that
 * already has real sign-ups in it. A database that has never been seeded — a
 * fresh clone, a rebuilt file, a new deployment — leaves the sign-in screen
 * with nothing on it but whoever happened to register, which is how the demo
 * came to be shown with no patient and no doctor to sign in as.
 *
 * This runs on every boot instead. It adds one patient and one doctor, each
 * with a history behind them so every screen they open has something real in
 * it, and it does nothing at all when they are already there. It never
 * touches an account it did not create, so a seeded database and a database
 * full of genuine sign-ups both survive it unchanged.
 */
const {
  User, PatientProfile, DoctorProfile, Availability,
  Appointment, Consultation, Message, Prescription,
  TestResult, Payment, Vital, CareRequest,
} = require('../models');

const DAY = 86400000;
const daysAgo   = (n) => new Date(Date.now() - n * DAY);
const daysAhead = (n) => new Date(Date.now() + n * DAY);
const dateStr   = (d) => d.toISOString().slice(0, 10);

/** A past day pinned to a clock time, so notes read like a real clinic list. */
function at(daysBack, hour, minute = 0) {
  const d = daysAgo(daysBack);
  d.setHours(hour, minute, 0, 0);
  return d;
}

/**
 * The next half hour at least two hours from now. The upcoming appointment
 * has to still be upcoming whatever time of day the demo is opened.
 */
function soon() {
  const d = new Date(Date.now() + 2 * 60 * 60 * 1000);
  d.setMinutes(d.getMinutes() > 30 ? 60 : 30, 0, 0);
  return d;
}

const DEMO_DOCTOR_PHONE  = '+254700000100';
const DEMO_PATIENT_PHONE = '+254712000100';

/** Read by the sign-in list, to mark these two as the ones always provided. */
const DEMO_PHONES = new Set([DEMO_DOCTOR_PHONE, DEMO_PATIENT_PHONE]);

// ─── The doctor ───────────────────────────────────────────────────────────────

const DOCTOR = {
  phone: DEMO_DOCTOR_PHONE,
  email: 'peter.njoroge@iris.demo',
  name: 'Dr. Peter Njoroge',
  role: 'doctor',
  language: 'en',
  profile: {
    specialization: 'General Practice & Family Medicine',
    qualifications: 'MBChB (University of Nairobi), Diploma in Family Medicine, Certificate in Telemedicine (WHO)',
    registrationNo: 'KE-MED-20451',
    experience: 9,
    bio: 'Family physician in Nakuru, nine years in primary care. Most of his list is blood pressure, diabetes and the follow-up that usually means a long journey to a clinic.',
    consultationFee: 15,
    currency: 'USD',
    languages: 'English, Swahili',
    rating: 4.8,
    totalConsults: 268,
  },
  hours: { start: '08:00', end: '17:00', slot: 30, saturday: true },
};

// ─── The patient ──────────────────────────────────────────────────────────────

const PATIENT = {
  phone: DEMO_PATIENT_PHONE,
  email: 'esther.wanjiku@iris.demo',
  name: 'Esther Wanjiku',
  role: 'patient',
  language: 'en',
  profile: {
    dateOfBirth: '1988-06-12',
    gender: 'Female',
    address: '27 Kenyatta Avenue, Nakuru, Kenya',
    emergencyContact: 'Daniel Wanjiku (Brother)',
    emergencyPhone: '+254712000110',
    bloodType: 'O+',
    allergies: 'Penicillin, causes a rash',
    existingConditions: 'Hypertension (diagnosed 2021), Mild iron deficiency anaemia',
    currentMedications: 'Amlodipine 5mg once daily, Ferrous sulphate 200mg once daily',
    previousOperations: 'None',
    relevantHistory: 'Teacher, two children. Mother has high blood pressure. Non-smoker, no alcohol. Walks to work. Nearest clinic is an hour away by matatu, which is why most reviews happen on a call.',
    insuranceProvider: 'NHIF',
    insuranceNumber: 'NHIF-KE-004471908',
    nearestHospital: 'Nakuru Level 5 Hospital',
    latitude: -0.3031,
    longitude: 36.0800,
  },
};

// ─── Creation, each step a no-op when the record is already there ─────────────

async function ensureUser({ phone, email, name, role, language }, extra = {}) {
  const [user] = await User.findOrCreate({
    where: { phone },
    defaults: {
      phone, email, name, role, language,
      credentialStatus: 'approved',
      consentGiven: true,
      consentDate: daysAgo(60),
      otp: '123456',
      otpExpiry: daysAhead(365),
      ...extra,
    },
  });
  return user;
}

async function ensureDoctor() {
  const user = await ensureUser(DOCTOR, {
    credentialUrl: '/uploads/credential-sample.pdf',
    isOnline: true,
  });

  await DoctorProfile.findOrCreate({
    where: { userId: user.id },
    defaults: { userId: user.id, ...DOCTOR.profile },
  });

  // A working week, so the patient's booking screen has slots in it.
  if (await Availability.count({ where: { doctorId: user.id } }) === 0) {
    const { start, end, slot, saturday } = DOCTOR.hours;
    const rows = [];
    for (let day = 1; day <= 5; day++) {
      rows.push({ doctorId: user.id, dayOfWeek: day, startTime: start, endTime: end, slotMinutes: slot, isOff: false });
    }
    rows.push({ doctorId: user.id, dayOfWeek: 6, startTime: '09:00', endTime: '13:00', slotMinutes: slot, isOff: !saturday });
    rows.push({ doctorId: user.id, dayOfWeek: 0, startTime: '00:00', endTime: '00:00', slotMinutes: slot, isOff: true });
    await Availability.bulkCreate(rows);
  }

  return user;
}

async function ensurePatient() {
  const user = await ensureUser(PATIENT);

  await PatientProfile.findOrCreate({
    where: { userId: user.id },
    defaults: { userId: user.id, ...PATIENT.profile },
  });

  return user;
}

// ─── The history behind the patient ───────────────────────────────────────────

/**
 * Two finished appointments, one still ahead, and everything that falls out
 * of them: notes, prescriptions, bills, results and home readings. Written
 * once; a second boot finds the appointments already there and leaves.
 */
async function ensureHistory(patient, doctor) {
  if (await Appointment.count({ where: { patientId: patient.id } }) > 0) return;

  const fee = DOCTOR.profile.consultationFee;

  // ── Six weeks ago: the review that started the treatment ────────────────
  const firstWhen = at(42, 10, 30);
  const first = await Appointment.create({
    patientId: patient.id, doctorId: doctor.id,
    scheduledAt: firstWhen, durationMinutes: 30,
    consultationType: 'video', status: 'completed',
    reason: 'Blood pressure review',
    symptoms: 'Headaches most mornings for about three weeks. Home readings around 158/96.',
    triageLevel: 'routine',
  });

  const firstConsult = await Consultation.create({
    appointmentId: first.id, patientId: patient.id, doctorId: doctor.id,
    mode: 'video', status: 'completed',
    symptoms: 'Morning headaches for three weeks. Home readings around 158/96. No chest pain, no visual disturbance.',
    examinationFindings: 'Alert and well. Blood pressure 156/94 on the call, repeated 154/92. No ankle swelling. No shortness of breath.',
    diagnosis: 'Hypertension, inadequately controlled on current dose.',
    treatmentPlan: 'Amlodipine increased to 10mg once daily. Reduce added salt. Home readings twice a week, morning and evening. Review in four weeks.',
    clinicalNotes: 'Taking the tablet most days but admits to missing it at weekends. Reminder set on her phone during the call. Explained that the headaches are likely pressure-related and should ease as it comes down.',
    outcome: 'Treatment adjusted. Follow-up arranged.',
    followUpDate: dateStr(daysAgo(14)),
    followUpNotes: 'Review home readings and ask about ankle swelling on the higher dose.',
    startTime: firstWhen,
    endTime: new Date(firstWhen.getTime() + 26 * 60000),
  });

  await Prescription.create({
    consultationId: firstConsult.id, patientId: patient.id, doctorId: doctor.id,
    medications: [
      { name: 'Amlodipine', dose: '10mg', frequency: 'Once daily', duration: '3 months', quantity: '90 tablets' },
      { name: 'Ferrous sulphate', dose: '200mg', frequency: 'Once daily', duration: '3 months', quantity: '90 tablets' },
    ],
    instructions: 'Take the amlodipine at the same time each morning. Take the iron with food if it upsets your stomach, and not at the same time as tea.',
    validUntil: dateStr(daysAhead(48)),
    pharmacyName: 'Nakuru Central Pharmacy',
    pharmacyAddress: 'Kenyatta Avenue, Nakuru',
    dispensed: true,
  });

  await Payment.create({
    appointmentId: first.id, patientId: patient.id, doctorId: doctor.id,
    amount: fee, currency: 'USD', status: 'paid',
    method: 'M-Pesa', receiptUrl: `/receipts/${first.id.slice(0, 8)}`,
    insuranceClaimed: true,
  });

  // ── Two weeks ago: the follow-up ────────────────────────────────────────
  const secondWhen = at(14, 9, 0);
  const second = await Appointment.create({
    patientId: patient.id, doctorId: doctor.id,
    scheduledAt: secondWhen, durationMinutes: 30,
    consultationType: 'video', status: 'completed',
    reason: 'Four-week follow-up',
    symptoms: 'Headaches much improved. Home readings coming down. Some tiredness.',
    triageLevel: 'routine',
  });

  const secondConsult = await Consultation.create({
    appointmentId: second.id, patientId: patient.id, doctorId: doctor.id,
    mode: 'video', status: 'completed',
    symptoms: 'Headaches now occasional rather than daily. Home readings averaging 138/86. Still tired by the afternoon.',
    examinationFindings: 'Blood pressure 136/84 on the call. No ankle swelling on the higher dose. Conjunctivae slightly pale.',
    diagnosis: 'Hypertension, responding to treatment. Iron deficiency anaemia, under treatment.',
    treatmentPlan: 'Continue amlodipine 10mg and ferrous sulphate. Repeat full blood count. Review in six weeks with the result.',
    clinicalNotes: 'Pleased with the improvement and taking the tablet daily now. Tiredness fits the anaemia rather than the blood pressure; bloods requested to confirm the iron is working.',
    outcome: 'Improving. Current plan continued. Investigations requested.',
    followUpDate: dateStr(daysAhead(2)),
    followUpNotes: 'Go through the blood count and decide how long to continue the iron.',
    startTime: secondWhen,
    endTime: new Date(secondWhen.getTime() + 19 * 60000),
  });

  await Message.bulkCreate([
    { consultationId: secondConsult.id, senderId: doctor.id, content: 'Good morning Esther. Before we start, have you had any swelling in your ankles since the dose went up?', read: true },
    { consultationId: secondConsult.id, senderId: patient.id, content: 'No swelling at all. The headaches are much better, maybe once a week now.', read: true },
    { consultationId: secondConsult.id, senderId: doctor.id, content: 'That is exactly what I hoped for. I am sending you for a blood count to check the iron, and the form is in your records now.', read: true },
    { consultationId: secondConsult.id, senderId: patient.id, content: 'Thank you doctor. I will go on Saturday.', read: true },
  ]);

  await Payment.create({
    appointmentId: second.id, patientId: patient.id, doctorId: doctor.id,
    amount: fee, currency: 'USD', status: 'paid',
    method: 'M-Pesa', receiptUrl: `/receipts/${second.id.slice(0, 8)}`,
    insuranceClaimed: true,
  });

  await TestResult.bulkCreate([
    {
      patientId: patient.id, consultationId: secondConsult.id, uploadedBy: doctor.id,
      testName: 'Full blood count',
      result: 'Haemoglobin 11.4 g/dL (low, was 10.1). MCV 79 fL. White cells and platelets normal. Improving on iron.',
      date: dateStr(daysAgo(6)),
    },
    {
      patientId: patient.id, consultationId: firstConsult.id, uploadedBy: doctor.id,
      testName: 'Urea, electrolytes and creatinine',
      result: 'Sodium 139 mmol/L. Potassium 4.2 mmol/L. Creatinine 74 µmol/L. eGFR above 90. Kidney function normal.',
      date: dateStr(daysAgo(40)),
    },
  ]);

  // ── Still ahead: the appointment the dashboard opens on ─────────────────
  const next = await Appointment.create({
    patientId: patient.id, doctorId: doctor.id,
    scheduledAt: soon(), durationMinutes: 30,
    consultationType: 'video', status: 'confirmed',
    reason: 'Blood count review',
    symptoms: 'Routine review of the full blood count and how long to continue the iron.',
    triageLevel: 'routine',
  });

  await Consultation.create({
    appointmentId: next.id, patientId: patient.id, doctorId: doctor.id,
    mode: 'video', status: 'waiting',
    symptoms: 'Routine review of the full blood count and how long to continue the iron.',
  });

  await Payment.create({
    appointmentId: next.id, patientId: patient.id, doctorId: doctor.id,
    amount: fee, currency: 'USD', status: 'pending', method: 'M-Pesa',
  });

  await Vital.bulkCreate(homeReadings(patient.id));
  await CareRequest.bulkCreate(careRequests(patient.id, doctor.id), { silent: true });
}

/**
 * Twelve weeks of readings, drifting down as the treatment takes hold, so the
 * charts show a trend rather than a single number.
 */
function homeReadings(patientId) {
  const rows = [];
  for (let week = 11; week >= 0; week--) {
    const when = daysAgo(week * 7);
    const progress = (11 - week) / 11;          // 0 at the oldest, 1 at the newest
    const wobble = ((week * 37) % 7) - 3;       // deterministic, so every boot matches

    const systolic  = Math.round(158 - progress * 20 + wobble);
    const diastolic = Math.round(96 - progress * 11 + wobble * 0.6);
    rows.push({
      patientId, kind: 'blood_pressure',
      value: systolic, secondary: diastolic, display: `${systolic}/${diastolic}`,
      unit: 'mmHg',
      status: systolic >= 140 ? 'high' : systolic >= 130 ? 'watch' : 'normal',
      recordedAt: when, recordedBy: 'patient',
    });

    const weight = Number((74.5 - progress * 2.4 + wobble * 0.2).toFixed(1));
    rows.push({
      patientId, kind: 'weight', value: weight, display: `${weight}`, unit: 'kg',
      status: 'normal', recordedAt: when, recordedBy: 'patient',
    });

    const heartRate = Math.round(78 - progress * 4 + wobble);
    rows.push({
      patientId, kind: 'heart_rate', value: heartRate, display: `${heartRate}`, unit: 'bpm',
      status: heartRate > 100 ? 'watch' : 'normal',
      recordedAt: when, recordedBy: 'patient',
    });

    const oxygen = Math.round(97 + (wobble > 1 ? 1 : 0));
    rows.push({
      patientId, kind: 'oxygen', value: oxygen, display: `${oxygen}`, unit: '%',
      status: oxygen < 94 ? 'low' : oxygen < 96 ? 'watch' : 'normal',
      recordedAt: when, recordedBy: 'clinician',
    });
  }
  return rows;
}

/**
 * How she actually reaches care: she describes a problem, the agent works it,
 * and only one of these two needed a doctor. Written out rather than scored,
 * so a boot never depends on the priority engine.
 */
function careRequests(patientId, doctorId) {
  const resolvedAt = daysAgo(9);
  const openedAt   = daysAgo(0.1);
  return [
    {
      patientId,
      complaint: 'My ankles felt a bit puffy after the new tablet dose but it has gone now. Should I worry?',
      chiefComplaint: 'Ankle swelling on amlodipine, resolved',
      conversation: [
        { role: 'user', content: 'My ankles felt a bit puffy after the new tablet dose but it has gone now. Should I worry?' },
        { role: 'assistant', content: 'Thank you. Was it both ankles, and did you have any breathlessness or chest pain with it?' },
        { role: 'user', content: 'Both of them, and no, my breathing was fine.' },
        { role: 'assistant', content: 'That is the common and harmless effect of amlodipine, and it settling on its own is the reassuring part.\n\n• Put your feet up when you are sitting in the evening.\n• Keep taking the tablet. Stopping it would undo the progress your readings have made.\n• Mention it at your next review so the dose can be looked at if it comes back.\n\nCome back if the swelling returns and stays, if it is only one leg, if the leg becomes hot or painful, or if you become short of breath.\n\nRESOLVED: Reassurance and safety-netting given for dose-related ankle oedema.' },
      ],
      agentAdvice: 'Elevate the legs in the evening, continue the amlodipine, review the dose if the swelling returns. Safety-netted on one-sided swelling, a hot or painful leg and breathlessness.',
      agentSummary: 'Transient bilateral ankle oedema after an amlodipine increase, already resolved. No respiratory or cardiac features. Closed with advice.',
      agentCategory: 'medication',
      triageLevel: 'routine',
      status: 'resolved_by_agent',
      resolvedByAgent: true,
      patientFeedback: 'helped',
      priorityScore: 18,
      priorityBand: 'low',
      priorityReasons: ['Routine medication query', 'Symptom already resolved'],
      scoredAt: resolvedAt,
      firstReplyAt: new Date(resolvedAt.getTime() + 40000),
      outcomeAt: new Date(resolvedAt.getTime() + 6 * 60000),
      createdAt: resolvedAt,
      updatedAt: resolvedAt,
    },
    {
      patientId,
      complaint: 'I am still tired every afternoon even though my blood pressure readings are better now.',
      chiefComplaint: 'Persistent fatigue despite improved blood pressure control',
      conversation: [
        { role: 'user', content: 'I am still tired every afternoon even though my blood pressure readings are better now.' },
        { role: 'assistant', content: 'Thank you. Are you sleeping through the night, and have you noticed being short of breath on the stairs or looking pale?' },
        { role: 'user', content: 'I sleep fine. I do get out of breath on the stairs at school, more than before.' },
        { role: 'assistant', content: 'That is worth a doctor looking at rather than something I should close. Your last blood count was low and the new breathlessness on exertion changes the picture, so I am passing this to Dr. Njoroge with your readings and your result attached.' },
      ],
      agentAdvice: 'Not closed. Breathlessness on exertion alongside a known low haemoglobin needs a clinician.',
      agentSummary: 'Ongoing fatigue with new exertional breathlessness in a patient with treated hypertension and iron deficiency anaemia (Hb 11.4, up from 10.1). Blood pressure well controlled. Escalated for review of the anaemia rather than the blood pressure.',
      agentCategory: 'fatigue',
      triageLevel: 'routine',
      status: 'doctor_assigned',
      assignedDoctorId: doctorId,
      resolvedByAgent: false,
      escalationReason: 'New exertional breathlessness with a known low haemoglobin.',
      priorityScore: 54,
      priorityBand: 'medium',
      priorityReasons: ['New breathlessness on exertion', 'Known iron deficiency anaemia', 'Symptoms ongoing for over a week'],
      scoredAt: openedAt,
      firstReplyAt: new Date(openedAt.getTime() + 35000),
      createdAt: openedAt,
      updatedAt: openedAt,
    },
  ];
}

// ─── Entry point ──────────────────────────────────────────────────────────────

/**
 * Idempotent. Safe to call on every boot, against an empty database, a seeded
 * one, or one with months of real use in it.
 */
async function ensureDemoAccounts() {
  const doctor = await ensureDoctor();
  const patient = await ensurePatient();
  await ensureHistory(patient, doctor);
  return { doctor, patient };
}

module.exports = {
  ensureDemoAccounts,
  DEMO_PHONES,
  DEMO_DOCTOR_PHONE,
  DEMO_PATIENT_PHONE,
};
