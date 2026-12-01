/** E2E: super-owner clicks Command Center in my-profile -> handoff -> control dashboard. */
const { chromium } = require('C:/Users/youssef271073/AppData/Local/Temp/opencode/pwtest/node_modules/playwright-core');
const path = require('path');
const fs = require('fs');

const envText = fs.readFileSync(path.join(__dirname, '../m3dl-backend/.env'), 'utf8');
envText.split(/\r?\n/).forEach((line) => {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
});

const prisma = require('../m3dl-backend/src/config/prisma');
const authService = require('../m3dl-backend/src/auth/auth.service');

let failures = 0;
const check = (n, c, i) => { console.log(`${c ? 'PASS' : 'FAIL'} - ${n}${i ? ' | ' + i : ''}`); if (!c) failures++; };
const rnd = Math.random().toString(36).slice(2, 8);
const EMAIL = `cc-btn-${rnd}@example.com`;
const PW = 'Test1234!';

(async () => {
  let browser;
  try {
    // real super owner + real access token
    const s = await authService.adminCreateUser(EMAIL, PW, { name: 'CC Button', role: 'super_owner' }, true);
    const user = await prisma.user.create({ data: { supabaseId: s.id, name: 'CC Button', email: EMAIL, password: 'supabase-managed', role: 'super_owner', isEmailVerified: true } });
    const session = await authService.signInWithPassword(EMAIL, PW);
    const token = session.accessToken;

    browser = await chromium.launch({
      executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      headless: true,
      args: ['--no-sandbox', '--disable-gpu'],
    });
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
    await ctx.addInitScript(([tok, u]) => {
      try {
        localStorage.setItem('token', tok);
        localStorage.setItem('m3dl_access_token', tok);
        localStorage.setItem('m3dl_user', JSON.stringify(u));
        localStorage.setItem('m3dl_user_role', 'super_owner');
      } catch (e) {}
    }, [token, { id: 'x', role: 'super_owner', name: 'CC Button' }]);

    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message.slice(0, 140)));

    await page.goto('http://127.0.0.1:8100/my-profile.html', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2500);

    const card = await page.evaluate(() => {
      const el = document.getElementById('cmdCenterCard');
      return el ? { visible: getComputedStyle(el).display !== 'none', label: el.textContent.trim() } : null;
    });
    check('Command Center card visible for super owner', card && card.visible && card.label.includes('Command Center'), JSON.stringify(card));

    // click -> expect popup (new tab) to the control handoff URL
    const [popup] = await Promise.all([
      ctx.waitForEvent('page', { timeout: 15000 }),
      page.click('#cmdCenterCard'),
    ]);
    await popup.waitForLoadState('domcontentloaded');
    const purl = popup.url();
    // the ticket URL302-redirects to the dashboard on success, so accept either
    check('popup opens the control app (via handoff)', purl.includes('127.0.0.1:8123') && (purl.includes('handoff') || purl.includes('dashboard')), purl.slice(0, 90));

    // redeem should land on dashboard with a session
    await popup.waitForTimeout(2500);
    const land = popup.url();
    const dash = await popup.evaluate(() => ({
      email: (document.getElementById('adminEmail') || {}).textContent || '',
      sidebar: !!document.querySelector('.sidebar'),
      cards: document.querySelectorAll('.svc-card').length,
    })).catch(() => ({ email: '', sidebar: false, cards: 0 }));
    check('handoff lands on control dashboard', land.includes('dashboard') && dash.sidebar, `url=${land} sidebar=${dash.sidebar} cards=${dash.cards}`);

    const myErrs = errs.filter((e) => /openCommandCenter|M3DLAPI|control-handoff/.test(e));
    check('no button-related page errors', myErrs.length === 0, errs.slice(0, 3).join(' | '));

    await page.screenshot({ path: 'C:\\Users\\youssef271073\\AppData\\Local\\Temp\\opencode\\shots\\cc-button-profile.png' });
  } catch (e) {
    console.log('ERROR', e && e.message);
    failures++;
  } finally {
    if (browser) await browser.close().catch(() => {});
    await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'control:nonce:' } } });
    await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'audit:' }, value: { contains: 'cc-btn-' } } });
    const users = await prisma.user.findMany({ where: { email: { contains: 'cc-btn-' } }, select: { id: true } });
    await prisma.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } });
    for (const u of users) { /* supabase user left - cleaned below */ }
    const all = await prisma.user.findMany({ where: { email: { contains: 'cc-btn-' } }, select: { supabaseId: true } });
    for (const row of all) { await authService.adminDeleteUser(row.supabaseId).catch(() => {}); }
    await prisma.$disconnect();
    console.log('cleanup done');
    console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILED`);
    process.exit(failures === 0 ? 0 : 1);
  }
})();
