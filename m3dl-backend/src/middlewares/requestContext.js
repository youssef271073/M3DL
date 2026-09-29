const { randomUUID } = require('crypto');
const logger = require('../utils/logger');

/**
 * Attaches a unique requestId to every incoming request and logs
 * the full request lifecycle: start + finish with duration.
 */
const requestContext = (req, res, next) => {
  req.requestId = randomUUID();
  req.startTime = Date.now();

  res.setHeader('X-Request-Id', req.requestId);

  const logMeta = () => ({
    requestId: req.requestId,
    userId: req.user?.id || null,
    endpoint: `${req.method} ${req.originalUrl}`,
    durationMs: Date.now() - req.startTime,
  });

  res.on('finish', () => {
    const meta = logMeta();
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    logger[level](`${req.method} ${req.originalUrl} → ${res.statusCode}`, meta);
  });

  next();
};

module.exports = requestContext;
