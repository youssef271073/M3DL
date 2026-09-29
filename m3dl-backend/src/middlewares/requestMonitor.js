const logger = require('../utils/logger');

const requestMonitor = (req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    const logData = {
      endpoint: req.originalUrl,
      method: req.method,
      status: res.statusCode,
      durationMs: duration,
      userId: req.user ? req.user.id : null
    };
    
    if (duration > 500) {
      logger.warn('Slow request detected', logData);
    } else {
      logger.info('Request processed', logData);
    }
  });
  next();
};

module.exports = requestMonitor;
