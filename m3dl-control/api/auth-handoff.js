/**
 * GET /api/auth-handoff?ticket=<nonce.hmac>
 * Redeems a main-app handoff ticket into a control session (single-use,
 *5-minute window, HMAC-verified, super_owner role re-checked in the DB).
 * On success ->302 to /dashboard.html with the session cookie set.
 */
const crypto = require('crypto');
const db = require('./_lib/db');
const session = require('./_lib/session');
const audit = require('./_lib/audit');
const { json } = require('./_lib/respond');

function validHmac(secret, nonce, sig) {
  const expected = crypto.createHmac('sha256', secret).update(nonce).digest('hex');
  const a = Buffer.from(String(sig), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function redirect(res, location, status) {
  res.statusCode = status || 302;
  res.setHeader('Location', location);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.end('Redirecting...');
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') { json(res, 405, { success: false, message: 'Method not allowed' }); return; }

  const secret = process.env.CONTROL_HANDOFF_SECRET;
  if (!secret || secret.length < 16) {
    return json(res, 503, { success: false, message: 'Handoff not configured', code: 'NOT_CONFIGURED' });
  }

  const qs = new URLSearchParams((req.url.split('?')[1] || ''));
  const ticket = qs.get('ticket') || '';
  const dot = ticket.indexOf('.');
  if (dot < 1) return redirect(res, '/index.html?err=handoff', 302);

  const nonce = ticket.slice(0, dot);
  const sig = ticket.slice(dot + 1);
  if (!validHmac(secret, nonce, sig)) {
    await audit.append({ adminId: 'anonymous', action: 'auth.handoff.bad_ticket', payload: {}, outcome: 'denied' });
    return redirect(res, '/index.html?err=handoff', 302);
  }

  // single-use + expiry (row deleted whether valid or not)
  const raw = await db.getSetting(`control:nonce:${nonce}`);
  await db.delSetting(`control:nonce:${nonce}`);
  if (!raw) return redirect(res, '/index.html?err=expired', 302);
  let payload;
  try { payload = JSON.parse(raw); } catch (e) { return redirect(res, '/index.html?err=handoff', 302); }
  if (Date.now() > payload.exp) return redirect(res, '/index.html?err=expired', 302);

  // role re-check (defense in depth: role could have changed since minting)
  const user = await db.one('SELECT id, email, role FROM "User" WHERE id = $1', [payload.sub]);
  if (!user || user.role !== 'super_owner') {
    await audit.append({ adminId: payload.sub, adminEmail: payload.email, action: 'auth.handoff.denied_role', payload: {}, outcome: 'denied' });
    return redirect(res, '/index.html?err=role', 302);
  }

  await audit.append({ adminId: user.id, adminEmail: user.email, action: 'auth.handoff.redeemed', payload: { ua: String(req.headers['user-agent'] || '').slice(0, 120) }, outcome: 'ok' });
  session.setCookie(res, await session.issue({ id: user.id, email: user.email, role: 'super_owner' }, session.clientMeta(req)));
  return redirect(res, '/dashboard.html', 302);
};
