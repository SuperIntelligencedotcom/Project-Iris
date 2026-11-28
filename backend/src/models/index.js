const { Sequelize, DataTypes } = require('sequelize');
require('dotenv').config();

const sequelize = process.env.DATABASE_URL
  ? new Sequelize(process.env.DATABASE_URL, { dialect: 'postgres', logging: false })
  : new Sequelize({ dialect: 'sqlite', storage: './telemedicine.db', logging: false });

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

module.exports = {
  sequelize,
  User, PatientProfile, DoctorProfile,
  Availability, Appointment,
  Consultation, Message,
  Prescription, Referral, TestResult, Payment, Vital,
};
