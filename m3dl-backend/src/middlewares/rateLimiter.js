const rateLimit = require('express-rate-limit');

// General API rate limiter.
// RATE_LIMIT_API_MAX overrides the per-IP cap — used ONLY for single-IP load
// testing (k6) where the generator would otherwise look like a DDoS source.
// Default 100 req / 15 min is unchanged.
const apiMax = process.env.RATE_LIMIT_API_MAX
  ? parseInt(process.env.RATE_LIMIT_API_MAX, 10)
  : 100;

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: Number.isFinite(apiMax) && apiMax > 0 ? apiMax : 100, // limit each IP to N requests per windowMs
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Stricter rate limiter for auth endpoints (login)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // limit each IP to 5 auth requests per windowMs
  message: {
    success: false,
    message: 'Too many authentication attempts, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Register-specific rate limiter: 5 requests per minute per IP
const registerLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5,
  message: {
    success: false,
    message: 'Too many registration attempts, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// OTP endpoints rate limiter: 10 requests per minute per IP
const otpLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10,
  message: {
    success: false,
    message: 'Too many OTP requests, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

const telegramWebhookLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 120, // limit to 120 requests per minute
  message: {
    success: false,
    message: 'Too many webhook requests, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limiter for sending email verification: 3 requests per 5 minutes per IP
const sendVerificationLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 3,
  message: {
    success: false,
    message: 'Too many verification code requests. Please try again after 5 minutes.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limiter for verifying email OTP: 5 requests per minute per IP
const verifyOtpLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5,
  message: {
    success: false,
    message: 'Too many verification attempts. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

module.exports = {
  apiLimiter,
  authLimiter,
  registerLimiter,
  otpLimiter,
  telegramWebhookLimiter,
  sendVerificationLimiter,
  verifyOtpLimiter,
};
