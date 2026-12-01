/** Security: audit timeline with filters + stats + paging. */
(function () {
  'use strict';
  var state = { page: 1, outcome: '', action: '' };
  var actionsCache = [];

  function fmtTime(ts) {
    var d = new Date(ts);
    return d.toLocaleDateString('ar-EG') + ' ' + d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  }

  function render(items) {
    var tl = document.getElementById('timeline');
    if (!items.length) {
      tl.innerHTML = '<div class="panel" style="text-align:center;color:var(--muted)">لا توجد سجلات مطابقة.</div>';
      return;
    }
    tl.innerHTML = items.map(function (i) {
      var denied = i.outcome === 'denied';
      var payload = JSON.stringify(i.payload || {});
      var showPayload = payload !== '{}';
      return '<div class="tl-item' + (denied ? ' denied' : '') + '" data-idx="' + CC.esc(i.id) + '">' +
        '<div class="tl-head">' +
          '<span class="tl-act">' + CC.esc(i.action) + '</span>' +
          '<span class="tl-who">' + CC.esc(i.adminEmail || i.adminId || 'system') + '</span>' +
          '<span class="tl-time">' + fmtTime(i.ts) + '</span>' +
        '</div>' +
        (showPayload ? '<button class="tl-more" type="button">التفاصيل ⌄</button><div class="tl-payload">' +
          CC.esc(payload) + '<br><span style="color:#475569">hash: ' + CC.esc(String(i.hash || '').slice(0, 24)) + '…</span></div>' : '') +
      '</div>';
    }).join('');

    tl.querySelectorAll('.tl-more').forEach(function (b) {
      b.addEventListener('click', function () {
        var item = b.closest('.tl-item');
        item.classList.toggle('open');
        b.textContent = item.classList.contains('open') ? 'التفاصيل ⌃' : 'التفاصيل ⌄';
      });
    });
  }

  async function load() {
    var q = new URLSearchParams({ page: String(state.page), limit: '25' });
    if (state.outcome) q.set('outcome', state.outcome);
    if (state.action) q.set('action', state.action);
    var data = await CC.call('/api/security-audit?' + q.toString());
    render(data.items || []);

    document.getElementById('pageInfo').textContent = 'صفحة ' + data.page + ' من ' + data.pages + ' — ' + data.total + ' إجراء';
    document.getElementById('prevPage').disabled = data.page <= 1;
    document.getElementById('nextPage').disabled = data.page >= data.pages;

    // stats + action filter options (from the same payload)
    var items = data.items || [];
    var okCount = items.filter(function (i) { return i.outcome === 'ok'; }).length;
    var deniedCount = items.filter(function (i) { return i.outcome === 'denied'; }).length;
    document.getElementById('stTotal').textContent = data.total;
    document.getElementById('stDenied').textContent = deniedCount;
    document.getElementById('stOk').textContent = okCount;
    document.getElementById('stAdmins').textContent =
      new Set(items.map(function (i) { return i.adminId; }).filter(Boolean)).size;

    if (data.actions && data.actions.length && !actionsCache.length) {
      actionsCache = data.actions;
      var sel = document.getElementById('fAction');
      sel.innerHTML = '<option value="">كل الإجراءات</option>' +
        data.actions.map(function (a) { return '<option value="' + CC.esc(a) + '">' + CC.esc(a) + '</option>'; }).join('');
    }
  }

  // ---------- recovery codes (break-glass path) ----------
  function openRecovery() {
    if (document.getElementById('recOverlay')) { document.getElementById('recOverlay').classList.add('show'); return; }
    var ov = document.createElement('div');
    ov.className = 'overlay';
    ov.id = 'recOverlay';
    ov.innerHTML =
      '<div class="modal">' +
      '<h3>🔑 أكواد الاسترداد</h3>' +
      '<p>لتفعيلها يُستهلك كود واحد من أكوادك الحالية (أو كود التحقق) — ثم نُصدر10 أكواد جديدة تُعرض مرة واحدة.</p>' +
      '<div class="stats-row" style="margin:14px 0 0"><div class="stat-mini"><b id="recCount">…</b><span>أكواد متبقية</span></div></div>' +
      '<label class="label">كود التحقق من تطبيق المصادقة (أو أحد الأكواد القديمة)</label>' +
      '<input class="code-input" id="recCode" inputmode="numeric" maxlength="6" placeholder="000000" />' +
      '<div id="recResult" style="display:none"><div class="recovery-grid" id="recGrid"></div>' +
      '<button class="btn btn-ghost btn-sm" id="recCopy" style="width:100%;margin-top:10px">نسخ الأكواد</button></div>' +
      '<div class="actions"><button class="btn btn-ghost" id="recClose">إغلاق</button>' +
      '<button class="btn btn-primary" id="recGo">توليد أكواد جديدة</button></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.classList.remove('show'); });
    document.getElementById('recClose').addEventListener('click', function () { ov.classList.remove('show'); });
    document.getElementById('recCode').addEventListener('input', function () {
      this.value = this.value.replace(/\D/g, '').slice(0, 6);
    });
    CC.call('/api/auth-recovery').then(function (d) {
      document.getElementById('recCount').textContent = d.remaining;
    }).catch(function () { document.getElementById('recCount').textContent = '—'; });
    document.getElementById('recGo').addEventListener('click', async function () {
      var code = document.getElementById('recCode').value;
      if (code.length !== 6) { CC.toast('أدخل6 أرقام', 'err'); return; }
      var btn = this;
      btn.disabled = true; btn.textContent = 'جاري التوليد...';
      try {
        var d = await CC.call('/api/auth-recovery', { method: 'POST', body: { code: code } });
        var grid = document.getElementById('recGrid');
        grid.innerHTML = d.recoveryCodes.map(function (c) { return '<code>' + CC.esc(c) + '</code>'; }).join('');
        document.getElementById('recResult').style.display = '';
        document.getElementById('recCount').textContent = d.recoveryCodes.length;
        document.getElementById('recCode').value = '';
        CC.toast('تم توليد10 أكواد جديدة — احفظها الآن ✓', 'ok');
        document.getElementById('recCopy').onclick = function () {
          navigator.clipboard && navigator.clipboard.writeText(d.recoveryCodes.join('\n')).then(function () {
            CC.toast('تم نسخ الأكواد', 'ok');
          });
        };
      } catch (e) {
        CC.toast(e.message || 'تعذّر التوليد', 'err');
      } finally {
        btn.disabled = false; btn.textContent = 'توليد أكواد جديدة';
      }
    });
    ov.classList.add('show');
  }

  // ---------- active sessions ----------
  function fmtExpiry(exp) {
    var d = new Date(exp * 1000);
    return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) + ' (' + Math.max(0, Math.round((exp * 1000 - Date.now()) / 60000)) + ' د)';
  }
  async function loadSessions() {
    var el = document.getElementById('sessionsList');
    try {
      var list = await CC.call('/api/security-sessions');
      if (!list.length) { el.innerHTML = '<div class="sub" style="margin:0">لا توجد جلسات نشطة.</div>'; return; }
      el.innerHTML = list.map(function (s) {
        return '<div class="flag-row">' +
          '<div class="grow">' +
            '<div class="fname">' + CC.esc(s.email || s.sub) + (s.current ? ' <span style="color:#86efac;font-size:11px">• هذه الجلسة</span>' : '') + '</div>' +
            '<div class="fdesc">IP: ' + CC.esc(s.ip || '—') + ' · الجهاز: ' + CC.esc(String(s.ua || '—').slice(0, 42)) + '</div>' +
          '</div>' +
          '<span class="badge" style="background:rgba(59,130,246,.14);color:#93c5fd;border-color:rgba(59,130,246,.4)">تنتهي ' + fmtExpiry(s.exp) + '</span>' +
          (s.current ? '' : '<button class="btn btn-ghost btn-sm" data-jti="' + CC.esc(s.jti) + '" style="color:#fca5a5;border-color:rgba(239,68,68,.4)">إلغاء</button>') +
        '</div>';
      }).join('');
      el.querySelectorAll('button[data-jti]').forEach(function (b) {
        b.addEventListener('click', async function () {
          b.disabled = true;
          try {
            await CC.call('/api/security-sessions/' + encodeURIComponent(b.dataset.jti), { method: 'DELETE' });
            CC.toast('تم إلغاء الجلسة فورًا ✓', 'ok');
            loadSessions();
          } catch (e) {
            b.disabled = false;
            CC.toast(e.message, 'err');
          }
        });
      });
    } catch (e) {
      el.innerHTML = '<div class="sub" style="margin:0">تعذّر تحميل الجلسات.</div>';
    }
  }

  CC.guard(function () {
    load().catch(function (e) { CC.toast(e.message, 'err'); });
    loadSessions();

    document.getElementById('fAction').addEventListener('change', function () {
      state.action = this.value; state.page = 1; load();
    });
    document.querySelectorAll('.chip[data-outcome]').forEach(function (c) {
      c.addEventListener('click', function () {
        document.querySelectorAll('.chip[data-outcome]').forEach(function (x) { x.classList.remove('active'); });
        c.classList.add('active');
        state.outcome = c.dataset.outcome; state.page = 1; load();
      });
    });
    document.getElementById('reloadBtn').addEventListener('click', function () { load(); });
    document.getElementById('recoveryBtn').addEventListener('click', openRecovery);
    document.getElementById('reloadSessionsBtn').addEventListener('click', loadSessions);
    document.getElementById('revokeOthersBtn').addEventListener('click', async function () {
      if (!window.confirm('إلغاء كل جلساتك الأخرى فورًا؟ (الجلسة الحالية تبقى شغالة)')) return;
      try {
        var d = await CC.call('/api/security-sessions/revoke-others', { method: 'POST', body: {} });
        CC.toast('تم إلغاء ' + d.revoked + ' جلسة ✓', 'ok');
        loadSessions();
      } catch (e) { CC.toast(e.message, 'err'); }
    });
    document.getElementById('prevPage').addEventListener('click', function () { if (state.page > 1) { state.page--; load(); } });
    document.getElementById('nextPage').addEventListener('click', function () { state.page++; load(); });
  });
})();
