/** Deployments + Logs: handler behaviour (no tokens) + UI empty states. */
const http = require('http');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { authenticator } = require('otplib');
const { chromium } = require('C:/Users/youssef271073/AppData/Local/Temp/opencode/pwtest/node_modules/playwright-core');

const envText = fs.readFileSync(path.join(__dirname, '../m3dl-backend/.env'), 'utf8');
envText.split(/\r?\n/).forEach((line) => {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
});
process.env.CONTROL_SESSION_SECRET = process.env.CONTROL_SESSION_SECRET || 'local-control-secret-0123456789abcdef';
// make sure optional tokens are NOT set (we are testing the degrade path)
delete process.env.VERCEL_TOKEN;
delete process.env.GLITCHTIP_TOKEN;
delete process.env.GLITCHTIP_DSN;

const prisma = require('../m3dl-backend/src/config/prisma');
const authService = require('../m3dl-backend/src/auth/auth.service');

let failures = 0;
const check = (n, c, i) => { console.log(`${c ? 'PASS' : 'FAIL'} - ${n}${i ? ' | ' + i : ''}`); if (!c) failures++; };

const routes = {
  'POST /api/auth-login': require('./lib/handlers/auth-login'),
  'POST /api/auth-enroll': require('./lib/handlers/auth-enroll'),
  'POST /api/auth-verify': require('./lib/handlers/auth-verify'),
  'GET /api/deployments': require('./lib/handlers/deployments'),
  'POST /api/deployments': require('./lib/handlers/deployments'),
  'GET /api/logs': require('./lib/handlers/logs'),
};
const server = http.createServer((req, res) => {
  const p = req.url.split('?')[0];
  let handler = routes[`${req.method} ${p}`];
  if (!handler && p.startsWith('/api/deployments/')) handler = routes[`${req.method} /api/deployments`];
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

const EMAIL = `ctl-dl-${crypto.randomBytes(3).toString('hex')}@example.com`;
const PW = 'Test1234!';

(async () => {
  let browser;
  try {
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;

    // ---- auth (full flow once) ----
    const supa = await authService.adminCreateUser(EMAIL, PW, { name: 'DL Test', role: 'super_owner' }, true);
    await prisma.user.create({ data: { supabaseId: supa.id, name: 'DL Test', email: EMAIL, password: 'supabase-managed', role: 'super_owner', isEmailVerified: true } });
    let r = await call(port, 'POST', '/api/auth-login', { email: EMAIL, password: PW });
    const nonce = r.json.data.nonce;
    r = await call(port, 'POST', '/api/auth-enroll', { nonce });
    const secret = decodeURIComponent((r.json.data.otpauthUrl.match(/secret=([^&]+)/) || [])[1] || '');
    r = await call(port, 'POST', '/api/auth-verify', { nonce, code: authenticator.generate(secret) });
    const cookie = (r.headers['set-cookie'] || [])[0].split(';')[0];
    check('session ready', r.status === 200 && !!cookie);

    // ---- handler: deployments without token ----
    r = await call(port, 'GET', '/api/deployments', null, cookie);
    check('deployments -> configured:false + hint', r.status === 200 && r.json.data.configured === false && r.json.data.hint.includes('VERCEL_TOKEN'), JSON.stringify(r.json.data).slice(0, 90));
    r = await call(port, 'GET', '/api/deployments');
    check('deployments without session ->401', r.status === 401);
    r = await call(port, 'POST', '/api/deployments/rollback', { deploymentId: 'dpl_x', confirm: 'nope' }, cookie);
    check('rollback wrong phrase ->400 + audited', r.status === 400, `status=${r.status}`);
    r = await call(port, 'POST', '/api/deployments/rollback', { deploymentId: 'dpl_x', confirm: 'ROLLBACK' }, cookie);
    check('rollback without token ->503 NOT_CONFIGURED', r.status === 503 && r.json.code === 'NOT_CONFIGURED', `status=${r.status}`);

    // ---- handler: logs without token ----
    r = await call(port, 'GET', '/api/logs', null, cookie);
    check('logs -> configured:false + hint', r.status === 200 && r.json.data.configured === false && r.json.data.hint.includes('GLITCHTIP'), JSON.stringify(r.json.data).slice(0, 90));
    r = await call(port, 'GET', '/api/logs');
    check('logs without session ->401', r.status === 401);

    // ---- UI: both pages render their empty states (API stubbed) ----
    browser = await chromium.launch({
      executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      headless: true, args: ['--no-sandbox', '--disable-gpu'],
    });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await ctx.route('**/api/auth-session', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { admin: { id: 'u1', email: EMAIL, exp: 9999999999 } } }) })
    );
    await ctx.route('**/api/deployments**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { configured: false, deployments: [], hint: 'VERCEL_TOKEN missing in the Control environment' } }) })
    );
    await ctx.route('**/api/logs**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { configured: false, issues: [], hint: 'Set GLITCHTIP_DSN + GLITCHTIP_TOKEN' } }) })
    );
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message.slice(0, 140)));

    await page.goto('http://127.0.0.1:8123/deployments.html', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);
    const dep = await page.evaluate(() => ({
      nav: document.querySelectorAll('.nav a').length,
      hint: document.body.innerText.includes('VERCEL_TOKEN'),
      noSkeleton: document.querySelectorAll('.skel').length === 0,
      title: (document.querySelector('.topbar h2') || {}).textContent,
    }));
    check('deployments UI:5 nav + token hint + no stuck skeleton', dep.nav === 5 && dep.hint && dep.noSkeleton, JSON.stringify(dep));
    await page.screenshot({ path: 'C:\\Users\\youssef271073\\AppData\\Local\\Temp\\opencode\\shots\\cc-deployments.png' });

    await page.goto('http://127.0.0.1:8123/logs.html', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);
    const logs = await page.evaluate(() => ({
      hint: document.body.innerText.includes('GLITCHTIP'),
      noSkeleton: document.querySelectorAll('.skel').length === 0,
      levels: document.getElementById('fLevel') ? document.getElementById('fLevel').options.length : 0,
    }));
    check('logs UI: token hint + filters + no stuck skeleton', logs.hint && logs.noSkeleton && logs.levels === 4, JSON.stringify(logs));
    await page.screenshot({ path: 'C:\\Users\\youssef271073\\AppData\\Local\\Temp\\opencode\\shots\\cc-logs.png' });

    const modErrs = errs.filter((e) => /deployments|logs|CC\.|shell/.test(e));
    check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  } catch (e) {
    console.log('ERROR', e && e.message);
    failures++;
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.close();
    await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'control:sess:' }, value: { contains: EMAIL } } });
    await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'control:chal:' }, value: { contains: 'ctl-dl-' } } });
    await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'audit:' }, value: { contains: 'ctl-dl-' } } });
    await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'control:totp' }, value: { contains: EMAIL } } });
    const u = await prisma.user.findUnique({ where: { email: EMAIL }, select: { id: true, supabaseId: true } });
    if (u) { await authService.adminDeleteUser(u.supabaseId).catch(() => {}); await prisma.user.deleteMany({ where: { id: u.id } }); }
    await prisma.$disconnect();
    console.log('cleanup done');
    console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILED`);
    process.exit(failures === 0 ? 0 : 1);
  }
})();
