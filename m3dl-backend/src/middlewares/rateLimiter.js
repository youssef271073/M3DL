const rateLimit = require('express-rate-limit');

// General API rate limiter.
// RATE_LIMIT_API_MAX overrides the per-IP cap — used ONLY for single-IP load
// testing (k6) where the generator would otherwise look like a DDoS source.
//
// The default is deliberately generous: in Egypt most mobile users sit behind
// a carrier-grade NAT and share ONE public IP, so a tight per-IP cap throttles
// innocent users (a whole gym on one Wi-Fi) long before it throttles an
// attacker. 1000 req / 15 min ≈ 66 req / min per IP.
const apiMax = process.env.RATE_LIMIT_API_MAX
  ? parseInt(process.env.RATE_LIMIT_API_MAX, 10)
  : 1000;

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: Number.isFinite(apiMax) && apiMax > 0 ? apiMax : 1000, // limit each IP to N requests per windowMs
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Limiter for auth endpoints (login).
// 5 per 15 min was far too tight for mobile networks (shared IP): one user
// typing a wrong password could lock out an entire carrier NAT block.
// 30 was still tight for a gym sharing one Wi-Fi (every member logs in from
// the same public IP), so it is 60 now - still stops credential stuffing,
// and Supabase applies its own limits on top of this one.
const authMax = process.env.RATE_LIMIT_AUTH_MAX
  ? parseInt(process.env.RATE_LIMIT_AUTH_MAX, 10)
  : 60;

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: Number.isFinite(authMax) && authMax > 0 ? authMax : 60,
  message: {
    success: false,
    message: 'Too many authentication attempts, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Register-specific rate limiter: 10 requests per minute per IP
const registerMax = process.env.RATE_LIMIT_REGISTER_MAX
  ? parseInt(process.env.RATE_LIMIT_REGISTER_MAX, 10)
  : 10;

const registerLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: Number.isFinite(registerMax) && registerMax > 0 ? registerMax : 10,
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
