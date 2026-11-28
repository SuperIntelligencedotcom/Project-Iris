const { Sequelize, DataTypes } = require('sequelize');
require('dotenv').config();

const sequelize = process.env.DATABASE_URL
  ? new Sequelize(process.env.DATABASE_URL, { dialect: 'postgres', logging: false })
  : new Sequelize({ dialect: 'sqlite', storage: './telemedicine.db', logging: false });

// ─── User ────────────────────────────────────────────────────────────────────
const User = sequelize.define('User', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  phone: { type: DataTypes.STRING, unique: true, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  role: { type: DataTypes.ENUM('patient', 'doctor', 'nurse', 'health_worker', 'admin'), defaultValue: 'patient' },
  language: { type: DataTypes.STRING, defaultValue: 'en' },
  verified: { type: DataTypes.BOOLEAN, defaultValue: false },        // credential verified by admin
  credentialUrl: { type: DataTypes.STRING },                         // uploaded credential file path
  credentialStatus: { type: DataTypes.ENUM('pending', 'approved', 'rejected'), defaultValue: 'pending' },
  otp: { type: DataTypes.STRING },
  otpExpiry: { type: DataTypes.DATE },
  profilePhoto: { type: DataTypes.STRING },
  specialization: { type: DataTypes.STRING },                        // for doctors
  licenseNumber: { type: DataTypes.STRING },
  isOnline: { type: DataTypes.BOOLEAN, defaultValue: false },
});

// ─── Patient ─────────────────────────────────────────────────────────────────
const Patient = sequelize.define('Patient', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false },
  dateOfBirth: { type: DataTypes.DATEONLY },
  gender: { type: DataTypes.ENUM('male', 'female', 'other') },
  bloodType: { type: DataTypes.STRING },
  allergies: { type: DataTypes.TEXT },
  chronicConditions: { type: DataTypes.TEXT },
  emergencyContact: { type: DataTypes.STRING },
  location: { type: DataTypes.STRING },
  weight: { type: DataTypes.FLOAT },
  height: { type: DataTypes.FLOAT },
});

// ─── Consultation ─────────────────────────────────────────────────────────────
const Consultation = sequelize.define('Consultation', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  patientId: { type: DataTypes.UUID, allowNull: false },
  doctorId: { type: DataTypes.UUID, allowNull: false },
  status: { type: DataTypes.ENUM('scheduled', 'waiting', 'active', 'completed', 'cancelled'), defaultValue: 'waiting' },
  mode: { type: DataTypes.ENUM('video', 'voice', 'text'), defaultValue: 'video' },
  symptoms: { type: DataTypes.TEXT },
  notes: { type: DataTypes.TEXT },
  diagnosis: { type: DataTypes.TEXT },
  startTime: { type: DataTypes.DATE },
  endTime: { type: DataTypes.DATE },
  roomId: { type: DataTypes.STRING },
});

// ─── Prescription ─────────────────────────────────────────────────────────────
const Prescription = sequelize.define('Prescription', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  consultationId: { type: DataTypes.UUID, allowNull: false },
  patientId: { type: DataTypes.UUID, allowNull: false },
  doctorId: { type: DataTypes.UUID, allowNull: false },
  medications: { type: DataTypes.JSON, allowNull: false },   // [{name, dose, frequency, duration}]
  instructions: { type: DataTypes.TEXT },
  validUntil: { type: DataTypes.DATEONLY },
});

// ─── Message ──────────────────────────────────────────────────────────────────
const Message = sequelize.define('Message', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  consultationId: { type: DataTypes.UUID, allowNull: false },
  senderId: { type: DataTypes.UUID, allowNull: false },
  content: { type: DataTypes.TEXT, allowNull: false },
  type: { type: DataTypes.ENUM('text', 'image', 'file'), defaultValue: 'text' },
  deliveredOffline: { type: DataTypes.BOOLEAN, defaultValue: false },
});

// ─── Associations ─────────────────────────────────────────────────────────────
User.hasOne(Patient, { foreignKey: 'userId' });
Patient.belongsTo(User, { foreignKey: 'userId' });
Consultation.belongsTo(User, { as: 'patient', foreignKey: 'patientId' });
Consultation.belongsTo(User, { as: 'doctor', foreignKey: 'doctorId' });
Consultation.hasMany(Message, { foreignKey: 'consultationId' });
Consultation.hasMany(Prescription, { foreignKey: 'consultationId' });

module.exports = { sequelize, User, Patient, Consultation, Prescription, Message };
