/**
 * POST /api/auth-login  { email, password }
 * Step1 of control auth:
 *   - lockout check (5 fails /15min ->30min lock)
 *   - Supabase password verification (same auth project as the app)
 *   - STRICT role gate: only role = 'super_owner' may ever enter
 *   - returns a5-min single-use challenge:
 *       { challenge: 'totp',    nonce }  -> user already enrolled2FA
 *       { challenge: 'enroll',  nonce }  -> must set up2FA first (enforced)
 */
const { supabase } = require('./_lib/supabase');
const db = require('./_lib/db');
const totp = require('./_lib/totp');
const ratelimit = require('./_lib/ratelimit');
const audit = require('./_lib/audit');
const { ok, fail, readBody } = require('./_lib/respond');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'Method not allowed', 'METHOD');

  const body = await readBody(req);
  if (!body) return fail(res, 400, 'Invalid JSON body', 'VALIDATION');
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!email || !password) return fail(res, 400, 'Email and password are required', 'VALIDATION');

  // lockout
  const rl = await ratelimit.check(email);
  if (rl.locked) {
    await audit.append({ adminId: 'anonymous', action: 'auth.login.locked', payload: { email }, outcome: 'denied' });
    return fail(res, 423, `Too many attempts - locked until ${rl.until}`, 'LOCKED');
  }

  // password verification via Supabase Auth
  let supaUser;
  try {
    const { data, error } = await supabase().auth.signInWithPassword({ email, password });
    if (error || !data || !data.user) {
      await ratelimit.recordFailure(email);
      await audit.append({ adminId: 'anonymous', action: 'auth.login.failed', payload: { email }, outcome: 'denied' });
      return fail(res, 401, 'Invalid email or password', 'BAD_CREDENTIALS');
    }
    supaUser = data.user;
  } catch (e) {
    return fail(res, 502, 'Authentication service unavailable', 'AUTH_DOWN');
  }

  // resolve M3DL user + STRICT role gate
  let user = await db.one('SELECT id, email, name, role, "supabaseId" FROM "User" WHERE "supabaseId" = $1', [supaUser.id]);
  if (!user) user = await db.one('SELECT id, email, name, role, "supabaseId" FROM "User" WHERE lower(email) = $1', [email]);
  if (!user) {
    await audit.append({ adminId: 'anonymous', action: 'auth.login.no_account', payload: { email }, outcome: 'denied' });
    return fail(res, 403, 'No M3DL account for this credential', 'NO_ACCOUNT');
  }
  if (user.role !== 'super_owner') {
    await ratelimit.recordFailure(email); // wrong-privilege attempts count as failures
    await audit.append({ adminId: user.id, adminEmail: user.email, action: 'auth.login.denied_role', payload: { role: user.role }, outcome: 'denied' });
    return fail(res, 403, 'Command Center is restricted to Super Owner accounts', 'NOT_SUPER_OWNER');
  }

  await ratelimit.clear(email);

  //2FA: challenge or forced enrollment
  const enrolled = await totp.getEnrollment(user.id);
  const nonce = await totp.createChallenge(user.id, user.email);
  if (enrolled) {
    await audit.append({ adminId: user.id, adminEmail: user.email, action: 'auth.login.challenge', payload: {}, outcome: 'ok' });
    return ok(res, { challenge: 'totp', nonce, email: user.email }, 'Verification code required');
  }
  await audit.append({ adminId: user.id, adminEmail: user.email, action: 'auth.login.enroll_required', payload: {}, outcome: 'ok' });
  return ok(res, { challenge: 'enroll', nonce, email: user.email }, 'Two-factor setup required');
};
