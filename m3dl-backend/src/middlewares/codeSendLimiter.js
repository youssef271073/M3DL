/**
 * Rate limiter for the "send me a code" endpoints.
 *
 * These endpoints trigger an e-mail, so they must not be spammable. The limit
 * is per IP and per e-mail, generous enough for a real member who forgot
 * their password (and for a gym sharing one Wi-Fi) but tight enough to stop
 * abuse. In-memory with TTL cleanup - no new infrastructure needed.
 */
const WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PER_IP = 60;
const MAX_PER_EMAIL = 8;
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;

const hits = new Map(); // key -> { count, firstAt }

const timer = setInterval(() => {
  const now = Date.now();
  for (const [key, rec] of hits.entries()) {
    if (now - rec.firstAt > WINDOW_MS) hits.delete(key);
  }
}, CLEANUP_INTERVAL_MS);
if (timer.unref) timer.unref();

function keyFor(scope, value) {
  return `${scope}:${String(value || '').toLowerCase()}`;
}

function register(key) {
  const now = Date.now();
  const rec = hits.get(key);
  if (!rec || now - rec.firstAt > WINDOW_MS) {
    hits.set(key, { count: 1, firstAt: now });
    return { allowed: true, count: 1 };
  }
  rec.count += 1;
  return { allowed: true, count: rec.count };
}

/**
 * Middleware factory: limit "send a code" requests per IP and per e-mail.
 */
function codeSendLimiter({ perIp = MAX_PER_IP, perEmail = MAX_PER_EMAIL } = {}) {
  return function codeSendLimiterMiddleware(req, res, next) {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const ipRec = register(keyFor('ip', ip));
    if (ipRec.count > perIp) {
      return res.status(429).json({
        success: false,
        message: 'طلبات كتير في وقت قصير — جرب تاني بعد شوية',
        code: 'RATE_LIMITED',
      });
    }

    const email = req.body && req.body.email ? String(req.body.email).trim().toLowerCase() : null;
    if (email) {
      const mailRec = register(keyFor('mail', email));
      if (mailRec.count > perEmail) {
        return res.status(429).json({
          success: false,
          message: 'بعتنا كودات كفاية دلوقتي — جرب تاني بعد شوية',
          code: 'RATE_LIMITED',
        });
      }
    }

    next();
  };
}

/**
 * Middleware factory for the VERIFY endpoints. It is deliberately separate
 * from the send limiter: asking for a code and checking a code are different
 * actions and must not share a budget, otherwise a member who asks twice
 * cannot check his code. Per IP (flood protection) and per e-mail (one
 * account cannot be brute-forced from many machines).
 */
function codeVerifyLimiter({ perIp = 60, perEmail = 15, windowMs = 15 * 60 * 1000 } = {}) {
  const hits = new Map();
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, rec] of hits.entries()) {
      if (now - rec.firstAt > windowMs) hits.delete(key);
    }
  }, CLEANUP_INTERVAL_MS);
  if (timer.unref) timer.unref();

  const register = (key) => {
    const now = Date.now();
    const rec = hits.get(key);
    if (!rec || now - rec.firstAt > windowMs) {
      hits.set(key, { count: 1, firstAt: now });
      return 1;
    }
    rec.count += 1;
    return rec.count;
  };

  return function codeVerifyLimiterMiddleware(req, res, next) {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    if (register(`ip:${ip}`) > perIp) {
      return res.status(429).json({
        success: false,
        message: 'محاولات كتير في وقت قصير — جرب تاني بعد شوية',
        code: 'RATE_LIMITED',
      });
    }

    const email = req.body && req.body.email ? String(req.body.email).trim().toLowerCase() : null;
    if (email && register(`mail:${email}`) > perEmail) {
      return res.status(429).json({
        success: false,
        message: 'محاولات كتير على الكود — اطلب كود جديد',
        code: 'RATE_LIMITED',
      });
    }

    next();
  };
}

module.exports = { codeSendLimiter, codeVerifyLimiter, MAX_PER_IP, MAX_PER_EMAIL };
