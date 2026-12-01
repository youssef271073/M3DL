/** Logs & Errors via the existing GlitchTip (Sentry-compatible) API. */
(function () {
  'use strict';

  var LEVEL_DOT = { error: '#ef4444', fatal: '#ef4444', warning: '#f59e0b', info: '#3b82f6', debug: '#94a3b8' };

  function fmtAgo(ts) {
    if (!ts) return '—';
    var diff = Date.now() - new Date(ts).getTime();
    var m = Math.round(diff / 60000);
    if (m < 1) return 'الآن';
    if (m < 60) return 'منذ ' + m + ' د';
    var h = Math.round(m / 60);
    if (h < 24) return 'منذ ' + h + ' س';
    return 'منذ ' + Math.round(h / 24) + ' يوم';
  }

  function render(data) {
    var el = document.getElementById('logList');
    if (!data.configured) {
      el.innerHTML = '<div class="panel" style="border-color:rgba(245,158,11,.45);background:linear-gradient(135deg,rgba(245,158,11,.1),var(--panel))">' +
        '<h3 style="color:#fde68a">⏳ الوحدة غير مفعّلة</h3>' +
        '<div class="sub" style="margin:0">أضف <code style="direction:ltr">GLITCHTIP_DSN</code> + <code style="direction:ltr">GLITCHTIP_TOKEN</code> في بيئة خروج الكونترول (من مشروع GlitchTip الحالي) ثم أعد النشر.</div></div>';
      return;
    }
    if (data.error) {
      el.innerHTML = '<div class="panel" style="border-color:rgba(239,68,68,.5)"><h3 style="color:#fca5a5">خطأ من GlitchTip API</h3><div class="sub" style="margin:0;direction:ltr;text-align:left">' + CC.esc(data.error) + '</div></div>';
      return;
    }
    if (!data.issues.length) {
      el.innerHTML = '<div class="panel" style="text-align:center"><h3 style="color:#86efac">✅ لا توجد مشاكل في آخر14 يوم</h3><div class="sub" style="margin:0">نظيف تمامًا.</div></div>';
      return;
    }
    el.innerHTML = data.issues.map(function (i) {
      var dot = LEVEL_DOT[i.level] || '#94a3b8';
      return '<div class="flag-row" style="align-items:flex-start">' +
        '<span style="width:10px;height:10px;border-radius:50%;background:' + dot + ';margin-top:6px;box-shadow:0 0 8px ' + dot + ';flex-shrink:0"></span>' +
        '<div class="grow">' +
          '<div class="fname" style="direction:ltr;text-align:start;font-weight:600">' + CC.esc(i.title) + '</div>' +
          (i.culprit ? '<div class="fdesc" style="direction:ltr;text-align:start">' + CC.esc(String(i.culprit).slice(0, 110)) + '</div>' : '') +
          '<div class="fdesc">آخر ظهور: ' + fmtAgo(i.lastSeen) + (i.count ? ' · تكرار: ' + i.count : '') + (i.userCount ? ' · متأثرون: ' + i.userCount : '') + '</div>' +
        '</div>' +
        (i.url ? '<a class="btn btn-ghost btn-sm" href="' + CC.esc(i.url) + '" target="_blank" rel="noopener">فتح ↗</a>' : '') +
      '</div>';
    }).join('');
  }

  async function load(silent) {
    try {
      var q = new URLSearchParams();
      var level = document.getElementById('fLevel').value;
      var query = document.getElementById('fQuery').value.trim();
      if (level) q.set('level', level);
      if (query) q.set('query', query);
      var data = await CC.call('/api/logs' + (q.toString() ? '?' + q.toString() : ''));
      render(data);
      if (!silent) CC.toast('تم التحديث', 'ok');
    } catch (e) {
      if (e.message !== 'SESSION_EXPIRED') CC.toast(e.message, 'err');
    }
  }

  CC.guard(function () {
    load(true);
    document.getElementById('reloadBtn').addEventListener('click', function () { load(false); });
    document.getElementById('fLevel').addEventListener('change', function () { load(true); });
    var t = null;
    document.getElementById('fQuery').addEventListener('input', function () {
      clearTimeout(t);
      t = setTimeout(function () { load(true); }, 500);
    });
  });
})();
