/**
 * POST /api/auth-enroll  { nonce }
 * Step2a (first-time setup): peek the challenge (NOT consumed) and return the
 * TOTP secret + QR data-URL. The user proves possession in /auth-verify.
 */
const qrcode = require('qrcode');
const db = require('./_lib/db');
const totp = require('./_lib/totp');
const { supabase } = require('./_lib/supabase');
const { ok, fail, readBody } = require('./_lib/respond');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'Method not allowed', 'METHOD');
  const body = await readBody(req);
  const nonce = body && String(body.nonce || '');
  if (!nonce) return fail(res, 400, 'nonce is required', 'VALIDATION');

  const raw = await db.getSetting(`control:chal:${nonce}`);
  if (!raw) return fail(res, 400, 'Challenge expired - sign in again', 'CHALLENGE');
  let chal;
  try {
    chal = JSON.parse(raw);
  } catch (e) {
    return fail(res, 400, 'Challenge corrupted', 'CHALLENGE');
  }
  if (Date.now() > chal.exp) return fail(res, 400, 'Challenge expired - sign in again', 'CHALLENGE');

  const enrolled = await totp.getEnrollment(chal.sub);
  if (enrolled) return fail(res, 409, 'Already enrolled', 'ALREADY_ENROLLED');

  const { otpauthUrl } = await totp.startEnroll(chal.sub, chal.email);
  const qr = await qrcode.toDataURL(otpauthUrl, { margin: 1, width: 240 });
  return ok(res, { otpauthUrl, qr }, 'Scan the QR with your authenticator app');
};
