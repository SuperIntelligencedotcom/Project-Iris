const crypto = require('crypto');

/**
 * Never ship a known signing key. With no JWT_SECRET in the environment the
 * process generates one at boot: tokens stop working on restart, which is an
 * inconvenience, rather than letting anyone mint a clinician token.
 */
if (!process.env.JWT_SECRET) {
  console.warn('⚠ JWT_SECRET is not set — generating an ephemeral development secret.');
}

const jwtSecret = process.env.JWT_SECRET || crypto.randomBytes(48).toString('hex');
module.exports = { jwtSecret };
