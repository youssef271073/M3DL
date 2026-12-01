/** Overview: live health cards + latency sparkline (pure SVG, zero deps). */
(function () {
  'use strict';

  var ICONS = { Web: '🌐', API: '⚡', Database: '🗄️', Auth: '🔐', Storage: '📦' };
  var COLORS = { up: '#22c55e', down: '#ef4444' };

  function render(data) {
    var hero = document.getElementById('hero');
    var overall = data.overall;
    hero.className = 'status-hero' + (overall === 'degraded' ? ' degraded' : overall === 'outage' ? ' outage' : '');
    document.getElementById('heroTitle').textContent =
      overall === 'operational' ? 'كل الخدمات تعمل بشكل طبيعي' :
      overall === 'degraded' ? 'أداء متدهور — خدمة واحدة متأثرة' : 'انقطاع في الخدمات';
    document.getElementById('heroSub').textContent = 'آخر فحص: ' + new Date(data.checkedAt).toLocaleString('ar-EG');
    var up = data.services.filter(function (s) { return s.status === 'up'; }).length;
    document.getElementById('heroBig').textContent = up + '/' + data.services.length;

    // service cards
    document.getElementById('svcGrid').innerHTML = data.services.map(function (s) {
      var pct = Math.min(100, Math.round((s.ms / 5000) * 100));
      return '<div class="svc-card' + (s.status === 'down' ? ' is-down' : '') + '">' +
        '<div class="top"><div class="svc-icon">' + (ICONS[s.name] || '🔹') + '</div>' +
        '<div class="svc-name">' + CC.esc(s.name) + '</div>' +
        '<span class="dot' + (s.status === 'down' ? ' down' : '') + '"></span></div>' +
        '<div class="svc-ms">' + s.ms + '<small> ms</small></div>' +
        '<div class="svc-bar"><i style="width:' + (s.status === 'down' ? 100 : Math.max(6, pct)) + '%"></i></div>' +
        '<div class="svc-sub">' + (s.status === 'up' ? 'مستجيب' : (s.error ? CC.esc(s.error) : 'لا يستجيب')) + '</div>' +
      '</div>';
    }).join('');

    renderSpark(data.history || []);
    document.getElementById('lastCheck').textContent = '⏳ ' + new Date(data.checkedAt).toLocaleTimeString('ar-EG');
    document.getElementById('histCount').textContent = (data.history || []).length + ' فحص محفوظ';
  }

  function renderSpark(history) {
    var wrap = document.getElementById('sparkWrap');
    if (!history.length) { wrap.innerHTML = '<div class="sub">لا يوجد تاريخ بعد.</div>'; return; }
    // one point per check: avg latency of UP services; down services -> penalty
    var pts = history.map(function (h) {
      var up = (h.services || []).filter(function (s) { return s.status === 'up'; });
      var down = (h.services || []).length - up.length;
      var avg = up.length ? up.reduce(function (a, s) { return a + s.ms; }, 0) / up.length : 4000;
      return { v: Math.min(5000, avg + down * 1500), down: down > 0 };
    });
    var W = 600, H = 70, pad = 6;
    var max = Math.max.apply(null, pts.map(function (p) { return p.v; })) || 1;
    var step = pts.length > 1 ? (W - pad * 2) / (pts.length - 1) : 0;
    var xy = pts.map(function (p, i) {
      return [pad + i * step, H - pad - (p.v / max) * (H - pad * 2)];
    });
    var line = xy.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    var area = line + ' L' + xy[xy.length - 1][0].toFixed(1) + ' ' + (H - pad) + ' L' + pad + ' ' + (H - pad) + ' Z';
    var downSeg = pts.some(function (p) { return p.down; });

    wrap.innerHTML =
      '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + (downSeg ? '#ef4444' : '#22c55e') + '" stop-opacity=".35"/>' +
      '<stop offset="1" stop-color="' + (downSeg ? '#ef4444' : '#22c55e') + '" stop-opacity="0"/>' +
      '</linearGradient></defs>' +
      '<path d="' + area + '" fill="url(#g)"/>' +
      '<path d="' + line + '" fill="none" stroke="' + (downSeg ? '#ef4444' : '#22c55e') + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' +
      xy.map(function (p, i) {
        return pts[i].down
          ? '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="4" fill="#ef4444" stroke="#0b1220" stroke-width="2"/>'
          : '';
      }).join('') +
      '</svg>';
  }

  async function refresh(silent) {
    try {
      var data = await CC.call('/api/overview-health');
      render(data);
      if (!silent) CC.toast('تم تحديث الحالة', 'ok');
    } catch (e) {
      if (e.message !== 'SESSION_EXPIRED') CC.toast(e.message, 'err');
    }
  }

  CC.guard(function () {
    refresh(true);
    setInterval(function () { refresh(true); }, 60000); // near-real-time (free tier)
    document.getElementById('refreshBtn').addEventListener('click', function () { refresh(false); });
  });
})();
