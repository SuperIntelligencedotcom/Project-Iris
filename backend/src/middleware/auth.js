const jwt = require('jsonwebtoken');
const { User } = require('../models');
const { jwtSecret } = require('../services/secret');

const CLINICAL_ROLES = ['doctor', 'nurse', 'health_worker'];

const auth = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token provided' });

    const decoded = jwt.verify(token, jwtSecret);
    const user = await User.findByPk(decoded.id);
    if (!user) return res.status(401).json({ error: 'User not found' });

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};

const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ error: 'Access denied' });
  }
  next();
};

/**
 * Clinician-only. Guards the whole directional rule of the product:
 * clinicians see lists of patients, patients never see lists of clinicians.
 */
const requireClinician = (req, res, next) => {
  if (!CLINICAL_ROLES.includes(req.user.role) && req.user.role !== 'admin') {
    return res.status(403).json({
      error: 'This is a clinician view. Patients reach care through the Iris agent, not by browsing doctors.',
    });
  }
  next();
};

/** Patient-only. Used for the complaint flow and for answering a call offer. */
const requirePatient = (req, res, next) => {
  if (req.user.role !== 'patient') {
    return res.status(403).json({ error: 'Only a patient can do this' });
  }
  next();
};

/**
 * A clinician may read a patient's record; a patient may read only their own.
 * Reads `req.params.patientId` (or `:id`) and refuses anything else, which is
 * what stops one patient enumerating another's history by changing a UUID.
 */
const canReadPatient = (req, res, next) => {
  const target = req.params.patientId || req.params.id;
  const isClinician = CLINICAL_ROLES.includes(req.user.role) || req.user.role === 'admin';
  if (isClinician || target === req.user.id) return next();
  return res.status(403).json({ error: 'You can only view your own record' });
};

const requireVerified = (req, res, next) => {
  if (req.user.role !== 'patient' && req.user.credentialStatus !== 'approved') {
    return res.status(403).json({ error: 'Credentials not yet verified. Please wait for admin approval.' });
  }
  next();
};

module.exports = {
  auth, requireRole, requireVerified,
  requireClinician, requirePatient, canReadPatient,
  CLINICAL_ROLES,
};
