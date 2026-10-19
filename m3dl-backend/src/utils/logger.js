const path = require('path');
const fs = require('fs');
const { createLogger, format, transports } = require('winston');
const DailyRotateFile = require('winston-daily-rotate-file');

const { combine, timestamp, json, errors, colorize, printf } = format;

const devFormat = combine(
  colorize(),
  timestamp({ format: 'HH:mm:ss' }),
  errors({ stack: true }),
  printf(({ level, message, timestamp, requestId, userId, endpoint, durationMs, ...meta }) => {
    let base = `[${timestamp}] ${level}: ${message}`;
    if (requestId) base += ` | reqId=${requestId}`;
    if (userId) base += ` | user=${userId}`;
    if (endpoint) base += ` | ${endpoint}`;
    if (durationMs !== undefined) base += ` | ${durationMs}ms`;
    const rest = Object.keys(meta).length ? ` | ${JSON.stringify(meta)}` : '';
    return base + rest;
  })
);

const prodFormat = combine(
  timestamp(),
  errors({ stack: true }),
  json()
);

// Serverless runtimes (Vercel) have a read-only / near-read-only bundle dir —
// skip the file transports entirely there and rely on the console transport.
const IS_SERVERLESS = !!process.env.VERCEL;

// Ensure the logs directory exists before winston starts writing.
const LOGS_DIR = path.join(__dirname, '..', '..', 'logs');
if (!IS_SERVERLESS) {
  fs.mkdirSync(LOGS_DIR, { recursive: true });
}

// File transports only when a write target is available; both are no-ops in
// test mode so the security/regression suites don't accumulate log files.
const fileTransports = (process.env.NODE_ENV === 'test' || IS_SERVERLESS)
  ? []
  : [
      // Application log — daily rotation, 20MB per file, keep 14 days.
      new DailyRotateFile({
        filename: path.join(LOGS_DIR, 'application-%DATE%.log'),
        datePattern: 'YYYY-MM-DD',
        maxSize: '20m',
        maxFiles: '14d', // Keep 14 days
        format: prodFormat,
      }),
      // Error log — daily rotation, 20MB per file, keep 30 days.
      new DailyRotateFile({
        filename: path.join(LOGS_DIR, 'error-%DATE%.log'),
        datePattern: 'YYYY-MM-DD',
        maxSize: '20m',
        maxFiles: '30d',
        level: 'error',
        format: prodFormat,
      }),
    ];

const logger = createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: process.env.NODE_ENV === 'production' ? prodFormat : devFormat,
  defaultMeta: { service: 'm3dl-backend' },
  transports: [
    new transports.Console(),
    ...fileTransports,
  ],
});

// Convenience accessor so callers can inspect the on-disk log directory.
logger.logsDir = LOGS_DIR;

module.exports = logger;
