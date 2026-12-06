/**
 * Logs module - LIVE GlitchTip path (real DSN + token).
 * Verifies the GlitchTip 7 fixes end-to-end:
 *   - resolves org slug from GET /projects/ (no GET /issues/)
 *   - /organizations/{org}/issues/ with sort=count (not "freq")
 *   - level: + text search filters actually match
 *   - session gate still401s
 */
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
// LIVE credentials live in m3dl-control/.env (gitignored) - never inline.
const localEnv = path.join(__dirname, '.env');
if (fs.existsSync(localEnv)) {
  fs.readFileSync(localEnv, 'utf8').split(/\r?\n/).forEach((line) => {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  });
}
if (!process.env.GLITCHTIP_DSN || !process.env.GLITCHTIP_TOKEN) {
  console.log('FAIL - GLITCHTIP_DSN/GLITCHTIP_TOKEN missing (put them in m3dl-control/.env)');
  process.exit(1);
}

const prisma = require('../m3dl-backend/src/config/prisma');
const authService = require('../m3dl-backend/src/auth/auth.service');

let failures = 0;
const check = (n, c, i) => { console.log(`${c ? 'PASS' : 'FAIL'} - ${n}${i ? ' | ' + i : ''}`); if (!c) failures++; };

const routes = {
  'POST /api/auth-login': require('./lib/handlers/auth-login'),
  'POST /api/auth-enroll': require('./lib/handlers/auth-enroll'),
  'POST /api/auth-verify': require('./lib/handlers/auth-verify'),
  'GET /api/logs': require('./lib/handlers/logs'),
};
const server = http.createServer((req, res) => {
  const p = req.url.split('?')[0];
  const handler = routes[`${req.method} ${p}`];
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
        headers: Object.assign({ 'Content-Type': 'application/json', 'X-Control-Client': 'web' },
          data ? { 'Content-Length': Buffer.byteLength(data) } : {},
          cookie ? { Cookie: cookie } : {}) },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => { let j = null; try { j = JSON.parse(raw); } catch (e) {} resolve({ status: res.statusCode, headers: res.headers, json: j }); });
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

const EMAIL = `ctl-lv-${crypto.randomBytes(3).toString('hex')}@example.com`;
const PW = 'Test1234!';

(async () => {
  try {
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;

    // ---- full login + 2FA (same as the other suites) ----
    const supa = await authService.adminCreateUser(EMAIL, PW, { name: 'LV Test', role: 'super_owner' }, true);
    await prisma.user.create({ data: { supabaseId: supa.id, name: 'LV Test', email: EMAIL, password: 'supabase-managed', role: 'super_owner', isEmailVerified: true } });
    let r = await call(port, 'POST', '/api/auth-login', { email: EMAIL, password: PW });
    const nonce = r.json.data.nonce;
    r = await call(port, 'POST', '/api/auth-enroll', { nonce });
    const secret = decodeURIComponent((r.json.data.otpauthUrl.match(/secret=([^&]+)/) || [])[1] || '');
    r = await call(port, 'POST', '/api/auth-verify', { nonce, code: authenticator.generate(secret) });
    const cookie = (r.headers['set-cookie'] || [])[0].split(';')[0];
    check('session ready', r.status === 200 && !!cookie);

    // ---- no session ->401 ----
    r = await call(port, 'GET', '/api/logs');
    check('logs without session ->401', r.status === 401, `status=${r.status}`);

    // ---- LIVE: configured + real issues from GlitchTip 7 ----
    r = await call(port, 'GET', '/api/logs?limit=25', null, cookie);
    const d = (r.json && r.json.data) || {};
    check('configured:true', r.status === 200 && d.configured === true, JSON.stringify(d).slice(0, 140));
    check('no api error', !d.error, d.error || '');
    check('has issues (selftest event)', Array.isArray(d.issues) && d.issues.length >= 1, `count=${d.issues && d.issues.length}`);
    const first = (d.issues || [])[0] || {};
    check('issue shape mapped', !!first.shortId && !!first.title && first.count !== undefined && !!first.url,
      JSON.stringify({ shortId: first.shortId, title: String(first.title).slice(0, 50), count: first.count }));
    check('project id returned', d.project === '30316', `project=${d.project}`);

    // ---- text search ----
    r = await call(port, 'GET', '/api/logs?query=SELFTEST', null, cookie);
    const s = (r.json && r.json.data) || {};
    check('text search matches', !s.error && s.issues.length >= 1 && /SELFTEST/.test(s.issues[0].title),
      JSON.stringify(s.issues && s.issues[0] && s.issues[0].title));

    // ---- level filter ----
    r = await call(port, 'GET', '/api/logs?level=error', null, cookie);
    const l = (r.json && r.json.data) || {};
    check('level:error matches', !l.error && l.issues.length >= 1, `n=${l.issues && l.issues.length} err=${l.error || '-'}`);

    // ---- nonsense search: must be a clean empty list, not an error ----
    r = await call(port, 'GET', '/api/logs?query=zzz_no_such_error_zzz', null, cookie);
    const z = (r.json && r.json.data) || {};
    check('unknown query -> empty + no error', !z.error && Array.isArray(z.issues) && z.issues.length === 0,
      JSON.stringify(z).slice(0, 120));
  } catch (e) {
    console.log('ERROR', e && e.message);
    failures++;
  } finally {
    server.close();
    await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'control:sess:' }, value: { contains: EMAIL } } });
    await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'control:chal:' }, value: { contains: 'ctl-lv-' } } });
    await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'audit:' }, value: { contains: 'ctl-lv-' } } });
    await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'control:totp' }, value: { contains: EMAIL } } });
    const u = await prisma.user.findUnique({ where: { email: EMAIL }, select: { id: true, supabaseId: true } });
    if (u) { await authService.adminDeleteUser(u.supabaseId).catch(() => {}); await prisma.user.deleteMany({ where: { id: u.id } }); }
    await prisma.$disconnect();
    console.log('cleanup done');
    console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILED`);
    process.exit(failures === 0 ? 0 : 1);
  }
})();
