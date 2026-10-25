// Offline captures of the real HTML pages used by the first-open onboarding
// slideshow (www/onboarding.html), with synthetic demo data. No application
// bootstrap, .env, Auth, DB, or external requests. Needs a separately installed
// Playwright via PLAYWRIGHT_MODULE plus local Edge.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const sharp = require('../m3dl-website/node_modules/sharp');
const root = path.resolve(__dirname, '../www');
const output = path.join(root, 'assets/onboarding/iphone');

// Only the pages referenced by onboarding.html (intro + role slides).
const pages = {
  welcome: 'login-trainee.html',
  dashboard: 'trainee-home.html',
  diet: 'trainee-diet.html',
  chat: 'trainee-chat.html',
  workouts: 'trainee-workout.html',
  store: 'trainee-store.html',
  'coach-trainees': 'coach-trainees.html',
  'coach-progress': 'coach-progress.html',
  'coach-messages': 'coach-messages.html',
  owner: 'owner-home.html',
  'owner-charts': 'owner-charts.html',
  'owner-team': 'owner-coaches.html',
};

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff',
};

// Entrance animations start at opacity:0 and are intentionally frozen here, so
// every animated container has to be forced back to its final visible state.
const settleCss = `
  * { animation: none !important; transition: none !important; }
  body { padding-top: 0 !important; }
  .skeleton, .skeleton-pulse, .skeleton-card, .skeleton-line, .skeleton-product,
  .skeleton-image, .skeleton-text, .skeleton-price, .loading-state, .m3dl-spinner,
  .workout-loading, .diet-loading, .typing-indicator,
  #homeSkeleton, #dietLoadingState, #workoutLoading { display: none !important; }
  #homeContent, #dietMainContent, #workoutMainContent { display: block !important; }
  .auth-page .page-shell, .auth-page .hero, .auth-page .main-grid,
  .auth-page .panel, .page-shell { opacity: 1 !important; transform: none !important; }
  .page-container, .coach-page, .owner-page { padding-top: 16px !important; }
  .toast-container, .offline-indicator, .offline-badge,
  .po-modal { display: none !important; }
`;

