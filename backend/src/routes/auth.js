const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { User, PatientProfile, DoctorProfile } = require('../models');
const { jwtSecret } = require('../services/secret');
const { createUpload } = require('../services/upload');
const { DEMO_PHONES } = require('../services/demoAccounts');

const upload = createUpload({ maxFileSize: 5 * 1024 * 1024 });

const DEMO_OTP = '123456';
const TOKEN_EXPIRY = process.env.JWT_EXPIRES_IN || '7d';

/**
 * Phone numbers are typed by people, so they arrive in many shapes:
 * "+254 712 000 001", "254712000001", "0712-000-001". Comparing the raw
 * string meant a missing "+" silently created a SECOND account for someone
 * who already existed. Everything below compares digits only.
 */
const digits = (s) => String(s || '').replace(/\D/g, '');

/** Store numbers one way, so the database stops accumulating near-duplicates. */
function canonicalPhone(phone) {
  const d = digits(phone);
  return d.length >= 10 ? `+${d}` : String(phone || '').trim();
}

/**
 * Find a user by phone, tolerating formatting differences and a missing
 * country code (a local "0712..." still finds "+254712...").
 */
async function findUserByPhone(phone) {
  const d = digits(phone);
  if (!d) return null;

  // Fast path: stored exactly as typed.
  const exact = await User.findOne({ where: { phone } });
  if (exact) return exact;

  const canonical = await User.findOne({ where: { phone: canonicalPhone(phone) } });
  if (canonical) return canonical;

  // Fall back to comparing digits. Small user table, fine to scan.
  // A leading 0 is a national trunk prefix, not part of the number, so
  // "0712 000 001" and "+254 712 000 001" are the same person.
  const trunkless = (x) => x.replace(/^0+/, '');
  const a = trunkless(d);

  const all = await User.findAll();
  return all.find((u) => {
    const ud = digits(u.phone);
    if (!ud) return false;
    if (ud === d) return true;
    const b = trunkless(ud);
    // One side may omit the country code; require enough digits to be safe.
    return a.length >= 9 && b.length >= 9 && (b.endsWith(a) || a.endsWith(b));
  }) || null;
}

// POST /auth/request-otp, always sets demo OTP silently
router.post('/request-otp', async (req, res) => {
  try {
    const { phone } = req.body;
    if (!phone) return res.status(400).json({ error: 'Phone number required' });

    let user = await findUserByPhone(phone);
    const isNewUser = !user || !user.name || user.name === 'New User';

    if (!user) {
      user = await User.create({ phone: canonicalPhone(phone), name: 'New User', otp: DEMO_OTP, otpExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000) });
    } else {
      await user.update({ otp: DEMO_OTP, otpExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000) });
    }

    res.json({ message: 'ok', isNewUser });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /auth/verify-otp
router.post('/verify-otp', async (req, res) => {
  try {
    const { phone, otp } = req.body;
    const user = await findUserByPhone(phone);

    if (!user) return res.status(404).json({ error: 'User not found' });
    if (otp !== DEMO_OTP) return res.status(400).json({ error: 'Invalid code' });

    await user.update({ otp: null, otpExpiry: null });

    const token = jwt.sign({ id: user.id, role: user.role }, jwtSecret, { expiresIn: TOKEN_EXPIRY });
    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
        language: user.language,
        credentialStatus: user.credentialStatus,
        consentGiven: user.consentGiven || false,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /auth/complete-profile  (called after first login)
router.post('/complete-profile', upload.single('credential'), async (req, res) => {
  try {
    const { phone, name, role, language, specialization, licenseNumber } = req.body;
    const user = await findUserByPhone(phone);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const updateData = { name, role: role || 'patient', language: language || 'en' };
    if (specialization) updateData.specialization = specialization;
    if (licenseNumber) updateData.licenseNumber = licenseNumber;

    // If medical role, require credential upload
    if (['doctor', 'nurse', 'health_worker'].includes(role)) {
      if (req.file) {
        updateData.credentialUrl = `/uploads/${req.file.filename}`;
        updateData.credentialStatus = 'pending';
      } else if (!user.credentialUrl) {
        return res.status(400).json({ error: 'Medical credential document required' });
      }
    } else {
      updateData.credentialStatus = 'approved'; // patients don't need verification
    }

    await user.update(updateData);
    const token = jwt.sign({ id: user.id, role: updateData.role }, jwtSecret, { expiresIn: TOKEN_EXPIRY });
    res.json({
      token,
      user: {
        id: user.id,
        name,
        role: updateData.role,
        language: updateData.language,
        credentialStatus: updateData.credentialStatus,
        consentGiven: user.consentGiven || false,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /auth/demo-accounts
 *
 * The seeded cast, for the one-tap sign-in list. Only accounts that came
 * from the seed are returned, they are the ones with a profile attached, * so throwaway accounts made while testing never show up here.
 */
/** First condition only, with bracketed asides removed. */
function summarise(text) {
  const cleaned = String(text || '')
    .replace(/\([^)]*\)/g, '')        // drop "(diagnosed 2015)" and friends
    .replace(/\s+([,;.])/g, '$1')     // and the space the aside left behind
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!cleaned || /^none\b/i.test(cleaned)) return '';
  const first = cleaned.split(/[;\n]|\.\s/)[0].trim().replace(/[.;]$/, '');
  return first.length > 52 ? `${first.slice(0, 52).trimEnd()}…` : first;
}

router.get('/demo-accounts', async (req, res) => {
  try {
    const users = await User.findAll({
      include: [
        { model: PatientProfile, as: 'patientProfile', required: false },
        { model: DoctorProfile,  as: 'doctorProfile',  required: false },
      ],
      order: [['createdAt', 'ASC']],
    });

    const seeded = users.filter((u) => u.patientProfile || u.doctorProfile || u.role === 'admin');

    const rows = seeded.map((u) => ({
      name: u.name,
      phone: u.phone,
      role: u.role,
      // A one-line hint of what you will find inside that account.
      // Conditions are written like "Asthma (mild persistent, diagnosed
      // 2015), Iron deficiency", so drop the bracketed asides BEFORE
      // splitting, or the line breaks mid-parenthesis.
      detail: u.doctorProfile?.specialization
        || summarise(u.patientProfile?.existingConditions)
        || (u.role === 'admin' ? 'Approvals and oversight' : '')
        || (u.role === 'patient' ? 'No ongoing conditions' : ''),
      pending: u.credentialStatus === 'pending',
      // The two this server guarantees. Marked so the sign-in list can say
      // which accounts are there for trying the product out.
      demo: DEMO_PHONES.has(u.phone),
    }));

    // Demo accounts lead their group: on a seeded database they were created
    // last, and the one account anybody needs would otherwise be at the end
    // of a scrolling list.
    rows.sort((a, b) => Number(b.demo) - Number(a.demo));
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
