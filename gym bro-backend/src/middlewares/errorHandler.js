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

module.exports = (err, req, res, next) => {
  err.statusCode = err.statusCode || 500;

  let error = err;
  
  // Check Prisma errors using constructor name
  if (err.constructor && err.constructor.name === 'PrismaClientKnownRequestError') {
    error = handlePrismaError(err);
  }
  
  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    error = handleJWTError(err);
  }

  if (process.env.NODE_ENV === 'development') {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
      code: error.code,
      stack: error.stack,
    });
  } else {
    if (error.isOperational) {
      res.status(error.statusCode).json({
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