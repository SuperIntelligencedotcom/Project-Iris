/**
 * Seed script — creates realistic demo data for all user roles.
 * Run once:  node seed.js
 * Re-run safely (clears and rebuilds every time).
 */

require('dotenv').config();
const { v4: uuidv4 } = require('uuid');
const jwt = require('jsonwebtoken');
const {
  sequelize,
  User, PatientProfile, DoctorProfile,
  Availability, Appointment,
  Consultation, Message,
  Prescription, Referral, TestResult, Payment,
} = require('./src/models');

const SECRET = process.env.JWT_SECRET || 'dev_secret';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const id = () => uuidv4();
const daysAgo  = (n) => new Date(Date.now() - n * 86400000);
const daysAhead = (n) => new Date(Date.now() + n * 86400000);
const dateStr  = (d) => d.toISOString().slice(0, 10);
const timeStr  = (d) => `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;

function token(userId, role) {
  return jwt.sign({ id: userId, role }, SECRET, { expiresIn: '30d' });
}

// ─── IDs (fixed so relationships work) ──────────────────────────────────────
const IDS = {
  // Doctors
  drAmina:   id(), drKwame: id(), drFatima: id(),
  // Patients
  patJames:  id(), patNgozi: id(), patAmara: id(), patKebede: id(),
  // Admin
  admin:     id(),
  // Consultations
  c1: id(), c2: id(), c3: id(), c4: id(), c5: id(), c6: id(),
  // Appointments
  a1: id(), a2: id(), a3: id(), a4: id(), a5: id(), a6: id(), a7: id(), a8: id(),
  // Prescriptions
  rx1: id(), rx2: id(), rx3: id(),
  // Referrals
  ref1: id(),
  // Payments
  pay1: id(), pay2: id(), pay3: id(), pay4: id(),
  // Test results
  tr1: id(), tr2: id(),
};

async function seed() {
  console.log('\n🌱  Seeding database...\n');
  await sequelize.sync({ force: true });

  // ── USERS ─────────────────────────────────────────────────────────────────

  const users = await User.bulkCreate([
    // Doctors
    {
      id: IDS.drAmina, phone: '+254700000001', email: 'amina.hassan@telemedicine.demo',
      name: 'Dr. Amina Hassan', role: 'doctor',
      credentialStatus: 'approved', language: 'en',
      consentGiven: true, consentDate: daysAgo(60),
      otp: '123456', otpExpiry: daysAhead(365),
    },
    {
      id: IDS.drKwame, phone: '+233200000002', email: 'kwame.mensah@telemedicine.demo',
      name: 'Dr. Kwame Mensah', role: 'doctor',
      credentialStatus: 'approved', language: 'en',
      consentGiven: true, consentDate: daysAgo(90),
      otp: '123456', otpExpiry: daysAhead(365),
    },
    {
      id: IDS.drFatima, phone: '+23480000003', email: 'fatima.ibrahim@telemedicine.demo',
      name: 'Dr. Fatima Ibrahim', role: 'nurse',
      credentialStatus: 'approved', language: 'en',
      consentGiven: true, consentDate: daysAgo(30),
      otp: '123456', otpExpiry: daysAhead(365),
    },
    // Patients
    {
      id: IDS.patJames, phone: '+254712000001', email: 'james.mwangi@demo.com',
      name: 'James Mwangi', role: 'patient',
      credentialStatus: 'approved', language: 'en',
      consentGiven: true, consentDate: daysAgo(14),
      otp: '123456', otpExpiry: daysAhead(365),
    },
    {
      id: IDS.patNgozi, phone: '+234812000002', email: 'ngozi.obi@demo.com',
      name: 'Ngozi Obi', role: 'patient',
      credentialStatus: 'approved', language: 'en',
      consentGiven: true, consentDate: daysAgo(21),
      otp: '123456', otpExpiry: daysAhead(365),
    },
    {
      id: IDS.patAmara, phone: '+233240000003', email: 'amara.diallo@demo.com',
      name: 'Amara Diallo', role: 'patient',
      credentialStatus: 'approved', language: 'fr',
      consentGiven: true, consentDate: daysAgo(7),
      otp: '123456', otpExpiry: daysAhead(365),
    },
    {
      id: IDS.patKebede, phone: '+251912000004', email: 'kebede.alemu@demo.com',
      name: 'Kebede Alemu', role: 'patient',
      credentialStatus: 'approved', language: 'am',
      consentGiven: true, consentDate: daysAgo(3),
      otp: '123456', otpExpiry: daysAhead(365),
    },
    // Admin
    {
      id: IDS.admin, phone: '+254700000099', email: 'admin@telemedicine.demo',
      name: 'Platform Admin', role: 'admin',
      credentialStatus: 'approved', language: 'en',
      consentGiven: true, consentDate: daysAgo(120),
      otp: '123456', otpExpiry: daysAhead(365),
    },
  ]);

  console.log('✅  Users created');

  // ── DOCTOR PROFILES ───────────────────────────────────────────────────────

  await DoctorProfile.bulkCreate([
    {
      userId: IDS.drAmina,
      specialization: 'General Practice & Family Medicine',
      qualifications: 'MBChB (University of Nairobi), Diploma in Family Medicine (KEMRI), Certificate in Telemedicine (WHO)',
      registrationNo: 'KE-MED-14872',
      experience: 11,
      bio: 'Dr. Amina Hassan is a family physician with over a decade of experience in primary care across rural and urban Kenya. She speaks English and Swahili and has a special interest in maternal health and chronic disease management.',
      consultationFee: 15,
      currency: 'USD',
      languages: 'English, Swahili',
      rating: 4.8,
      totalConsults: 342,
    },
    {
      userId: IDS.drKwame,
      specialization: 'Internal Medicine & Cardiology',
      qualifications: 'MBChB (University of Ghana), MRCP (Royal College of Physicians, London), Fellowship in Cardiology (South Africa)',
      registrationNo: 'GH-MED-00291',
      experience: 17,
      bio: 'Dr. Kwame Mensah is an internist and cardiologist based in Accra. He has worked across West Africa and the United Kingdom, with a focus on hypertension, heart failure, and preventive cardiology.',
      consultationFee: 25,
      currency: 'USD',
      languages: 'English, Twi',
      rating: 4.9,
      totalConsults: 589,
    },
    {
      userId: IDS.drFatima,
      specialization: 'Paediatric Nursing & Child Health',
      qualifications: 'BNSc (University of Lagos), MSc Paediatric Nursing (UCH Ibadan), Registered Nurse — NMCN',
      registrationNo: 'NG-NRS-07741',
      experience: 8,
      bio: 'Fatima Ibrahim is a registered paediatric nurse with extensive experience in child health and immunisation programmes across northern Nigeria. She speaks English, Hausa, and Fulfulde.',
      consultationFee: 10,
      currency: 'USD',
      languages: 'English, Hausa, Fulfulde',
      rating: 4.7,
      totalConsults: 215,
    },
  ]);

  console.log('✅  Doctor profiles created');

  // ── PATIENT PROFILES ──────────────────────────────────────────────────────

  await PatientProfile.bulkCreate([
    {
      userId: IDS.patJames,
      dateOfBirth: '1985-03-14',
      gender: 'Male',
      address: '14 Ngong Road, Nairobi, Kenya',
      emergencyContact: 'Grace Mwangi (Wife)',
      emergencyPhone: '+254712000011',
      bloodType: 'O+',
      allergies: 'Penicillin (causes hives and swelling)',
      existingConditions: 'Hypertension (diagnosed 2019), Type 2 Diabetes (diagnosed 2021)',
      currentMedications: 'Amlodipine 5mg once daily, Metformin 500mg twice daily with meals, Aspirin 75mg once daily',
      previousOperations: 'Appendectomy (2010, Kenyatta National Hospital)',
      relevantHistory: 'Father died of stroke aged 61. Family history of cardiovascular disease. Non-smoker. Occasional alcohol.',
      insuranceProvider: 'NHIF',
      insuranceNumber: 'NHIF-KE-002847162',
      nearestHospital: 'Kenyatta National Hospital, Nairobi',
      latitude: -1.3014,
      longitude: 36.8073,
    },
    {
      userId: IDS.patNgozi,
      dateOfBirth: '1993-07-22',
      gender: 'Female',
      address: '8 Allen Avenue, Ikeja, Lagos, Nigeria',
      emergencyContact: 'Chidi Obi (Husband)',
      emergencyPhone: '+234812000012',
      bloodType: 'A+',
      allergies: 'None known',
      existingConditions: 'Asthma (mild persistent, diagnosed 2015), Iron deficiency anaemia',
      currentMedications: 'Salbutamol inhaler (as needed), Ferrous sulphate 200mg once daily',
      previousOperations: 'Caesarean section (2020, Lagos University Teaching Hospital)',
      relevantHistory: 'Non-smoker. No alcohol. Regular exercise. First pregnancy complication-free, second by elective C-section.',
      insuranceProvider: 'AXA Mansard',
      insuranceNumber: 'AXA-NG-77334421',
      nearestHospital: 'Lagos University Teaching Hospital (LUTH)',
      latitude: 6.5244,
      longitude: 3.3792,
    },
    {
      userId: IDS.patAmara,
      dateOfBirth: '1978-11-05',
      gender: 'Male',
      address: 'Quartier Résidentiel, Conakry, Guinea',
      emergencyContact: 'Mariama Diallo (Sister)',
      emergencyPhone: '+224622000013',
      bloodType: 'B+',
      allergies: 'Sulfonamides (rash), Ibuprofen (gastric upset)',
      existingConditions: 'Chronic lower back pain (L4-L5 disc herniation confirmed on MRI 2022)',
      currentMedications: 'Paracetamol 1g as needed, Diclofenac gel topically',
      previousOperations: 'None',
      relevantHistory: 'Manual labourer. Back pain significantly limits mobility. No family history of serious illness.',
      nearestHospital: 'Hôpital National Ignace Deen, Conakry',
      latitude: 9.5370,
      longitude: -13.6773,
    },
    {
      userId: IDS.patKebede,
      dateOfBirth: '2001-04-18',
      gender: 'Male',
      address: 'Bole Sub-city, Addis Ababa, Ethiopia',
      emergencyContact: 'Tigist Alemu (Mother)',
      emergencyPhone: '+251912000044',
      bloodType: 'AB-',
      allergies: 'None known',
      existingConditions: 'None',
      currentMedications: 'None',
      previousOperations: 'None',
      relevantHistory: 'University student. Active and healthy. Presenting with new symptoms.',
      nearestHospital: 'Black Lion Hospital, Addis Ababa',
      latitude: 9.0107,
      longitude: 38.7637,
    },
  ]);

  console.log('✅  Patient profiles created');

  // ── AVAILABILITY ──────────────────────────────────────────────────────────

  const availRows = [];
  [IDS.drAmina, IDS.drKwame, IDS.drFatima].forEach((doctorId, di) => {
    const configs = [
      { start: '08:00', end: '17:00', slot: 30 }, // Amina
      { start: '09:00', end: '18:00', slot: 30 }, // Kwame
      { start: '07:30', end: '15:30', slot: 20 }, // Fatima
    ];
    const c = configs[di];
    for (let day = 1; day <= 5; day++) { // Mon-Fri
      availRows.push({ doctorId, dayOfWeek: day, startTime: c.start, endTime: c.end, slotMinutes: c.slot, isOff: false });
    }
    availRows.push({ doctorId, dayOfWeek: 6, startTime: '09:00', endTime: '13:00', slotMinutes: 30, isOff: di !== 0 }); // Sat: only Amina
    availRows.push({ doctorId, dayOfWeek: 0, isOff: true, startTime: '00:00', endTime: '00:00', slotMinutes: 30 }); // Sun off
  });
  await Availability.bulkCreate(availRows);

  console.log('✅  Availability created');

  // ── APPOINTMENTS ──────────────────────────────────────────────────────────

  const appointments = [
    // TODAY — James with Dr. Amina (confirmed, should show Join)
    {
      id: IDS.a1, patientId: IDS.patJames, doctorId: IDS.drAmina,
      scheduledAt: new Date(new Date().setHours(10, 0, 0, 0)),
      durationMinutes: 30, consultationType: 'video', status: 'confirmed',
      reason: 'Monthly blood pressure and diabetes review',
      symptoms: 'Blood pressure readings at home have been elevated (160/95) over the past week. Also experiencing mild dizziness in the mornings.',
      triageLevel: 'routine',
      roomId: id(),
    },
    // TODAY — Ngozi with Dr. Kwame (active)
    {
      id: IDS.a2, patientId: IDS.patNgozi, doctorId: IDS.drKwame,
      scheduledAt: new Date(new Date().setHours(14, 30, 0, 0)),
      durationMinutes: 30, consultationType: 'video', status: 'active',
      reason: 'Persistent shortness of breath and chest tightness',
      symptoms: 'Worsening asthma symptoms for the past 3 days. Using reliever inhaler more than 3 times a day. Chest feels tight, especially in the evening.',
      triageLevel: 'urgent',
      roomId: id(),
    },
    // TOMORROW — Amara with Dr. Amina
    {
      id: IDS.a3, patientId: IDS.patAmara, doctorId: IDS.drAmina,
      scheduledAt: daysAhead(1),
      durationMinutes: 30, consultationType: 'video', status: 'confirmed',
      reason: 'Lower back pain flare-up — unable to walk properly',
      symptoms: 'Pain score unbearable since yesterday. Pain shoots down left leg. Difficulty standing from sitting. Worse in the morning.',
      triageLevel: 'urgent',
      roomId: id(),
    },
    // IN 3 DAYS — Kebede with Dr. Fatima
    {
      id: IDS.a4, patientId: IDS.patKebede, doctorId: IDS.drFatima,
      scheduledAt: daysAhead(3),
      durationMinutes: 20, consultationType: 'text', status: 'confirmed',
      reason: 'Persistent fatigue, mild fever and sore throat for 5 days',
      symptoms: 'Sore throat that is getting worse. Fever of 38.2°C. Extremely tired. Slight swelling on neck. No cough.',
      triageLevel: 'routine',
      roomId: id(),
    },
    // COMPLETED — 5 days ago — James with Dr. Amina
    {
      id: IDS.a5, patientId: IDS.patJames, doctorId: IDS.drAmina,
      scheduledAt: daysAgo(5),
      durationMinutes: 30, consultationType: 'video', status: 'completed',
      reason: 'Routine follow-up for hypertension and diabetes',
      symptoms: 'Stable. BP readings averaging 140/88. Blood sugar well controlled.',
      triageLevel: 'routine',
      roomId: id(),
    },
    // COMPLETED — 12 days ago — Ngozi with Dr. Kwame
    {
      id: IDS.a6, patientId: IDS.patNgozi, doctorId: IDS.drKwame,
      scheduledAt: daysAgo(12),
      durationMinutes: 30, consultationType: 'video', status: 'completed',
      reason: 'Palpitations and shortness of breath',
      symptoms: 'Heart racing episodes 3–4 times a day, lasting 10–15 minutes. Associated mild breathlessness.',
      triageLevel: 'urgent',
      roomId: id(),
    },
    // CANCELLED — James
    {
      id: IDS.a7, patientId: IDS.patJames, doctorId: IDS.drKwame,
      scheduledAt: daysAgo(3),
      durationMinutes: 30, consultationType: 'voice', status: 'cancelled',
      reason: 'Second opinion on diabetes medication',
      cancellationNote: 'Patient cancelled — travel',
      triageLevel: 'routine',
      roomId: id(),
    },
    // UPCOMING — James with Dr. Kwame in 7 days
    {
      id: IDS.a8, patientId: IDS.patJames, doctorId: IDS.drKwame,
      scheduledAt: daysAhead(7),
      durationMinutes: 30, consultationType: 'video', status: 'confirmed',
      reason: 'Cardiology review — family history of stroke',
      symptoms: 'Requesting cardiovascular risk assessment. Occasional mild chest tightness during exercise.',
      triageLevel: 'routine',
      roomId: id(),
    },
  ];
  await Appointment.bulkCreate(appointments);

  console.log('✅  Appointments created');

  // ── CONSULTATIONS (linked to completed appointments) ──────────────────────

  const consultations = [
    // Completed — James 5 days ago
    {
      id: IDS.c1,
      appointmentId: IDS.a5,
      patientId: IDS.patJames,
      doctorId: IDS.drAmina,
      mode: 'video',
      status: 'completed',
      symptoms: 'Stable hypertension. Blood pressure readings at home: 142/90 (morning), 138/86 (evening). Blood sugar fasting: 7.2 mmol/L.',
      examinationFindings: 'Patient appears well. BP today 136/88 mmHg. Heart rate 74 bpm regular. No peripheral oedema. Fundoscopy — no diabetic retinopathy changes noted.',
      diagnosis: '1. Hypertension — well controlled on current regimen\n2. Type 2 Diabetes — HbA1c pending, fasting glucose satisfactory',
      treatmentPlan: 'Continue Amlodipine 5mg and Metformin 500mg twice daily. Increase home BP monitoring to twice daily. Low-salt diet reinforced. Increase physical activity — aim for 30 minutes walking 5 days a week.',
      clinicalNotes: 'Patient is compliant with medication. Good understanding of his conditions. Discussed cardiovascular risk. HbA1c ordered — to be collected at nearest lab.',
      followUpDate: dateStr(daysAhead(30)),
      followUpNotes: 'Review HbA1c result and BP diary at next appointment.',
      outcome: 'Stable. No medication changes. Lifestyle advice given.',
      startTime: daysAgo(5),
      endTime: new Date(daysAgo(5).getTime() + 28 * 60000),
      roomId: id(),
    },
    // Completed — Ngozi 12 days ago
    {
      id: IDS.c2,
      appointmentId: IDS.a6,
      patientId: IDS.patNgozi,
      doctorId: IDS.drKwame,
      mode: 'video',
      status: 'completed',
      symptoms: 'Episodic palpitations 3–4 times daily, lasting 10–15 minutes. Mild associated breathlessness. No chest pain. No syncope.',
      examinationFindings: 'HR 88 bpm at rest, irregular. BP 118/76. No murmurs. Lungs clear. Thyroid not enlarged.',
      diagnosis: '1. Paroxysmal atrial fibrillation — suspected, requires ECG confirmation\n2. Asthma — currently stable',
      treatmentPlan: 'Urgent ECG at nearest facility. Echo and 24-hour Holter monitor arranged. Avoid caffeine and alcohol. Refer to cardiology if confirmed AF.',
      clinicalNotes: 'Patient anxious about symptoms. Counselled on AF. Advised to go to emergency if symptoms worsen significantly or she develops chest pain.',
      followUpDate: dateStr(daysAhead(14)),
      outcome: 'Referred for cardiac investigations. Follow-up in 2 weeks.',
      startTime: daysAgo(12),
      endTime: new Date(daysAgo(12).getTime() + 32 * 60000),
      roomId: id(),
    },
    // Completed — Amara 20 days ago
    {
      id: IDS.c3,
      patientId: IDS.patAmara,
      doctorId: IDS.drAmina,
      mode: 'video',
      status: 'completed',
      symptoms: 'Acute lower back pain radiating down left leg. Pain rated as severe, constant. Worse on sitting and bending. Some improvement with lying flat.',
      examinationFindings: 'Visible difficulty changing position. Positive straight leg raise test at 40° left. Reduced lumbar flexion. No saddle anaesthesia. Bladder and bowel function intact.',
      diagnosis: 'Lumbar disc herniation L4–L5 with left-sided sciatica',
      treatmentPlan: 'Rest for 3–5 days. Paracetamol 1g four times daily. Diclofenac 50mg twice daily with food for 5 days. Physiotherapy referral made. Avoid heavy lifting. Return if bladder or bowel function changes (red flag).',
      clinicalNotes: 'MRI from 2022 reviewed — consistent with current presentation. Advised patient that most disc herniation resolves conservatively in 6–8 weeks.',
      followUpDate: dateStr(daysAhead(14)),
      outcome: 'Conservative management. Physio referral made. Red flags discussed.',
      startTime: daysAgo(20),
      endTime: new Date(daysAgo(20).getTime() + 25 * 60000),
      roomId: id(),
    },
    // Consultation rooms for active/upcoming
    {
      id: IDS.c4,
      appointmentId: IDS.a1,
      patientId: IDS.patJames,
      doctorId: IDS.drAmina,
      mode: 'video',
      status: 'waiting',
      symptoms: 'Blood pressure elevated. Morning dizziness.',
      roomId: appointments[0].roomId,
    },
    {
      id: IDS.c5,
      appointmentId: IDS.a2,
      patientId: IDS.patNgozi,
      doctorId: IDS.drKwame,
      mode: 'video',
      status: 'active',
      symptoms: 'Worsening asthma. Using inhaler excessively.',
      roomId: appointments[1].roomId,
    },
    // Older James consultation — 45 days ago
    {
      id: IDS.c6,
      patientId: IDS.patJames,
      doctorId: IDS.drAmina,
      mode: 'video',
      status: 'completed',
      symptoms: 'New diagnosis of Type 2 Diabetes. Presenting for initial consultation and medication counselling.',
      examinationFindings: 'BMI 29.4. BP 148/92. Fasting glucose 11.8 mmol/L. No visible complications.',
      diagnosis: 'Type 2 Diabetes Mellitus — newly diagnosed. Hypertension — requiring medication review.',
      treatmentPlan: 'Start Metformin 500mg once daily with evening meal, titrate to twice daily after 2 weeks if tolerated. Amlodipine 5mg daily continued. HbA1c, U&E, lipid profile ordered. Dietary education provided. Referral to diabetes nurse educator made.',
      clinicalNotes: 'Patient was shocked by diagnosis. Spent time addressing concerns. Emphasised reversibility with lifestyle change. Contact details given for questions between consultations.',
      followUpDate: dateStr(daysAgo(15)),
      outcome: 'Medication started. Lifestyle advice given. Follow-up arranged.',
      startTime: daysAgo(45),
      endTime: new Date(daysAgo(45).getTime() + 40 * 60000),
      roomId: id(),
    },
  ];
  await Consultation.bulkCreate(consultations);

  console.log('✅  Consultations created');

  // ── MESSAGES ──────────────────────────────────────────────────────────────

  await Message.bulkCreate([
    // Active Ngozi consultation
    { id: id(), consultationId: IDS.c5, senderId: IDS.drKwame, content: 'Hello Ngozi, I can see you here. How are you feeling right now?', type: 'text', read: true },
    { id: id(), consultationId: IDS.c5, senderId: IDS.patNgozi, content: 'Very breathless doctor. I used my inhaler twice this morning but it did not help much.', type: 'text', read: true },
    { id: id(), consultationId: IDS.c5, senderId: IDS.drKwame, content: 'Thank you. I can see from your history that your asthma has been quite active. Can you tell me — is the tightness in the middle of your chest, or more on one side?', type: 'text', read: true },
    { id: id(), consultationId: IDS.c5, senderId: IDS.patNgozi, content: 'Middle of my chest. And it is worse when I lie down.', type: 'text', read: false },
    // Completed James conversation
    { id: id(), consultationId: IDS.c1, senderId: IDS.patJames, content: 'Good morning doctor. My blood pressure machine at home has been showing 160 over 95 this week.', type: 'text', read: true },
    { id: id(), consultationId: IDS.c1, senderId: IDS.drAmina, content: 'Good morning James. Thank you for monitoring it. That is a bit higher than we would like. Have you had any headaches, blurred vision, or chest pain alongside those readings?', type: 'text', read: true },
    { id: id(), consultationId: IDS.c1, senderId: IDS.patJames, content: 'No chest pain, but I have been having a slight headache in the mornings.', type: 'text', read: true },
    { id: id(), consultationId: IDS.c1, senderId: IDS.drAmina, content: 'I see. And are you taking your Amlodipine every day without missing doses?', type: 'text', read: true },
    { id: id(), consultationId: IDS.c1, senderId: IDS.patJames, content: 'Yes, every morning. I have not missed any.', type: 'text', read: true },
    { id: id(), consultationId: IDS.c1, senderId: IDS.drAmina, content: 'That is reassuring. Let us also check your diabetes readings. What was your fasting glucose this morning?', type: 'text', read: true },
  ]);

  console.log('✅  Messages created');

  // ── PRESCRIPTIONS ─────────────────────────────────────────────────────────

  await Prescription.bulkCreate([
    {
      id: IDS.rx1,
      consultationId: IDS.c1,
      patientId: IDS.patJames,
      doctorId: IDS.drAmina,
      medications: JSON.stringify([
        { name: 'Amlodipine', dose: '5mg', frequency: 'Once daily in the morning', duration: '3 months', quantity: '90 tablets' },
        { name: 'Metformin', dose: '500mg', frequency: 'Twice daily with meals', duration: '3 months', quantity: '180 tablets' },
        { name: 'Aspirin', dose: '75mg', frequency: 'Once daily with food', duration: '3 months', quantity: '90 tablets' },
      ]),
      instructions: 'Take Amlodipine and Aspirin in the morning. Take Metformin with breakfast and with dinner. Do not take Metformin if you are fasting or unwell. Drink plenty of water. Contact the clinic if you experience muscle pain, unusual fatigue, or difficulty breathing.',
      validUntil: dateStr(daysAhead(90)),
      pharmacyName: 'Nairobi West Pharmacy',
      pharmacyAddress: 'Ngong Road, Nairobi',
      dispensed: false,
    },
    {
      id: IDS.rx2,
      consultationId: IDS.c3,
      patientId: IDS.patAmara,
      doctorId: IDS.drAmina,
      medications: JSON.stringify([
        { name: 'Paracetamol', dose: '1000mg (1g)', frequency: 'Four times daily (every 6 hours)', duration: '7 days', quantity: '28 tablets' },
        { name: 'Diclofenac', dose: '50mg', frequency: 'Twice daily with food', duration: '5 days', quantity: '10 tablets' },
        { name: 'Diclofenac Gel 1%', dose: 'Apply thin layer to affected area', frequency: 'Three times daily', duration: '10 days', quantity: '1 tube (50g)' },
      ]),
      instructions: 'Always take Diclofenac with food to protect your stomach. Do not exceed 4 doses of Paracetamol in 24 hours. If you have stomach pain, stop the Diclofenac and contact us. Rest and avoid heavy lifting.',
      validUntil: dateStr(daysAhead(14)),
      pharmacyName: 'Pharmacie Centrale',
      pharmacyAddress: 'Centre-ville, Conakry',
      dispensed: true,
    },
    {
      id: IDS.rx3,
      consultationId: IDS.c6,
      patientId: IDS.patJames,
      doctorId: IDS.drAmina,
      medications: JSON.stringify([
        { name: 'Metformin', dose: '500mg', frequency: 'Once daily with evening meal for first 2 weeks, then twice daily', duration: '3 months', quantity: '180 tablets' },
      ]),
      instructions: 'Start with one tablet in the evening with dinner for the first two weeks. If you tolerate it well (no significant nausea or stomach upset), increase to one tablet in the morning and one in the evening. Always take with food.',
      validUntil: dateStr(daysAhead(60)),
      pharmacyName: 'Nairobi West Pharmacy',
      pharmacyAddress: 'Ngong Road, Nairobi',
      dispensed: true,
    },
  ]);

  console.log('✅  Prescriptions created');

  // ── REFERRALS ─────────────────────────────────────────────────────────────

  await Referral.bulkCreate([
    {
      id: IDS.ref1,
      consultationId: IDS.c2,
      patientId: IDS.patNgozi,
      referringDoctorId: IDS.drKwame,
      referralType: 'specialist',
      specialistType: 'Cardiologist',
      reason: 'Suspected paroxysmal atrial fibrillation. Requires ECG, echocardiogram and 24-hour Holter monitor for confirmation and risk stratification.',
      urgency: 'urgent',
      letterContent: `Dear Cardiology Colleague,\n\nI am referring Ms. Ngozi Obi, a 31-year-old woman, for urgent assessment of suspected paroxysmal atrial fibrillation.\n\nShe presents with a 2-week history of episodic palpitations occurring 3–4 times daily, each lasting 10–15 minutes, associated with mild dyspnoea. There is no chest pain, pre-syncope or syncope. She has a background of mild persistent asthma, well controlled on PRN salbutamol.\n\nOn examination today, heart rate was 88bpm and irregular. BP 118/76. Chest clear. No peripheral oedema.\n\nI would be grateful for:\n- 12-lead ECG\n- Echocardiogram\n- 24-hour Holter monitor\n- Thyroid function tests\n\nKind regards,\nDr. Kwame Mensah MRCP`,
      recommendedTests: 'ECG, Echocardiogram, 24-hour Holter monitor, Thyroid function tests (TFT), Full blood count',
    },
  ]);

  console.log('✅  Referrals created');

  // ── TEST RESULTS ──────────────────────────────────────────────────────────

  await TestResult.bulkCreate([
    {
      id: IDS.tr1,
      patientId: IDS.patJames,
      consultationId: IDS.c6,
      testName: 'HbA1c (Glycated Haemoglobin)',
      result: 'HbA1c: 8.1% (65 mmol/mol) — above target. Target <7.0% (53 mmol/mol). Fasting glucose: 11.8 mmol/L. Suggests poor glycaemic control over past 2–3 months. Recommend medication review and dietary counselling.',
      date: dateStr(daysAgo(42)),
      uploadedBy: IDS.patJames,
    },
    {
      id: IDS.tr2,
      patientId: IDS.patNgozi,
      consultationId: IDS.c2,
      testName: 'ECG Report',
      result: 'Irregularly irregular rhythm. Rate 88 bpm. P waves absent. Narrow complex QRS. Findings consistent with atrial fibrillation. No acute ischaemic changes. QTc 420ms. Report reviewed by on-call cardiologist — recommend outpatient cardiology referral.',
      date: dateStr(daysAgo(10)),
      uploadedBy: IDS.patNgozi,
    },
  ]);

  console.log('✅  Test results created');

  // ── PAYMENTS ──────────────────────────────────────────────────────────────

  await Payment.bulkCreate([
    {
      id: IDS.pay1,
      appointmentId: IDS.a5,
      patientId: IDS.patJames,
      doctorId: IDS.drAmina,
      amount: 15, currency: 'USD', status: 'paid',
      method: 'M-Pesa', receiptUrl: '/receipts/pay1',
      insuranceClaimed: true,
    },
    {
      id: IDS.pay2,
      appointmentId: IDS.a6,
      patientId: IDS.patNgozi,
      doctorId: IDS.drKwame,
      amount: 25, currency: 'USD', status: 'paid',
      method: 'Card (Mastercard ending 4821)', receiptUrl: '/receipts/pay2',
      insuranceClaimed: false,
    },
    {
      id: IDS.pay3,
      appointmentId: IDS.a1,
      patientId: IDS.patJames,
      doctorId: IDS.drAmina,
      amount: 15, currency: 'USD', status: 'pending',
      method: null,
      insuranceClaimed: false,
    },
    {
      id: IDS.pay4,
      appointmentId: IDS.a8,
      patientId: IDS.patJames,
      doctorId: IDS.drKwame,
      amount: 25, currency: 'USD', status: 'pending',
      method: null,
      insuranceClaimed: false,
    },
  ]);

  console.log('✅  Payments created');

  // ── PRINT DEMO LOGIN TOKENS ───────────────────────────────────────────────

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  console.log('  DEMO ACCOUNTS — log in with any of these phone numbers');
  console.log('  (enter the phone, tap Continue — no OTP needed)\n');
  console.log('  PATIENTS');
  console.log('  ────────');
  console.log('  James Mwangi (Kenya)       +254712000001');
  console.log('  Ngozi Obi (Nigeria)        +234812000002');
  console.log('  Amara Diallo (Guinea)      +233240000003');
  console.log('  Kebede Alemu (Ethiopia)    +251912000004');
  console.log('');
  console.log('  DOCTORS');
  console.log('  ───────');
  console.log('  Dr. Amina Hassan (GP)      +254700000001');
  console.log('  Dr. Kwame Mensah (Cardio)  +233200000002');
  console.log('  Nurse Fatima Ibrahim       +23480000003');
  console.log('');
  console.log('  ADMIN');
  console.log('  ─────');
  console.log('  Platform Admin             +254700000099');
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  console.log('🌱  Seed complete.\n');

  await sequelize.close();
}

seed().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
