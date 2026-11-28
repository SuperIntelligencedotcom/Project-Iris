/**
 * Seed script, builds a full, realistic demo world.
 *
 *   node seed.js
 *
 * Safe to re-run: it drops and rebuilds everything each time.
 *
 * The aim is that EVERY demo account looks lived-in, a doctor logging in
 * sees a real day's clinic list, and a patient sees their own history,
 * medicines, bills and results. Core records for the headline accounts are
 * written by hand so they read like genuine notes; the surrounding breadth
 * is generated from clinical templates so nothing looks like filler.
 */

require('dotenv').config();
const { v4: uuidv4 } = require('uuid');
const {
  sequelize,
  User, PatientProfile, DoctorProfile,
  Availability, Appointment,
  Consultation, Message,
  Prescription, Referral, TestResult, Payment, Vital,
  CareRequest, CallRequest,
} = require('./src/models');
const priority = require('./src/services/priority');
const { detectSymptom } = require('./src/routes/ai');
const evidence = require('./src/services/evidence');

// ─── Helpers ──────────────────────────────────────────────────────────────────
const id = () => uuidv4();
const DAY = 86400000;
const daysAgo   = (n) => new Date(Date.now() - n * DAY);
const daysAhead = (n) => new Date(Date.now() + n * DAY);
const dateStr   = (d) => d.toISOString().slice(0, 10);

/** A date n days from now, pinned to a given clock time. */
function at(dayOffset, hour, minute = 0) {
  const d = new Date(Date.now() + dayOffset * DAY);
  d.setHours(hour, minute, 0, 0);
  return d;
}

