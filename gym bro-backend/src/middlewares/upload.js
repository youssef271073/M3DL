const multer = require('multer');

const memoryStorage = multer.memoryStorage();

const uploadPaymentProof = multer({
  storage: memoryStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
}).fields([
  { name: 'screenshot', maxCount: 1 },
  { name: 'paymentScreenshot', maxCount: 1 },
]);

module.exports = { uploadPaymentProof };
