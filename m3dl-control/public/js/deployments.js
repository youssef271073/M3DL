/** Deployments: list + phrase-gated rollback. */
(function () {
  'use strict';
  var pending = null;

  var STATE_BADGE = {
    READY: ['سليم', '#22c55e'],
    ERROR: ['فشل', '#ef4444'],
    BUILDING: ['قيد البناء', '#f59e0b'],
    QUEUED: ['بالانتظار', '#f59e0b'],
    CANCELED: ['ملغي', '#94a3b8'],
    INITIALIZING: ['يبدأ', '#f59e0b'],
  };

  function fmtDate(ts) {
    return new Date(ts).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' });
  }

  function render(data) {
    var el = document.getElementById('depList');
    if (!data.configured) {
      el.innerHTML = '<div class="panel" style="border-color:rgba(245,158,11,.45);background:linear-gradient(135deg,rgba(245,158,11,.1),var(--panel))">' +
        '<h3 style="color:#fde68a">⏳ الوحدة غير مفعّلة</h3>' +
        '<div class="sub" style="margin:0">أضف <code style="direction:ltr">VERCEL_TOKEN</code> (وسيط <code style="direction:ltr">VERCEL_PROJECT_ID</code> اختياري) في بيئة خروج مشروع الكونترول ثم أعد النشر — وبكده هتظهر عمليات النشر وزر الإرجاع هنا.</div></div>';
      return;
    }
    if (data.error) {
      el.innerHTML = '<div class="panel" style="border-color:rgba(239,68,68,.5)"><h3 style="color:#fca5a5">خطأ من Vercel API</h3><div class="sub" style="margin:0;direction:ltr;text-align:left">' + CC.esc(data.error) + '</div></div>';
      return;
    }
    if (!data.deployments.length) {
      el.innerHTML = '<div class="sub" style="margin:0">لا توجد عمليات نشر.</div>';
      return;
    }
    el.innerHTML = data.deployments.map(function (d) {
      var st = STATE_BADGE[d.state] || [d.state, '#94a3b8'];
      return '<div class="flag-row" style="align-items:flex-start">' +
        '<span style="width:10px;height:10px;border-radius:50%;background:' + st[1] + ';margin-top:6px;box-shadow:0 0 8px ' + st[1] + ';flex-shrink:0"></span>' +
        '<div class="grow">' +
          '<div class="fname" style="direction:ltr;text-align:start">' + CC.esc(d.message || d.url || d.id) + '</div>' +
          '<div class="fdesc">' + CC.esc(d.branch || '—') + ' · ' + CC.esc(d.creator || '—') + ' · ' + fmtDate(d.createdAt) + '</div>' +
        '</div>' +
        '<span class="badge" style="background:' + st[1] + '22;color:' + st[1] + ';border-color:' + st[1] + '66">' + st[0] + '</span>' +
        '<button class="btn btn-ghost btn-sm" data-dep="' + CC.esc(d.id) + '" data-url="' + CC.esc(d.url || '') + '"' + (d.state === 'READY' ? '' : ' disabled') + '>إرجاع</button>' +
      '</div>';
    }).join('');

    el.querySelectorAll('button[data-dep]').forEach(function (b) {
      b.addEventListener('click', function () {
        pending = { id: b.dataset.dep, url: b.dataset.url };
        document.getElementById('rbText').textContent =
          'سيتم إعادة نشر النسخة ' + (pending.url || pending.id) + ' كنسخة إنتاجية جديدة — الصفحة الحالية تبقى شغالة حتى يكتمل البناء.';
        document.getElementById('rbPhrase').value = '';
        document.getElementById('rbGo').disabled = true;
        CC.modal('rbOverlay', true);
        setTimeout(function () { document.getElementById('rbPhrase').focus(); }, 120);
      });
    });
  }

  async function load(silent) {
    try {
      var data = await CC.call('/api/deployments');
      render(data);
      if (!silent) CC.toast('تم التحديث', 'ok');
    } catch (e) {
      if (e.message !== 'SESSION_EXPIRED') CC.toast(e.message, 'err');
    }
  }

  CC.guard(function () {
    load(true);
    document.getElementById('reloadBtn').addEventListener('click', function () { load(false); });
    document.getElementById('rbCancel').addEventListener('click', function () { CC.modal('rbOverlay', false); pending = null; });
    document.getElementById('rbPhrase').addEventListener('input', function () {
      document.getElementById('rbGo').disabled = this.value.trim() !== 'ROLLBACK';
    });
    document.getElementById('rbGo').addEventListener('click', async function () {
      if (!pending) return;
      var btn = this;
      btn.disabled = true; btn.textContent = 'جاري الإرسال...';
      try {
        await CC.call('/api/deployments/rollback', { method: 'POST', body: { deploymentId: pending.id, confirm: 'ROLLBACK' } });
        CC.modal('rbOverlay', false);
        CC.toast('بدأ إعادة النشر ✓ — حدّث بعد دقيقتين', 'ok');
        pending = null;
        setTimeout(function () { load(true); }, 5000);
      } catch (e) {
        CC.toast(e.message, 'err');
        btn.disabled = false; btn.textContent = 'إعادة النشر الآن';
      }
    });
  });
})();