/** Tiny deterministic PRNG, so every run produces the same demo world. */
let _s = 20261128;
const rnd = () => ((_s = (_s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const between = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));

// ─── Cast ─────────────────────────────────────────────────────────────────────

const DOCTORS = [
  {
    key: 'amina', name: 'Dr. Amina Hassan', phone: '+254700000001',
    email: 'amina.hassan@telemedicine.demo', role: 'doctor', language: 'en',
    specialization: 'General Practice & Family Medicine',
    qualifications: 'MBChB (University of Nairobi), Diploma in Family Medicine (KEMRI), Certificate in Telemedicine (WHO)',
    registrationNo: 'KE-MED-14872', experience: 11, fee: 15,
    languages: 'English, Swahili', rating: 4.8, totalConsults: 342,
    bio: 'Family physician with over a decade in primary care across rural and urban Kenya. Special interest in maternal health and chronic disease management.',
    hours: { start: '08:00', end: '17:00', slot: 30, saturday: true },
  },
  {
    key: 'kwame', name: 'Dr. Kwame Mensah', phone: '+233200000002',
    email: 'kwame.mensah@telemedicine.demo', role: 'doctor', language: 'en',
    specialization: 'Internal Medicine & Cardiology',
    qualifications: 'MBChB (University of Ghana), MRCP (London), Fellowship in Cardiology (South Africa)',
    registrationNo: 'GH-MED-00291', experience: 17, fee: 25,
    languages: 'English, Twi', rating: 4.9, totalConsults: 589,
    bio: 'Internist and cardiologist in Accra, with posts across West Africa and the United Kingdom. Focus on hypertension, heart failure and preventive cardiology.',
    hours: { start: '09:00', end: '18:00', slot: 30 },
  },
  {
    key: 'fatima', name: 'Fatima Ibrahim', phone: '+234800000003',
    email: 'fatima.ibrahim@telemedicine.demo', role: 'nurse', language: 'en',
    specialization: 'Paediatric Nursing & Child Health',
    qualifications: 'BNSc (University of Lagos), MSc Paediatric Nursing (UCH Ibadan), Registered Nurse, NMCN',
    registrationNo: 'NG-NRS-07741', experience: 8, fee: 10,
    languages: 'English, Hausa, Fulfulde', rating: 4.7, totalConsults: 215,
    bio: 'Registered paediatric nurse with extensive experience in child health and immunisation programmes across northern Nigeria.',
    hours: { start: '07:30', end: '15:30', slot: 20 },
  },
  {
    key: 'thandiwe', name: 'Dr. Thandiwe Nkosi', phone: '+27820000004',
    email: 'thandiwe.nkosi@telemedicine.demo', role: 'doctor', language: 'en',
    specialization: 'Obstetrics & Gynaecology',
    qualifications: 'MBBCh (University of the Witwatersrand), FCOG (SA), Diploma in Maternal & Child Health',
    registrationNo: 'ZA-MED-55104', experience: 14, fee: 22,
    languages: 'English, isiZulu, Sesotho', rating: 4.9, totalConsults: 476,
    bio: 'Obstetrician and gynaecologist in Johannesburg. Runs a remote antenatal service for women far from a maternity unit.',
    hours: { start: '08:30', end: '16:30', slot: 30, saturday: true },
  },
  {
    key: 'samuel', name: 'Dr. Samuel Okeke', phone: '+234810000005',
    email: 'samuel.okeke@telemedicine.demo', role: 'doctor', language: 'en',
    specialization: 'Dermatology',
    qualifications: 'MBBS (University of Nigeria), FMCP Dermatology, Fellowship in Tropical Dermatology',
    registrationNo: 'NG-MED-30918', experience: 9, fee: 18,
    languages: 'English, Igbo', rating: 4.6, totalConsults: 288,
    bio: 'Dermatologist in Enugu. Much of his work is photo-based review of skin conditions for patients with no specialist nearby.',
    hours: { start: '10:00', end: '18:00', slot: 20 },
  },
  {
    key: 'yonas', name: 'Dr. Yonas Tesfaye', phone: '+251911000006',
    email: 'yonas.tesfaye@telemedicine.demo', role: 'doctor', language: 'am',
    specialization: 'Psychiatry & Mental Health',
    qualifications: 'MD (Addis Ababa University), Specialty Certificate in Psychiatry, MSc Global Mental Health (KCL)',
    registrationNo: 'ET-MED-11227', experience: 12, fee: 20,
    languages: 'Amharic, English, Oromo', rating: 4.8, totalConsults: 331,
    bio: 'Psychiatrist in Addis Ababa working on access to mental health care outside the capital. Interest in anxiety, depression and perinatal mental health.',
    hours: { start: '09:00', end: '17:00', slot: 45 },
  },
  // Awaiting approval, gives the admin panel something real to act on
  {
    key: 'lerato', name: 'Dr. Lerato Molefe', phone: '+27830000007',
    email: 'lerato.molefe@telemedicine.demo', role: 'doctor', language: 'en',
    credentialStatus: 'pending',
    specialization: 'Paediatrics',
    qualifications: 'MBChB (University of Cape Town), DCH (SA)',
    registrationNo: 'ZA-MED-61882', experience: 6, fee: 16,
    languages: 'English, Setswana', rating: 0, totalConsults: 0,
    bio: 'Paediatrician in Mahikeng. Application submitted, awaiting credential review.',
    hours: { start: '08:00', end: '16:00', slot: 30 },
  },
  {
    key: 'joseph', name: 'Joseph Kamau', phone: '+254722000008',
    email: 'joseph.kamau@telemedicine.demo', role: 'health_worker', language: 'sw',
    credentialStatus: 'pending',
    specialization: 'Community Health',
    qualifications: 'Certificate in Community Health (Kenya Medical Training College)',
    registrationNo: 'KE-CHW-20394', experience: 5, fee: 5,
    languages: 'Swahili, English', rating: 0, totalConsults: 0,
    bio: 'Community health worker in Kisumu County supporting households with follow-up and medication reminders. Awaiting approval.',
    hours: { start: '08:00', end: '16:00', slot: 20 },
  },
];

const PATIENTS = [
  {
    key: 'james', name: 'James Mwangi', phone: '+254712000001', email: 'james.mwangi@demo.com',
    language: 'en', dob: '1985-03-14', gender: 'Male',
    address: '14 Ngong Road, Nairobi, Kenya',
    emergencyContact: 'Grace Mwangi (Wife)', emergencyPhone: '+254712000011',
    bloodType: 'O+',
    allergies: 'Penicillin, causes hives and facial swelling',
    existingConditions: 'Hypertension (diagnosed 2019), Type 2 Diabetes (diagnosed 2021)',
    currentMedications: 'Amlodipine 5mg once daily, Metformin 500mg twice daily with meals, Aspirin 75mg once daily',
    previousOperations: 'Appendectomy (2010, Kenyatta National Hospital)',
    relevantHistory: 'Father died of stroke aged 61. Family history of cardiovascular disease. Non-smoker. Occasional alcohol. Office-based work, limited exercise.',
    insuranceProvider: 'NHIF', insuranceNumber: 'NHIF-KE-002847162',
    nearestHospital: 'Kenyatta National Hospital, Nairobi',
    lat: -1.3014, lng: 36.8073,
    theme: 'cardiometabolic', doctor: 'amina',
  },
  {
    key: 'ngozi', name: 'Ngozi Obi', phone: '+234812000002', email: 'ngozi.obi@demo.com',
    language: 'en', dob: '1993-07-22', gender: 'Female',
    address: '8 Allen Avenue, Ikeja, Lagos, Nigeria',
    emergencyContact: 'Chidi Obi (Husband)', emergencyPhone: '+234812000012',
    bloodType: 'A+',
    allergies: 'None known',
    existingConditions: 'Asthma (mild persistent, diagnosed 2015), Iron deficiency anaemia',
    currentMedications: 'Salbutamol inhaler as needed, Beclometasone inhaler 200mcg twice daily, Ferrous sulphate 200mg once daily',
    previousOperations: 'Caesarean section (2020, Lagos University Teaching Hospital)',
    relevantHistory: 'Non-smoker. No alcohol. Walks regularly. Two children. First pregnancy uncomplicated, second by elective caesarean.',
    insuranceProvider: 'AXA Mansard', insuranceNumber: 'AXA-NG-77334421',
    nearestHospital: 'Lagos University Teaching Hospital (LUTH)',
    lat: 6.5244, lng: 3.3792,
    theme: 'respiratory', doctor: 'kwame',
  },
  {
    key: 'amara', name: 'Amara Diallo', phone: '+224622000003', email: 'amara.diallo@demo.com',
    language: 'fr', dob: '1978-11-05', gender: 'Male',
    address: 'Quartier Résidentiel, Conakry, Guinea',
    emergencyContact: 'Mariama Diallo (Sister)', emergencyPhone: '+224622000013',
    bloodType: 'B+',
    allergies: 'Sulfonamides (rash), Ibuprofen (gastric upset)',
    existingConditions: 'Chronic lower back pain, L4/L5 disc herniation confirmed on MRI 2022',
    currentMedications: 'Paracetamol 1g as needed, Diclofenac gel topically',
    previousOperations: 'None',
    relevantHistory: 'Manual labourer, lifts heavy loads daily. Back pain significantly limits mobility. No family history of serious illness.',
    nearestHospital: 'Hôpital National Ignace Deen, Conakry',
    lat: 9.5370, lng: -13.6773,
    theme: 'musculoskeletal', doctor: 'amina',
  },
  {
    key: 'kebede', name: 'Kebede Alemu', phone: '+251912000004', email: 'kebede.alemu@demo.com',
    language: 'am', dob: '2001-04-18', gender: 'Male',
    address: 'Bole Sub-city, Addis Ababa, Ethiopia',
    emergencyContact: 'Tigist Alemu (Mother)', emergencyPhone: '+251912000044',
    bloodType: 'AB-',
    allergies: 'None known',
    existingConditions: 'None',
    currentMedications: 'None',
    previousOperations: 'None',
    relevantHistory: 'University student, third year engineering. Active and otherwise healthy. Lives in shared accommodation.',
    nearestHospital: 'Black Lion Hospital, Addis Ababa',
    lat: 9.0107, lng: 38.7637,
    theme: 'acuteInfection', doctor: 'fatima',
  },
  {
    key: 'grace', name: 'Grace Achieng', phone: '+254733000005', email: 'grace.achieng@demo.com',
    language: 'sw', dob: '1997-01-30', gender: 'Female',
    address: 'Kondele, Kisumu, Kenya',
    emergencyContact: 'Peter Achieng (Husband)', emergencyPhone: '+254733000015',
    bloodType: 'O-',
    allergies: 'None known',
    existingConditions: 'Pregnant, 26 weeks, first pregnancy. Mild iron deficiency.',
    currentMedications: 'Folic acid 5mg once daily, Ferrous sulphate 200mg once daily, Calcium supplement',
    previousOperations: 'None',
    relevantHistory: 'First pregnancy, planned. Nearest maternity unit is 40km away, which makes remote antenatal checks valuable. Non-smoker.',
    insuranceProvider: 'NHIF', insuranceNumber: 'NHIF-KE-004471209',
    nearestHospital: 'Jaramogi Oginga Odinga Teaching & Referral Hospital, Kisumu',
    lat: -0.0917, lng: 34.7680,
    theme: 'antenatal', doctor: 'thandiwe',
  },
  {
    key: 'tunde', name: 'Tunde Bakare', phone: '+234805000006', email: 'tunde.bakare@demo.com',
    language: 'yo', dob: '1971-09-12', gender: 'Male',
    address: '22 Adeniyi Jones, Ikeja, Lagos, Nigeria',
    emergencyContact: 'Folake Bakare (Wife)', emergencyPhone: '+234805000016',
    bloodType: 'A-',
    allergies: 'Topical neomycin (contact dermatitis)',
    existingConditions: 'Chronic plaque psoriasis (since 2009), affecting elbows, knees and scalp',
    currentMedications: 'Betamethasone/calcipotriol ointment once daily, Emollient twice daily',
    previousOperations: 'Inguinal hernia repair (2016)',
    relevantHistory: 'Teacher. Flares linked to stress and the dry season. No joint symptoms. Father also had psoriasis.',
    insuranceProvider: 'Hygeia HMO', insuranceNumber: 'HYG-NG-55120934',
    nearestHospital: 'Lagos State University Teaching Hospital (LASUTH)',
    lat: 6.6018, lng: 3.3515,
    theme: 'dermatology', doctor: 'samuel',
  },
  {
    key: 'sibongile', name: 'Sibongile Dube', phone: '+27815000007', email: 'sibongile.dube@demo.com',
    language: 'en', dob: '1989-06-03', gender: 'Female',
    address: 'Soweto, Johannesburg, South Africa',
    emergencyContact: 'Nomsa Dube (Mother)', emergencyPhone: '+27815000017',
    bloodType: 'B-',
    allergies: 'Codeine (nausea and drowsiness)',
    existingConditions: 'Generalised anxiety disorder (diagnosed 2023), Migraine with aura',
    currentMedications: 'Sertraline 50mg once daily, Sumatriptan 50mg as needed for migraine',
    previousOperations: 'None',
    relevantHistory: 'Works shifts in a call centre. Sleep is irregular, which worsens both the anxiety and the migraines. Attends talking therapy fortnightly. No alcohol.',
    insuranceProvider: 'Discovery Health', insuranceNumber: 'DH-ZA-88211470',
    nearestHospital: 'Chris Hani Baragwanath Academic Hospital',
    lat: -26.2485, lng: 27.8540,
    theme: 'mentalHealth', doctor: 'yonas',
  },
  {
    key: 'moussa', name: 'Moussa Traoré', phone: '+22376000008', email: 'moussa.traore@demo.com',
    language: 'fr', dob: '1963-02-21', gender: 'Male',
    address: 'Badalabougou, Bamako, Mali',
    emergencyContact: 'Fatoumata Traoré (Daughter)', emergencyPhone: '+22376000018',
    bloodType: 'O+',
    allergies: 'None known',
    existingConditions: 'COPD (moderate, diagnosed 2018). Ex-smoker, 30 pack-years, stopped 2019.',
    currentMedications: 'Tiotropium inhaler 18mcg once daily, Salbutamol inhaler as needed',
    previousOperations: 'Cataract extraction, right eye (2021)',
    relevantHistory: 'Retired driver. Breathless on walking 100 metres or climbing stairs. Two chest infections last year. Lives with his daughter.',
    nearestHospital: 'Hôpital du Point G, Bamako',
    lat: 12.6392, lng: -8.0029,
    theme: 'respiratoryChronic', doctor: 'kwame',
  },
  {
    key: 'hawa', name: 'Hawa Sesay', phone: '+23276000009', email: 'hawa.sesay@demo.com',
    language: 'en', dob: '2017-08-09', gender: 'Female',
    address: 'Wilkinson Road, Freetown, Sierra Leone',
    emergencyContact: 'Isatu Sesay (Mother), account held by guardian', emergencyPhone: '+23276000019',
    bloodType: 'A+',
    allergies: 'None known',
    existingConditions: 'Childhood asthma (diagnosed 2022). Otherwise well, immunisations up to date.',
    currentMedications: 'Salbutamol inhaler with spacer as needed',
    previousOperations: 'None',
    relevantHistory: 'Aged 8. Account managed by her mother, Isatu. Cough worse at night and after running. Attends primary school. No hospital admissions.',
    nearestHospital: 'Ola During Children’s Hospital, Freetown',
    lat: 8.4657, lng: -13.2317,
    theme: 'paediatric', doctor: 'fatima',
  },
  {
    key: 'chipo', name: 'Chipo Banda', phone: '+260977000010', email: 'chipo.banda@demo.com',
    language: 'en', dob: '1980-12-17', gender: 'Female',
    address: 'Kabulonga, Lusaka, Zambia',
    emergencyContact: 'Mwila Banda (Brother)', emergencyPhone: '+260977000020',
    bloodType: 'AB+',
    allergies: 'None known',
    existingConditions: 'Hypothyroidism (diagnosed 2020)',
    currentMedications: 'Levothyroxine 75mcg once daily before breakfast',
    previousOperations: 'Caesarean section (2012)',
    relevantHistory: 'Accountant. Tiredness and weight gain were the first signs. Takes the tablet on an empty stomach as advised. One child.',
    insuranceProvider: 'Madison Health', insuranceNumber: 'MAD-ZM-30094122',
    nearestHospital: 'University Teaching Hospital, Lusaka',
    lat: -15.4067, lng: 28.3228,
    theme: 'endocrine', doctor: 'amina',
  },
];

// ─── Clinical templates ───────────────────────────────────────────────────────
// Each theme gives coherent reasons, notes and medicines, so a generated
// record still reads like something a clinician actually wrote.

const THEMES = {
  cardiometabolic: {
    reasons: [
      'Monthly blood pressure and diabetes review',
      'Blood pressure higher than usual at home',
      'Review of HbA1c result',
      'Repeat prescription and medication check',
    ],
    symptoms: [
      'Home readings around 158/94 this week. Mild dizziness on standing in the mornings.',
      'Some morning headaches. No chest pain or visual change.',
      'Feeling generally well. Occasional tingling in both feet.',
      'Blood sugar before breakfast has been 7 to 8 mmol/L.',
    ],
    findings: [
      'BP 142/88 mmHg seated. Heart rate 76 regular. No ankle swelling. Feet warm with intact pulses.',
      'BP 136/84 mmHg. Weight stable. No peripheral oedema. Fundi show no retinopathy.',
    ],
    diagnosis: [
      'Hypertension, adequately controlled on current treatment\nType 2 Diabetes, glycaemic control acceptable',
      'Hypertension, above target, dose adjustment required\nType 2 Diabetes, stable',
    ],
    plan: [
      'Continue Amlodipine 5mg and Metformin 500mg twice daily. Home blood pressure twice daily for two weeks. Reduce added salt. Walk 30 minutes, five days a week.',
      'Increase Amlodipine to 10mg once daily. Repeat HbA1c in three months. Review in four weeks with a written record of readings.',
    ],
    notes: [
      'Takes medication reliably. Understands his conditions well. Cardiovascular risk discussed, including his father’s stroke.',
      'Readings brought to the consultation. Advised which symptoms mean he should be seen the same day.',
    ],
    meds: [
      [{ name: 'Amlodipine', dose: '5mg', frequency: 'Once daily in the morning', duration: '3 months', quantity: '90 tablets' },
       { name: 'Metformin', dose: '500mg', frequency: 'Twice daily with meals', duration: '3 months', quantity: '180 tablets' },
       { name: 'Aspirin', dose: '75mg', frequency: 'Once daily with food', duration: '3 months', quantity: '90 tablets' }],
      [{ name: 'Amlodipine', dose: '10mg', frequency: 'Once daily in the morning', duration: '3 months', quantity: '90 tablets' },
       { name: 'Metformin', dose: '500mg', frequency: 'Twice daily with meals', duration: '3 months', quantity: '180 tablets' }],
    ],
    instructions: 'Take the blood pressure tablet at the same time each morning. Take Metformin with breakfast and with your evening meal, never on an empty stomach. Drink water through the day. Come back sooner if you get chest pain, bad headaches or blurred vision.',
    tests: [
      { testName: 'HbA1c (Glycated Haemoglobin)', result: 'HbA1c 7.4% (57 mmol/mol). Target below 7.0% (53 mmol/mol). Improved from 8.1% three months ago. Continue current treatment and lifestyle measures.' },
      { testName: 'Urea & Electrolytes', result: 'Sodium 139 mmol/L. Potassium 4.2 mmol/L. Creatinine 86 µmol/L. eGFR 88 ml/min. Kidney function normal, safe to continue Metformin.' },
      { testName: 'Lipid Profile', result: 'Total cholesterol 5.4 mmol/L. LDL 3.3 mmol/L. HDL 1.1 mmol/L. Triglycerides 1.9 mmol/L. LDL above target for his risk, consider a statin.' },
    ],
  },

  respiratory: {
    reasons: ['Worsening asthma symptoms', 'Chest tightness and breathlessness', 'Inhaler technique review', 'Palpitations and breathlessness'],
    symptoms: [
      'Using the reliever inhaler more than three times a day for three days. Chest tight, worse in the evening.',
      'Breathless walking up the stairs. Night-time cough waking her twice.',
      'Episodes of the heart racing, three or four a day, lasting ten to fifteen minutes.',
    ],
    findings: [
      'Speaking in full sentences. Respiratory rate 20. Mild expiratory wheeze both sides. Oxygen saturation 96% on air.',
      'Heart rate 88 and irregular. BP 118/76. Chest clear today. No ankle swelling. Thyroid not enlarged.',
    ],
    diagnosis: [
      'Asthma, poorly controlled, preventer treatment needs stepping up',
      'Paroxysmal atrial fibrillation, suspected, needs ECG confirmation\nAsthma, currently stable',
    ],
    plan: [
      'Start Beclometasone 200mcg twice daily as a preventer. Continue Salbutamol for relief only. Inhaler technique checked with a spacer. Written asthma action plan given. Review in two weeks.',
      'Urgent ECG at the nearest facility. Echocardiogram and 24-hour monitor arranged. Avoid caffeine. Refer to cardiology if confirmed.',
    ],
    notes: [
      'Technique was the main problem, she was not shaking the inhaler or holding her breath afterwards. Demonstrated and practised together on the call.',
      'Anxious about the symptoms. Explained what atrial fibrillation is. Advised to attend emergency care for chest pain or fainting.',
    ],
    meds: [
      [{ name: 'Beclometasone inhaler', dose: '200mcg', frequency: 'Two puffs twice daily, morning and night', duration: '3 months', quantity: '1 inhaler (200 doses)' },
       { name: 'Salbutamol inhaler', dose: '100mcg', frequency: 'Two puffs when wheezy, relief only', duration: '3 months', quantity: '1 inhaler' }],
      [{ name: 'Salbutamol inhaler', dose: '100mcg', frequency: 'Two puffs up to four times daily when needed', duration: '2 months', quantity: '1 inhaler' }],
    ],
    instructions: 'Use the brown preventer inhaler every morning and every night, even on good days, it is what keeps the attacks away. The blue one is only for when you are wheezy. Rinse your mouth after the brown inhaler. If you need the blue inhaler more than three times a week, contact us.',
    tests: [
      { testName: 'ECG Report', result: 'Irregularly irregular rhythm, rate 88 bpm. P waves absent. Narrow QRS. Consistent with atrial fibrillation. No acute ischaemic change. QTc 420ms. Outpatient cardiology review recommended.' },
      { testName: 'Peak Flow Diary (2 weeks)', result: 'Best 390 L/min, worst 280 L/min. Morning dip of 22%, significant variability, in keeping with inadequately controlled asthma. Improving since the preventer was started.' },
      { testName: 'Full Blood Count', result: 'Haemoglobin 10.8 g/dL (low). MCV 76 fL (low). Ferritin 9 µg/L (low). Iron deficiency anaemia, continue iron and recheck in eight weeks.' },
    ],
  },

  musculoskeletal: {
    reasons: ['Lower back pain flare-up', 'Back pain with leg symptoms', 'Physiotherapy progress review'],
    symptoms: [
      'Pain came on again yesterday lifting at work. Shoots down the left leg to the calf. Hard to stand up from sitting.',
      'Pain much better than last month. Can walk twenty minutes. Still some tingling in the left foot.',
    ],
    findings: [
      'Visible difficulty changing position. Straight leg raise positive at 40° on the left. Lumbar flexion reduced. No saddle numbness. Bladder and bowel normal.',
      'Moving more freely. Straight leg raise now 70° on the left. Power and reflexes normal in both legs.',
    ],
    diagnosis: [
      'Lumbar disc herniation L4/L5 with left-sided sciatica, acute flare',
      'Lumbar disc herniation L4/L5, improving with conservative treatment',
    ],
    plan: [
      'Relative rest for three to five days, then gentle movement. Paracetamol 1g four times daily. Diclofenac 50mg twice daily with food for five days. Physiotherapy referral. Avoid heavy lifting. Return immediately if bladder or bowel control changes.',
      'Continue physiotherapy exercises daily. Reduce painkillers as able. Discussed lifting technique and lighter duties at work.',
    ],
    notes: [
      'The 2022 MRI was reviewed and fits the current picture. Explained that most disc problems settle with conservative care over six to eight weeks. Red flags spelled out clearly.',
      'Good progress. Genuinely reassured. Work is the main obstacle, a letter was offered for lighter duties.',
    ],
    meds: [
      [{ name: 'Paracetamol', dose: '1000mg (1g)', frequency: 'Four times daily, every six hours', duration: '7 days', quantity: '28 tablets' },
       { name: 'Diclofenac', dose: '50mg', frequency: 'Twice daily with food', duration: '5 days', quantity: '10 tablets' },
       { name: 'Diclofenac gel 1%', dose: 'Thin layer to the painful area', frequency: 'Three times daily', duration: '10 days', quantity: '1 tube (50g)' }],
    ],
    instructions: 'Always take Diclofenac with food to protect your stomach. Do not take more than four Paracetamol doses in 24 hours. Stop the Diclofenac and contact us if you get stomach pain. Keep moving gently, complete bed rest makes back pain worse, not better.',
    tests: [
      { testName: 'Lumbar Spine MRI (2022, re-reviewed)', result: 'Posterolateral disc herniation at L4/L5 with impingement of the left L5 nerve root. No spinal cord compression. No bony destruction. Findings unchanged and consistent with current symptoms.' },
    ],
  },

  acuteInfection: {
    reasons: ['Sore throat and fever for five days', 'Fatigue and neck swelling', 'Follow-up after throat infection'],
    symptoms: [
      'Sore throat getting worse. Temperature 38.2°C. Very tired. Slight swelling at the sides of the neck. No cough.',
      'Throat much better. Energy still low but improving. No fever for three days.',
    ],
    findings: [
      'Temperature 38.1°C. Tonsils enlarged with exudate both sides. Tender neck glands. Chest clear. No rash.',
      'Temperature normal. Throat settled. Glands smaller. Looks well.',
    ],
    diagnosis: ['Acute bacterial tonsillitis', 'Resolving tonsillitis, recovering as expected'],
    plan: [
      'Amoxicillin 500mg three times daily for seven days. Paracetamol for pain and fever. Plenty of fluids. Rest. Return if swallowing becomes difficult, breathing changes or the fever persists beyond 48 hours on treatment.',
      'No further antibiotics needed. Expect energy to return over the next week or two. Return if the fever comes back.',
    ],
    notes: [
      'Student living in shared accommodation. Advised not to share cups or utensils. Reassured about recovery time.',
      'Completed the full course of antibiotics. Advised that tiredness after an infection is normal and settles.',
    ],
    meds: [
      [{ name: 'Amoxicillin', dose: '500mg', frequency: 'Three times daily', duration: '7 days', quantity: '21 capsules' },
       { name: 'Paracetamol', dose: '500mg', frequency: 'Two tablets up to four times daily when needed', duration: '7 days', quantity: '32 tablets' }],
    ],
    instructions: 'Finish every single antibiotic capsule, even once you feel better, stopping early lets the infection come back. Take Paracetamol for pain and fever. Drink plenty of water. Come back the same day if you cannot swallow fluids.',
    tests: [
      { testName: 'Throat Swab (Culture)', result: 'Group A Streptococcus isolated. Sensitive to penicillin, amoxicillin and erythromycin. Resistant to none of the agents tested.' },
      { testName: 'Full Blood Count', result: 'White cells 13.9 ×10⁹/L (raised), neutrophils 10.1 ×10⁹/L. Haemoglobin 14.2 g/dL. Platelets normal. Picture of a bacterial infection.' },
    ],
  },

  antenatal: {
    reasons: ['Routine antenatal check, 26 weeks', 'Antenatal review and iron result', 'Swollen ankles in pregnancy'],
    symptoms: [
      'Baby moving well. Some ankle swelling at the end of the day. Occasional heartburn after meals.',
      'Feeling tired but well. No bleeding, no fluid loss, no headaches or visual change.',
    ],
    findings: [
      'BP 112/70 mmHg. Fundal height 26cm, appropriate for dates. Fetal heart heard, 144 bpm. Urine dipstick clear of protein. Mild ankle oedema, pitting.',
      'BP 118/74 mmHg. Fundal height 30cm. Fetal heart 150 bpm. No protein in the urine. Weight gain appropriate.',
    ],
    diagnosis: [
      'Normal single pregnancy at 26 weeks\nMild iron deficiency anaemia of pregnancy\nPhysiological ankle oedema',
      'Normal single pregnancy at 30 weeks, progressing well',
    ],
    plan: [
      'Continue folic acid, iron and calcium. Rest with the legs raised for ankle swelling. Next check in four weeks, or sooner if needed. Growth scan arranged at the district hospital. Glucose tolerance test at 28 weeks.',
      'Continue current supplements. Repeat haemoglobin at 34 weeks. Birth plan discussed, she will travel to Kisumu at 38 weeks given the 40km distance.',
    ],
    notes: [
      'Danger signs gone through carefully and written down: bleeding, severe headache, blurred vision, reduced movements, fluid loss. She can repeat them back. Travel time to the maternity unit is the main risk and was planned around.',
      'First pregnancy and understandably anxious. Time spent on what to expect in the third trimester. Partner joined the second half of the call.',
    ],
    meds: [
      [{ name: 'Folic acid', dose: '5mg', frequency: 'Once daily', duration: 'Until delivery', quantity: '90 tablets' },
       { name: 'Ferrous sulphate', dose: '200mg', frequency: 'Once daily after food', duration: '3 months', quantity: '90 tablets' },
       { name: 'Calcium carbonate', dose: '500mg', frequency: 'Twice daily', duration: '3 months', quantity: '180 tablets' }],
    ],
    instructions: 'Take the iron tablet after food, it can upset an empty stomach, and it will darken your stools, which is harmless. Do not take iron and calcium at the same time; leave two hours between them. Go to hospital straight away for bleeding, severe headache, blurred vision or if the baby stops moving as usual.',
    tests: [
      { testName: 'Haemoglobin (Antenatal)', result: 'Haemoglobin 10.4 g/dL. Mild anaemia of pregnancy. Continue iron supplementation and recheck at 34 weeks.' },
      { testName: 'Obstetric Ultrasound, 26 weeks', result: 'Single live fetus, cephalic. Estimated fetal weight 890g, on the 52nd centile. Anterior placenta, clear of the cervix. Normal amniotic fluid. Anatomy normal. Dates confirmed.' },
      { testName: 'Glucose Tolerance Test (28 weeks)', result: 'Fasting glucose 4.4 mmol/L. Two-hour glucose 6.1 mmol/L. No gestational diabetes.' },
    ],
  },

  dermatology: {
    reasons: ['Psoriasis flare on elbows and scalp', 'Skin review, photographs sent', 'Repeat ointment and review'],
    symptoms: [
      'Plaques spreading on both elbows and the scalp. Itchy and flaking. Worse since the dry season started.',
      'Much flatter than six weeks ago. Scalp still scaly. No joint pain or swelling.',
    ],
    findings: [
      'Photographs reviewed. Well-demarcated raised plaques with silvery scale on both elbows, both knees and the scalp margin. Roughly 6% of body surface. Nails show fine pitting. No joint swelling.',
      'Plaques flatter and paler. Scale much reduced. Scalp margin still involved. No new sites.',
    ],
    diagnosis: [
      'Chronic plaque psoriasis, moderate flare',
      'Chronic plaque psoriasis, responding well to topical treatment',
    ],
    plan: [
      'Betamethasone with calcipotriol ointment once daily to the body plaques for four weeks. Coal tar shampoo twice weekly for the scalp. Thick emollient twice daily and after washing. Photographs in four weeks. Refer if no response.',
      'Reduce the steroid-containing ointment to alternate days now that it has settled. Continue emollient indefinitely. Return at the first sign of a flare rather than waiting.',
    ],
    notes: [
      'Flares track with stress and dry weather. Nail pitting noted and explained. Specifically screened for joint symptoms, none. Photo review works well for him and saves a 90-minute journey.',
      'Pleased with progress. Explained that psoriasis is controlled rather than cured, and that emollients do much of the work.',
    ],
    meds: [
      [{ name: 'Betamethasone / calcipotriol ointment', dose: 'Thin layer to plaques', frequency: 'Once daily for 4 weeks', duration: '4 weeks', quantity: '1 tube (60g)' },
       { name: 'Coal tar shampoo 2%', dose: 'Massage in, leave 5 minutes', frequency: 'Twice weekly', duration: '2 months', quantity: '1 bottle (250ml)' },
       { name: 'Emollient cream', dose: 'Apply generously', frequency: 'Twice daily and after washing', duration: 'Ongoing', quantity: '2 tubs (500g)' }],
    ],
    instructions: 'Use the ointment only on the raised patches, in a thin layer, once a day for four weeks, then stop and tell us how it looks. The moisturiser is the part you keep doing forever; use it generously, especially after washing. Send photographs in four weeks in the same light so we can compare properly.',
    tests: [
      { testName: 'Clinical Photographs, elbows, knees, scalp', result: 'Six images reviewed. Baseline surface area about 6%. Plaques well-demarcated with silvery scale. Images stored for comparison at the next review.' },
    ],
  },

  mentalHealth: {
    reasons: ['Anxiety review and medication check', 'Migraine frequency increasing', 'Follow-up, sleep and mood'],
    symptoms: [
      'Anxiety better than three months ago but still bad before night shifts. Sleeping about five hours. Three migraines last month.',
      'Mood steadier. Fewer panic episodes, two this month, down from eight. Sumatriptan works when taken early.',
    ],
    findings: [
      'Settled and engaged throughout. Speech normal. No thoughts of self-harm, asked directly. Sleep remains the weakest point. GAD-7 score 9, down from 16.',
      'Brighter in mood and manner. GAD-7 score 6. No red flags. Neurological examination normal.',
    ],
    diagnosis: [
      'Generalised anxiety disorder, improving on treatment\nMigraine with aura, frequency linked to shift work and sleep',
      'Generalised anxiety disorder, good response, continue treatment\nMigraine with aura, fewer attacks',
    ],
    plan: [
      'Continue Sertraline 50mg daily. Continue fortnightly talking therapy. Sleep plan agreed: fixed wake time, no screens in the last hour, and no caffeine after midday. Migraine diary to find the triggers. Review in six weeks.',
      'Continue Sertraline at the current dose for at least six more months. Keep Sumatriptan for attacks, take it at the first sign. Discussed requesting a more regular shift pattern.',
    ],
    notes: [
      'Shift work is the thread running through both problems. Asked directly about self-harm, none. Knows how to reach the crisis line. Finds video appointments easier than travelling to a clinic.',
      'Real progress over six months. Explained why stopping an antidepressant early tends to bring symptoms back.',
    ],
    meds: [
      [{ name: 'Sertraline', dose: '50mg', frequency: 'Once daily in the morning', duration: '3 months', quantity: '90 tablets' },
       { name: 'Sumatriptan', dose: '50mg', frequency: 'One tablet at the onset of a migraine, repeat once after 2 hours if needed', duration: '3 months', quantity: '12 tablets' }],
    ],
    instructions: 'Take Sertraline every morning, with or without food. Do not stop it suddenly, even when you feel well, speak to us first. Take the migraine tablet at the very first sign of an attack; it works far less well once the headache is established. Do not use it more than ten days in a month.',
    tests: [
      { testName: 'GAD-7 Anxiety Questionnaire', result: 'Score 9 of 21, mild to moderate anxiety. Down from 16 (moderate to severe) six months ago. Clinically meaningful improvement.' },
      { testName: 'Thyroid Function Tests', result: 'TSH 2.1 mIU/L. Free T4 14.8 pmol/L. Normal, thyroid disease excluded as a cause of the anxiety symptoms.' },
    ],
  },

  respiratoryChronic: {
    reasons: ['COPD review', 'Breathlessness worse than usual', 'Chest infection follow-up'],
    symptoms: [
      'Breathless after about 100 metres. Cough most mornings with clear phlegm. No fever. Sleeping flat without trouble.',
      'Breathing back to his usual after the course of antibiotics. Using the blue inhaler twice a day.',
    ],
    findings: [
      'Speaking in short sentences. Respiratory rate 22. Barrel-shaped chest. Reduced air entry at both bases with scattered wheeze. Oxygen saturation 93% on air. No ankle swelling.',
      'Oxygen saturation 95%. Chest clearer. No wheeze today. Walks across the room without distress.',
    ],
    diagnosis: [
      'COPD, moderate, stable between exacerbations',
      'COPD, recovered from an infective exacerbation',
    ],
    plan: [
      'Continue Tiotropium once daily and Salbutamol when needed. Inhaler technique checked. Pulmonary rehabilitation referral. Influenza and pneumococcal vaccination advised. Rescue pack discussed with his daughter. Review in three months.',
      'Complete the rehabilitation programme. Keep the rescue pack at home and start it at the first sign of a flare. Return urgently for fever, confusion or worsening breathlessness at rest.',
    ],
    notes: [
      'Stopped smoking in 2019 and has stayed stopped, congratulated. Daughter present for the call and taking an active part, which helps. Clear written instructions sent afterwards.',
      'Two exacerbations last year, so a home rescue pack is justified. Both he and his daughter can explain when to start it.',
    ],
    meds: [
      [{ name: 'Tiotropium inhaler', dose: '18mcg', frequency: 'One inhalation once daily, same time each day', duration: '3 months', quantity: '1 device (90 doses)' },
       { name: 'Salbutamol inhaler', dose: '100mcg', frequency: 'Two puffs when breathless', duration: '3 months', quantity: '1 inhaler' },
       { name: 'Prednisolone (rescue pack, keep at home)', dose: '30mg', frequency: 'Once daily for 5 days, start only at a flare', duration: 'Rescue use', quantity: '5 tablets' }],
    ],
    instructions: 'The once-a-day inhaler is the one that keeps you well, take it at the same time every morning, even on good days. The blue inhaler is for when you are short of breath. Only start the rescue tablets if your breathing clearly worsens, and tell us the same day you start them.',
    tests: [
      { testName: 'Spirometry', result: 'FEV1 1.52 L (54% of predicted). FEV1/FVC ratio 0.61. Minimal reversibility after bronchodilator. Moderate airflow obstruction, GOLD stage 2.' },
      { testName: 'Chest X-ray', result: 'Hyperinflated lung fields with flattened diaphragms, in keeping with COPD. No consolidation, effusion or mass. Heart size normal.' },
    ],
  },

  paediatric: {
    reasons: ['Night-time cough in an 8-year-old', 'Asthma review, child', 'Inhaler and spacer technique'],
    symptoms: [
      'Coughing most nights and after running at school. Mother reports she wakes twice a night. Eating normally, no fever.',
      'Nights much better since the spacer was used properly. Playing normally. No school absence this month.',
    ],
    findings: [
      'Alert and playful on camera. Not breathless at rest, speaking in full sentences. Mother reports mild wheeze at night. No chest recession. Growth on the 50th centile.',
      'Well. No wheeze heard when the mother held the phone to the chest as shown. Activity levels normal.',
    ],
    diagnosis: [
      'Childhood asthma, poorly controlled, technique the likely cause',
      'Childhood asthma, now well controlled',
    ],
    plan: [
      'Salbutamol two puffs through a spacer when wheezy. Spacer technique taught to the mother on the call, with her demonstrating it back. Start a symptom diary. School informed in writing. Review in two weeks.',
      'Continue the inhaler with the spacer when needed. Annual review arranged. Advised to seek same-day care if the inhaler stops helping or she cannot complete a sentence.',
    ],
    notes: [
      'The inhaler was being used without the spacer, so very little was reaching the lungs. Mother practised the technique on the call until correct. Clear safety netting given in plain language.',
      'Excellent progress and the mother is confident with the spacer. She can state exactly when to seek emergency care.',
    ],
    meds: [
      [{ name: 'Salbutamol inhaler (with spacer)', dose: '100mcg', frequency: 'Two puffs through the spacer when wheezy, up to four times daily', duration: '3 months', quantity: '1 inhaler + 1 spacer' }],
    ],
    instructions: 'Always use the spacer, without it most of the medicine never reaches her lungs. One puff into the spacer, then five normal breaths, then the second puff. Take her to hospital straight away if the inhaler stops working, if she cannot finish a sentence, or if her lips look blue.',
    tests: [
      { testName: 'Growth Chart Review', result: 'Height and weight both tracking the 50th centile with no faltering. Growth unaffected by her asthma or its treatment.' },
    ],
  },

  endocrine: {
    reasons: ['Thyroid review and blood result', 'Tiredness, thyroid check', 'Repeat prescription review'],
    symptoms: [
      'Energy much better than last year. Weight steady. Takes the tablet before breakfast every day.',
      'Slightly more tired again over the last month. Skin drier. No swelling in the neck.',
    ],
    findings: [
      'Looks well. Pulse 68 regular. No goitre. Weight unchanged from the last review. Reflexes normal.',
      'Pulse 62. Skin dry. No goitre or tremor. Weight up 1.5kg since the last visit.',
    ],
    diagnosis: [
      'Hypothyroidism, well controlled on current dose',
      'Hypothyroidism, slightly under-replaced, dose increase required',
    ],
    plan: [
      'Continue Levothyroxine 75mcg once daily before breakfast. Repeat thyroid function in twelve months, or sooner if symptoms return.',
      'Increase Levothyroxine to 100mcg once daily. Repeat thyroid function in eight weeks. Reminded to take it on an empty stomach, 30 minutes before food, and away from calcium or iron.',
    ],
    notes: [
      'Takes it reliably and understands why timing matters. Knows which symptoms mean the dose needs reviewing.',
      'Dose adjusted on the basis of the blood result rather than symptoms alone. Explained that it takes six to eight weeks to feel the difference.',
    ],
    meds: [
      [{ name: 'Levothyroxine', dose: '75mcg', frequency: 'Once daily, 30 minutes before breakfast', duration: '6 months', quantity: '180 tablets' }],
      [{ name: 'Levothyroxine', dose: '100mcg', frequency: 'Once daily, 30 minutes before breakfast', duration: '3 months', quantity: '90 tablets' }],
    ],
    instructions: 'Take this tablet on an empty stomach, at least 30 minutes before breakfast, every day. Do not take it at the same time as calcium or iron tablets, leave four hours between them. It takes six to eight weeks before a change in dose is felt, so do not expect an immediate difference.',
    tests: [
      { testName: 'Thyroid Function Tests', result: 'TSH 6.8 mIU/L (slightly raised). Free T4 11.2 pmol/L (low normal). Slightly under-replaced, increase the Levothyroxine dose and repeat in eight weeks.' },
      { testName: 'Full Blood Count', result: 'Haemoglobin 13.1 g/dL. White cells and platelets normal. No anaemia to explain the tiredness.' },
    ],
  },
};

// Baseline readings per clinical theme: [systolic, diastolic], sugar,
// weight, heart rate, oxygen. Gently randomised per reading.
const VITAL_PROFILES = {
  cardiometabolic:   { bp: [148, 92], sugar: 7.8, weight: 88, hr: 76, spo2: 97 },
  respiratory:       { bp: [118, 76], sugar: 5.1, weight: 64, hr: 86, spo2: 95 },
  respiratoryChronic:{ bp: [132, 80], sugar: 5.4, weight: 61, hr: 88, spo2: 93 },
  musculoskeletal:   { bp: [126, 80], sugar: 5.3, weight: 79, hr: 72, spo2: 98 },
  acuteInfection:    { bp: [116, 72], sugar: 4.9, weight: 68, hr: 94, spo2: 98 },
  antenatal:         { bp: [112, 70], sugar: 4.6, weight: 67, hr: 82, spo2: 99 },
  dermatology:       { bp: [128, 82], sugar: 5.6, weight: 84, hr: 74, spo2: 98 },
  mentalHealth:      { bp: [120, 78], sugar: 5.0, weight: 62, hr: 80, spo2: 98 },
  paediatric:        { bp: [100, 64], sugar: 4.8, weight: 24, hr: 98, spo2: 97 },
  endocrine:         { bp: [122, 78], sugar: 5.2, weight: 73, hr: 64, spo2: 98 },
};

function bpStatus(sys)  { return sys >= 140 ? 'high' : sys >= 130 ? 'watch' : 'normal'; }
function sugarStatus(v) { return v >= 7.0 ? 'high' : v >= 6.0 ? 'watch' : 'normal'; }
function spo2Status(v)  { return v < 94 ? 'low' : v < 96 ? 'watch' : 'normal'; }

const PHARMACIES = [
  { pharmacyName: 'Nairobi West Pharmacy',   pharmacyAddress: 'Ngong Road, Nairobi, Kenya' },
  { pharmacyName: 'HealthPlus Pharmacy',     pharmacyAddress: 'Allen Avenue, Ikeja, Lagos, Nigeria' },
  { pharmacyName: 'Pharmacie Centrale',      pharmacyAddress: 'Centre-ville, Conakry, Guinea' },
  { pharmacyName: 'Kenyatta Avenue Chemist', pharmacyAddress: 'Kenyatta Avenue, Kisumu, Kenya' },
  { pharmacyName: 'Clicks Pharmacy Soweto',  pharmacyAddress: 'Jabulani Mall, Soweto, South Africa' },
  { pharmacyName: 'Pharmacie du Point G',    pharmacyAddress: 'Badalabougou, Bamako, Mali' },
  { pharmacyName: 'Addis Pharma',            pharmacyAddress: 'Bole Road, Addis Ababa, Ethiopia' },
  { pharmacyName: 'Lusaka Family Chemist',   pharmacyAddress: 'Kabulonga, Lusaka, Zambia' },
];

const PAY_METHODS = ['M-Pesa', 'Card (Mastercard ending 4821)', 'Card (Visa ending 7390)', 'MTN Mobile Money', 'Airtel Money', 'Bank transfer', 'Orange Money'];

// ─── Build ────────────────────────────────────────────────────────────────────

async function seed() {
  console.log('\n🌱  Seeding demo world...\n');
  await sequelize.sync({ force: true });

  const uid = {};
  DOCTORS.forEach((d) => { uid[d.key] = id(); });
  PATIENTS.forEach((p) => { uid[p.key] = id(); });
  const adminId = id();

  // ── Users ───────────────────────────────────────────────────────────────
  await User.bulkCreate([
    ...DOCTORS.map((d) => ({
      id: uid[d.key], phone: d.phone, email: d.email, name: d.name, role: d.role,
      language: d.language, credentialStatus: d.credentialStatus || 'approved',
      credentialUrl: '/uploads/credential-sample.pdf',
      consentGiven: true, consentDate: daysAgo(between(30, 120)),
      isOnline: ['amina', 'kwame'].includes(d.key),
      otp: '123456', otpExpiry: daysAhead(365),
    })),
    ...PATIENTS.map((p) => ({
      id: uid[p.key], phone: p.phone, email: p.email, name: p.name, role: 'patient',
      language: p.language, credentialStatus: 'approved',
      consentGiven: true, consentDate: daysAgo(between(5, 90)),
      otp: '123456', otpExpiry: daysAhead(365),
    })),
    {
      id: adminId, phone: '+254700000099', email: 'admin@telemedicine.demo',
      name: 'Platform Admin', role: 'admin', language: 'en',
      credentialStatus: 'approved', consentGiven: true, consentDate: daysAgo(150),
      otp: '123456', otpExpiry: daysAhead(365),
    },
  ]);
  console.log(`✅  ${DOCTORS.length + PATIENTS.length + 1} users`);

  // ── Profiles ────────────────────────────────────────────────────────────
  await DoctorProfile.bulkCreate(DOCTORS.map((d) => ({
    userId: uid[d.key], specialization: d.specialization, qualifications: d.qualifications,
    registrationNo: d.registrationNo, experience: d.experience, bio: d.bio,
    consultationFee: d.fee, currency: 'USD', languages: d.languages,
    rating: d.rating, totalConsults: d.totalConsults,
  })));

  await PatientProfile.bulkCreate(PATIENTS.map((p) => ({
    userId: uid[p.key], dateOfBirth: p.dob, gender: p.gender, address: p.address,
    emergencyContact: p.emergencyContact, emergencyPhone: p.emergencyPhone,
    bloodType: p.bloodType, allergies: p.allergies,
    existingConditions: p.existingConditions, currentMedications: p.currentMedications,
    previousOperations: p.previousOperations, relevantHistory: p.relevantHistory,
    insuranceProvider: p.insuranceProvider || null, insuranceNumber: p.insuranceNumber || null,
    nearestHospital: p.nearestHospital, latitude: p.lat, longitude: p.lng,
  })));
  console.log(`✅  ${DOCTORS.length} doctor profiles, ${PATIENTS.length} patient profiles`);

  // ── Availability ────────────────────────────────────────────────────────
  const avail = [];
  DOCTORS.forEach((d) => {
    for (let day = 1; day <= 5; day++) {
      avail.push({ doctorId: uid[d.key], dayOfWeek: day, startTime: d.hours.start, endTime: d.hours.end, slotMinutes: d.hours.slot, isOff: false });
    }
    avail.push({ doctorId: uid[d.key], dayOfWeek: 6, startTime: '09:00', endTime: '13:00', slotMinutes: d.hours.slot, isOff: !d.hours.saturday });
    avail.push({ doctorId: uid[d.key], dayOfWeek: 0, startTime: '00:00', endTime: '00:00', slotMinutes: d.hours.slot, isOff: true });
  });
  await Availability.bulkCreate(avail);
  console.log(`✅  ${avail.length} availability rows`);

  // ── Appointments, consultations, prescriptions, payments, results ───────
  const appointments = [];
  const consultations = [];
  const prescriptions = [];
  const payments = [];
  const results = [];
  const messages = [];
  const referrals = [];

  /** One finished episode of care, with everything that falls out of it. */
  function completedEpisode(patient, doctorKey, dayOffset, variant) {
    const th = THEMES[patient.theme];
    const v = variant % th.reasons.length;
    const doc = DOCTORS.find((d) => d.key === doctorKey);
    const when = at(-dayOffset, between(8, 16), pick([0, 15, 30, 45]));
    const apptId = id();
    const consId = id();
    const mode = pick(['video', 'video', 'video', 'voice', 'text']);

    appointments.push({
      id: apptId, patientId: uid[patient.key], doctorId: uid[doctorKey],
      scheduledAt: when, durationMinutes: doc.hours.slot,
      consultationType: mode, status: 'completed',
      reason: th.reasons[v],
      symptoms: th.symptoms[v % th.symptoms.length],
      triageLevel: pick(['routine', 'routine', 'urgent']),
      roomId: id(),
    });

    const duration = between(18, 42);
    consultations.push({
      id: consId, appointmentId: apptId,
      patientId: uid[patient.key], doctorId: uid[doctorKey],
      mode, status: 'completed',
      symptoms: th.symptoms[v % th.symptoms.length],
      examinationFindings: th.findings[v % th.findings.length],
      diagnosis: th.diagnosis[v % th.diagnosis.length],
      treatmentPlan: th.plan[v % th.plan.length],
      clinicalNotes: th.notes[v % th.notes.length],
      followUpDate: dateStr(daysAhead(between(14, 60))),
      followUpNotes: 'Review progress and any new results at the next appointment.',
      outcome: pick([
        'Stable. Treatment continued. Advice given.',
        'Treatment adjusted. Follow-up arranged.',
        'Improving. Current plan continued.',
        'Investigations requested. Review once results are back.',
      ]),
      startTime: when,
      endTime: new Date(when.getTime() + duration * 60000),
      roomId: id(),
    });

    // Most finished consultations end in a prescription
    if (rnd() < 0.75) {
      const meds = th.meds[variant % th.meds.length];
      const ph = pick(PHARMACIES);
      prescriptions.push({
        id: id(), consultationId: consId,
        patientId: uid[patient.key], doctorId: uid[doctorKey],
        medications: JSON.stringify(meds),
        instructions: th.instructions,
        validUntil: dateStr(daysAhead(between(20, 90))),
        ...ph,
        dispensed: dayOffset > 20,
      });
    }

    payments.push({
      id: id(), appointmentId: apptId,
      patientId: uid[patient.key], doctorId: uid[doctorKey],
      amount: doc.fee, currency: 'USD', status: 'paid',
      method: pick(PAY_METHODS), receiptUrl: `/receipts/${apptId.slice(0, 8)}`,
      insuranceClaimed: !!patient.insuranceProvider && rnd() < 0.6,
    });

    return consId;
  }

  // Each patient gets a history with their own doctor, plus the odd second opinion
  PATIENTS.forEach((p) => {
    const episodes = between(3, 6);
    let offset = between(4, 12);
    for (let i = 0; i < episodes; i++) {
      const docKey = i === 1 && rnd() < 0.35
        ? pick(DOCTORS.filter((d) => !d.credentialStatus && d.key !== p.doctor)).key
        : p.doctor;
      completedEpisode(p, docKey, offset, i);
      offset += between(14, 45);
    }

    // Test results from their own theme
    const th = THEMES[p.theme];
    th.tests.forEach((t, i) => {
      results.push({
        id: id(), patientId: uid[p.key],
        testName: t.testName, result: t.result,
        date: dateStr(daysAgo(between(5, 70))),
        uploadedBy: uid[p.doctor],
      });
      void i;
    });
  });

  // ── Today's clinic, the list a doctor actually logs in to see ──────────
  const todayPlan = [
    // One call already running, so "waiting" is never zero on the demo
    { patient: 'ngozi', doctor: 'kwame', hour: 9,  minute: 30, status: 'active',    type: 'video', triage: 'urgent' },
    { patient: 'james', doctor: 'amina', hour: 10, minute: 0,  status: 'confirmed', type: 'video', triage: 'routine' },
    { patient: 'chipo', doctor: 'amina', hour: 11, minute: 30, status: 'confirmed', type: 'voice', triage: 'routine' },
    { patient: 'amara', doctor: 'amina', hour: 14, minute: 0,  status: 'confirmed', type: 'video', triage: 'urgent' },
    { patient: 'grace', doctor: 'thandiwe', hour: 12, minute: 0, status: 'confirmed', type: 'video', triage: 'routine' },
    { patient: 'hawa',  doctor: 'fatima', hour: 8,  minute: 20, status: 'completed', type: 'video', triage: 'routine' },
    { patient: 'kebede',doctor: 'fatima', hour: 15, minute: 0,  status: 'confirmed', type: 'text',  triage: 'routine' },
    { patient: 'moussa',doctor: 'kwame', hour: 16, minute: 30, status: 'confirmed', type: 'voice', triage: 'routine' },
    { patient: 'sibongile', doctor: 'yonas', hour: 13, minute: 0, status: 'confirmed', type: 'video', triage: 'routine' },
    { patient: 'tunde', doctor: 'samuel', hour: 17, minute: 0,  status: 'confirmed', type: 'video', triage: 'routine' },
  ];

  const liveConsultIds = {};

  todayPlan.forEach((t) => {
    const p = PATIENTS.find((x) => x.key === t.patient);
    const doc = DOCTORS.find((d) => d.key === t.doctor);
    const th = THEMES[p.theme];
    const apptId = id();
    const roomId = id();

    appointments.push({
      id: apptId, patientId: uid[t.patient], doctorId: uid[t.doctor],
      scheduledAt: at(0, t.hour, t.minute), durationMinutes: doc.hours.slot,
      consultationType: t.type, status: t.status,
      reason: th.reasons[0], symptoms: th.symptoms[0],
      triageLevel: t.triage, roomId,
    });

    const consId = id();
    liveConsultIds[t.patient] = consId;
    consultations.push({
      id: consId, appointmentId: apptId,
      patientId: uid[t.patient], doctorId: uid[t.doctor],
      mode: t.type,
      status: t.status === 'active' ? 'active' : t.status === 'completed' ? 'completed' : 'waiting',
      symptoms: th.symptoms[0],
      ...(t.status === 'completed' ? {
        examinationFindings: th.findings[0],
        diagnosis: th.diagnosis[0],
        treatmentPlan: th.plan[0],
        clinicalNotes: th.notes[0],
        outcome: 'Improving. Current plan continued.',
        startTime: at(0, t.hour, t.minute),
        endTime: at(0, t.hour, t.minute + 24),
        followUpDate: dateStr(daysAhead(30)),
      } : {}),
      roomId,
    });

    payments.push({
      id: id(), appointmentId: apptId,
      patientId: uid[t.patient], doctorId: uid[t.doctor],
      amount: doc.fee, currency: 'USD',
      status: t.status === 'completed' ? 'paid' : 'pending',
      method: t.status === 'completed' ? pick(PAY_METHODS) : null,
      insuranceClaimed: false,
    });
  });

  // ── The weeks ahead ─────────────────────────────────────────────────────
  const upcoming = [
    { patient: 'james', doctor: 'kwame',    day: 2,  hour: 11, type: 'video', triage: 'routine' },
    { patient: 'grace', doctor: 'thandiwe', day: 4,  hour: 9,  type: 'video', triage: 'routine' },
    { patient: 'ngozi', doctor: 'kwame',    day: 5,  hour: 15, type: 'video', triage: 'urgent' },
    { patient: 'tunde', doctor: 'samuel',   day: 6,  hour: 10, type: 'video', triage: 'routine' },
    { patient: 'sibongile', doctor: 'yonas',day: 7,  hour: 14, type: 'video', triage: 'routine' },
    { patient: 'moussa',doctor: 'kwame',    day: 9,  hour: 16, type: 'voice', triage: 'routine' },
    { patient: 'hawa',  doctor: 'fatima',   day: 11, hour: 8,  type: 'video', triage: 'routine' },
    { patient: 'chipo', doctor: 'amina',    day: 13, hour: 12, type: 'voice', triage: 'routine' },
    { patient: 'amara', doctor: 'amina',    day: 15, hour: 13, type: 'video', triage: 'routine' },
    { patient: 'kebede',doctor: 'fatima',   day: 18, hour: 15, type: 'text',  triage: 'routine' },
  ];

  upcoming.forEach((u, i) => {
    const p = PATIENTS.find((x) => x.key === u.patient);
    const doc = DOCTORS.find((d) => d.key === u.doctor);
    const th = THEMES[p.theme];
    const apptId = id();
    appointments.push({
      id: apptId, patientId: uid[u.patient], doctorId: uid[u.doctor],
      scheduledAt: at(u.day, u.hour, pick([0, 30])), durationMinutes: doc.hours.slot,
      consultationType: u.type, status: i % 5 === 4 ? 'pending' : 'confirmed',
      reason: th.reasons[1 % th.reasons.length],
      symptoms: th.symptoms[1 % th.symptoms.length],
      triageLevel: u.triage, roomId: id(),
    });
    payments.push({
      id: id(), appointmentId: apptId,
      patientId: uid[u.patient], doctorId: uid[u.doctor],
      amount: doc.fee, currency: 'USD', status: 'pending', method: null,
      insuranceClaimed: false,
    });
  });

  // ── A couple of cancellations and a no-show, so filters have something ──
  [
    { patient: 'james', doctor: 'kwame', day: -6, status: 'cancelled', note: 'Patient cancelled, travelling for work.' },
    { patient: 'tunde', doctor: 'samuel', day: -9, status: 'cancelled', note: 'Doctor unavailable, rebooked for the following week.' },
    { patient: 'kebede', doctor: 'fatima', day: -14, status: 'no_show', note: 'Patient did not join the call. Followed up by SMS.' },
  ].forEach((x) => {
    const p = PATIENTS.find((y) => y.key === x.patient);
    const doc = DOCTORS.find((d) => d.key === x.doctor);
    const apptId = id();
    appointments.push({
      id: apptId, patientId: uid[x.patient], doctorId: uid[x.doctor],
      scheduledAt: at(x.day, between(9, 16), 0), durationMinutes: doc.hours.slot,
      consultationType: 'video', status: x.status,
      reason: THEMES[p.theme].reasons[0],
      cancellationNote: x.note, triageLevel: 'routine', roomId: id(),
    });
    if (x.status === 'cancelled') {
      payments.push({
        id: id(), appointmentId: apptId,
        patientId: uid[x.patient], doctorId: uid[x.doctor],
        amount: doc.fee, currency: 'USD', status: 'refunded',
        method: pick(PAY_METHODS), receiptUrl: `/receipts/${apptId.slice(0, 8)}`,
        insuranceClaimed: false,
      });
    }
  });

  // One failed payment, because real ledgers have them
  const failedAppt = appointments.find((a) => a.status === 'completed');
  payments.push({
    id: id(), appointmentId: failedAppt.id,
    patientId: failedAppt.patientId, doctorId: failedAppt.doctorId,
    amount: 15, currency: 'USD', status: 'failed',
    method: 'Card (Visa ending 7390)', insuranceClaimed: false,
  });

  await Appointment.bulkCreate(appointments);
  console.log(`✅  ${appointments.length} appointments`);
  await Consultation.bulkCreate(consultations);
  console.log(`✅  ${consultations.length} consultations`);
  await Prescription.bulkCreate(prescriptions);
  console.log(`✅  ${prescriptions.length} prescriptions`);
  await TestResult.bulkCreate(results);
  console.log(`✅  ${results.length} test results`);

  // ── Conversations ───────────────────────────────────────────────────────
  const CHATS = [
    { cons: liveConsultIds.ngozi, doctor: 'kwame', patient: 'ngozi', lines: [
      ['d', 'Good morning Ngozi. I can see you. How is your breathing right now?'],
      ['p', 'Not good doctor. I used the blue inhaler twice this morning and it did not help much.'],
      ['d', 'Thank you. Is the tightness in the middle of your chest, or more to one side?'],
      ['p', 'In the middle. And it is worse when I lie down at night.'],
      ['d', 'That is useful. Do you have your preventer inhaler with you, the brown one?'],
      ['p', 'Yes, here it is. I use it when I remember.'],
      ['d', 'That is the key thing we need to change. It has to be every morning and every night, even on good days.'],
    ]},
    { cons: liveConsultIds.hawa, doctor: 'fatima', patient: 'hawa', lines: [
      ['d', 'Good morning Isatu. How has Hawa been sleeping this week?'],
      ['p', 'Much better nurse. She only coughed one night since we started using the spacer properly.'],
      ['d', 'That is excellent news. Can you show me how you are using it, so I can check?'],
      ['p', 'Yes, one puff, then I count five breaths, then the second puff.'],
      ['d', 'Perfect. That is exactly right. Keep doing it that way.'],
    ]},
  ];

  CHATS.forEach((chat) => {
    if (!chat.cons) return;
    chat.lines.forEach(([who, content], i) => {
      messages.push({
        id: id(), consultationId: chat.cons,
        senderId: who === 'd' ? uid[chat.doctor] : uid[chat.patient],
        content, type: 'text',
        read: i < chat.lines.length - 2,
      });
    });
  });

  // A short exchange on a handful of finished consultations too
  consultations.filter((x) => x.status === 'completed').slice(0, 8).forEach((cons) => {
    const p = PATIENTS.find((x) => uid[x.key] === cons.patientId);
    messages.push(
      { id: id(), consultationId: cons.id, senderId: cons.patientId, content: 'Good morning doctor, I am ready for the appointment.', type: 'text', read: true },
      { id: id(), consultationId: cons.id, senderId: cons.doctorId, content: `Good morning ${p?.name?.split(' ')[0] || ''}. Thank you for joining. Let us start with how you have been since last time.`, type: 'text', read: true },
      { id: id(), consultationId: cons.id, senderId: cons.doctorId, content: 'I have sent your prescription, you will find it under My medicines.', type: 'text', read: true },
      { id: id(), consultationId: cons.id, senderId: cons.patientId, content: 'Thank you doctor, I can see it.', type: 'text', read: true });
  });

  await Message.bulkCreate(messages);
  console.log(`✅  ${messages.length} messages`);

  // ── Referrals ───────────────────────────────────────────────────────────
  const ngoziCons = consultations.find((x) => x.patientId === uid.ngozi && x.status === 'completed');
  const moussaCons = consultations.find((x) => x.patientId === uid.moussa && x.status === 'completed');
  const graceCons = consultations.find((x) => x.patientId === uid.grace && x.status === 'completed');
  const amaraCons = consultations.find((x) => x.patientId === uid.amara && x.status === 'completed');
  const tundeCons = consultations.find((x) => x.patientId === uid.tunde && x.status === 'completed');

  referrals.push(
    {
      id: id(), consultationId: ngoziCons?.id,
      patientId: uid.ngozi, referringDoctorId: uid.kwame,
      referralType: 'specialist', specialistType: 'Cardiologist', urgency: 'urgent',
      reason: 'Suspected paroxysmal atrial fibrillation. Needs ECG, echocardiogram and 24-hour monitoring for confirmation and risk assessment.',
      recommendedTests: 'ECG, Echocardiogram, 24-hour Holter monitor, Thyroid function tests, Full blood count',
      letterContent: `Dear Cardiology Colleague,\n\nI am referring Ms. Ngozi Obi, a 33-year-old woman, for urgent assessment of suspected paroxysmal atrial fibrillation.\n\nShe describes a two-week history of episodic palpitations, three to four times daily, each lasting ten to fifteen minutes, with mild associated breathlessness. There is no chest pain and no syncope. Background of mild persistent asthma, controlled on inhaled therapy.\n\nOn examination her heart rate was 88 and irregular, blood pressure 118/76, chest clear, no peripheral oedema.\n\nI would be grateful for a 12-lead ECG, echocardiogram, 24-hour Holter monitor and thyroid function tests.\n\nKind regards,\nDr. Kwame Mensah MRCP`,
    },
    {
      id: id(), consultationId: moussaCons?.id,
      patientId: uid.moussa, referringDoctorId: uid.kwame,
      referralType: 'specialist', specialistType: 'Pulmonary Rehabilitation Service', urgency: 'routine',
      reason: 'Moderate COPD (FEV1 54% predicted) with exercise limitation at 100 metres and two exacerbations in the past year. Would benefit from a structured rehabilitation programme.',
      recommendedTests: 'Baseline six-minute walk test, repeat spirometry on completion',
      letterContent: `Dear Colleague,\n\nPlease accept Mr. Moussa Traoré, aged 62, for pulmonary rehabilitation.\n\nHe has moderate COPD, GOLD stage 2, with an FEV1 of 1.52 L (54% predicted). He is an ex-smoker of 30 pack-years who stopped in 2019. He is breathless after approximately 100 metres and had two infective exacerbations in the last twelve months.\n\nHe is motivated, lives with his daughter who supports his care, and attends appointments reliably by video.\n\nKind regards,\nDr. Kwame Mensah MRCP`,
    },
    {
      id: id(), consultationId: graceCons?.id,
      patientId: uid.grace, referringDoctorId: uid.thandiwe,
      referralType: 'test', specialistType: 'Obstetric Ultrasound', urgency: 'routine',
      reason: 'Routine growth scan at 28 to 30 weeks. Patient lives 40km from the nearest maternity unit, so the scan has been arranged to coincide with her glucose tolerance test to save a second journey.',
      recommendedTests: 'Obstetric ultrasound, growth and presentation, Glucose tolerance test',
      letterContent: `Dear Sonographer,\n\nPlease arrange a growth scan for Mrs. Grace Achieng, currently 26 weeks into her first pregnancy.\n\nThe pregnancy has been uncomplicated. There is mild iron deficiency anaemia, treated. Blood pressure has been normal throughout and there is no proteinuria.\n\nShe travels 40km to attend, so I would be grateful if the scan could be booked on the same day as her glucose tolerance test.\n\nKind regards,\nDr. Thandiwe Nkosi FCOG(SA)`,
    },
    {
      id: id(), consultationId: amaraCons?.id,
      patientId: uid.amara, referringDoctorId: uid.amina,
      referralType: 'specialist', specialistType: 'Physiotherapy', urgency: 'routine',
      reason: 'L4/L5 disc herniation with left sciatica, managed conservatively. Needs a graded exercise programme and advice on lifting, as he is a manual labourer.',
      recommendedTests: 'None',
      letterContent: `Dear Physiotherapy Colleague,\n\nPlease see Mr. Amara Diallo, 48, with an L4/L5 disc herniation confirmed on MRI in 2022, currently with left-sided sciatica.\n\nHe is improving with conservative management. Straight leg raise has gone from 40° to 70° on the left. There are no red flags and no neurological deficit.\n\nHe works as a manual labourer, so advice on lifting technique and a graded return to work would be particularly valuable.\n\nKind regards,\nDr. Amina Hassan`,
    },
    {
      id: id(), consultationId: tundeCons?.id,
      patientId: uid.tunde, referringDoctorId: uid.samuel,
      referralType: 'hospital', hospitalName: 'Lagos State University Teaching Hospital (LASUTH), Dermatology',
      specialistType: 'Dermatology Day Unit', urgency: 'routine',
      reason: 'Chronic plaque psoriasis covering approximately 6% of body surface, partially responsive to topical treatment. For consideration of phototherapy if the current course does not achieve control.',
      recommendedTests: 'Baseline liver function and full blood count if systemic therapy is considered',
      letterContent: `Dear Colleague,\n\nMr. Tunde Bakare, 54, has chronic plaque psoriasis affecting his elbows, knees and scalp, approximately 6% body surface area, with nail pitting. There are no joint symptoms.\n\nHe has responded partially to betamethasone with calcipotriol and regular emollients. If control is not achieved on the current course, he may be a candidate for phototherapy.\n\nI have been reviewing him by photograph, which spares him a 90-minute journey each visit.\n\nKind regards,\nDr. Samuel Okeke FMCP`,
    });

  await Referral.bulkCreate(referrals.filter((r) => r.consultationId));
  console.log(`✅  ${referrals.length} referrals`);

  await Payment.bulkCreate(payments);
  console.log(`✅  ${payments.length} payments`);

  // ── Vitals, a readable trend, not a single number ──────────────────────
  const vitals = [];
  PATIENTS.forEach((pt) => {
    const base = VITAL_PROFILES[pt.theme] || VITAL_PROFILES.musculoskeletal;
    // Twelve readings over the last ~12 weeks, drifting slightly better,
    // so the charts show treatment doing something.
    for (let i = 11; i >= 0; i--) {
      const when = daysAgo(i * 7 + between(0, 2));
      const improve = (11 - i) / 11;          // 0 at the oldest, 1 at the newest
      const jitter = () => (rnd() - 0.5) * 2;

      const sys = Math.round(base.bp[0] - improve * 8 + jitter() * 5);
      const dia = Math.round(base.bp[1] - improve * 4 + jitter() * 3);
      vitals.push({
        id: id(), patientId: uid[pt.key], kind: 'blood_pressure',
        value: sys, secondary: dia, display: `${sys}/${dia}`, unit: 'mmHg',
        status: bpStatus(sys), recordedAt: when, recordedBy: 'patient',
      });

      const sugar = Number((base.sugar - improve * 0.7 + jitter() * 0.4).toFixed(1));
      vitals.push({
        id: id(), patientId: uid[pt.key], kind: 'blood_sugar',
        value: sugar, display: `${sugar}`, unit: 'mmol/L',
        status: sugarStatus(sugar), recordedAt: when, recordedBy: 'patient',
      });

      const weight = Number((base.weight - improve * 2 + jitter()).toFixed(1));
      vitals.push({
        id: id(), patientId: uid[pt.key], kind: 'weight',
        value: weight, display: `${weight}`, unit: 'kg',
        status: 'normal', recordedAt: when, recordedBy: 'patient',
      });

      const hr = Math.round(base.hr + jitter() * 4);
      vitals.push({
        id: id(), patientId: uid[pt.key], kind: 'heart_rate',
        value: hr, display: `${hr}`, unit: 'bpm',
        status: hr > 100 ? 'watch' : 'normal', recordedAt: when, recordedBy: 'patient',
      });

      const spo2 = Math.round(base.spo2 + improve * 1 + jitter());
      vitals.push({
        id: id(), patientId: uid[pt.key], kind: 'oxygen',
        value: spo2, display: `${spo2}`, unit: '%',
        status: spo2Status(spo2), recordedAt: when, recordedBy: 'clinician',
      });
    }
  });
  await Vital.bulkCreate(vitals);
  console.log(`✅  ${vitals.length} vital readings`);


  // ── Care requests ───────────────────────────────────────────────────────
  // The front door. Most of these were closed by the agent without a doctor,
  // which is the number the platform is actually judged on; the rest are the
  // escalations sitting in the clinical queue, waiting to be ranked.
  const CARE_SEED = [
    {
      patient: 'james', daysAgo: 0.1, status: 'awaiting_doctor', triage: 'urgent',
      complaint: "My blood pressure readings have been up all week, around 150 over 95 every morning, and since yesterday I have had a headache that will not shift and my vision goes blurry when I stand up quickly. I am taking the amlodipine every day as I should.",
      chief: 'Uncontrolled hypertension with headache and visual disturbance',
      advice: 'Advised to continue amlodipine, recheck BP seated after five minutes rest, reduce added salt, and not to drive while vision is affected.',
      summary: "47-year-old man, known hypertension and type 2 diabetes on amlodipine 5mg, metformin and aspirin. Home readings around 150/95 for seven days. New persistent headache and postural visual blurring for 24 hours. No chest pain, no focal weakness, no speech disturbance. Agent escalated: symptomatic hypertension with visual change needs same-day medical review and probable dose adjustment, outside what advice alone can safely cover.",
      escalation: 'Symptomatic uncontrolled hypertension with visual disturbance, needs prescription review and same-day assessment.',
      convo: [
        ['user', "My blood pressure readings have been up all week, around 150 over 95 every morning, and since yesterday I have had a headache that will not shift and my vision goes blurry when I stand up quickly. I am taking the amlodipine every day as I should."],
        ['assistant', "Thank you, that is a clear picture and it is useful that you have the readings. Three things there: the pressure being up for a week, the headache that will not go, and the vision changing when you stand. Has there been any weakness or numbness anywhere, or any trouble with your speech?"],
        ['user', "No, nothing like that. No chest pain either. Just the headache and the eyes."],
        ['assistant', "Good, that is reassuring, and it means this is not an emergency. But a headache that will not shift alongside readings at that level, with your vision changing, is past what I should be advising on alone. Your medication likely needs adjusting and that is a prescription decision.\n\nI am passing this to a doctor now with everything you have told me, so you will not have to explain it again. In the meantime: keep taking the amlodipine, do not drive while your vision is doing that, and if you develop chest pain, any weakness down one side, or trouble speaking, treat that as an emergency.\n\nESCALATE: Symptomatic uncontrolled hypertension with visual disturbance, needs prescription review and same-day assessment."],
      ],
    },
    {
      patient: 'hawa', daysAgo: 0.3, status: 'awaiting_doctor', triage: 'urgent',
      complaint: "My daughter is four. She has had a fever for two days, around 39, and this morning there is a rash on her tummy and her legs. She is drinking a little but she is very sleepy and not playing like she normally does.",
      chief: 'Child aged 4, fever, new rash, reduced activity',
      advice: 'Advised paracetamol by weight, small frequent fluids, glass test on the rash, and not to over-wrap her.',
      summary: "4-year-old girl. Fever to 39C for 48 hours, new truncal and limb rash this morning, reduced activity and increased sleepiness, fluid intake reduced but present. Measles activity is elevated regionally. Agent escalated immediately rather than advising: fever plus new rash plus altered behaviour in a pre-school child is a same-day clinical assessment, not a self-care problem.",
      escalation: 'Child under 5 with fever, new rash and reduced activity, requires same-day clinical assessment.',
      convo: [
        ['user', "My daughter is four. She has had a fever for two days, around 39, and this morning there is a rash on her tummy and her legs. She is drinking a little but she is very sleepy and not playing like she normally does."],
        ['assistant', "Thank you for telling me, and I can hear you are worried, you are right to be. A fever with a new rash in a child of four, when she is also more sleepy than usual, is something a doctor needs to look at today rather than something I should advise you to manage at home.\n\nRight now, while I pass this on: press a clear glass firmly on the rash. If the spots do not fade under the glass, go to an emergency department immediately and do not wait for us. Keep offering small sips often, give paracetamol at the dose for her weight, and do not wrap her up.\n\nESCALATE: Child under 5 with fever, new rash and reduced activity, requires same-day clinical assessment."],
      ],
    },
    {
      patient: 'ngozi', daysAgo: 0.8, status: 'awaiting_doctor', triage: 'urgent',
      complaint: "My asthma has been much worse these past two weeks. I am using the blue inhaler four or five times a day now, which is much more than usual, and I wake up coughing most nights. I am still taking the brown one twice a day.",
      chief: 'Deteriorating asthma control, rising reliever use',
      advice: 'Confirmed inhaler technique, advised spacer use and a peak-flow diary, and to avoid known triggers.',
      summary: "32-year-old woman, mild persistent asthma on beclometasone 200mcg BD. Salbutamol use has risen to 4-5 times daily over two weeks with nocturnal waking. No acute breathlessness at rest. Agent escalated: this is loss of control requiring a step up in preventer therapy, which is a prescribing decision. Seasonal respiratory virus circulation is elevated.",
      escalation: 'Asthma control lost, reliever use and night waking indicate need for a preventer step-up (prescription).',
      convo: [
        ['user', "My asthma has been much worse these past two weeks. I am using the blue inhaler four or five times a day now, which is much more than usual, and I wake up coughing most nights. I am still taking the brown one twice a day."],
        ['assistant', "Thank you, and well done for noticing the pattern rather than just pushing through it. Using the blue inhaler four or five times a day and waking at night both tell us your asthma is not controlled at the moment, even though you are taking the brown one properly. Are you breathless sitting still, or only when you are moving around?"],
        ['user', "Only when I am moving around or going up the stairs. Sitting down I am fine."],
        ['assistant', "That is important, and it means this is not an emergency today. But what you are describing is a loss of control, and the answer is almost certainly a change to your preventer, which is a prescription decision, not something I can advise you into.\n\nI am passing this to a doctor with a full summary. Until then: keep using the brown inhaler every day without missing doses, use a spacer with the blue one if you have one, and if you ever become breathless sitting still or cannot finish a sentence, treat it as an emergency.\n\nESCALATE: Asthma control lost, reliever use and night waking indicate need for a preventer step-up (prescription)."],
      ],
    },
    {
      patient: 'moussa', daysAgo: 1.4, status: 'awaiting_doctor', triage: 'routine',
      complaint: "I have had pain in my lower back for about six weeks now. It started after I was loading sacks at the market. It is not getting better and now it goes down the back of my right leg to below my knee. My foot feels a bit numb sometimes.",
      chief: 'Six weeks of back pain with radiation below the knee and numbness',
      advice: 'Advised to keep moving, heat, regular analgesia, and sleeping position, all already tried without improvement.',
      summary: "Lower back pain six weeks following a lifting injury, now radiating below the right knee with intermittent foot numbness. No bladder or bowel disturbance, no saddle anaesthesia. Agent escalated: duration beyond six weeks with neurological symptoms needs examination rather than more self-care.",
      escalation: 'Back pain beyond six weeks with radiculopathy and numbness, needs examination.',
      convo: [
        ['user', "I have had pain in my lower back for about six weeks now. It started after I was loading sacks at the market. It is not getting better and now it goes down the back of my right leg to below my knee. My foot feels a bit numb sometimes."],
        ['assistant', "Thank you, the detail about it travelling below the knee and the numbness matters a great deal. First, one question I have to ask: have you had any trouble controlling your bladder or bowels, or any numbness between your legs?"],
        ['user', "No, nothing like that at all."],
        ['assistant', "Good, that rules out the one thing that would have made this an emergency. But six weeks is too long, and pain running below the knee with numbness in the foot means a nerve is involved. That needs someone to examine you rather than more advice from me.\n\nESCALATE: Back pain beyond six weeks with radiculopathy and numbness, needs examination."],
      ],
    },
    {
      patient: 'chipo', daysAgo: 2.2, status: 'awaiting_doctor', triage: 'routine',
      complaint: "I keep getting burning when I pass urine and needing to go all the time. This is the fourth time this year. The water and the rest helped before but it keeps coming back.",
      chief: 'Recurrent urinary symptoms, fourth episode this year',
      advice: 'Fluids, bladder habits and analgesia given previously and effective each time, but the pattern is recurring.',
      summary: "Recurrent lower urinary tract symptoms, fourth episode in twelve months, each responding to conservative measures. No fever, no flank pain, no haematuria. Agent escalated: recurrence at this frequency needs investigation rather than a fourth round of the same advice.",
      escalation: 'Fourth UTI in a year, recurrence pattern needs investigation, not repeat self-care.',
      convo: [
        ['user', "I keep getting burning when I pass urine and needing to go all the time. This is the fourth time this year. The water and the rest helped before but it keeps coming back."],
        ['assistant', "Thank you. Any fever, shivering, or pain in your back or sides this time?"],
        ['user', "No fever. Just the burning and going often."],
        ['assistant', "That is reassuring for today. But four times in a year is a pattern, and giving you the same advice a fourth time would not be doing right by you, recurrence at that rate needs looking into properly.\n\nESCALATE: Fourth UTI in a year, recurrence pattern needs investigation, not repeat self-care."],
      ],
    },
    // ── Closed by the agent, no doctor involved ──
    {
      patient: 'grace', daysAgo: 1.1, status: 'resolved_by_agent', triage: 'routine', resolved: true,
      complaint: "I have had a headache for two days, a tight band around my head, and I have been working long shifts and not drinking much water.",
      chief: 'Tension-type headache',
      advice: 'Hydration, rest in a dim room, paracetamol 1g up to four times daily with food, limit to three days, 20-20-20 screen rule. Safety-netted on thunderclap onset, fever, neck stiffness and visual change.',
      summary: 'Two-day bilateral tight-band headache in the context of long shifts and poor fluid intake. No red flags. Self-care advice given and accepted; patient reported improvement.',
      feedback: 'helped',
      convo: [
        ['user', "I have had a headache for two days, a tight band around my head, and I have been working long shifts and not drinking much water."],
        ['assistant', "That sounds unpleasant, and the long shifts and low fluids are almost certainly part of it. Where exactly is the tightness, and has anything like this happened before?"],
        ['user', "Both sides, like a band. It happens when work is busy."],
        ['assistant', "That pattern is a tension headache, and the good news is you should not need a doctor for it.\n\n• Drink a large glass of water now and keep sipping through the day.\n• Sit somewhere quiet and dim for 20-30 minutes if you can.\n• Paracetamol 500mg-1g up to four times a day, at least four hours apart, with food.\n• Do not take painkillers more than three days in a row.\n• Look at something 6 metres away for 20 seconds every 20 minutes on shift.\n\nMost headaches like this settle within 24-48 hours.\n\nCome back to me if the headache becomes the worst you have ever had or comes on suddenly, if you get a fever or stiff neck, if your vision changes, or if it is still there after three days.\n\nRESOLVED: Self-care advice given for tension-type headache. Safety-netting explained."],
      ],
    },
    {
      patient: 'tunde', daysAgo: 3.4, status: 'resolved_by_agent', triage: 'routine', resolved: true,
      complaint: "I twisted my ankle playing football on Saturday. It is swollen and sore but I can still walk on it.",
      chief: 'Ankle sprain',
      advice: 'Relative rest with gentle movement, ice 15 minutes four times daily for two days, ibuprofen 400mg TDS with food, elevation and support, range-of-movement work from day three. Safety-netted on inability to weight-bear, deformity, fever and numbness.',
      summary: 'Inversion ankle injury two days ago, weight-bearing preserved, no deformity. Managed with advice alone.',
      feedback: 'helped',
      convo: [
        ['user', "I twisted my ankle playing football on Saturday. It is swollen and sore but I can still walk on it."],
        ['assistant', "Being able to walk on it is the most useful thing you have told me, it makes a serious injury much less likely. Is there any swelling, redness or warmth, and does the joint look normal in shape?"],
        ['user', "Swollen yes, but it looks normal otherwise. No redness."],
        ['assistant', "Then this is a sprain and you can manage it yourself.\n\n• Rest it from anything that hurts for 48 hours, but keep moving it gently, stiffness slows recovery.\n• Ice wrapped in a cloth, 15 minutes, three or four times a day for two days. Heat after that.\n• Ibuprofen 400mg three times daily with food.\n• Elevate it when sitting and support it with a firm bandage.\n• Start gentle movement exercises on day three.\n\nA simple sprain improves noticeably within a week.\n\nCome back if you cannot put any weight on it, the joint looks out of shape, it becomes hot and you feel feverish, or it is no better in two weeks.\n\nRESOLVED: Self-care advice given for ankle sprain. Safety-netting explained."],
      ],
    },
    {
      patient: 'sibongile', daysAgo: 5.6, status: 'resolved_by_agent', triage: 'routine', resolved: true,
      complaint: "I have had a cough and a blocked nose for three days and I feel hot and tired. No trouble breathing.",
      chief: 'Viral upper respiratory tract infection',
      advice: 'Rest, fluids, honey and lemon, paracetamol up to 4g daily, steam inhalation, stay off work while febrile. Safety-netted on breathlessness, fever beyond five days, haemoptysis and cough beyond three weeks.',
      summary: 'Three-day coryzal illness with low-grade fever, no respiratory compromise. Resolved with advice.',
      feedback: 'helped',
      convo: [
        ['user', "I have had a cough and a blocked nose for three days and I feel hot and tired. No trouble breathing."],
        ['assistant', "Thank you, and the fact that your breathing is fine is the important part. Is the cough dry, or are you bringing anything up?"],
        ['user', "Mostly dry, a bit of clear phlegm in the morning."],
        ['assistant', "That is a straightforward viral infection and it will clear on its own.\n\n• Rest and fluids do most of the work. Warm water with honey and lemon genuinely helps a dry throat.\n• Paracetamol 500mg-1g up to four times daily. No more than 4g in 24 hours.\n• Steam over a bowl of hot water for 10 minutes, twice a day, for the blocked nose.\n• Stay off work while you have a fever and cover your mouth when you cough.\n\nThis usually peaks around day three or four and clears over 7-10 days. The cough can linger up to three weeks and that alone is not a worry.\n\nCome back if you become short of breath at rest, the fever is still there after five days, you cough up blood, or the cough passes three weeks.\n\nRESOLVED: Self-care advice given for viral URTI. Safety-netting explained."],
      ],
    },
    {
      patient: 'kebede', daysAgo: 8.2, status: 'resolved_by_agent', triage: 'routine', resolved: true,
      complaint: "Burning in my upper stomach after eating, especially at night when I lie down. It has been happening for about a week.",
      chief: 'Reflux symptoms',
      advice: 'Smaller meals, no lying down for three hours after eating, raised head of bed, paracetamol rather than NSAIDs. Safety-netted on haematemesis, melaena, weight loss and persistence beyond a week.',
      summary: 'One week of postprandial and nocturnal retrosternal burning, no alarm features. Managed with advice.',
      feedback: 'helped',
      convo: [
        ['user', "Burning in my upper stomach after eating, especially at night when I lie down. It has been happening for about a week."],
        ['assistant', "Thank you. Any blood in your vomit, any black tarry stool, or any weight loss you have not been trying for?"],
        ['user', "No, none of that."],
        ['assistant', "Good, that rules out what I needed to rule out. This is reflux and the changes that fix it are mostly practical.\n\n• Eat smaller meals and do not lie down for three hours after eating.\n• Raise the head of your bed, or put something under the mattress at that end.\n• Paracetamol is the safer painkiller here. Avoid ibuprofen and aspirin while this is going on.\n\nThis should ease within a week of those changes.\n\nCome back if you see blood in your vomit or black tarry stool, you start losing weight without trying, or it is no better after a week.\n\nRESOLVED: Self-care advice given for reflux. Safety-netting explained."],
      ],
    },
    {
      patient: 'amara', daysAgo: 12.0, status: 'resolved_by_agent', triage: 'routine', resolved: true,
      complaint: "An itchy rash on my arms since I changed washing powder. No fever, I feel fine otherwise.",
      chief: 'Contact dermatitis',
      advice: 'Stop the new product, plain water washing, generous emollient twice daily, antihistamine at night, nails short. Safety-netted on non-fading rash, blistering, spreading cellulitis and systemic symptoms.',
      summary: 'Itchy rash on forearms with clear temporal link to a new detergent. No systemic features. Resolved with advice.',
      feedback: 'helped',
      convo: [
        ['user', "An itchy rash on my arms since I changed washing powder. No fever, I feel fine otherwise."],
        ['assistant', "You have already worked out the cause, which makes this straightforward. Is it itchy, painful, or both?"],
        ['user', "Just itchy, quite badly at night."],
        ['assistant', "That is contact irritation, and stopping the cause plus treating the skin will sort it.\n\n• Stop the new washing powder, and rewash what you have already washed in it.\n• Wash with plain water only for a few days.\n• An unperfumed emollient or plain petroleum jelly, generously, twice a day.\n• A cool damp cloth for the itch, and an over-the-counter antihistamine at night so you sleep through it.\n• Keep nails short and try not to scratch.\n\nThis usually fades within a week once the cause is removed.\n\nCome back if the rash does not fade when you press a glass on it, it blisters or weeps, the skin around it becomes hot and spreading, or it is no better in a week.\n\nRESOLVED: Self-care advice given for contact dermatitis. Safety-netting explained."],
      ],
    },
    {
      patient: 'james', daysAgo: 20.0, status: 'resolved_by_agent', triage: 'routine', resolved: true,
      complaint: "I have been feeling a bit dizzy when I stand up quickly over the last few days.",
      chief: 'Postural dizziness',
      advice: 'Two-stage standing, increased fluids, regular meals, review of recent medication changes. Safety-netted on focal neurology, syncope and chest symptoms.',
      summary: 'Short history of postural lightheadedness in a patient on amlodipine. No syncope, no focal signs. Advice given; patient reported resolution.',
      feedback: 'helped',
      convo: [
        ['user', "I have been feeling a bit dizzy when I stand up quickly over the last few days."],
        ['assistant', "Thank you. Does the room spin, or is it more that you feel lightheaded as though you might faint? And have you actually fainted at any point?"],
        ['user', "Lightheaded, not spinning. I have never fainted."],
        ['assistant', "That is a postural drop and it is manageable.\n\n• Get up in two stages, sit on the edge of the bed for a count of ten, then stand.\n• Drink more water through the day and do not skip meals.\n• Sit down the moment it starts, and do not carry anything heavy while standing up.\n\nThis usually settles within a week or two of those changes.\n\nCome back if you faint, if you get any weakness, numbness or slurred speech with it, or if you have chest pain or a racing heart alongside it.\n\nRESOLVED: Self-care advice given for postural dizziness. Safety-netting explained."],
      ],
    },
  ];

  // Record which advice each resolved case was given, and under which
  // playbook. A later visit reads this and avoids repeating any of it, so the
  // demo shows a patient getting something new the second time rather than
  // the same answer back.
  const careRows = CARE_SEED.map((cs) => {
    const agentCategory = detectSymptom(cs.complaint);
    const adviceItems = cs.resolved
      ? evidence.itemsFor(agentCategory, cs.complaint.toLowerCase()).slice(0, 5)
      : [];
    return {
    agentCategory,
    adviceIds: adviceItems.map((i) => i.id),
    adviceEvidence: adviceItems.map((i) => ({
      id: i.id,
      claim: i.claim,
      because: i.because,
      strength: i.strength,
      strengthWord: evidence.strengthWord(i.strength),
      source: i.source,
      caveat: i.caveat || null,
    })),
    id: id(),
    patientId: uid[cs.patient],
    complaint: cs.complaint,
    chiefComplaint: cs.chief,
    conversation: cs.convo.map(([role, content]) => ({ role, content })),
    agentAdvice: cs.advice,
    agentSummary: cs.summary,
    triageLevel: cs.triage,
    status: cs.status,
    resolvedByAgent: !!cs.resolved,
    escalationReason: cs.escalation || null,
    patientFeedback: cs.feedback || null,
    createdAt: new Date(Date.now() - cs.daysAgo * DAY),
    updatedAt: new Date(Date.now() - cs.daysAgo * DAY),
    };
  });
  await CareRequest.bulkCreate(careRows, { silent: true });

  // Score them with the real engine rather than writing numbers by hand, so
  // the demo queue is ranked by the same code the product runs on.
  const toScore = await CareRequest.findAll();
  for (const cr of toScore) await priority.rescore(cr);

  const escalated = careRows.filter((r) => r.status === 'awaiting_doctor').length;
  const closed = careRows.filter((r) => r.resolvedByAgent).length;
  const cited = careRows.reduce((n, r) =>
    n + (r.adviceEvidence || []).filter((e) => e.source && e.source.verified).length, 0);
  console.log(`✅  ${careRows.length} care requests (${closed} closed by the agent, ${escalated} escalated)`);
  console.log(`✅  ${careRows.reduce((n, r) => n + r.adviceIds.length, 0)} advice items recorded, ${cited} with a cited source`);

  // ── Call offers ─────────────────────────────────────────────────────────
  // Offered by clinicians, which is the only direction that exists. One has
  // already been declined twice, so the automatic re-proposal is visible.
  const jamesRequest = careRows.find((r) => r.patientId === uid.james && r.status === 'awaiting_doctor');
  const ngoziRequest = careRows.find((r) => r.patientId === uid.ngozi && r.status === 'awaiting_doctor');
  const hawaRequest  = careRows.find((r) => r.patientId === uid.hawa  && r.status === 'awaiting_doctor');

  const callRows = [
    { // waiting on the patient
      id: id(), careRequestId: jamesRequest?.id, patientId: uid.james, doctorId: uid.amina,
      proposedAt: at(0, 16, 30), mode: 'video', status: 'pending', attempt: 1,
      note: 'To review your blood pressure readings and adjust your medication.',
      roomId: id(), createdAt: daysAgo(0.05), updatedAt: daysAgo(0.05),
    },
    { // declined once already, the system came back with a new time
      id: id(), careRequestId: ngoziRequest?.id, patientId: uid.ngozi, doctorId: uid.kwame,
      proposedAt: at(0, 10, 0), mode: 'video', status: 'declined', attempt: 1,
      declineReason: 'I am at work at that time', respondedAt: daysAgo(0.6),
      note: 'To step up your asthma preventer.',
      roomId: id(), createdAt: daysAgo(0.7), updatedAt: daysAgo(0.6),
    },
    {
      id: id(), careRequestId: ngoziRequest?.id, patientId: uid.ngozi, doctorId: uid.kwame,
      proposedAt: at(1, 18, 0), mode: 'video', status: 'pending', attempt: 2, autoProposed: true,
      note: 'To step up your asthma preventer.',
      roomId: id(), createdAt: daysAgo(0.6), updatedAt: daysAgo(0.6),
    },
    { // accepted, so it became an appointment
      id: id(), careRequestId: hawaRequest?.id, patientId: uid.hawa, doctorId: uid.thandiwe,
      proposedAt: at(0, 14, 0), mode: 'video', status: 'accepted', attempt: 1,
      respondedAt: daysAgo(0.2), note: "To see your daughter's rash today.",
      roomId: id(), createdAt: daysAgo(0.25), updatedAt: daysAgo(0.2),
    },
  ].filter((c) => c.patientId);
  await CallRequest.bulkCreate(callRows, { silent: true });
  console.log(`✅  ${callRows.length} call offers (clinician-initiated only)`);

  // ── What you can log in as ──────────────────────────────────────────────
  const line = '━'.repeat(62);
  console.log(`\n${line}\n`);
  console.log('  DEMO ACCOUNTS, enter the phone number, tap Continue.');
  console.log('  No code needed. Every account has history to look at.\n');

  console.log('  PATIENTS');
  console.log('  ' + '─'.repeat(58));
  PATIENTS.forEach((p) => {
    const appts = appointments.filter((a) => a.patientId === uid[p.key]).length;
    const rx = prescriptions.filter((r) => r.patientId === uid[p.key]).length;
    console.log(`  ${p.name.padEnd(18)} ${p.phone.padEnd(16)} ${String(appts).padStart(2)} appts · ${rx} scripts`);
    console.log(`  ${''.padEnd(18)} ${(p.existingConditions || '').split(',')[0].slice(0, 54)}`);
  });

  console.log('\n  DOCTORS & STAFF');
  console.log('  ' + '─'.repeat(58));
  DOCTORS.forEach((d) => {
    const mine = appointments.filter((a) => a.doctorId === uid[d.key]);
    const today = mine.filter((a) => new Date(a.scheduledAt).toDateString() === new Date().toDateString()).length;
    const tag = d.credentialStatus === 'pending' ? '  ← awaiting approval' : '';
    console.log(`  ${d.name.padEnd(20)} ${d.phone.padEnd(16)} ${String(today)} today · ${mine.length} total${tag}`);
  });

  console.log('\n  ADMIN');
  console.log('  ' + '─'.repeat(58));
  const pendingCount = DOCTORS.filter((d) => d.credentialStatus === 'pending').length;
  console.log(`  Platform Admin       +254700000099     ${pendingCount} approvals waiting`);

  console.log(`\n${line}`);
  console.log('\n  Tip: Dr. Amina Hassan and Dr. Kwame Mensah have the fullest');
  console.log('       clinic lists. James Mwangi has the deepest patient history.');
  console.log('       Ngozi Obi has a call already in progress.\n');
  console.log('🌱  Seed complete.\n');

  await sequelize.close();
}

seed().catch((err) => {
  console.error('\n❌  Seed failed:', err.message);
  console.error(err);
  process.exit(1);
});
