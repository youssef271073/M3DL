const { chromium } = require('C:/Users/youssef271073/AppData/Local/Temp/opencode/pwtest/node_modules/playwright-core');

(async () => {
  const b = await chromium.launch({
    executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  });
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
  await c.addInitScript(() => {
    try { localStorage.setItem('token', 'x'); localStorage.setItem('m3dl_user_role', 'trainee'); } catch (e) {}
  });
  await c.route('**/api/**', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, code: 'MAINTENANCE', message: 'صيانة مجدولة — نرفع تحديثات جديدة' }),
    })
  );
  const p = await c.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 120)));
  await p.goto('http://127.0.0.1:8100/trainee-home.html', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(3000);
  const r = await p.evaluate(() => {
    const o = document.getElementById('m3dlMaintOverlay');
    return {
      shown: !!o,
      title: o ? (o.querySelector('h1') || {}).textContent : '',
      hasRetry: !!(o && o.querySelector('#m3dlMaintRetry')),
      text: o ? o.innerText.includes('نرفع تحديثات جديدة') : false, // the custom message the server sent
    };
  });
  console.log(JSON.stringify(r));
  const myErrs = errs.filter((e) => /m3dlMaint|m3dlShowMaintenance/.test(e));
  console.log('pageerrors:', errs.length, '| maintenance:', myErrs.length, errs.slice(0, 2).join(' | '));
  await p.screenshot({ path: 'C:\\Users\\youssef271073\\AppData\\Local\\Temp\\opencode\\shots\\maintenance-screen.png' });
  await b.close();
  console.log(r.shown && r.hasRetry && r.text && myErrs.length === 0 ? 'MAINT SCREEN: PASS' : 'MAINT SCREEN: FAIL');
  process.exit(r.shown && r.hasRetry && r.text && myErrs.length === 0 ? 0 : 1);
})();
