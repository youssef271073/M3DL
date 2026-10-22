/**
 * One-time code (OTP) service.
 *
 * Shared by every code flow (sign-up verification, password reset, coach
 * password reset) so the rules live in ONE place:
 *
 *  - the code is a random 6-digit number, stored ONLY as a SHA-256 hash
 *  - it expires after 10 minutes
 *  - only one active code per e-mail (asking again invalidates the old one)
 *  - at most 5 verification attempts per code
 *  - the code is NEVER returned to the client in production; when the e-mail
 *    cannot be delivered the caller reports a failure so the member can retry
 *  - a short in-flight lock per e-mail stops a double-click from sending two
 *    e-mails (and invalidating the first code)
 */
const crypto = require('crypto');
const prisma = require('../config/prisma');
const { sendCodeEmail } = require('./email.service');

const CODE_TTL_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

// email -> timestamp of the last send that is still running
const inFlight = new Map();
const IN_FLIGHT_TTL_MS = 15000;

function newCode() {
  return crypto.randomInt(100000, 999999).toString();
}

function hashCode(code) {
  return crypto.createHash('sha256').update(String(code)).digest('hex');
}

/**
 * Create a new code for an e-mail and deliver it.
 * @returns {{ ok: true, delivered: boolean } | { ok: false, reason: string }}
 */
async function issueCode({ email, userId, title }) {
  const normalizedEmail = String(email).trim().toLowerCase();

  // One send at a time per e-mail (prevents duplicate e-mails).
  const now = Date.now();
  const last = inFlight.get(normalizedEmail);
  if (last && now - last < IN_FLIGHT_TTL_MS) {
    return { ok: false, retryable: true, reason: 'a code was just sent - try again in a moment' };
  }
  inFlight.set(normalizedEmail, now);
  setTimeout(() => inFlight.delete(normalizedEmail), IN_FLIGHT_TTL_MS).unref?.();

  try {
    const code = newCode();
    const codeHash = hashCode(code);

    // The new code is created first and the previous ones are only cancelled
    // AFTER the e-mail went out. If the provider fails (or times out) we
    // delete the new code and the member keeps the code they already had -
    // they are never left with a dead code and no new one.
    const created = await prisma.emailVerificationOtp.create({
      data: {
        email: normalizedEmail,
        otpHash: codeHash,
        expiresAt: new Date(Date.now() + CODE_TTL_MINUTES * 60 * 1000),
        verified: false,
        attempts: 0,
        userId: userId || null,
      },
    });

    const sent = await sendCodeEmail({ to: normalizedEmail, code, title });

    if (!sent.sent) {
      // Roll back: the new code was never delivered, so it must not shadow the
      // old one. The member can still use the code they received before.
      await prisma.emailVerificationOtp
        .delete({ where: { id: created.id } })
        .catch(() => {});
      console.error('[otp] delivery failed:', sent.reason);
      return { ok: false, reason: 'e-mail could not be sent - please try again' };
    }

    // Delivered - now the older codes for this e-mail are cancelled.
    await prisma.emailVerificationOtp.updateMany({
      where: { email: normalizedEmail, verified: false, id: { not: created.id } },
      data: { verified: true },
    });

    return { ok: true, delivered: true, code: IS_PRODUCTION ? undefined : code };
  } catch (err) {
    console.error('[otp] issue failed:', err.message);
    return { ok: false, reason: 'could not create the code - please try again' };
  }
}

/**
 * Verify a submitted code against the stored hash.
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
async function verifyCode({ email, code }) {
  const normalizedEmail = String(email).trim().toLowerCase();
  const otpRecord = await prisma.emailVerificationOtp.findFirst({
    where: { email: normalizedEmail, verified: false, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  });

  if (!otpRecord) {
    return { ok: false, reason: 'الكود مش صالح أو انتهت صلاحيته — اطلب كود جديد' };
  }
  if (otpRecord.attempts >= MAX_ATTEMPTS) {
    return { ok: false, reason: 'محاولات كتير — اطلب كود جديد' };
  }

  const providedHash = hashCode(code);
  const isValid = crypto.timingSafeEqual(Buffer.from(providedHash), Buffer.from(otpRecord.otpHash));
  if (!isValid) {
    await prisma.emailVerificationOtp.update({
      where: { id: otpRecord.id },
      data: { attempts: { increment: 1 } },
    });
    return { ok: false, reason: 'الكود غلط' };
  }

  await prisma.emailVerificationOtp.update({
    where: { id: otpRecord.id },
    data: { verified: true },
  });

  return { ok: true, record: otpRecord };
}

module.exports = { issueCode, verifyCode, newCode, hashCode, CODE_TTL_MINUTES, MAX_ATTEMPTS, IS_PRODUCTION };
