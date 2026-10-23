const crypto = require('crypto');
const prisma = require('../config/prisma');
const { sendCodeEmail } = require('./email.service');

const CODE_TTL_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const SEND_COOLDOWN_MS = 60000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const PURPOSES = new Set(['email_verification', 'password_reset', 'coach_invite']);
const newCode = () => crypto.randomInt(100000, 1000000).toString();
const hashCode = code => crypto.createHash('sha256').update(String(code)).digest('hex');

function scope(email, purpose) {
  if (!PURPOSES.has(purpose)) throw new Error('Invalid OTP purpose');
  // IDs are TEXT in the existing schema. Prefixing them scopes challenges
  // without a migration; legacy unscoped challenges are deliberately rejected.
  return { email: String(email).trim().toLowerCase(), id: { startsWith: `${purpose}:` } };
}

async function locked(email, work) {
  return prisma.$transaction(async tx => {
    // Transaction-scoped locks work with transaction poolers and all instances.
    // No network I/O is performed while holding this lock.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`otp:${email}`}, 0))::text`;
    return work(tx);
  });
}

async function issueCode({ email, userId, title, purpose = 'email_verification' }) {
  const where = scope(email, purpose);
  const code = newCode();
  try {
    const created = await locked(where.email, async tx => {
      const latest = await tx.emailVerificationOtp.findFirst({ where, orderBy: { createdAt: 'desc' } });
      if (latest && Date.now() - latest.createdAt.getTime() < SEND_COOLDOWN_MS) return null;
      // Pending records are unusable (verified=true). They retain the shared
      // cooldown even on failure/crash; we never need a cleanup to stay safe.
      return tx.emailVerificationOtp.create({ data: {
        id: `${purpose}:${crypto.randomUUID()}`, email: where.email,
        otpHash: hashCode(code), expiresAt: new Date(Date.now() + CODE_TTL_MINUTES * 60000),
        verified: true, attempts: 0, userId: userId || null,
      } });
    });
    if (!created) return { ok: false, retryable: true, reason: 'a code was just requested - try again in a minute' };

    const sent = await sendCodeEmail({ to: where.email, code, title });
    if (!sent.sent) return { ok: false, reason: 'e-mail could not be sent - please try again' };

    const activated = await locked(where.email, async tx => {
      const latest = await tx.emailVerificationOtp.findFirst({ where, orderBy: { createdAt: 'desc' } });
      // A late response must never invalidate a more recent challenge.
      if (latest?.id !== created.id || created.expiresAt <= new Date()) return false;
      await tx.emailVerificationOtp.updateMany({ where: { ...where, verified: false }, data: { verified: true } });
      await tx.emailVerificationOtp.update({ where: { id: created.id }, data: { verified: false } });
      return true;
    });
    return activated ? { ok: true, delivered: true } : { ok: false, reason: 'please request a new code' };
  } catch {
    console.error('[otp] issue failed');
    return { ok: false, reason: 'could not create the code - please try again' };
  }
}

async function verifyCode({ email, code, purpose = 'email_verification', createResetToken = false }) {
  const where = scope(email, purpose);
  if (!/^\d{6}$/.test(String(code))) return { ok: false, reason: 'الكود غير صالح' };
  if (createResetToken && purpose !== 'password_reset') throw new Error('Invalid reset purpose');
  return locked(where.email, async tx => {
    const record = await tx.emailVerificationOtp.findFirst({
      where: { ...where, verified: false, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' },
    });
    if (!record) return { ok: false, reason: 'الكود مش صالح أو انتهت صلاحيته — اطلب كود جديد' };
    if (record.attempts >= MAX_ATTEMPTS) return { ok: false, reason: 'محاولات كتير — اطلب كود جديد' };
    const valid = crypto.timingSafeEqual(Buffer.from(hashCode(code)), Buffer.from(record.otpHash));
    if (!valid) {
      await tx.emailVerificationOtp.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });
      return { ok: false, reason: 'الكود غلط' };
    }
    const resetToken = createResetToken ? crypto.randomBytes(32).toString('base64url') : null;
    await tx.emailVerificationOtp.update({ where: { id: record.id }, data: {
      verified: true,
      ...(resetToken ? { otpHash: `reset:${hashCode(resetToken)}`, expiresAt: new Date(Date.now() + CODE_TTL_MINUTES * 60000) } : {}),
    } });
    return { ok: true, record, ...(resetToken ? { resetToken } : {}) };
  });
}

async function consumeResetToken(token) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(String(token))) return null;
  const otpHash = `reset:${hashCode(token)}`;
  const record = await prisma.emailVerificationOtp.findFirst({ where: {
    id: { startsWith: 'password_reset:' }, otpHash, verified: true, expiresAt: { gt: new Date() },
  } });
  if (!record) return null;
  // Consume BEFORE the external password change. On an ambiguous Auth failure
  // the member requests a fresh code, rather than replaying the capability.
  const consumed = await prisma.emailVerificationOtp.deleteMany({ where: {
    id: record.id, otpHash, verified: true, expiresAt: { gt: new Date() },
  } });
  return consumed.count === 1 ? record : null;
}

module.exports = { issueCode, verifyCode, consumeResetToken, newCode, hashCode, CODE_TTL_MINUTES, MAX_ATTEMPTS, IS_PRODUCTION };
