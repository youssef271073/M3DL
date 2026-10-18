/**
 * M3DL — Daily Meal Check (فحص الوجبات اليومي)
 *
 * On app open (trainee pages), if a planned meal's time has passed and the
 * trainee hasn't marked it yet, a popup asks:
 *   "أكلت «وجبة X»؟ 🤨"  ->  [أكلتها ✅]  [عكيت 🙈]  [سكيب ⏭️]
 *
 * - "أكلتها"  -> marks the meal done (same as the diet page button).
 * - "عكيت"    -> asks "أكلت إيه؟", then logs the cheat and sends the ACTIVE
 *                coach a chat message from this trainee:
 *                🚨 عكفت في وجبة "X" وكلت: Y
 * - "سكيب"    -> marks the meal skipped (other / quick reason).
 *
 * Optional by design: gated by TraineeProfile.mealCheckEnabled (default ON).
 * Future package/subscription tiers will drive that flag per player.
 */
(function () {
  'use strict';

  const ANSWERED_KEY = 'm3dl_mealcheck_answered';

  function env() { return { ...window.M3DLAPI, fetch: window.M3DLAPI.fetchEnvelope }; }

  function toast(msg, ok) {
    const t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;bottom:88px;right:50%;transform:translateX(50%);z-index:30000;' +
      'background:' + (ok ? '#16a34a' : '#dc2626') + ';color:#fff;padding:11px 20px;border-radius:12px;' +
      'font-size:13px;font-weight:700;box-shadow:0 8px 22px rgba(0,0,0,.28);max-width:86vw;text-align:center;';
    document.body.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; }, 2600);
    setTimeout(() => t.remove(), 3000);
  }

  function todayKey() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function getAnswered() {
    try {
      const raw = JSON.parse(localStorage.getItem(ANSWERED_KEY) || 'null');
      if (raw && raw.date === todayKey() && Array.isArray(raw.mealIds)) return raw;
    } catch (e) { /* corrupted */ }
    return { date: todayKey(), mealIds: [] };
  }

  function markAnswered(mealId) {
    try {
      const st = getAnswered();
      st.mealIds.push(mealId);
      localStorage.setItem(ANSWERED_KEY, JSON.stringify(st));
    } catch (e) { /* private mode */ }
  }

  // "8 ص" | "2 م" | "8:30 pm" -> minutes since midnight (null when unparseable)
  function parseMealMinutes(timeStr) {
    if (!timeStr) return null;
    const m = String(timeStr).match(/(\d{1,2})(?::(\d{2}))?\s*(ص|م|am|pm)?/i);
    if (!m) return null;
    let h = parseInt(m[1], 10);
    if (!isFinite(h) || h > 24) return null;
    const min = m[2] ? parseInt(m[2], 10) : 0;
    const mer = (m[3] || '').toLowerCase();
    if ((mer === 'ص' || mer === 'am') && h === 12) h = 0;
    if ((mer === 'م' || mer === 'pm') && h !== 12) h += 12;
    return h * 60 + min;
  }

  function escH(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
    ));
  }

  /* ---------------- popup UI ---------------- */

  const OVERLAY_ID = 'm3dlMealCheckOverlay';

  function closePopup() {
    const el = document.getElementById(OVERLAY_ID);
    if (el) el.remove();
  }

  function ensureStyles() {
    if (document.getElementById('m3dlMealCheckStyles')) return;
    const st = document.createElement('style');
    st.id = 'm3dlMealCheckStyles';
    st.textContent = `
      #m3dlMealCheckOverlay{position:fixed;inset:0;background:rgba(15,23,42,.62);z-index:20000;
        display:flex;align-items:center;justify-content:center;padding:20px;font-family:inherit;}
      #m3dlMealCheckOverlay .mc-card{background:#fff;border-radius:20px;padding:26px 22px 22px;
        max-width:400px;width:100%;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,.35);
        animation:mcPop .18s ease-out;}
      @keyframes mcPop{from{transform:scale(.92);opacity:0}to{transform:scale(1);opacity:1}}
      #m3dlMealCheckOverlay .mc-emoji{font-size:44px;line-height:1;margin-bottom:8px;}
      #m3dlMealCheckOverlay .mc-title{font-size:19px;font-weight:800;color:#0f172a;margin:0 0 6px;}
      #m3dlMealCheckOverlay .mc-sub{font-size:12.5px;color:#64748b;margin:0 0 18px;line-height:1.6;}
      #m3dlMealCheckOverlay .mc-btns{display:flex;flex-direction:column;gap:10px;}
      #m3dlMealCheckOverlay .mc-btn{width:100%;min-height:48px;border:none;border-radius:13px;
        font-size:15px;font-weight:800;font-family:inherit;cursor:pointer;display:inline-flex;
        align-items:center;justify-content:center;gap:8px;transition:filter .15s, transform .1s;}
      #m3dlMealCheckOverlay .mc-btn:active{transform:scale(.98);}
      #m3dlMealCheckOverlay .mc-ate{background:#16a34a;color:#fff;}
      #m3dlMealCheckOverlay .mc-cheat{background:#1f2937;color:#f9fafb;}
      #m3dlMealCheckOverlay .mc-skip{background:#fff;color:#334155;border:1.5px solid #cbd5e1;}
      #m3dlMealCheckOverlay .mc-btn:hover{filter:brightness(1.07);}
      #m3dlMealCheckOverlay .mc-ask{display:none;}
      #m3dlMealCheckOverlay .mc-cheat-box{display:none;}
      #m3dlMealCheckOverlay .mc-cheat-box.active{display:block;}
      #m3dlMealCheckOverlay .mc-ask.active{display:block;}
      #m3dlMealCheckOverlay textarea{width:100%;box-sizing:border-box;border:1.5px solid #cbd5e1;
        border-radius:12px;padding:12px;font-family:inherit;font-size:14px;resize:vertical;
        min-height:86px;margin-bottom:12px;outline:none;}
      #m3dlMealCheckOverlay textarea:focus{border-color:var(--primary,#1d4ed8);}
      #m3dlMealCheckOverlay .mc-back{background:none;border:none;color:#64748b;font-size:13px;
        font-weight:600;cursor:pointer;margin-top:10px;font-family:inherit;text-decoration:underline;}
    `;
    document.head.appendChild(st);
  }

  function showPopup(meal) {
    ensureStyles();
    if (document.getElementById(OVERLAY_ID)) return;

    const ov = document.createElement('div');
    ov.id = OVERLAY_ID;
    ov.innerHTML = `
      <div class="mc-card">
        <div class="mc-ask active">
          <div class="mc-emoji">🤨</div>
          <h3 class="mc-title">أكلت «${escH(meal.title || 'الوجبة')}»؟</h3>
          <p class="mc-sub">${meal.time ? 'كانت ميعادها ' + escH(meal.time) + ' — ' : ''}إحنا شاكك فيك شوية 👀</p>
          <div class="mc-btns">
            <button class="mc-btn mc-ate" type="button">أكلتها ✅</button>
            <button class="mc-btn mc-cheat" type="button">عكيت 🙈</button>
            <button class="mc-btn mc-skip" type="button">سكيب ⏭️</button>
          </div>
        </div>
        <div class="mc-cheat-box">
          <div class="mc-emoji">🍔</div>
          <h3 class="mc-title">أكلت إيه بالظبط؟</h3>
          <p class="mc-sub">قولنا بجدية — هيوصل لكوتشك على طول.</p>
          <textarea id="mcCheatInput" placeholder="مثال: برجر و بطاطس و عصير..." maxlength="500"></textarea>
          <div class="mc-btns">
            <button class="mc-btn mc-ate" type="button" id="mcSendCheat">إرسال للكوتش ✈️</button>
          </div>
          <button class="mc-back" type="button" id="mcBack">رجوع</button>
        </div>
      </div>`;
    document.body.appendChild(ov);

    const askBox = ov.querySelector('.mc-ask');
    const cheatBox = ov.querySelector('.mc-cheat-box');
    const busy = (btn, label) => { btn.disabled = true; btn.dataset.old = btn.textContent; btn.textContent = label; };

    // أكلتها -> mark done (same endpoint as the diet page)
    ov.querySelector('.mc-ate').addEventListener('click', async function () {
      busy(this, '...جاري التسجيل');
      try {
        const res = await env().fetch('/diet/meals/' + meal.id + '/done', { method: 'POST' });
        if (res && res.success === false) throw new Error(res.error?.message || 'فشل التسجيل');
        markAnswered(meal.id);
        closePopup();
        toast('تمام! سجلنا إنك أكلتها 💪', true);
        if (/trainee-diet\.html$/.test(location.pathname)) setTimeout(() => location.reload(), 900);
      } catch (err) {
        this.disabled = false;
        this.textContent = this.dataset.old || 'أكلتها ✅';
        toast(err.message || 'حصل خطأ', false);
      }
    });

    // عكيت -> open the "what did you eat" step
    ov.querySelector('.mc-cheat').addEventListener('click', () => {
      askBox.classList.remove('active');
      cheatBox.classList.add('active');
      setTimeout(() => document.getElementById('mcCheatInput')?.focus(), 60);
    });
    ov.querySelector('#mcBack').addEventListener('click', () => {
      cheatBox.classList.remove('active');
      askBox.classList.add('active');
    });

    // send cheat -> new endpoint logs it + messages the coach
    ov.querySelector('#mcSendCheat').addEventListener('click', async function () {
      const input = document.getElementById('mcCheatInput');
      const what = (input?.value || '').trim();
      if (what.length < 2) { toast('اكتب أكلت إيه الأول 🍽️', false); input?.focus(); return; }
      busy(this, '...جاري الإرسال');
      try {
        const res = await env().fetch('/diet/plans/meal-check/' + meal.id, {
          method: 'POST',
          body: JSON.stringify({ cheatedWith: what }),
        });
        if (res && res.success === false) throw new Error(res.error?.message || 'فشل الإرسال');
        markAnswered(meal.id);
        closePopup();
        const coachNotified = res?.data?.coachNotified;
        toast(coachNotified ? 'اتسجل — وصل لكوتشك إنك عكيت 😉' : 'اتسجل — مفيش كوتش متصل دلوقتي', true);
        if (/trainee-diet\.html$/.test(location.pathname)) setTimeout(() => location.reload(), 900);
      } catch (err) {
        this.disabled = false;
        this.textContent = 'إرسال للكوتش ✈️';
        toast(err.message || 'حصل خطأ', false);
      }
    });

    // سكيب -> quick skip (reason: other)
    ov.querySelector('.mc-skip').addEventListener('click', async function () {
      busy(this, '...');
      try {
        const res = await env().fetch('/diet/meals/' + meal.id + '/skip', {
          method: 'POST',
          body: JSON.stringify({ reason: 'other', customReason: 'تخطي سريع من فحص اليوم' }),
        });
        if (res && res.success === false) throw new Error(res.error?.message || 'فشل التخطي');
        markAnswered(meal.id);
        closePopup();
        toast('تمام، متسجلة كمتخطاة ⏭️', true);
        if (/trainee-diet\.html$/.test(location.pathname)) setTimeout(() => location.reload(), 900);
      } catch (err) {
        this.disabled = false;
        this.textContent = 'سكيب ⏭️';
        toast(err.message || 'حصل خطأ', false);
      }
    });
  }

  /* ---------------- trigger logic ---------------- */

  async function maybeShowMealCheck() {
    try {
      if (!window.M3DLAPI || !window.M3DLAPI.getToken || !window.M3DLAPI.getToken()) return;

      // role + package gate (mealCheckEnabled, default ON)
      let me = null;
      let role = null;
      try { role = JSON.parse(localStorage.getItem('user') || 'null')?.role || null; } catch (e) { /* ignore */ }
      if (role !== 'trainee') {
        const r = await env().fetch('/auth/me');
        if (!r || r.success === false) return;
        me = r.data;
        role = me?.user?.role;
        if (role !== 'trainee') return;
      }
      const profile = me?.traineeProfile ||
        (JSON.parse(localStorage.getItem('user') || 'null')?.traineeProfile) || null;
      if (profile && profile.mealCheckEnabled === false) return; // package disabled

      const res = await env().fetch('/trainee/diet');
      if (!res || res.success === false) return; // no active plan / no subscription
      const data = res.data || {};
      const meals = data.plan?.days?.[0]?.meals || [];
      if (!meals.length) return;

      const skippedIds = new Set((data.skippedMeals || []).map((s) => s.mealId));
      const answered = getAnswered();
      const now = new Date();
      const nowMin = now.getHours() * 60 + now.getMinutes();

      const overdue = meals.find((m) => {
        if (m.isDone || skippedIds.has(m.id) || answered.mealIds.includes(m.id)) return false;
        const t = parseMealMinutes(m.time);
        return t !== null && nowMin > t;
      });

      if (overdue) showPopup(overdue);
    } catch (err) {
      // meal check is best-effort — never break the page
      console.warn('[meal-check]', err.message);
    }
  }

  // exposed for coach-page testing / manual trigger
  window.M3DLMealCheck = { maybeShow, parseMealMinutes, showPopup };

  function maybeShow() { maybeShowMealCheck(); }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(maybeShowMealCheck, 3500));
  } else {
    setTimeout(maybeShowMealCheck, 3500);
  }
})();
