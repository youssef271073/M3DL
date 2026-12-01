/** Active-sessions registry: list, current flag, immediate revoke, revoke-others. */
const http = require('http');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { authenticator } = require('otplib');

const envText = fs.readFileSync(path.join(__dirname, '../m3dl-backend/.env'), 'utf8');
envText.split(/\r?\n/).forEach((line) => {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
});
process.env.CONTROL_SESSION_SECRET = process.env.CONTROL_SESSION_SECRET || 'local-control-secret-0123456789abcdef';

const prisma = require('../m3dl-backend/src/config/prisma');
const authService = require('../m3dl-backend/src/auth/auth.service');

let failures = 0;
const check = (n, c, i) => { console.log(`${c ? 'PASS' : 'FAIL'} - ${n}${i ? ' | ' + i : ''}`); if (!c) failures++; };

const routes = {
  'POST /api/auth-login': require('./lib/handlers/auth-login'),
  'POST /api/auth-enroll': require('./lib/handlers/auth-enroll'),
  'POST /api/auth-verify': require('./lib/handlers/auth-verify'),
  'GET /api/security-sessions': require('./lib/handlers/security-sessions'),
  'DELETE /api/security-sessions': require('./lib/handlers/security-sessions'),
  'POST /api/security-sessions': require('./lib/handlers/security-sessions'),
};
const server = http.createServer((req, res) => {
  const key = `${req.method} ${req.url.split('?')[0]}`;
  let handler = routes[key];
  if (!handler && req.url.split('?')[0].startsWith('/api/security-sessions/')) {
    handler = routes[`${req.method} /api/security-sessions`];
  }
  if (!handler) { res.statusCode = 404; res.end(JSON.stringify({ success: false, message: 'nf' })); return; }
  Promise.resolve().then(() => handler(req, res)).catch((e) => {
    console.error('handler error:', e && e.message);
    if (!res.headersSent) { res.statusCode = 500; res.end(JSON.stringify({ success: false, message: 'srv' })); }
  });
});

function call(port, method, urlPath, body, cookie) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request(
      { host: '127.0.0.1', port, method, path: urlPath,
        headers: Object.assign(
          { 'Content-Type': 'application/json', 'X-Control-Client': 'web', 'X-Forwarded-For': '203.0.113.7', 'User-Agent': 'sess-test/1.0' },
          data ? { 'Content-Length': Buffer.byteLength(data) } : {},
          cookie ? { Cookie: cookie } : {}
        ) },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          let json = null;
          try { json = JSON.parse(raw); } catch (e) {}
          resolve({ status: res.statusCode, headers: res.headers, json });
        });
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

const EMAIL = `ctl-sess-${crypto.randomBytes(3).toString('hex')}@example.com`;
const PW = 'Test1234!';

async function loginFlow(port, email, knownSecret) {
  let r = await call(port, 'POST', '/api/auth-login', { email, password: PW });
  const nonce = r.json.data.nonce;
  let secret = knownSecret;
  if (r.json.data.challenge === 'enroll') {
    r = await call(port, 'POST', '/api/auth-enroll', { nonce });
    secret = decodeURIComponent((r.json.data.otpauthUrl.match(/secret=([^&]+)/) || [])[1] || '');
  }
  r = await call(port, 'POST', '/api/auth-verify', { nonce, code: authenticator.generate(secret) });
  if (r.status !== 200) throw new Error('verify failed: ' + r.status + ' ' + JSON.stringify(r.json));
  return { cookie: (r.headers['set-cookie'] || [])[0].split(';')[0], secret };
}

(async () => {
  let port;
  try {
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    port = server.address().port;
    const supa = await authService.adminCreateUser(EMAIL, PW, { name: 'Sess Test', role: 'super_owner' }, true);
    await prisma.user.create({ data: { supabaseId: supa.id, name: 'Sess Test', email: EMAIL, password: 'supabase-managed', role: 'super_owner', isEmailVerified: true } });

    // two independent sessions (two logins of the SAME enrolled admin)
    const first = await loginFlow(port, EMAIL);
    const second = await loginFlow(port, EMAIL, first.secret);
    const cookie1 = first.cookie;
    const cookie2 = second.cookie;
    check('two sessions issued', !!cookie1 && !!cookie2 && cookie1 !== cookie2);

    let r = await call(port, 'GET', '/api/security-sessions', null, cookie1);
    let list = r.json.data || [];
    const mine = list.filter((s) => s.sub && s.email === EMAIL);
    check('list shows both + current flag on cookie1', r.status === 200 && mine.length === 2 && mine.filter((s) => s.current).length === 1, `total=${list.length} mine=${mine.length}`);
    check('session carries ip + ua from headers', mine.every((s) => s.ip === '203.0.113.7' && String(s.ua).includes('sess-test')), JSON.stringify(mine[0] && { ip: mine[0].ip, ua: mine[0].ua }));

    // identify cookie1's jti (current) and revoke the OTHER one
    const cur = mine.find((s) => s.current);
    const other = mine.find((s) => !s.current);
    r = await call(port, 'DELETE', '/api/security-sessions/' + encodeURIComponent(other.jti), {}, cookie1);
    check('revoke other session ->200', r.status === 200, `status=${r.status}`);

    // cookie2 must now be dead (its registry row is gone)
    r = await call(port, 'GET', '/api/security-sessions', null, cookie2);
    check('revoked session rejected immediately ->401', r.status === 401, `status=${r.status}`);

    // cookie1 still alive
    r = await call(port, 'GET', '/api/security-sessions', null, cookie1);
    check('current session still valid', r.status === 200, `status=${r.status}`);

    // self-revoke guard
    r = await call(port, 'DELETE', '/api/security-sessions/' + encodeURIComponent(cur.jti), {}, cookie1);
    check('cannot revoke current session ->400', r.status === 400, `status=${r.status}`);
  } catch (e) {
    console.log('ERROR', e && e.message);
    failures++;
  } finally {
    server.close();
    await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'control:sess:' }, value: { contains: EMAIL } } });
    await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'control:chal:' }, value: { contains: 'ctl-sess-' } } });
    await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'audit:' }, value: { contains: 'ctl-sess-' } } });
    await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'control:totp' }, value: { contains: EMAIL } } });
    const u = await prisma.user.findUnique({ where: { email: EMAIL }, select: { id: true, supabaseId: true } });
    if (u) { await authService.adminDeleteUser(u.supabaseId).catch(() => {}); await prisma.user.deleteMany({ where: { id: u.id } }); }
    // sweep any leftover sess rows by sub
    await prisma.$disconnect();
    console.log('cleanup done');
    console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILED`);
    process.exit(failures === 0 ? 0 : 1);
  }
})();
