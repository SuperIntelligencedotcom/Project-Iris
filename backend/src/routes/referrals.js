const express = require('express');
const router = express.Router();
const { Referral, User } = require('../models');
const { auth, requireVerified } = require('../middleware/auth');

router.post('/', auth, requireVerified, async (req, res) => {
  try {
    const { consultationId, patientId, referralType, specialistType, hospitalName, reason, urgency, letterContent, recommendedTests } = req.body;
    const referral = await Referral.create({
      consultationId, patientId,
      referringDoctorId: req.user.id,
      referralType, specialistType, hospitalName,
      reason, urgency, letterContent, recommendedTests,
    });
    res.status(201).json(referral);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/patient/:patientId', auth, async (req, res) => {
  try {
    const referrals = await Referral.findAll({
      where: { patientId: req.params.patientId },
      order: [['createdAt','DESC']],
    });
    res.json(referrals);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
