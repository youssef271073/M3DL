/**
 * P1c acceptance: full UI flow with a real local API + static server.
 * intro -> login -> enroll(TOTP) -> recovery -> dashboard -> system -> security.
 * Run: node ui-flow.tmp.js
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { chromium } = require('C:/Users/youssef271073/AppData/Local/Temp/opencode/pwtest/node_modules/playwright-core');
const { authenticator } = require('otplib');

const envText = fs.readFileSync(path.join(__dirname, '../m3dl-backend/.env'), 'utf8');
envText.split(/\r?\n/).forEach((line) => {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
});
process.env.CONTROL_SESSION_SECRET = process.env.CONTROL_SESSION_SECRET || 'local-control-secret-0123456789abcdef';

const prisma = require('../m3dl-backend/src/config/prisma');
const authService = require('../m3dl-backend/src/auth/auth.service');

const PUBLIC = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };

// --- api harness (control handlers) ---
const apiRoutes = {
  'POST /api/auth-login': require('./lib/handlers/auth-login'),
  'POST /api/auth-enroll': require('./lib/handlers/auth-enroll'),
  'POST /api/auth-verify': require('./lib/handlers/auth-verify'),
  'POST /api/auth-logout': require('./lib/handlers/auth-logout'),
  'GET /api/auth-session': require('./lib/handlers/auth-session'),
  'GET /api/overview-health': require('./lib/handlers/overview-health'),
  'GET /api/system-flags': require('./lib/handlers/system-flags'),
  'PATCH /api/system-flags': require('./lib/handlers/system-flags'),
  'GET /api/system-maintenance': require('./lib/handlers/system-maintenance'),
  'PUT /api/system-maintenance': require('./lib/handlers/system-maintenance'),
  'GET /api/security-audit': require('./lib/handlers/security-audit'),
};
const apiServer = http.createServer((req, res) => {
  const key = `${req.method} ${req.url.split('?')[0]}`;
  const h = apiRoutes[key];
  if (!h) { res.statusCode = 404; res.end(JSON.stringify({ success: false, message: 'nf' })); return; }
  Promise.resolve().then(() => h(req, res)).catch((e) => {
    console.error('api error:', e && e.message);
    if (!res.headersSent) { res.statusCode = 500; res.end(JSON.stringify({ success: false, message: 'srv' })); }
  });
});

// --- static server with /api proxy ---
const webServer = http.createServer((req, res) => {
  const urlPath = req.url.split('?')[0];
  if (urlPath.startsWith('/api/')) {
    const proxied = http.request({ host: '127.0.0.1', port: apiServer.address().port, method: req.method, path: req.url, headers: req.headers }, (r) => {
      res.writeHead(r.statusCode, r.headers);
      r.pipe(res);
    });
    proxied.on('error', () => { res.statusCode = 502; res.end(); });
    req.pipe(proxied);
    return;
  }
  let p = urlPath === '/' ? '/index.html' : urlPath;
  const file = path.join(PUBLIC, p);
  if (!file.startsWith(PUBLIC)) { res.statusCode = 403; return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.statusCode = 404; return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

let failures = 0;
const check = (n, c, i) => { console.log(`${c ? 'PASS' : 'FAIL'} - ${n}${i ? ' | ' + i : ''}`); if (!c) failures++; };
const rnd = crypto.randomBytes(4).toString('hex');
const EMAIL = `ctl-ui-${rnd}@example.com`;
const PW = 'Test1234!';

async function cleanup() {
  const u = await prisma.user.findUnique({ where: { email: EMAIL }, select: { id: true } });
  await prisma.appSettings.deleteMany({ where: { key: { in: ['system.maintenance', 'system.maintenance.message', 'system.killswitch', 'control:health:history'] } } });
  if (u) {
    await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'control:chal:' }, value: { contains: u.id } } });
    await prisma.appSettings.deleteMany({ where: { key: { in: [`control:totp:${u.id}`, `control:totp_pending:${u.id}`] } } });
    await prisma.user.deleteMany({ where: { id: u.id } });
  }
  await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'audit:' }, value: { contains: 'ctl-ui-' } } });
  await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'control:rl:' }, value: { contains: 'ctl-ui-' } } });
}

(async () => {
  let browser;
  try {
    await new Promise((r) => apiServer.listen(0, '127.0.0.1', r));
    await new Promise((r) => webServer.listen(0, '127.0.0.1', r));
    const port = webServer.address().port;
    const BASE = `http://127.0.0.1:${port}`;

    const supa = await authService.adminCreateUser(EMAIL, PW, { name: 'CTL UI', role: 'super_owner', created_by: 'ui-test' }, true);
    await prisma.user.create({ data: { supabaseId: supa.id, name: 'CTL UI', email: EMAIL, password: 'supabase-managed', role: 'super_owner', isEmailVerified: true } });

    browser = await chromium.launch({
      executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      headless: true,
      args: ['--no-sandbox', '--disable-gpu'],
    });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
    const shot = (n) => page.screenshot({ path: `C:\\Users\\youssef271073\\AppData\\Local\\Temp\\opencode\\shots\\cc-${n}.png` });

    // ----1) intro animation ----
    await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    const intro = await page.evaluate(() => ({
      overlay: !!document.getElementById('introOverlay'),
      logo: !!document.getElementById('introLogo'),
      anim: document.getElementById('introLogo') ? getComputedStyle(document.getElementById('introLogo')).animationName : '',
    }));
    check('intro overlay + logo fly animation', intro.overlay && intro.logo && intro.anim === 'logoFly', JSON.stringify(intro));
    await shot('1-intro');
    await page.waitForTimeout(2100);
    const introDone = await page.evaluate(() => !document.getElementById('introOverlay'));
    check('intro completes (overlay removed)', introDone);

    // ----2) login -> enroll ----
    await page.fill('#email', EMAIL);
    await page.fill('#password', PW);
    await page.click('#loginBtn');
    await page.waitForSelector('#stepEnroll.active', { timeout: 8000 });
    const qr = await page.evaluate(() => ({ src: (document.getElementById('qrImg').src || '').slice(0, 20), secret: document.getElementById('secretTxt').textContent }));
    check('enrollment step with QR', qr.src.startsWith('data:image') && qr.secret.length >= 16, `secretLen=${qr.secret.length}`);
    await shot('2-enroll');

    const code = authenticator.generate(qr.secret);
    await page.fill('#enrollCode', code);
    await page.waitForSelector('#stepRecovery.active', { timeout: 8000 });
    const recCount = await page.evaluate(() => document.querySelectorAll('#recoveryGrid code').length);
    check('recovery codes step (10)', recCount === 10, `count=${recCount}`);
    await shot('3-recovery');
    await page.click('#recoveryBtn');

    // ----3) dashboard / overview ----
    await page.waitForSelector('.svc-card', { timeout: 12000 });
    await page.waitForTimeout(400);
    const dash = await page.evaluate(() => ({
      url: location.pathname,
      cards: document.querySelectorAll('.svc-card').length,
      hero: (document.getElementById('heroTitle') || {}).textContent,
      spark: !!document.querySelector('#sparkWrap svg'),
      sidebar: !!document.querySelector('.sidebar .nav a.active'),
      email: (document.getElementById('adminEmail') || {}).textContent,
    }));
    check('dashboard:5 cards + hero + spark + sidebar', dash.url.includes('dashboard') && dash.cards === 5 && !!dash.hero && dash.spark && dash.sidebar, JSON.stringify(dash).slice(0, 150));
    check('admin email in topbar', dash.email === EMAIL);
    await shot('4-dashboard');

    // ----4) system page ----
    await page.click('.nav a[href="system.html"]');
    await page.waitForSelector('#rowMaintenance', { timeout: 8000 });
    const sys = await page.evaluate(() => ({
      toggles: document.querySelectorAll('.toggle').length,
      flags: document.querySelectorAll('.flag-row').length + document.getElementById('flagsList').textContent.includes('لا توجد'),
      badges: document.getElementById('badgeMaintenance').textContent,
    }));
    check('system page renders switches', sys.toggles >= 2 && sys.badges === 'متوقف', JSON.stringify(sys));
    await shot('5-system');

    // confirm modal flow: toggle maintenance -> modal -> phrase gating
    await page.click('#rowMaintenance .track');
    await page.waitForSelector('#confirmOverlay.show', { timeout: 4000 });
    const gate1 = await page.evaluate(() => document.getElementById('cfConfirm').disabled);
    await page.fill('#cfPhrase', 'WRONG');
    const gate2 = await page.evaluate(() => document.getElementById('cfConfirm').disabled);
    await page.fill('#cfPhrase', 'MAINTENANCE');
    await page.fill('#cfMessage', 'صيانة تجريبية');
    const gate3 = await page.evaluate(() => document.getElementById('cfConfirm').disabled);
    check('confirm gating: empty/wrong disabled, right enabled', gate1 === true && gate2 === true && gate3 === false);
    await shot('6-confirm');
    await page.click('#cfConfirm');
    await page.waitForTimeout(900);
    const maintOn = await page.evaluate(() => document.getElementById('rowMaintenance').classList.contains('on'));
    check('maintenance applied + row state', maintOn);
    // turn it back off (no phrase needed)
    await page.click('#rowMaintenance .track');
    await page.waitForSelector('#confirmOverlay.show', { timeout: 4000 });
    await page.fill('#cfPhrase', 'MAINTENANCE');
    await page.click('#cfConfirm');
    await page.waitForTimeout(700);

    // ----5) security page ----
    await page.click('.nav a[href="security.html"]');
    await page.waitForSelector('.tl-item', { timeout: 8000 });
    const sec = await page.evaluate(() => ({
      items: document.querySelectorAll('.tl-item').length,
      denied: document.querySelectorAll('.tl-item.denied').length,
      chips: document.querySelectorAll('.chip[data-outcome]').length,
      actions: document.getElementById('fAction').options.length,
      hasToggle: !!document.querySelector('.tl-more'),
    }));
    check('security timeline + filters', sec.items > 0 && sec.chips === 3 && sec.actions > 1 && sec.hasToggle, JSON.stringify(sec));
    // expand a payload
    await page.click('.tl-more');
    await page.waitForTimeout(300);
    const open = await page.evaluate(() => document.querySelectorAll('.tl-item.open').length);
    check('payload expands', open >= 1);
    await shot('7-security');

    const modErrs = errs.filter((e) => /CC\.|api\.js|shell\.js|login\.js|overview|system\.js|security/.test(e));
    check('zero page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  } catch (e) {
    console.log('ERROR', e && e.message, e && e.stack && e.stack.split('\n')[1]);
    failures++;
  } finally {
    if (browser) await browser.close().catch(() => {});
    apiServer.close();
    webServer.close();
    await cleanup();
    console.log('cleanup done');
    await prisma.$disconnect();
    console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILED`);
    process.exit(failures === 0 ? 0 : 1);
  }
})();
