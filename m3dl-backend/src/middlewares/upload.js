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
  uploadFileFilter(req, file, cb);
}

const memoryStorage = multer.memoryStorage();

const uploadPaymentProof = multer({
  storage: memoryStorage,
  limits: { fileSize: MAX_UPLOAD_SIZE },
  fileFilter: uploadFileFilter,
}).fields([
  { name: 'screenshot', maxCount: 1 },
  { name: 'paymentScreenshot', maxCount: 1 },
]);

const uploadRegister = multer({
  storage: memoryStorage,
  limits: { fileSize: MAX_UPLOAD_SIZE },
  fileFilter: uploadFileFilter,
}).fields([
  { name: 'avatar', maxCount: 1 },
]);

const uploadAvatar = multer({
  storage: memoryStorage,
  limits: { fileSize: MAX_UPLOAD_SIZE },
  fileFilter: uploadFileFilter,
}).single('avatar');

// Dedicated certificate upload middleware (Fix #10: aligned with JPG/PNG/WebP/PDF)
const ALLOWED_CERT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const MAX_CERT_SIZE = MAX_UPLOAD_SIZE; // 10MB

const certStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadsDir = path.join(__dirname, '../../uploads/certificates');
    const fs = require('fs');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    const sanitized = file.originalname.replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 50);
    const random = crypto.randomBytes(8).toString('hex');
    cb(null, `cert-${Date.now()}-${random}${ext}`);
  },
});

const uploadCertificate = multer({
  storage: certStorage,
  limits: { fileSize: MAX_CERT_SIZE },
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
const MAX_STORE_IMAGE_SIZE = MAX_UPLOAD_SIZE; // 10MB

const uploadStoreImage = multer({
  storage: memoryStorage,
  limits: { fileSize: MAX_STORE_IMAGE_SIZE },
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
  limits: { fileSize: MAX_UPLOAD_SIZE },
  fileFilter: uploadFileFilter,
}).single('screenshot');

const FILE_SIZE_ERROR = 'File too large. Max: 10MB';

module.exports = {
  uploadPaymentProof,
  uploadRegister,
  uploadAvatar,
  uploadCertificate,
  uploadStoreImage,
  uploadStorePaymentProof,
  uploadFileFilter,
  MAX_UPLOAD_SIZE,
  FILE_SIZE_ERROR,
  ALLOWED_UPLOAD_TYPES,
};