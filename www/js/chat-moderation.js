/**
 * Chat moderation UI — block + report (Google Play requirement for apps with
 * in-app chat). Self-contained; supports BOTH chat engines:
 *
 *  A) trainee/coach pages (m3dl-chat.js):  peer = active
 *     `.chat-list-item.active[data-user-id]` (ex: prefix stripped).
 *  B) owner-chat page (m3dl-owner-chat.js): selectedConv stores only the
 *     CONVERSATION id; peer user id comes from GET /chat/conversations/:id/peer.
 *     Only OWNER_CHAT rooms are moderatable (system/observed rooms are not).
 *
 * Endpoints (moderation.controller):
 *   GET    /chat/blocks              -> my blocked list
 *   POST   /chat/blocks              { blockedId }
 *   DELETE /chat/blocks/:userId
 *   POST   /chat/reports             { reportedId, reason, category? }
 *   GET    /chat/conversations/:id/peer
 *
 * Arabic UI copy, consistent with the app. No chat-engine files are modified.
 */
(function () {
  'use strict';

  var API_BASE = String(window.API_BASE || '/api').replace(/\/$/, '');
  function getToken() {
    try { return localStorage.getItem('token') || localStorage.getItem('m3dl_access_token'); } catch (e) { return null; }
  }
  function apiCall(path, options) {
    var opts = options || {};
    return fetch(API_BASE + path, {
      method: opts.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: 'Bearer ' + (getToken() || ''),
      },
      body: opts.body,
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) {
        if (!res.ok) {
          var msg = body.message || (body.error && body.error.message) || 'خطأ في الاتصال';
          var err = new Error(msg);
          err.status = res.status;
          throw err;
        }
        return body.data !== undefined ? body.data : body;
      });
    });
  }

  var blocked = Object.create(null); // id -> true
  var stateFor = null;               // peer id whose UI state is applied
  var peerCache = Object.create(null); // owner conv id -> peer user id
  var applySeq = 0;                  // guards against async races

  // ---------- helpers ----------
  function toast(message, type) {
    var t = document.createElement('div');
    t.textContent = message;
    t.style.cssText =
      'position:fixed;bottom:calc(90px + env(safe-area-inset-bottom));left:50%;' +
      'transform:translateX(-50%) translateY(20px);background:#1C2230;color:#fff;' +
      'border:1px solid rgba(255,255,255,.14);border-radius:14px;padding:11px 20px;' +
      'font-size:13px;font-weight:700;z-index:100000;opacity:0;transition:.25s;' +
      'box-shadow:0 10px 30px rgba(0,0,0,.4);max-width:86vw;text-align:center;' +
      (type === 'error' ? 'border-color:rgba(220,38,38,.55);color:#fecaca;' : '');
    document.body.appendChild(t);
    requestAnimationFrame(function () {
      t.style.opacity = '1';
      t.style.transform = 'translateX(-50%) translateY(0)';
    });
    setTimeout(function () {
      t.style.opacity = '0';
      setTimeout(function () { t.remove(); }, 300);
    }, 3200);
  }

  function isOwnerChatPage() { return !!document.getElementById('ocConvList'); }

  function traineePeerId() {
    var el = document.querySelector('.chat-list-item.active[data-user-id]');
    if (!el) return null;
    var id = el.getAttribute('data-user-id') || '';
    if (id.indexOf('ex:') === 0) id = id.slice(3);
    return id || null;
  }

  /** Resolves the current peer USER id (promise) for either engine. */
  var peerReq = Object.create(null); // owner conv id -> in-flight/resolved promise
  function getPeer() {
    if (isOwnerChatPage()) {
      var sc = window.ocChat && ocChat.selectedConv;
      if (!sc || !sc.id) return Promise.resolve(null);
      if (sc.type !== 'OWNER_CHAT') return Promise.resolve(null); // system/observed: no moderation
      if (peerCache[sc.id]) return Promise.resolve(peerCache[sc.id]);
      if (!peerReq[sc.id]) {
        peerReq[sc.id] = apiCall('/chat/conversations/' + encodeURIComponent(sc.id) + '/peer')
          .then(function (u) {
            if (u && u.id) { peerCache[sc.id] = u.id; return u.id; }
            delete peerReq[sc.id]; // retry next time
            return null;
          })
          .catch(function () { delete peerReq[sc.id]; return null; });
      }
      return peerReq[sc.id];
    }
    return Promise.resolve(traineePeerId());
  }

  function isBlocked(id) { return !!blocked[id]; }

  // ---------- chrome (works on both engines) ----------
  function injectHeaderActions() {
    var host = document.querySelector('.chat-header') || document.querySelector('.oc-room-header');
    if (!host || document.getElementById('modActions')) return;
    var actions = document.createElement('div');
    actions.id = 'modActions';
    actions.style.cssText = 'margin-inline-start:auto;display:none;gap:8px;align-items:center;';
    actions.innerHTML =
      '<button type="button" id="modBlockBtn" title="حظر"' +
      ' style="border:1px solid var(--border);background:transparent;color:var(--text);' +
      'font-family:inherit;font-size:12px;font-weight:700;padding:7px 14px;border-radius:999px;cursor:pointer;">حظر</button>' +
      '<button type="button" id="modReportBtn" title="إبلاغ"' +
      ' style="border:1px solid rgba(220,38,38,.4);background:rgba(220,38,38,.08);color:#dc2626;' +
      'font-family:inherit;font-size:12px;font-weight:700;padding:7px 14px;border-radius:999px;cursor:pointer;">إبلاغ</button>';
    host.appendChild(actions);
  }

  function injectBanner() {
    if (document.getElementById('modBlockedBanner')) return;
    var inputBox = document.querySelector('.chat-input-box') || document.getElementById('ocInputArea');
    if (!inputBox) return;
    var banner = document.createElement('div');
    banner.id = 'modBlockedBanner';
    banner.style.cssText =
      'display:none;align-items:center;justify-content:space-between;gap:10px;' +
      'padding:11px 16px;background:rgba(220,38,38,.1);border-top:1px solid rgba(220,38,38,.35);' +
      'color:var(--text);font-size:13px;font-weight:600;';
    banner.innerHTML =
      '<span>لقد قمت بحظر هذا المستخدم — لن تصل رسائله إليك ولن ترسل له.</span>' +
      '<button type="button" id="modUnblockBtn" style="border:1px solid var(--border);' +
      'background:transparent;color:var(--text);font-family:inherit;font-size:12px;font-weight:700;' +
      'padding:7px 14px;border-radius:999px;cursor:pointer;white-space:nowrap;">فك الحظر</button>';
    inputBox.parentNode.insertBefore(banner, inputBox);
  }

  // report modal (lazy)
  var modal = null;
  function openReportModal(peerId) {
    if (modal) { modal.style.display = 'flex'; resetReason(); return; }
    modal = document.createElement('div');
    modal.id = 'modReportModal';
    modal.style.cssText =
      'position:fixed;inset:0;background:rgba(4,8,16,.78);backdrop-filter:blur(3px);' +
      'display:flex;align-items:center;justify-content:center;padding:20px;z-index:100001;';
    modal.innerHTML =
      '<div style="background:var(--surface,#fff);border:1px solid var(--border,#e5e7eb);border-radius:16px;' +
      'max-width:420px;width:100%;padding:22px;box-shadow:0 24px 60px rgba(0,0,0,.5);">' +
      '<h3 style="margin:0 0 6px;font-size:17px;font-weight:800;color:var(--text,#1f2937);">إبلاغ عن مستخدم</h3>' +
      '<p style="margin:0 0 14px;font-size:13px;color:var(--muted,#6b7280);line-height:1.6;">' +
      'اكتب سبب البلاغ — هيوصل لفريق المراجعة فورًا.</p>' +
      '<textarea id="modReportReason" rows="4" placeholder="سبب البلاغ..." maxlength="1000"' +
      ' style="width:100%;border:1px solid var(--border,#e5e7eb);border-radius:10px;padding:12px 14px;' +
      'font-family:inherit;font-size:14px;background:var(--bg,#f8fafc);color:var(--text,#1f2937);outline:none;resize:vertical;"></textarea>' +
      '<div style="display:flex;gap:10px;margin-top:16px;">' +
      '<button type="button" id="modReportSubmit" style="flex:1;border:none;border-radius:10px;' +
      'background:linear-gradient(135deg,#2563eb,#3b82f6);color:#fff;font-family:inherit;font-weight:700;' +
      'font-size:14px;padding:12px;cursor:pointer;">إرسال البلاغ</button>' +
      '<button type="button" id="modReportCancel" style="flex:1;border:1px solid var(--border,#e5e7eb);' +
      'border-radius:10px;background:transparent;color:var(--text,#1f2937);font-family:inherit;font-weight:700;' +
      'font-size:14px;padding:12px;cursor:pointer;">إلغاء</button></div></div>';
    document.body.appendChild(modal);

    modal.addEventListener('click', function (e) { if (e.target === modal) modal.style.display = 'none'; });
    modal.querySelector('#modReportCancel').addEventListener('click', function () { modal.style.display = 'none'; });
    modal.querySelector('#modReportSubmit').addEventListener('click', function () {
      var reason = modal.querySelector('#modReportReason').value.trim();
      if (!reason) { toast('اكتب سبب البلاغ أولًا', 'error'); return; }
      var btn = modal.querySelector('#modReportSubmit');
      btn.disabled = true;
      apiCall('/chat/reports', {
        method: 'POST',
        body: JSON.stringify({ reportedId: peerId, reason: reason, category: 'chat' }),
      })
        .then(function () {
          modal.style.display = 'none';
          resetReason();
          toast('تم إرسال البلاغ للمراجعة ✔');
        })
        .catch(function (e) { toast((e && e.message) || 'تعذّر إرسال البلاغ', 'error'); })
        .finally(function () { btn.disabled = false; });
    });
    resetReason();

    function resetReason() {
      var r = modal.querySelector('#modReportReason');
      if (r) r.value = '';
    }
  }

  // ---------- state ----------
  function setComposerEnabled(on) {
    var pairs = [
      ['chatInput', 'اكتب رسالتك...'],
      ['ocInput', 'اكتب رسالتك هنا...'],
    ];
    pairs.forEach(function (p) {
      var input = document.getElementById(p[0]);
      if (input) {
        input.disabled = !on;
        if (!on) input.placeholder = 'لقد قمت بحظر هذا المستخدم';
        else if (p[1]) input.placeholder = p[1];
      }
    });
    ['sendBtn', 'ocSendBtn'].forEach(function (id) {
      var btn = document.getElementById(id);
      if (btn) btn.disabled = !on;
    });
  }

  function applyState() {
    var seq = ++applySeq;
    return getPeer().then(function (peer) {
      if (seq !== applySeq) return; // a newer apply won the race
      var actions = document.getElementById('modActions');
      var banner = document.getElementById('modBlockedBanner');

      if (!peer) {
        stateFor = null;
        if (actions) actions.style.display = 'none';
        if (banner) banner.style.display = 'none';
        setComposerEnabled(true);
        return;
      }
      if (peer === stateFor) return;
      stateFor = peer;

      if (actions) actions.style.display = 'flex';
      var blockBtn = document.getElementById('modBlockBtn');
      var blockedNow = isBlocked(peer);
      if (blockBtn) blockBtn.textContent = blockedNow ? 'محظور' : 'حظر';
      if (banner) banner.style.display = blockedNow ? 'flex' : 'none';
      setComposerEnabled(!blockedNow);
    });
  }

  function refreshBlocks() {
    return apiCall('/chat/blocks')
      .then(function (list) {
        blocked = Object.create(null);
        (list || []).forEach(function (b) { blocked[b.id] = true; });
        stateFor = null;
        applyState();
      })
      .catch(function () { /* best-effort */ });
  }

  // ---------- events ----------
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t.closest) return;

    if (t.closest('#modBlockBtn')) {
      getPeer().then(function (peer) {
        if (!peer) { toast('اختر محادثة أولًا', 'error'); return; }
        if (isBlocked(peer)) return;
        if (!window.confirm('هل تريد حظر هذا المستخدم؟ لن تتمكّن من المراسلة بعدها.')) return;
        apiCall('/chat/blocks', { method: 'POST', body: JSON.stringify({ blockedId: peer }) })
          .then(function () {
            blocked[peer] = true;
            stateFor = null;
            applyState();
            toast('تم حظر المستخدم');
          })
          .catch(function (err) {
            if (err && err.message && err.message.indexOf('Already') !== -1) {
              blocked[peer] = true; stateFor = null; applyState(); return;
            }
            toast((err && err.message) || 'تعذّر الحظر', 'error');
          });
      });
      return;
    }

    if (t.closest('#modUnblockBtn')) {
      getPeer().then(function (peer) {
        if (!peer) return;
        apiCall('/chat/blocks/' + encodeURIComponent(peer), { method: 'DELETE' })
          .then(function () {
            delete blocked[peer];
            stateFor = null;
            applyState();
            toast('تم فك الحظر');
          })
          .catch(function (err) { toast((err && err.message) || 'تعذّر فك الحظر', 'error'); });
      });
      return;
    }

    if (t.closest('#modReportBtn')) {
      getPeer().then(function (peer) {
        if (!peer) { toast('اختر محادثة أولًا', 'error'); return; }
        openReportModal(peer);
      });
      return;
    }

    // conversation switched (either engine) -> re-evaluate
    if (t.closest('[data-user-id]') || t.closest('.oc-conv-item') || t.closest('.oc-room-back')) {
      setTimeout(applyState, 80);
    }
  });

  // ---------- watchers ----------
  var chatList = document.getElementById('chatList');
  if (chatList && window.MutationObserver) {
    new MutationObserver(function () { setTimeout(applyState, 60); })
      .observe(chatList, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }
  var ocList = document.getElementById('ocConvList');
  if (ocList && window.MutationObserver) {
    new MutationObserver(function () { setTimeout(applyState, 60); })
      .observe(ocList, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    var roomName = document.getElementById('ocRoomName');
    if (roomName) {
      new MutationObserver(function () { setTimeout(applyState, 60); })
        .observe(roomName, { childList: true, subtree: true, characterData: true });
    }
  }

  // ---------- boot ----------
  function boot() {
    injectHeaderActions();
    injectBanner();
    refreshBlocks();
    applyState();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
