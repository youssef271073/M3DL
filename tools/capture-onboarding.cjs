// Offline marketing captures of the real HTML layouts with synthetic demo data.
// No application bootstrap, .env, Auth, DB, or external requests. Requires a
// separately installed Playwright via PLAYWRIGHT_MODULE and local Edge.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const sharp = require('../m3dl-website/node_modules/sharp');
const root = path.resolve(__dirname, '../www');
const output = path.join(root, 'assets/onboarding/iphone');
const pages = {
  welcome: 'login-trainee.html', dashboard: 'trainee-home.html',
  diet: 'trainee-diet.html', chat: 'trainee-chat.html',
  workouts: 'trainee-workout.html', store: 'trainee-store.html',
  'coach-trainees': 'coach-trainees.html', 'coach-progress': 'coach-progress.html',
  'coach-messages': 'coach-messages.html', owner: 'owner-home.html',
  'owner-charts': 'owner-charts.html', 'owner-team': 'owner-coaches.html',
};
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' };
async function main() {
  const server = http.createServer((req,res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.resolve(root, '.' + pathname);
    if (!file.startsWith(root + path.sep) || !types[path.extname(file)]) { res.writeHead(404); return res.end(); }
    try {
      let data = fs.readFileSync(file);
      if (file.endsWith('.html')) data = data.toString().replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
      res.setHeader('Content-Type', types[path.extname(file)]); res.end(data);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    // 440x956 CSS screen, with 62px status safe area + 34px home safe area
    // supplied by the phone frame. Capture the remaining app content at 2x.
    const context = await browser.newContext({ viewport: { width: 440, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    await context.route('**/*', route => route.request().url().startsWith(base + '/') ? route.continue() : route.abort());
    const page = await context.newPage();
    fs.mkdirSync(output, { recursive: true });
    for (const [name, source] of Object.entries(pages)) {
      await page.goto(base + '/' + source, { waitUntil: 'networkidle' });
      await page.addStyleTag({ content: '*{animation:none!important;transition:none!important} body{padding-top:0!important} .skeleton-pulse,.loading-state,#homeSkeleton,#dietLoadingState{display:none!important} #homeContent{display:block!important} .page-container,.coach-page,.owner-page{padding-top:16px!important} .toast-container{display:none!important}' });
      await page.evaluate(name => {
        const text = (id,value) => { const e=document.getElementById(id); if(e)e.textContent=value; };
        const card = (title,detail) => `<div style="padding:18px;margin:10px 0;border:1px solid #334155;border-radius:16px;background:#101d36;color:#fff;text-align:right"><strong>${title}</strong><p style="color:#b4c6e2;margin-top:8px;font-size:13px">${detail}</p></div>`;
        const list = (id,html) => { const e=document.getElementById(id);if(e)e.innerHTML=html; };
        const values = {homeFirstName:'أحمد',heroMainText:'خطتك جاهزة — خطوة جديدة نحو هدفك',todayCalories:'1,840',todayWater:'2 لتر',todayWorkout:'تمرين اليوم',todayGoal:'بناء العضلات',currentGymName:'جيم معضل — عرض تجريبي',ownerWelcome:'أهلاً بك في لوحة الجيم',coachesCount:'6',traineesCount:'48',activeSubsCount:'42',totalRevenueDisplay:'18,600 ج.م',gymLocation:'القاهرة',gymPhone:'بيانات تجريبية',gymEmail:'demo@example.test',gymCode:'DEMO',totalTrainees:'48',activeTrainees:'42',expiredTrainees:'6',totalCoaches:'6',totalDiscounts:'3',volunteerCoaches:'2',assignedCoaches:'4',featuredCoaches:'2',inactiveCoaches:'0',dietHeroText:'خطة وجبات يومية — بيانات توضيحية',dietDayTypeText:'يوم تمرين',dietDayTitleText:'خطة اليوم'};
        Object.entries(values).forEach(([id,value])=>text(id,value));
        if(name==='diet') { const e=document.getElementById('dietMainContent');if(e)e.style.display='block'; }
        list('traineesGrid',card('أحمد — بناء العضلات','خطة تدريب • متابعة أسبوعية')+card('محمود — تحسين اللياقة','الاشتراك نشط • متابعة التغذية'));
        list('progressGrid',card('أحمد — تقدم منتظم','آخر تسجيل: اليوم • 4 حصص هذا الأسبوع')+card('محمود — متابعة الوزن','الوزن المسجل: 78 كجم'));
        list('coachesList',card('كابتن أحمد','تدريب مقاومة • مدرب الجيم')+card('كابتن محمود','لياقة بدنية • متاح للمتابعة'));
        list('chatList',card('كابتن أحمد','خطتك جاهزة، جاهز نبدأ؟')+card('فريق الجيم','مرحباً بك في معضل'));
        text('chatWithName','كابتن أحمد');text('chatWithRole','مدربك');text('chatWithStatus','محادثة تجريبية');
        list('chatMessages',card('أهلاً يا كابتن 👋','ممكن نراجع خطة الأسبوع؟')+card('أكيد، نراجع تقدمك سوا','سجّل تمرين النهارده ونكمل المتابعة'));
        // Small persistent label makes synthetic data explicit in every capture.
        const label=document.createElement('div');label.textContent='معضل · بيانات توضيحية';
        label.style.cssText='position:fixed;bottom:8px;left:12px;z-index:99999;padding:4px 9px;border-radius:20px;background:#08101fe8;color:#c4d3ec;font:10px sans-serif;pointer-events:none';document.body.append(label);
      }, name);
      await page.evaluate(() => document.fonts.ready);
      const image = await page.screenshot({ fullPage: false });
      await sharp(image).webp({ quality: 76, effort: 6 }).toFile(path.join(output, name + '.webp'));
      console.log(`${name}: ${Math.round(fs.statSync(path.join(output,name+'.webp')).size/1024)} KB`);
    }
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
}
main().catch(e => { console.error(e); process.exitCode=1; });
