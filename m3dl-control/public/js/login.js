/** Command Center login flow: credentials -> (TOTP | forced enrollment) -> recovery -> dashboard. */
(function () {
  'use strict';
  var nonce = null;
  var secret = null;

  var $ = function (id) { return document.getElementById(id); };

  function show(stepId) {
    document.querySelectorAll('.step').forEach(function (s) { s.classList.remove('active'); });
    $(stepId).classList.add('active');
  }

  function alertBox(msg, type) {
    var el = $('alert');
    if (msg === 'NO_SERVER') {
      msg = 'تعذّر الاتصال بالخادم — تأكد أنك تفتح الصفحة عبر dev-server (node dev-server.js ثم http://127.0.0.1:8123) وليس كملف مباشر.';
    }
    if (!msg) { el.className = 'alert'; el.textContent = ''; return; }
    el.className = 'alert show ' + (type || 'err');
    el.textContent = msg;
  }

  function busy(btn, on, label) {
    btn.disabled = on;
    if (on) { btn.dataset.label = btn.textContent; btn.textContent = label || '...'; }
    else if (btn.dataset.label) btn.textContent = btn.dataset.label;
  }

  async function handleVerify(code) {
    const data = await CC.call('/api/auth-verify', { method: 'POST', body: { nonce: nonce, code: code } });
    if (data.recoveryCodes && data.recoveryCodes.length) {
      var grid = $('recoveryGrid');
      grid.innerHTML = data.recoveryCodes.map(function (c) { return '<code>' + CC.esc(c) + '</code>'; }).join('');
      show('stepRecovery');
      return;
    }
    location.href = 'dashboard.html';
  }

  var Login = {
    back: function () { show('stepLogin'); alertBox(''); },
  };
  window.Login = Login;

  document.addEventListener('DOMContentLoaded', function () {
    // already signed in? jump straight to work (intro still plays = brand beat)
    CC.call('/api/auth-session', { allow401: true }).then(function (data) {
      if (data && data.admin) location.href = 'dashboard.html';
    }).catch(function () { /* stay on login */ });

    // step1
    $('stepLogin').addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = $('loginBtn');
      busy(btn, true, 'جاري التحقق...');
      alertBox('');
      try {
        var data = await CC.call('/api/auth-login', {
          method: 'POST',
          body: { email: $('email').value.trim(), password: $('password').value },
        });
        nonce = data.nonce;
        if (data.challenge === 'totp') {
          show('stepTotp');
          setTimeout(function () { $('totpCode').focus(); }, 150);
        } else {
          // forced first-time2FA enrollment
          var en = await CC.call('/api/auth-enroll', { method: 'POST', body: { nonce: nonce } });
          secret = decodeURIComponent((en.otpauthUrl.match(/secret=([^&]+)/) || [])[1] || '');
          $('qrImg').src = en.qr;
          $('secretTxt').textContent = secret;
          show('stepEnroll');
        }
      } catch (err) {
        alertBox(err.message || 'تعذّر الدخول');
      } finally {
        busy(btn, false);
      }
    });

    // step2 (returning admin TOTP)
    $('stepTotp').addEventListener('submit', async function (e) {
      e.preventDefault();
      var code = $('totpCode').value.replace(/\s+/g, '');
      if (code.length !== 6) { alertBox('أدخل6 أرقام'); return; }
      var btn = $('totpBtn');
      busy(btn, true, 'جاري التحقق...');
      alertBox('');
      try {
        await handleVerify(code);
      } catch (err) {
        alertBox(err.message || 'كود غير صحيح');
        $('totpCode').value = '';
        $('totpCode').focus();
      } finally {
        busy(btn, false);
      }
    });

    // step3 (enrollment confirm)
    $('stepEnroll').addEventListener('submit', async function (e) {
      e.preventDefault();
      var code = $('enrollCode').value.replace(/\s+/g, '');
      if (code.length !== 6) { alertBox('أدخل6 أرقام'); return; }
      var btn = $('enrollBtn');
      busy(btn, true, 'جاري التفعيل...');
      alertBox('');
      try {
        await handleVerify(code);
      } catch (err) {
        alertBox(err.message || 'كود غير صحيح — تأكد من وقت الهاتف');
        $('enrollCode').value = '';
      } finally {
        busy(btn, false);
      }
    });

    // step4 -> work
    $('recoveryBtn').addEventListener('click', function () { location.href = 'dashboard.html'; });

    // copy secret
    $('copyBtn').addEventListener('click', function () {
      navigator.clipboard && navigator.clipboard.writeText(secret).then(function () {
        $('copyBtn').textContent = 'تم النسخ ✓';
        setTimeout(function () { $('copyBtn').textContent = 'نسخ'; }, 1600);
      });
    });

    // auto-advance6-digit inputs
    ['totpCode', 'enrollCode'].forEach(function (id) {
      $(id).addEventListener('input', function () {
        this.value = this.value.replace(/\D/g, '').slice(0, 6);
        if (this.value.length === 6) this.closest('form').requestSubmit();
      });
    });
  });
})();
