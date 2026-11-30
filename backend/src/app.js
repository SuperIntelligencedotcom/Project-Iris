/**
 * The express app, with no listener attached.
 *
 * Split out from index.js so the access-control rules can be exercised by a
 * test suite against a real router stack rather than by reading the code and
 * hoping. index.js owns the HTTP server, the socket and the boot sequence.
 */
const express = require('express');
const cors = require('cors');
const { uploadDir } = require('./services/upload');

/** Loopback and private-network origins, allowed outside production. */
const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/;

/**
 * @param {string|undefined} origin
 * @param {function} cb  cors' callback: (err, allowed)
 */
function allowedOrigin(origin, cb) {
  if (!origin) return cb(null, true);                       // curl, same-origin
  if (process.env.CLIENT_URL && origin === process.env.CLIENT_URL) return cb(null, true);
  if (process.env.NODE_ENV === 'production') return cb(null, false);
  return cb(null, LOCAL_ORIGIN.test(origin));
}

function buildApp() {
  const app = express();

  // CORS.
  //
  // In production, only CLIENT_URL. In development, CLIENT_URL *plus* any
  // loopback or private-network origin, because the dev server is not always
  // on port 3000 and a build served from another port was failing every API
  // call with nothing visible in the browser but a CORS error.
  //
  // CLIENT_URL being set must not mean "only that one" in development, which
  // is what it did: .env pins it to :3000, so a build on :4173 was refused.
  app.use(cors({ origin: allowedOrigin, credentials: true }));
  app.use(express.json());
  app.use('/uploads', express.static(uploadDir));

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

module.exports = { buildApp, allowedOrigin, LOCAL_ORIGIN };
