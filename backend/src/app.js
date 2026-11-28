/**
 * The express app, with no listener attached.
 *
 * Split out from index.js so the access-control rules can be exercised by a
 * test suite against a real router stack rather than by reading the code and
 * hoping. index.js owns the HTTP server, the socket and the boot sequence.
 */
const express = require('express');
const cors = require('cors');
const path = require('path');

function buildApp() {
  const app = express();

  app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:3000' }));
  app.use(express.json());
  app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

  app.use('/api/auth',          require('./routes/auth'));
  app.use('/api/patients',      require('./routes/patients'));
  app.use('/api/doctors',       require('./routes/doctors'));
  app.use('/api/appointments',  require('./routes/appointments'));
  app.use('/api/consultations', require('./routes/consultations'));
  app.use('/api/prescriptions', require('./routes/prescriptions'));
  app.use('/api/referrals',     require('./routes/referrals'));
  app.use('/api/payments',      require('./routes/payments'));
  app.use('/api/admin',         require('./routes/admin'));
  app.use('/api/ai',            require('./routes/ai'));
  app.use('/api/care-requests', require('./routes/care'));
  app.use('/api/calls',         require('./routes/calls'));
  // Product instrumentation and its admin view. Mounted at /api because the
  // router owns its full sub-paths (/admin/impact, /admin/audit).
  app.use('/api',               require('./routes/metrics'));

  app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

  return app;
}

module.exports = { buildApp };