async function main() {
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.resolve(root, '.' + pathname.split('/').join(path.sep));
    const rel = path.relative(root, file);
    if (rel.startsWith('..') || path.isAbsolute(rel) || !types[path.extname(file).toLowerCase()]) {
      res.writeHead(404); return res.end();
    }
    try {
      let data = fs.readFileSync(file);
      // Static markup only: no fetches, no auth redirects, no timers.
      if (file.endsWith('.html')) data = data.toString().replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
      res.setHeader('Content-Type', types[path.extname(file).toLowerCase()]);
      res.end(data);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    // 440x860 CSS screen: the phone frame adds the status/Dynamic-Island and
    // home-indicator safe areas in onboarding.html. Captured at 2x.
    const context = await browser.newContext({
      viewport: { width: 440, height: 860 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
    });
    await context.route('**/*', route =>
      route.request().url().startsWith(base + '/') ? route.continue() : route.abort());
    const page = await context.newPage();
    fs.mkdirSync(output, { recursive: true });

    for (const [name, source] of Object.entries(pages)) {
      await page.goto(base + '/' + source, { waitUntil: 'networkidle' });
      await page.addStyleTag({ content: settleCss });
      await page.evaluate(name => {
        const $ = id => document.getElementById(id);
        const text = (id, value) => { const e = $(id); if (e) e.textContent = value; };
        const list = (id, html) => { const e = $(id); if (e) e.innerHTML = html; };
        // Theme-neutral card: readable on both the light and dark app screens.
        const card = (title, detail) =>
          `<div style="padding:16px;margin:10px 0;border:1px solid rgba(127,127,127,.3);border-radius:16px;background:rgba(127,127,127,.1);color:inherit;text-align:right"><strong>${title}</strong><p style="opacity:.75;margin-top:6px;font-size:13px">${detail}</p></div>`;
        // Keeps "2 / 4"-style values laid out left-to-right inside RTL text.
        const ltr = value => '⁦' + value + '⁩';

        // Shared values visible across the role slides.
        Object.entries({
          homeFirstName: 'أحمد',
          heroMainText: 'خطتك جاهزة — خطوة جديدة نحو هدفك',
          todayCalories: '1,840', todayWater: '2 لتر', todayWorkout: 'تمرين اليوم',
          todayGoal: 'بناء العضلات',
          currentGymName: 'جيم معضل — عرض تجريبي',
          ownerWelcome: 'أهلاً بك في لوحة الجيم',
          coachesCount: '6', traineesCount: '48', activeSubsCount: '42',
          totalRevenueDisplay: '18,600 ج.م',
          gymLocation: 'القاهرة', gymPhone: 'بيانات تجريبية',
          gymEmail: 'demo@example.test', gymCode: 'DEMO',
          totalTrainees: '48', activeTrainees: '42', expiredTrainees: '6',
          totalCoaches: '6', totalDiscounts: '3', volunteerCoaches: '2',
          assignedCoaches: '4', featuredCoaches: '2', inactiveCoaches: '0',
          dietHeroText: 'خطة وجبات يومية — بيانات توضيحية',
          dietDayTypeText: 'يوم تمرين', dietDayTitleText: 'خطة اليوم',
          subStatus: 'نشط', subDays: 'متبقٍ ٢٤ يوم',
          subGym: 'جيم معضل — عرض تجريبي', subCoach: 'كابتن أحمد',
          streakBadge: '٥ أيام', currentStreakVal: '٥',
          maxStreakVal: '١٢', nextWorkoutTime: 'غدًا ٦:٠٠ م',
          accountMode: 'مدفوع', currentPlanText: 'بناء العضلات',
          workoutTypeText: 'تمرين بالأوزان', subscriptionText: 'نشط',
          goalText: 'بناء العضلات', daysPerWeekText: '٤ أيام',
          coachNameText: 'كابتن أحمد',
          dietKcalGoalInfo: ltr('2,200'), dietKcalLeftInfo: ltr('360'),
          dietMealsDoneInfo: ltr('2 / 4'), dietSkippedInfo: '٠',
          dietCurrentDayIndexText: 'اليوم ٣', dietCoachNoteText: 'حافظ على تناول البروتين بعد التمرين مباشرة.',
          dietStatusBox: 'التزامك ممتاز هذا الأسبوع — كمّل كده.',
        }).forEach(([id, value]) => text(id, value));

        if (name === 'diet') {
          text('dietWaterStatHeader', 'المياه الحالية');
          text('dietMealsDoneStat', ltr('2 / 4'));
          text('dietWaterStat', ltr('1.5 / 2 L'));
          text('caloriesValue', ltr('1,840 / 2,200 kcal'));
          text('proteinValue', ltr('120 / 160 g'));
          text('carbsValue', ltr('180 / 240 g'));
          text('fatsValue', ltr('55 / 70 g'));
          text('waterValue', ltr('1.5 / 2 L'));
          [['caloriesBar', 84], ['proteinBar', 75], ['carbsBar', 75],
           ['fatsBar', 79], ['waterBar', 75]].forEach(([id, w]) => {
            const bar = $(id); if (bar) bar.style.width = w + '%';
          });
          list('mealsList',
            card('فطور — بيض وشوفان', '٤٥٠ سعرة • مكتمل') +
            card('غداء — أرز ودجاج', '٦٥٠ سعرة • مكتمل') +
            card('سناك — زبادي ومكسرات', '٢٤٠ سعرة • قادم') +
            card('عشاء — سلمون وخضار', '٥٠٠ سعرة • قادم'));
        }

        if (name === 'workouts') {
          const load = $('workoutLoading'); if (load) load.style.display = 'none';
          const main = $('workoutMainContent'); if (main) main.style.display = 'block';
          text('workoutHeaderBadge', 'الأسبوع ٣');
          text('workoutTitle', 'تمرين الصدر والترايسبس');
          text('workoutSubtitle', 'صدر • ترايسبس • كتف أمامي');
          text('workoutWeekInfo', 'اليوم ٢ من ٤ — الأسبوع الثالث');
          text('workoutProgressText', '1/4');
          const fill = $('workoutProgressFill'); if (fill) fill.style.width = '25%';
          const rest = $('restTimerPanel'); if (rest) rest.style.display = 'none';
          const ex = [
            ['بنش بار بالدمبل', '٤ مجموعات × ١٠ تكرارات'],
            ['ضغط ضيق القبضة', '٣ مجموعات × ١٢ تكرار'],
            ['تكة كتف بالدمبل', '٣ مجموعات × ١٢ تكرار'],
            ['إكسنتريك ترايسبس', '٣ مجموعات × ١٥ تكرار'],
          ];
          list('workoutExercises', ex.map(([n, d]) =>
            `<div class="exercise-card" style="margin-bottom:10px;"><div class="exercise-image" style="width:48px;height:48px;border-radius:14px;background:linear-gradient(135deg,#1d4ed8,#0ea5e9);flex-shrink:0;"></div><div class="exercise-meta"><strong>${n}</strong><span>${d}</span></div></div>`
          ).join(''));
          const finish = $('finishWorkoutBtn'); if (finish) finish.style.display = 'block';
        }

        if (name === 'store') {
          text('productsCount', '٦ منتجات');
          const product = (category, title, price, stock) => `
            <article class="product-card">
              <div class="product-image-wrapper">
                <div style="width:100%;aspect-ratio:1/1;background:linear-gradient(135deg,#1e3a8a,#0891b2);"></div>
              </div>
              <div class="product-info">
                <div class="product-category">${category}</div>
                <h3 class="product-name">${title}</h3>
                <div class="product-prices"><span class="price-final">${price}</span></div>
                <div class="product-stock stock-in">${stock}</div>
                <div class="product-actions"><button class="btn-add-cart">أضف للسلة</button></div>
              </div>
            </article>`;
          list('productsGrid', [
            product('مكملات', 'بروتين واي ٢ كجم', '١٬٤٥٠ ج.م', 'متوفر (١٢)'),
            product('مكملات', 'كرياتين مونوهيدرات', '٤٥٠ ج.م', 'متوفر (٢٠)'),
            product('إكسسوارات', 'حزام رفع أوزان', '٣٢٠ ج.م', 'كمية محدودة (٤)'),
            product('مشروبات', 'سكرين بريد سجل', '٥٩٠ ج.م', 'متوفر (١٥)'),
            product('إكسسوارات', 'شفطة تمارين', '٢٦٠ ج.م', 'متوفر (٩)'),
            product('ملابس', 'تيشيرت معضل', '٣٩٠ ج.م', 'متوفر (٧)'),
          ].join(''));
        }

        if (name === 'coach-progress') {
          const values = ['٤', '٨٦٪', '٣', '١٢'];
          document.querySelectorAll('.coach-stat-value').forEach((el, i) => {
            el.textContent = values[i % values.length];
          });
          const stamp = document.querySelector('.coach-hero-box .skeleton');
          if (stamp) stamp.outerHTML = '<strong style="font-size:15px;">اليوم</strong>';
          list('progressGrid',
            card('أحمد — تقدم منتظم', 'آخر تسجيل: اليوم • ٤ حصص هذا الأسبوع') +
            card('محمود — متابعة الوزن', 'الوزن المسجل: ٧٨ كجم'));
        }

        if (name === 'coach-trainees') {
          list('traineesGrid',
            card('أحمد — بناء العضلات', 'خطة تدريب • متابعة أسبوعية') +
            card('محمود — تحسين اللياقة', 'الاشتراك نشط • متابعة التغذية'));
        }

        if (name === 'coach-messages') {
          list('chatList',
            card('كابتن أحمد', 'خطتك جاهزة، جاهز نبدأ؟') +
            card('فريق الجيم', 'مرحباً بك في معضل'));
          text('chatWithName', 'كابتن أحمد');
          text('chatWithRole', 'مدربك');
          text('chatWithStatus', 'محادثة تجريبية');
          list('chatMessages',
            card('أهلاً يا كابتن 👋', 'ممكن نراجع خطة الأسبوع؟') +
            card('أكيد، نراجع تقدمك سوا', 'سجّل تمرين النهارده ونكمل المتابعة'));
        }

        if (name === 'chat') {
          // Conversation-only view: at 440px the sidebar squeezes the thread.
          const sb = document.querySelector('.chat-sidebar');
          if (sb) sb.style.display = 'none';
          list('chatList',
            card('كابتن أحمد', 'خطتك جاهزة، جاهز نبدأ؟') +
            card('فريق الجيم', 'مرحباً بك في معضل'));
          text('chatWithName', 'كابتن أحمد');
          text('chatWithRole', 'مدربك');
          text('chatWithStatus', 'محادثة تجريبية');
          list('chatMessages',
            card('أهلاً يا كابتن 👋', 'ممكن نراجع خطة الأسبوع؟') +
            card('أكيد، نراجع تقدمك سوا', 'سجّل تمرين النهارده ونكمل المتابعة'));
        }

        if (name === 'owner-charts') {
          const bars = [64, 92, 78, 120, 104, 148];
          document.querySelectorAll('.bar-chart-item').forEach((item, i) => {
            const bar = item.querySelector('.bar-chart-bar');
            const value = item.querySelector('.bar-chart-value');
            if (bar) bar.style.height = (bars[i % bars.length]) + 'px';
            if (value) value.textContent = String([12, 18, 15, 24, 21, 29][i % 6]);
          });
          list('topCoachesChart',
            card('كابتن أحمد', '١٨ متدرب نشط') +
            card('كابتن محمود', '١٢ متدرب نشط'));
        }

        // Any remaining "--" placeholder becomes a neutral demo value so no
        // empty dashes ship in a marketing capture.
        const dashes = ['٤٢', '١٨٬٦٠٠ ج.م', '٧٨ كجم', '٩٢٪', '٣٬١٥٠', '٦'];
        let d = 0;
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const node = walker.currentNode;
          if (node.nodeValue && node.nodeValue.includes('--') &&
              !String(node.parentElement && node.parentElement.className).includes('demo')) {
            node.nodeValue = node.nodeValue.replace(/-{2,}/g, () => dashes[d++ % dashes.length]);
          }
        }

        // Explicit label so synthetic data is never mistaken for a real account.
        const label = document.createElement('div');
        label.textContent = 'معضل · بيانات توضيحية';
        label.style.cssText =
          'position:fixed;bottom:8px;left:12px;z-index:99999;padding:4px 9px;border-radius:20px;background:#08101fe8;color:#c4d3ec;font:10px sans-serif;pointer-events:none';
        document.body.append(label);
      }, name);

      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(250);
      const image = await page.screenshot({ fullPage: false });
      const target = path.join(output, name + '.webp');
      await sharp(image).webp({ quality: 76, effort: 6 }).toFile(target);
      console.log(`${name}: ${Math.round(fs.statSync(target).size / 1024)} KB`);
    }
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(e => { console.error(e); process.exitCode = 1; });
