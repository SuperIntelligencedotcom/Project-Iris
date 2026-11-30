const { Sequelize, DataTypes } = require('sequelize');
require('dotenv').config();

// Some hosted Postgres providers require TLS. Railway's private database URL
// does not, while public URLs from providers such as Supabase usually do.
const postgresOptions = { dialect: 'postgres', logging: false };
if (String(process.env.DB_SSL || '').toLowerCase() === 'true') {
  postgresOptions.dialectOptions = { ssl: { require: true, rejectUnauthorized: false } };
}

const sequelize = process.env.DATABASE_URL
  ? new Sequelize(process.env.DATABASE_URL, postgresOptions)
  // SQLITE_PATH lets a test run point at a throwaway file instead of the
  // development database.
  : new Sequelize({ dialect: 'sqlite', storage: process.env.SQLITE_PATH || './telemedicine.db', logging: false });

// ─── User ─────────────────────────────────────────────────────────────────────
const User = sequelize.define('User', {
  id:               { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  phone:            { type: DataTypes.STRING, unique: true, allowNull: false },
  email:            { type: DataTypes.STRING },
  name:             { type: DataTypes.STRING, allowNull: false },
  role:             { type: DataTypes.ENUM('patient','doctor','nurse','health_worker','admin'), defaultValue: 'patient' },
  language:         { type: DataTypes.STRING, defaultValue: 'en' },
  profilePhoto:     { type: DataTypes.STRING },
  credentialUrl:    { type: DataTypes.STRING },
  credentialStatus: { type: DataTypes.ENUM('pending','approved','rejected'), defaultValue: 'pending' },
  otp:              { type: DataTypes.STRING },
  otpExpiry:        { type: DataTypes.DATE },
  isOnline:         { type: DataTypes.BOOLEAN, defaultValue: false },
  consentGiven:     { type: DataTypes.BOOLEAN, defaultValue: false },
  consentDate:      { type: DataTypes.DATE },
  // A shared-device account (a mother managing a child, a community health
  // worker visiting a household) may act for another patient only when that
  // patient has explicitly linked them. Never inferred from a demo phone.
  proxyConsent:     { type: DataTypes.BOOLEAN, defaultValue: false },
  proxyFor:         { type: DataTypes.JSON, defaultValue: [] },
});

// ─── PatientProfile ───────────────────────────────────────────────────────────
const PatientProfile = sequelize.define('PatientProfile', {
  id:                 { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId:             { type: DataTypes.UUID, allowNull: false },
  dateOfBirth:        { type: DataTypes.DATEONLY },
  gender:             { type: DataTypes.STRING },
  address:            { type: DataTypes.TEXT },
  emergencyContact:   { type: DataTypes.STRING },
  emergencyPhone:     { type: DataTypes.STRING },
  emergencyNumber:    { type: DataTypes.STRING },
  bloodType:          { type: DataTypes.STRING },
  allergies:          { type: DataTypes.TEXT },
  existingConditions: { type: DataTypes.TEXT },
  currentMedications: { type: DataTypes.TEXT },
  previousOperations: { type: DataTypes.TEXT },
  relevantHistory:    { type: DataTypes.TEXT },
  insuranceProvider:  { type: DataTypes.STRING },
  insuranceNumber:    { type: DataTypes.STRING },
  nearestHospital:    { type: DataTypes.STRING },
  latitude:           { type: DataTypes.FLOAT },
  longitude:          { type: DataTypes.FLOAT },
});

// ─── DoctorProfile ────────────────────────────────────────────────────────────
const DoctorProfile = sequelize.define('DoctorProfile', {
  id:               { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId:           { type: DataTypes.UUID, allowNull: false },
  specialization:   { type: DataTypes.STRING },
  qualifications:   { type: DataTypes.TEXT },
  registrationNo:   { type: DataTypes.STRING },
  experience:       { type: DataTypes.INTEGER },
  bio:              { type: DataTypes.TEXT },
  consultationFee:  { type: DataTypes.FLOAT, defaultValue: 0 },
  currency:         { type: DataTypes.STRING, defaultValue: 'USD' },
  languages:        { type: DataTypes.STRING, defaultValue: 'en' },
  rating:           { type: DataTypes.FLOAT, defaultValue: 0 },
  totalConsults:    { type: DataTypes.INTEGER, defaultValue: 0 },
});

// ─── Availability ─────────────────────────────────────────────────────────────
const Availability = sequelize.define('Availability', {
  id:          { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  doctorId:    { type: DataTypes.UUID, allowNull: false },
  dayOfWeek:   { type: DataTypes.INTEGER }, // 0=Sun … 6=Sat
  startTime:   { type: DataTypes.STRING },  // "09:00"
  endTime:     { type: DataTypes.STRING },  // "17:00"
  slotMinutes: { type: DataTypes.INTEGER, defaultValue: 30 },
  isOff:       { type: DataTypes.BOOLEAN, defaultValue: false },
});

// ─── Appointment ──────────────────────────────────────────────────────────────
const Appointment = sequelize.define('Appointment', {
  id:               { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  patientId:        { type: DataTypes.UUID, allowNull: false },
  doctorId:         { type: DataTypes.UUID, allowNull: false },
  scheduledAt:      { type: DataTypes.DATE, allowNull: false },
  durationMinutes:  { type: DataTypes.INTEGER, defaultValue: 30 },
  consultationType: { type: DataTypes.ENUM('video','voice','text'), defaultValue: 'video' },
  status:           { type: DataTypes.ENUM('pending','confirmed','active','completed','cancelled','no_show'), defaultValue: 'pending' },
  reason:           { type: DataTypes.TEXT },
  symptoms:         { type: DataTypes.TEXT },
  triageLevel:      { type: DataTypes.ENUM('routine','urgent','emergency'), defaultValue: 'routine' },
  roomId:           { type: DataTypes.STRING },
  cancellationNote: { type: DataTypes.TEXT },
});

// ─── Consultation ─────────────────────────────────────────────────────────────
const Consultation = sequelize.define('Consultation', {
  id:                { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  appointmentId:     { type: DataTypes.UUID },
  patientId:         { type: DataTypes.UUID, allowNull: false },
  doctorId:          { type: DataTypes.UUID, allowNull: false },
  mode:              { type: DataTypes.ENUM('video','voice','text'), defaultValue: 'video' },
  status:            { type: DataTypes.ENUM('waiting','active','completed','cancelled'), defaultValue: 'waiting' },
  symptoms:          { type: DataTypes.TEXT },
  examinationFindings: { type: DataTypes.TEXT },
  diagnosis:         { type: DataTypes.TEXT },
  treatmentPlan:     { type: DataTypes.TEXT },
  clinicalNotes:     { type: DataTypes.TEXT },
  startTime:         { type: DataTypes.DATE },
  endTime:           { type: DataTypes.DATE },
  roomId:            { type: DataTypes.STRING },
  followUpDate:      { type: DataTypes.DATEONLY },
  followUpNotes:     { type: DataTypes.TEXT },
  outcome:           { type: DataTypes.TEXT },
});

// ─── Message ──────────────────────────────────────────────────────────────────
const Message = sequelize.define('Message', {
  id:               { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  consultationId:   { type: DataTypes.UUID, allowNull: false },
  senderId:         { type: DataTypes.UUID, allowNull: false },
  content:          { type: DataTypes.TEXT, allowNull: false },
  type:             { type: DataTypes.ENUM('text','image','file'), defaultValue: 'text' },
  fileUrl:          { type: DataTypes.STRING },
  fileName:         { type: DataTypes.STRING },
  read:             { type: DataTypes.BOOLEAN, defaultValue: false },
});

// ─── Prescription ─────────────────────────────────────────────────────────────
const Prescription = sequelize.define('Prescription', {
  id:              { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  consultationId:  { type: DataTypes.UUID },
  patientId:       { type: DataTypes.UUID, allowNull: false },
  doctorId:        { type: DataTypes.UUID, allowNull: false },
  medications:     { type: DataTypes.JSON, allowNull: false },
  instructions:    { type: DataTypes.TEXT },
  validUntil:      { type: DataTypes.DATEONLY },
  pharmacyName:    { type: DataTypes.STRING },
  pharmacyAddress: { type: DataTypes.STRING },
  dispensed:       { type: DataTypes.BOOLEAN, defaultValue: false },
});

// ─── Referral ─────────────────────────────────────────────────────────────────
const Referral = sequelize.define('Referral', {
  id:                { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  consultationId:    { type: DataTypes.UUID },
  patientId:         { type: DataTypes.UUID, allowNull: false },
  referringDoctorId: { type: DataTypes.UUID, allowNull: false },
  referralType:      { type: DataTypes.ENUM('specialist','hospital','test'), defaultValue: 'specialist' },
  specialistType:    { type: DataTypes.STRING },
  hospitalName:      { type: DataTypes.STRING },
  reason:            { type: DataTypes.TEXT },
  urgency:           { type: DataTypes.ENUM('routine','urgent','emergency'), defaultValue: 'routine' },
  letterContent:     { type: DataTypes.TEXT },
  recommendedTests:  { type: DataTypes.TEXT },
});

// ─── TestResult ───────────────────────────────────────────────────────────────
const TestResult = sequelize.define('TestResult', {
  id:             { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  patientId:      { type: DataTypes.UUID, allowNull: false },
  consultationId: { type: DataTypes.UUID },
  testName:       { type: DataTypes.STRING },
  result:         { type: DataTypes.TEXT },
  fileUrl:        { type: DataTypes.STRING },
  uploadedBy:     { type: DataTypes.UUID },
  date:           { type: DataTypes.DATEONLY },
});

// ─── Vital ────────────────────────────────────────────────────────────────────
// Readings a patient records at home or a clinician takes during a call.
// Stored one row per reading so the dashboard can show a trend, not just
// the latest number.
const Vital = sequelize.define('Vital', {
  id:            { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  patientId:     { type: DataTypes.UUID, allowNull: false },
  kind:          { type: DataTypes.ENUM('blood_pressure','blood_sugar','weight','heart_rate','oxygen','temperature'), allowNull: false },
  value:         { type: DataTypes.FLOAT },      // the number we chart
  secondary:     { type: DataTypes.FLOAT },      // diastolic, for blood pressure
  display:       { type: DataTypes.STRING },     // "142/88"
  unit:          { type: DataTypes.STRING },
  status:        { type: DataTypes.ENUM('normal','watch','high','low'), defaultValue: 'normal' },
  recordedAt:    { type: DataTypes.DATE, allowNull: false },
  recordedBy:    { type: DataTypes.STRING, defaultValue: 'patient' },
});

// ─── Payment ──────────────────────────────────────────────────────────────────
const Payment = sequelize.define('Payment', {
  id:              { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  appointmentId:   { type: DataTypes.UUID },
  patientId:       { type: DataTypes.UUID, allowNull: false },
  doctorId:        { type: DataTypes.UUID, allowNull: false },
  amount:          { type: DataTypes.FLOAT, allowNull: false },
  currency:        { type: DataTypes.STRING, defaultValue: 'USD' },
  status:          { type: DataTypes.ENUM('pending','paid','refunded','failed'), defaultValue: 'pending' },
  method:          { type: DataTypes.STRING },
  stripeIntentId:  { type: DataTypes.STRING },
  receiptUrl:      { type: DataTypes.STRING },
  insuranceClaimed: { type: DataTypes.BOOLEAN, defaultValue: false },
});


// ─── CareRequest ──────────────────────────────────────────────────────────────
// The entry point for every patient. A patient does not pick a doctor; they
// leave a complaint, and the Iris agent works it. Only when the agent cannot
// close the issue does this become a doctor's problem, which is why
// `status` starts at `agent_active` and not at "booked".
const CareRequest = sequelize.define('CareRequest', {
  id:               { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  patientId:        { type: DataTypes.UUID, allowNull: false },
  complaint:        { type: DataTypes.TEXT, allowNull: false },
  chiefComplaint:   { type: DataTypes.STRING },
  conversation:     { type: DataTypes.JSON, defaultValue: [] },
  agentAdvice:      { type: DataTypes.TEXT },   // what the agent told them to do
  // The ids of the advice items given, from services/evidence.js. Kept so a
  // later visit can exclude them: repeating advice that has already failed is
  // the scripted behaviour this release exists to remove.
  adviceIds:        { type: DataTypes.JSON, defaultValue: [] },
  // The evidence behind that advice, as shown to the patient and to the
  // doctor. Stored rather than regenerated, so the record is what was said.
  adviceEvidence:   { type: DataTypes.JSON, defaultValue: [] },
  // What the agent ruled out, and on what grounds
  rulingOut:        { type: DataTypes.JSON, defaultValue: [] },
  agentCategory:    { type: DataTypes.STRING },
  // The verdict of the independent safety check, and what blocked a
  // resolution. Stored so a clinician can see that something was checked,
  // by what, and what it nearly said to the patient.
  verification:     { type: DataTypes.JSON },
  safetyBlockers:   { type: DataTypes.JSON, defaultValue: [] },
  agentSummary:     { type: DataTypes.TEXT },   // the clinical briefing
  triageLevel:      { type: DataTypes.ENUM('routine','urgent','emergency'), defaultValue: 'routine' },
  status: {
    type: DataTypes.ENUM(
      'agent_active',     // the agent is still working the problem
      'resolved_by_agent',// closed without a doctor, the goal
      'awaiting_doctor',  // escalated, no doctor has picked it up
      'doctor_assigned',  // a doctor owns it
      'closed'),
    defaultValue: 'agent_active',
  },
  resolvedByAgent:  { type: DataTypes.BOOLEAN, defaultValue: false },
  escalationReason: { type: DataTypes.TEXT },
  assignedDoctorId: { type: DataTypes.UUID },
  // Priority, recomputed by services/priority.js, never written by a client
  priorityScore:    { type: DataTypes.FLOAT, defaultValue: 0 },
  priorityBand:     { type: DataTypes.ENUM('critical','high','medium','low'), defaultValue: 'low' },
  priorityReasons:  { type: DataTypes.JSON, defaultValue: [] },
  worldContext:     { type: DataTypes.TEXT },  // what is circulating right now that matters here
  scoredAt:         { type: DataTypes.DATE },
  patientFeedback:  { type: DataTypes.STRING }, // 'helped' | 'did_not_help'
  // Impact instrumentation. Set server-side; a client can never write these.
  firstReplyAt:     { type: DataTypes.DATE },
  outcomeAt:        { type: DataTypes.DATE },
  reopenCount:      { type: DataTypes.INTEGER, defaultValue: 0 },
  // Emergency handover: what the patient was told and who acknowledged it.
  emergencyNumber:  { type: DataTypes.STRING },
  nearestHospital:  { type: DataTypes.STRING },
  emergencyAckAt:   { type: DataTypes.DATE },
  emergencyAckBy:   { type: DataTypes.UUID },
});

// ─── CallRequest ──────────────────────────────────────────────────────────────
// A call is always offered by the clinician, never requested by the patient.
// The patient's only moves are accept and decline; a decline is answered by
// the system with a fresh time rather than by sending them back to a calendar.
const CallRequest = sequelize.define('CallRequest', {
  id:             { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  careRequestId:  { type: DataTypes.UUID },
  patientId:      { type: DataTypes.UUID, allowNull: false },
  doctorId:       { type: DataTypes.UUID, allowNull: false },
  proposedAt:     { type: DataTypes.DATE, allowNull: false },
  durationMinutes:{ type: DataTypes.INTEGER, defaultValue: 30 },
  mode:           { type: DataTypes.ENUM('video','voice','text'), defaultValue: 'video' },
  status:         { type: DataTypes.ENUM('pending','accepted','declined','expired','completed','cancelled'), defaultValue: 'pending' },
  note:           { type: DataTypes.TEXT },
  declineReason:  { type: DataTypes.TEXT },
  // How many times the system has had to propose again after a decline
  attempt:        { type: DataTypes.INTEGER, defaultValue: 1 },
  autoProposed:   { type: DataTypes.BOOLEAN, defaultValue: false },
  supersededById: { type: DataTypes.UUID },
  appointmentId:  { type: DataTypes.UUID },
  roomId:         { type: DataTypes.STRING },
  respondedAt:    { type: DataTypes.DATE },
  // What happens after the fourth decline: a real task, not just a socket ping.
  handoffDueAt:   { type: DataTypes.DATE },
  handoffStatus:  { type: DataTypes.ENUM('none','open','done'), defaultValue: 'none' },
});

// ─── CallbackTask ─────────────────────────────────────────────────────────────
// A clinician-owned promise to call the patient after four declined offers.
const CallbackTask = sequelize.define('CallbackTask', {
  id:            { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  callRequestId: { type: DataTypes.UUID },
  patientId:     { type: DataTypes.UUID, allowNull: false },
  doctorId:      { type: DataTypes.UUID, allowNull: false },
  dueAt:         { type: DataTypes.DATE, allowNull: false },
  status:        { type: DataTypes.ENUM('open','done','cancelled'), defaultValue: 'open' },
  note:          { type: DataTypes.TEXT },
  completedAt:   { type: DataTypes.DATE },
});

// ─── MetricEvent ──────────────────────────────────────────────────────────────
// Anonymous product events used to prove the impact numbers in the submission.
const MetricEvent = sequelize.define('MetricEvent', {
  id:            { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  kind:          { type: DataTypes.STRING, allowNull: false }, // first_reply, outcome, degradation, decline...
  patientId:     { type: DataTypes.UUID },
  careRequestId: { type: DataTypes.UUID },
  language:      { type: DataTypes.STRING },
  data:          { type: DataTypes.JSON, defaultValue: {} },
  at:            { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
});

// ─── AuditLog ─────────────────────────────────────────────────────────────────
// Clinical governance: every decision that changes care is attributable.
const AuditLog = sequelize.define('AuditLog', {
  id:         { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  actorId:    { type: DataTypes.UUID },
  actorRole:  { type: DataTypes.STRING },
  action:     { type: DataTypes.STRING, allowNull: false },
  subjectId:  { type: DataTypes.UUID },
  subjectType:{ type: DataTypes.STRING },
  detail:     { type: DataTypes.JSON, defaultValue: {} },
  at:         { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
});

// ─── CaregiverLink ────────────────────────────────────────────────────────────
// Explicit, revocable proxy access for shared devices and community workers.
const CaregiverLink = sequelize.define('CaregiverLink', {
  id:        { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  patientId: { type: DataTypes.UUID, allowNull: false },
  caregiverId: { type: DataTypes.UUID, allowNull: false },
  status:    { type: DataTypes.ENUM('pending','active','revoked'), defaultValue: 'pending' },
  note:      { type: DataTypes.STRING },
});

// ─── HealthSignal ─────────────────────────────────────────────────────────────
// What is actually happening in the world right now, outbreaks, seasonal
// surges, drug shortages. Refreshed in the background and folded into every
// priority score, so "fever in a dengue surge" outranks "fever" on its own.
const HealthSignal = sequelize.define('HealthSignal', {
  id:         { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  condition:  { type: DataTypes.STRING, allowNull: false },
  region:     { type: DataTypes.STRING, defaultValue: 'global' },
  keywords:   { type: DataTypes.TEXT },     // comma-separated symptom terms to match on
  trend:      { type: DataTypes.ENUM('surging','rising','steady','falling'), defaultValue: 'steady' },
  weight:     { type: DataTypes.FLOAT, defaultValue: 0 },  // 0 to 30 added to a score
  note:       { type: DataTypes.TEXT },
  source:     { type: DataTypes.STRING },
  fetchedAt:  { type: DataTypes.DATE },
});

// ─── Associations ─────────────────────────────────────────────────────────────
User.hasOne(PatientProfile, { foreignKey: 'userId', as: 'patientProfile' });
PatientProfile.belongsTo(User, { foreignKey: 'userId' });

User.hasOne(DoctorProfile, { foreignKey: 'userId', as: 'doctorProfile' });
DoctorProfile.belongsTo(User, { foreignKey: 'userId' });

User.hasMany(Availability, { foreignKey: 'doctorId', as: 'availability' });

Appointment.belongsTo(User, { as: 'patient', foreignKey: 'patientId' });
Appointment.belongsTo(User, { as: 'doctor', foreignKey: 'doctorId' });

Consultation.belongsTo(User, { as: 'patient', foreignKey: 'patientId' });
Consultation.belongsTo(User, { as: 'doctor', foreignKey: 'doctorId' });
Consultation.hasMany(Message, { foreignKey: 'consultationId' });
User.hasMany(Vital, { foreignKey: 'patientId', as: 'vitals' });
Consultation.hasMany(Prescription, { foreignKey: 'consultationId' });
Consultation.hasMany(Referral, { foreignKey: 'consultationId' });

CareRequest.belongsTo(User, { as: 'patient', foreignKey: 'patientId' });
CareRequest.belongsTo(User, { as: 'assignedDoctor', foreignKey: 'assignedDoctorId' });
User.hasMany(CareRequest, { as: 'careRequests', foreignKey: 'patientId' });

CallRequest.belongsTo(User, { as: 'patient', foreignKey: 'patientId' });
CallRequest.belongsTo(User, { as: 'doctor', foreignKey: 'doctorId' });
CallRequest.belongsTo(CareRequest, { as: 'careRequest', foreignKey: 'careRequestId' });
CallRequest.hasMany(CallbackTask, { foreignKey: 'callRequestId', as: 'callbackTasks' });
CallbackTask.belongsTo(CallRequest, { foreignKey: 'callRequestId', as: 'callRequest' });
CallbackTask.belongsTo(User, { as: 'patient', foreignKey: 'patientId' });
CallbackTask.belongsTo(User, { as: 'doctor', foreignKey: 'doctorId' });

CaregiverLink.belongsTo(User, { as: 'patient', foreignKey: 'patientId' });
CaregiverLink.belongsTo(User, { as: 'caregiver', foreignKey: 'caregiverId' });
User.hasMany(CaregiverLink, { as: 'caregiverLinks', foreignKey: 'caregiverId' });

module.exports = {
  sequelize,
  User, PatientProfile, DoctorProfile,
  Availability, Appointment,
  Consultation, Message,
  Prescription, Referral, TestResult, Payment, Vital,
  CareRequest, CallRequest, HealthSignal,
  CallbackTask, MetricEvent, AuditLog, CaregiverLink,
};
