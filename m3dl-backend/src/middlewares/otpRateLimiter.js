/**
 * OTP Verification Rate Limiter (Fix #5 — HIGH)
 *
 * Protects the OTP verification endpoint from brute-force by limiting attempts
 * per IP. Uses an in-memory Map with TTL-based cleanup (no Redis available).
 *
 * Features:
 *  - 5 attempts per IP per 15 minutes (hard cap).
 *  - Returns HTTP 429 with a `Retry-After` header when the cap is exceeded.
 *  - Exponential backoff on the lock duration as attempts keep coming in a
 *    burst: each overflow attempt extends the lockout window (30s, 60s, 120s…).
 *  - Automatic cleanup of expired entries to prevent memory leaks.
 *
 * NOTE: the OTP *verify* endpoint answers 200 for any syntactically-valid
 * request (the account is pre-confirmed at registration), so success/failure
 * cannot be inferred from the status code. We therefore throttle on request
 * count, which is the correct brute-force control for this endpoint.
 *
 * The per-IP cap used to be 5 requests / 15 min, which locked out whole
 * groups of real members: in Egypt most mobile traffic shares one public IP
 * (carrier NAT) and a gym shares one Wi-Fi, so five members verifying their
 * codes was enough to block everyone. Brute force is already stopped per code
 * (5 wrong attempts on the stored hash, see otp.service.js), so the IP cap
 * only has to stop request floods - 60 per 15 min does that comfortably.
 */
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS = 60;
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000; // purge stale keys every 5 min

// Lockout ladder (seconds) per consecutive overflow attempt:
//   attempt #61 → 30s, #62 → 120s, #63 → 300s, #64+ → 900s (15 min hard cap).
const LOCKOUT_LADDER_S = [30, 120, 300, 900];

// key -> { count, firstAttemptAt, retryUntil }
const attempts = new Map();

// Periodic cleanup of expired entries — prevents unbounded memory growth.
const timer = setInterval(() => {
  const now = Date.now();
  for (const [key, rec] of attempts.entries()) {
    if (rec.retryUntil <= now && now - rec.firstAttemptAt >= WINDOW_MS) {
      attempts.delete(key);
    }
  }
}, CLEANUP_INTERVAL_MS);
// Don't keep the process alive solely because of this interval.
if (timer.unref) timer.unref();

function ipOf(req) {
  return (
    req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    req.ip ||
    req.socket?.remoteAddress ||
    'unknown'
  );
}

/** Backoff seconds corresponding to an overflow index (0-based). */
function lockoutForOverflow(overflowIndex) {
  if (overflowIndex >= LOCKOUT_LADDER_S.length) {
    return LOCKOUT_LADDER_S[LOCKOUT_LADDER_S.length - 1]; // 900s floor
  }
  return LOCKOUT_LADDER_S[overflowIndex];
}

/**
 * Express middleware. Apply to the OTP verification route ONLY.
 *   router.post('/auth/verify-email', otpVerifyLimiter, authControllerNew.verifyEmail);
 */
async function otpVerifyLimiter(req, res, next) {
  const key = `otp:${ipOf(req)}`;
  const now = Date.now();
  let rec = attempts.get(key);

  // Open a fresh window when none exists or the previous one is fully expired.
  if (!rec || (now - rec.firstAttemptAt >= WINDOW_MS && rec.retryUntil <= now)) {
    rec = { count: 0, firstAttemptAt: now, retryUntil: 0 };
    attempts.set(key, rec);
  }

  // Below the cap → allow the attempt.
  if (rec.count < MAX_ATTEMPTS && now >= rec.retryUntil) {
    rec.count += 1;
    return next();
  }

  // At/above the cap → reject with the decred ladder lockout.
  // overflowIndex maps: attempt #6→0 (30s), #7→1 (120s), #8→2 (300s), #9+→3 (900s).
  const overflowIndex = rec.count - MAX_ATTEMPTS; // 0 at attempt #6
  const lockS = lockoutForOverflow(overflowIndex);
  rec.retryUntil = now + lockS * 1000;
  // Advance the counter so the NEXT overflow escalates the ladder (even if the
  // attacker keeps hammering inside the current lock window).
  rec.count += 1;

  res.setHeader('Retry-After', String(lockS));
  return res.status(429).json({
    success: false,
    message: 'Too many verification attempts. Please try again later.',
    code: overflowIndex === 0 ? 'RATE_LIMITED' : 'OTP_RATE_LIMITED',
    retryAfter: lockS,
  });
}

module.exports = { otpVerifyLimiter };