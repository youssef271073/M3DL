/**
 * Vercel serverless entrypoint.
 * vercel.json routes every /api/* request here; the module exports the
 * existing Express app from m3dl-backend/src/server.js (which detects
 * process.env.VERCEL and skips listen/socket/schedulers).
 */
module.exports = require('../m3dl-backend/src/server.js');
