/** System Control: master switches (typed-confirmation) + feature flags. */
(function () {
  'use strict';
  var PHRASES = { maintenance: 'MAINTENANCE', killswitch: 'STOP M3DL' };
  var pending = null; // { type }

  function setRow(type, on) {
    var row = document.getElementById(type === 'maintenance' ? 'rowMaintenance' : 'rowKill');
    var badge = document.getElementById(type === 'maintenance' ? 'badgeMaintenance' : 'badgeKill');
    var tgl = document.getElementById(type === 'maintenance' ? 'tglMaintenance' : 'tglKill');
    row.classList.toggle('on', on);
    if (type === 'killswitch') row.classList.toggle('danger', on); // keep red styling when active
    badge.textContent = on ? 'مفعّل' : 'متوقف';
    tgl.checked = on;
  }

  async function load() {
    var data = await CC.call('/api/system-maintenance');
    setRow('maintenance', data.maintenance.enabled);
    setRow('killswitch', data.killswitch.enabled);
    var msg = document.getElementById('cfMessage');
    if (data.maintenance.message) msg.value = data.maintenance.message;
  }

  function openConfirm(type, enabled) {
    pending = { type: type, enabled: enabled };
    var isKill = type === 'killswitch';
    document.getElementById('cfTitle').textContent = enabled
      ? (isKill ? '🛑 تفعيل الإيقاف الكامل؟' : '🔧 تفعيل وضع الصيانة؟')
      : (isKill ? 'إعادة تفعيل الإيقاف الكامل؟' : 'تعديل الصيانة');
    document.getElementById('cfText').textContent = enabled
      ? (isKill
          ? 'كل طلبات التطبيق — بما فيها تسجيل الدخول — ستُرفض فورًا حتى تعيد التفعيل.'
          : 'كل واجهات التطبيق ستتوقف (باستثناء دخول المشرفين) حتى تعيد التفعيل.')
      : 'اكتب العبارة للتأكيد.';
    document.getElementById('cfLabel').textContent = 'اكتب: ' + PHRASES[type];
    document.getElementById('cfPhrase').value = '';
    document.getElementById('cfMessage').style.display = type === 'maintenance' && enabled ? '' : 'none';
    var okBtn = document.getElementById('cfConfirm');
    okBtn.disabled = true;
    okBtn.className = 'btn ' + (isKill ? 'btn-danger' : 'btn-primary');
    okBtn.textContent = enabled ? 'تفعيل الآن' : 'إعادة التفعيل';
    CC.modal('confirmOverlay', true);
    setTimeout(function () { document.getElementById('cfPhrase').focus(); }, 120);
  }

  async function apply() {
    if (!pending) return;
    var btn = document.getElementById('cfConfirm');
    btn.disabled = true;
    btn.textContent = 'جاري التطبيق...';
    try {
      await CC.call('/api/system-maintenance', {
        method: 'PUT',
        body: {
          type: pending.type,
          enabled: pending.enabled,
          confirm: document.getElementById('cfPhrase').value,
          message: document.getElementById('cfMessage').value,
        },
      });
      CC.modal('confirmOverlay', false);
      CC.toast(pending.enabled ? 'تم التفعيل وسُجِّل في الأمن ✓' : 'تم التعطيل وسُجِّل في الأمن ✓', 'ok');
      pending = null;
      await load();
    } catch (e) {
      CC.toast(e.message, 'err');
      btn.disabled = false;
      btn.textContent = 'تأكيد';
    }
  }

  async function loadFlags() {
    var list = await CC.call('/api/system-flags');
    var el = document.getElementById('flagsList');
    if (!list.length) {
      el.innerHTML = '<div class="sub" style="margin:0">لا توجد أعلام بعد — أنشئها من إدارة التطبيق الأساسية.</div>';
      return;
    }
    el.innerHTML = list.map(function (f) {
      return '<div class="flag-row">' +
        '<div class="grow"><div class="fname">' + CC.esc(f.key) + '</div>' +
        '<div class="fdesc">' + CC.esc(f.name || '') + (f.description ? ' — ' + CC.esc(f.description) : '') + '</div></div>' +
        '<span class="badge" style="' + (f.enabled ? '' : 'background:rgba(148,163,184,.14);color:#94a3b8;border-color:rgba(148,163,184,.4)') + '">' + (f.enabled ? 'مفعّل' : 'معطّل') + '</span>' +
        '<label class="toggle"><input type="checkbox" data-flag="' + CC.esc(f.id) + '" ' + (f.enabled ? 'checked' : '') + ' /><span class="track"></span><span class="knob"></span></label>' +
      '</div>';
    }).join('');

    el.querySelectorAll('input[data-flag]').forEach(function (input) {
      input.addEventListener('change', async function () {
        var want = this.checked;
        this.checked = !want; // optimistic rollback until server confirms
        try {
          await CC.call('/api/system-flags', { method: 'PATCH', body: { id: this.dataset.flag, enabled: want } });
          this.checked = want;
          CC.toast('تم تحديث العَلَم ✓ (يصل خلال ≤5 دقائق)', 'ok');
        } catch (e) {
          this.checked = !want;
          CC.toast(e.message, 'err');
        }
      });
    });
  }

  CC.guard(function () {
    load().catch(function (e) { CC.toast(e.message, 'err'); });
    loadFlags().catch(function (e) { CC.toast(e.message, 'err'); });

    document.getElementById('tglMaintenance').addEventListener('change', function () { openConfirm('maintenance', this.checked); });
    document.getElementById('tglKill').addEventListener('change', function () { openConfirm('killswitch', this.checked); });
    document.getElementById('cfCancel').addEventListener('click', function () { CC.modal('confirmOverlay', false); pending = null; load(); });
    document.getElementById('cfConfirm').addEventListener('click', apply);
    document.getElementById('cfPhrase').addEventListener('input', function () {
      if (!pending) return;
      document.getElementById('cfConfirm').disabled = this.value.trim() !== PHRASES[pending.type];
    });
    document.getElementById('cfPhrase').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !document.getElementById('cfConfirm').disabled) apply();
    });
  });
})();
