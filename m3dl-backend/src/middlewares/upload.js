const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const AppError = require('../utils/AppError');

// Fix #10: allowed upload types — images + PDF only.
const ALLOWED_UPLOAD_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
];
const MAX_UPLOAD_SIZE = 10 * 1024 * 1024; // 10MB

// Explicitly-forbidden executable/archive MIME types (defense in depth).
const FORBIDDEN_TYPES = new Set([
  'application/x-msdownload', // .exe
  'application/x-dosexec',
  'application/javascript', // .js
  'text/javascript',
  'text/html', // .html
  'application/zip', // .zip
  'application/x-zip-compressed',
]);

/**
 * multer fileFilter that rejects non-allowed / explicitly-forbidden types.
 * Rejected files are held in memory by multer and simply not stored (memory
 * storage — nothing is written to disk for rejected uploads).
 */
function uploadFileFilter(req, file, cb) {
  const mime = (file.mimetype || '').toLowerCase();

  if (FORBIDDEN_TYPES.has(mime)) {
    return cb(new AppError('Invalid file type. Allowed: JPG, PNG, WebP, PDF', 400, 'INVALID_FILE_TYPE'), false);
  }
  if (!ALLOWED_UPLOAD_TYPES.includes(mime)) {
    return cb(new AppError('Invalid file type. Allowed: JPG, PNG, WebP, PDF', 400, 'INVALID_FILE_TYPE'), false);
  }
  cb(null, true);
}

/**
 * Reject uploads whose claimed mimetype is not an allowed type. Shared by the
 * avatar / payment / register / attachment uploaders (memory storage).
 */
function imageFileFilter(req, file, cb) {
  if (file.mimetype === 'application/pdf') return cb(new AppError('Image required', 400, 'INVALID_FILE_TYPE'));
  uploadFileFilter(req, file, cb);
}

const memoryStorage = multer.memoryStorage();
const uploadLimits = { fileSize: MAX_UPLOAD_SIZE, files: 2, fields: 40, parts: 42, fieldSize: 64 * 1024 };
const extensions = { 'image/jpeg': ['.jpg', '.jpeg'], 'image/png': ['.png'], 'image/webp': ['.webp'], 'application/pdf': ['.pdf'] };

function validateContent(file) {
  const b = file.buffer;
  const type = file.mimetype;
  const ext = path.extname(file.originalname || '').toLowerCase();
  const valid = Buffer.isBuffer(b) && (
    (type === 'image/png' && b.length >= 33 && b.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) && b.toString('ascii', 12, 16) === 'IHDR' && b.subarray(-12).equals(Buffer.from('0000000049454e44ae426082', 'hex'))) ||
    (type === 'image/jpeg' && b.length >= 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9) ||
    (type === 'image/webp' && b.length >= 20 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' && b.readUInt32LE(4) + 8 === b.length) ||
    (type === 'application/pdf' && b.length >= 12 && b.toString('ascii', 0, 5) === '%PDF-' && /%%EOF\s*$/.test(b.subarray(-1024).toString('ascii')))
  );
  if (!valid || !extensions[type]?.includes(ext)) {
    throw new AppError('File content does not match its type', 400, 'INVALID_FILE_TYPE');
  }
}

function validated(parser, certificate = false) {
  return (req, res, next) => parser(req, res, async err => {
    if (err) return next(err);
    try {
      const files = req.file ? [req.file] : Object.values(req.files || {}).flat();
      files.forEach(validateContent);
      if (certificate && req.file) {
        const fs = require('fs').promises;
        const dir = path.join(__dirname, '../../uploads/certificates');
        await fs.mkdir(dir, { recursive: true });
        req.file.filename = `cert-${crypto.randomBytes(16).toString('hex')}${extensions[req.file.mimetype][0]}`;
        req.file.path = path.join(dir, req.file.filename);
        await fs.writeFile(req.file.path, req.file.buffer, { flag: 'wx' });
      }
      next();
    } catch (error) { next(error); }
  });
}

const uploadPaymentProof = multer({
  storage: memoryStorage,
  limits: uploadLimits,
  fileFilter: uploadFileFilter,
}).fields([
  { name: 'screenshot', maxCount: 1 },
  { name: 'paymentScreenshot', maxCount: 1 },
]);

const uploadRegister = multer({
  storage: memoryStorage,
  limits: uploadLimits,
  fileFilter: imageFileFilter,
}).fields([
  { name: 'avatar', maxCount: 1 },
]);

const uploadAvatar = multer({
  storage: memoryStorage,
  limits: uploadLimits,
  fileFilter: imageFileFilter,
}).single('avatar');

// Dedicated certificate upload middleware (Fix #10: aligned with JPG/PNG/WebP/PDF)
const ALLOWED_CERT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

const uploadCertificate = multer({
  storage: memoryStorage,
  limits: uploadLimits,
  fileFilter: function (req, file, cb) {
    if (!ALLOWED_CERT_TYPES.includes((file.mimetype || '').toLowerCase())) {
      return cb(new AppError('Invalid file type. Allowed: JPG, PNG, WebP, PDF', 400, 'INVALID_FILE_TYPE'), false);
    }
    cb(null, true);
  },
}).single('certificate');

// Store module — product image upload (same validation + memory storage as the
// existing uploaders; persisted via the shared storage service).
const ALLOWED_STORE_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const uploadStoreImage = multer({
  storage: memoryStorage,
  limits: uploadLimits,
  fileFilter: function (req, file, cb) {
    const mime = (file.mimetype || '').toLowerCase();
    if (!ALLOWED_STORE_IMAGE_TYPES.includes(mime)) {
      return cb(new AppError('Invalid file type. Allowed: JPG, PNG, WebP', 400, 'INVALID_FILE_TYPE'), false);
    }
    cb(null, true);
  },
}).single('image');

// Store module — payment-proof screenshot upload (single field 'screenshot').
const uploadStorePaymentProof = multer({
  storage: memoryStorage,
  limits: uploadLimits,
  fileFilter: uploadFileFilter,
}).single('screenshot');

const FILE_SIZE_ERROR = 'File too large. Max: 10MB';

module.exports = {
  uploadPaymentProof: validated(uploadPaymentProof),
  uploadRegister: validated(uploadRegister),
  uploadAvatar: validated(uploadAvatar),
  uploadCertificate: validated(uploadCertificate, true),
  uploadStoreImage: validated(uploadStoreImage),
  uploadStorePaymentProof: validated(uploadStorePaymentProof),
  uploadFileFilter,
  MAX_UPLOAD_SIZE,
  FILE_SIZE_ERROR,
  ALLOWED_UPLOAD_TYPES,
};
