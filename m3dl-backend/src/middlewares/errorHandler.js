const AppError = require('../utils/AppError');

const handlePrismaError = (err) => {
  if (err.code === 'P2002') {
    const field = err.meta?.target?.[0] || 'field';
    return new AppError(`${field} already exists`, 409, 'DUPLICATE_ENTRY');
  }
  if (err.code === 'P2003') {
    return new AppError('Related record not found', 400, 'FOREIGN_KEY_ERROR');
  }
  if (err.code === 'P2025') {
    return new AppError('Record not found', 404, 'NOT_FOUND');
  }
  return new AppError('Database error', 500, 'DATABASE_ERROR');
};

const handleJWTError = (err) => {
  if (err.name === 'JsonWebTokenError') {
    return new AppError('Invalid token', 401, 'INVALID_TOKEN');
  }
  if (err.name === 'TokenExpiredError') {
    return new AppError('Token expired', 401, 'TOKEN_EXPIRED');
  }
  return err;
};

/**
 * Detect a malformed request body (e.g. invalid JSON) raised by the JSON/URL
 * body parser. These are client errors and must be surfaced as 400 — not an
 * opaque 500 — so the API is honest about bad input and does not look like a
 * server-side fault.
 */
const handleBodyParseError = (err) => {
  const isParseError =
    err.type === 'entity.parse.failed' ||
    (err.status === 400 && (err.name === 'SyntaxError' || err.type === 'charset.unsupported'));
  if (isParseError) {
    return new AppError('Invalid JSON in request body', 400, 'INVALID_JSON');
  }
  return err;
};

/**
 * Map Multer upload errors to proper HTTP statuses instead of a generic 500.
 * - Oversized file  → 413 Payload Too Large
 * - Wrong field     → 400
 */
const handleMulterError = (err) => {
  if (!err || !err.constructor || err.constructor.name !== 'MulterError') return err;
  switch (err.code) {
    case 'LIMIT_FILE_SIZE':
      // Fix #10: clear, specific message to the client.
      return new AppError('File too large. Max: 10MB', 413, 'FILE_TOO_LARGE');
    case 'LIMIT_UNEXPECTED_FILE':
      return new AppError('Unexpected upload field', 400, 'UNEXPECTED_FILE');
    case 'LIMIT_FILE_COUNT':
      return new AppError('Too many files uploaded', 400, 'TOO_MANY_FILES');
    default:
      return new AppError('Invalid upload', 400, 'INVALID_UPLOAD');
  }
};

module.exports = (err, req, res, next) => {
  // Prefer the error's own status when present (http-errors style), else 500.
  err.statusCode = err.statusCode || err.status || 500;

  let error = err;
  
  // Check Prisma errors using constructor name
  if (err.constructor && err.constructor.name === 'PrismaClientKnownRequestError') {
    error = handlePrismaError(err);
  }
  
  // Malformed body / invalid JSON → 400
  error = handleBodyParseError(error);

  // Multer (file upload) errors → proper 4xx
  error = handleMulterError(error);

  if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
    error = handleJWTError(error);
  }

  const statusCode = error.statusCode || 500;

  // Critical error → Slack alert (fire-and-forget; sendSlackAlert never throws).
  if (statusCode >= 500) {
    try {
      const { sendSlackAlert } = require('../utils/alert');
      sendSlackAlert(
        `Server error (${statusCode}) on ${req.method} ${req.originalUrl}: ${error.message}`,
        'critical',
      );
    } catch (alertErr) {
      // Alerting must never affect the response path.
      if (process.env.NODE_ENV !== 'test') console.error('[alert] Slack alert trigger failed', alertErr.message);
    }
  }

  if (process.env.NODE_ENV === 'development') {
    res.status(statusCode).json({
      success: false,
      message: error.message,
      code: error.code,
      stack: error.stack,
    });
  } else {
    if (error.isOperational) {
      res.status(statusCode).json({
        success: false,
        message: error.message,
        code: error.code,
      });
    } else {
      console.error('ERROR:', err);
      res.status(500).json({
        success: false,
        message: 'Something went wrong',
        code: 'INTERNAL_ERROR',
      });
    }
  }
};