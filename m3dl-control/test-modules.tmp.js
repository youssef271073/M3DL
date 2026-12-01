/**
 * E2E smoke of the P1b module endpoints (health, flags, maintenance, audit)
 * against the local DB. Run: node test-modules.tmp.js  (from m3dl-control/)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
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
const check = (n, c, i) => {
  console.log(`${c ? 'PASS' : 'FAIL'} - ${n}${i ? ' | ' + i : ''}`);
  if (!c) failures++;
};

const routes = {
  'POST /api/auth-login': require('./lib/handlers/auth-login'),
  'POST /api/auth-enroll': require('./lib/handlers/auth-enroll'),
  'POST /api/auth-verify': require('./lib/handlers/auth-verify'),
  'GET /api/overview-health': require('./lib/handlers/overview-health'),
  'GET /api/system-flags': require('./lib/handlers/system-flags'),
  'PATCH /api/system-flags': require('./lib/handlers/system-flags'),
  'GET /api/system-maintenance': require('./lib/handlers/system-maintenance'),
  'PUT /api/system-maintenance': require('./lib/handlers/system-maintenance'),
  'GET /api/security-audit': require('./lib/handlers/security-audit'),
};
const server = http.createServer((req, res) => {
  const key = `${req.method} ${req.url.split('?')[0]}`;
  const handler = routes[key];
  if (!handler) {
    res.statusCode = 404;
    res.end(JSON.stringify({ success: false, message: 'not found' }));
    return;
  }
  Promise.resolve()
    .then(() => handler(req, res))
    .catch((e) => {
      console.error('handler error:', e && e.message);
      if (!res.headersSent) { res.statusCode = 500; res.end(JSON.stringify({ success: false, message: 'server error' })); }
    });
});

function call(port, method, urlPath, body, cookie) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request(
      { host: '127.0.0.1', port, method, path: urlPath,
        headers: Object.assign(
          { 'Content-Type': 'application/json', 'X-Control-Client': 'web' },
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

const rnd = crypto.randomBytes(4).toString('hex');
const EMAIL = `ctl-mod-${rnd}@example.com`;
const PW = 'Test1234!';
let flagId = null;

async function cleanup() {
  if (flagId) await prisma.featureFlag.deleteMany({ where: { id: flagId } });
  const u = await prisma.user.findUnique({ where: { email: EMAIL }, select: { id: true } });
  await prisma.appSettings.deleteMany({ where: { key: { in: ['system.maintenance', 'system.maintenance.message', 'system.killswitch', 'control:health:history'] } } });
  if (u) {
    await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'control:chal:' }, value: { contains: u.id } } });
    await prisma.appSettings.deleteMany({ where: { key: { in: [`control:totp:${u.id}`, `control:totp_pending:${u.id}`] } } });
    await prisma.user.deleteMany({ where: { id: u.id } });
  }
  await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'audit:' }, value: { contains: 'ctl-mod-' } } });
  await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'control:rl:' }, value: { contains: 'ctl-mod-' } } });
}

(async () => {
  let port;
  try {
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    port = server.address().port;

    // --- auth: get a control session (login -> enroll -> verify) ---
    const supa = await authService.adminCreateUser(EMAIL, PW, { name: 'CTL Mod', role: 'super_owner', created_by: 'mod-test' }, true);
    await prisma.user.create({ data: { supabaseId: supa.id, name: 'CTL Mod', email: EMAIL, password: 'supabase-managed', role: 'super_owner', isEmailVerified: true } });

    let r = await call(port, 'POST', '/api/auth-login', { email: EMAIL, password: PW });
    const nonce = r.json.data.nonce;
    r = await call(port, 'POST', '/api/auth-enroll', { nonce });
    const secret = decodeURIComponent((r.json.data.otpauthUrl.match(/secret=([^&]+)/) || [])[1] || '');
    r = await call(port, 'POST', '/api/auth-verify', { nonce, code: authenticator.generate(secret) });
    const cookie = (r.headers['set-cookie'] || [])[0].split(';')[0];
    check('session established', r.status === 200 && !!cookie, `status=${r.status}`);

    // --- Module1: Overview health ---
    r = await call(port, 'GET', '/api/overview-health', null, cookie);
    const svc = r.json && r.json.data && r.json.data.services;
    check('health:200 +5 services', r.status === 200 && Array.isArray(svc) && svc.length === 5,
      r.status + ' ' + (svc && svc.map((s) => `${s.name}=${s.status}(${s.ms}ms)`).join(', ')));
    check('health: DB is up', svc && svc.find((s) => s.name === 'Database').status === 'up');
    check('health: history stored', !!(r.json.data.history && r.json.data.history.length >= 1));

    // --- Module4: flags ---
    const flagKey = `ctl_flag_${rnd}`;
    const ins = await prisma.featureFlag.create({ data: { key: flagKey, name: 'CTL Test Flag', description: 'tmp', enabled: false } });
    flagId = ins.id;
    r = await call(port, 'GET', '/api/system-flags', null, cookie);
    check('flags list contains seeded flag', r.status === 200 && (r.json.data || []).some((f) => f.key === flagKey), `status=${r.status}`);
    r = await call(port, 'PATCH', '/api/system-flags', { id: flagId, enabled: true }, cookie);
    check('flag toggle ->200', r.status === 200 && r.json.data.enabled === true, `status=${r.status}`);
    r = await call(port, 'GET', '/api/system-flags', null, cookie);
    check('flag persisted enabled', (r.json.data || []).find((f) => f.key === flagKey).enabled === true);

    // --- Module4: maintenance / kill-switch ---
    r = await call(port, 'GET', '/api/system-maintenance', null, cookie);
    check('switches default off', r.status === 200 && r.json.data.maintenance.enabled === false && r.json.data.killswitch.enabled === false);
    r = await call(port, 'PUT', '/api/system-maintenance', { type: 'maintenance', enabled: true, message: 'x' }, cookie);
    check('maintenance enable w/o phrase ->400', r.status === 400 && r.json.code === 'CONFIRM_REQUIRED', `status=${r.status}`);
    r = await call(port, 'PUT', '/api/system-maintenance', { type: 'killswitch', enabled: true, confirm: 'wrong' }, cookie);
    check('killswitch wrong phrase ->400', r.status === 400, `status=${r.status}`);
    r = await call(port, 'PUT', '/api/system-maintenance', { type: 'maintenance', enabled: true, message: 'نراجع الأنظمة', confirm: 'MAINTENANCE' }, cookie);
    check('maintenance enable + phrase ->200', r.status === 200, `status=${r.status}`);
    r = await call(port, 'GET', '/api/system-maintenance', null, cookie);
    check('maintenance now on + message kept', r.json.data.maintenance.enabled === true && r.json.data.maintenance.message.includes('نراجع'), JSON.stringify(r.json.data.maintenance));
    r = await call(port, 'PUT', '/api/system-maintenance', { type: 'killswitch', enabled: true, confirm: 'STOP M3DL' }, cookie);
    check('killswitch enable + phrase ->200', r.status === 200, `status=${r.status}`);
    r = await call(port, 'PUT', '/api/system-maintenance', { type: 'killswitch', enabled: false }, cookie);
    r = await call(port, 'PUT', '/api/system-maintenance', { type: 'maintenance', enabled: false }, cookie);
    check('both switches disabled again', r.status === 200, `status=${r.status}`);

    // --- Module7: audit ---
    r = await call(port, 'GET', '/api/security-audit?limit=100', null, cookie);
    const items = (r.json.data && r.json.data.items) || [];
    const actions = (r.json.data && r.json.data.actions) || [];
    check('audit lists our actions', r.status === 200 &&
      items.some((i) => i.action === 'system.maintenance.on') &&
      items.some((i) => i.action === 'system.flag.enable') &&
      actions.includes('system.maintenance.on'),
      `status=${r.status} items=${items.length}`);
    check('audit entries carry hash chain', items.every((i) => typeof i.hash === 'string' && i.hash.length === 64));
    r = await call(port, 'GET', '/api/security-audit?action=system.maintenance.on', null, cookie);
    check('audit filter works', r.status === 200 && (r.json.data.items || []).every((i) => i.action === 'system.maintenance.on'));

    // --- unauthenticated access to modules ->401 ---
    r = await call(port, 'GET', '/api/overview-health');
    check('module without session ->401', r.status === 401, `status=${r.status}`);
  } catch (e) {
    console.log('ERROR', e && e.message, e && e.stack && e.stack.split('\n')[1]);
    failures++;
  } finally {
    server.close();
    await cleanup();
    console.log('cleanup done');
    await prisma.$disconnect();
    console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILED`);
    process.exit(failures === 0 ? 0 : 1);
  }
})();
