const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
require('dotenv').config();

/**
 * Every upload route and the static file server use this one directory.
 *
 * On a hosted service, point UPLOAD_DIR at a persistent volume. Without that,
 * files still work until a redeploy replaces the container filesystem.
 */
const uploadDir = path.resolve(
  process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads'),
);
fs.mkdirSync(uploadDir, { recursive: true });

const defaultMaxFileSize = Number(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024;

function safeFileName(originalName) {
  return path
    .basename(String(originalName || 'file'))
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120);
}

function createUpload({ maxFileSize = defaultMaxFileSize } = {}) {
  const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
      const suffix = crypto.randomBytes(6).toString('hex');
      cb(null, `${Date.now()}-${suffix}-${safeFileName(file.originalname)}`);
    },
  });

  return multer({ storage, limits: { fileSize: maxFileSize } });
}

module.exports = { uploadDir, createUpload, defaultMaxFileSize };
