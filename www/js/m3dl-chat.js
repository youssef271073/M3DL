/**
 * معضل real-time chat (REST + Socket.IO) - Enhanced UI
 * Requires: api-config.js, m3dl-chat-utils.js, socket.io client CDN, auth token in localStorage.
 */
(function (global) {
  'use strict';

  const Utils = global.M3DLChatUtils;

  const ROLE_LABELS = {
    coach: 'كوتش',
    trainee: 'متدرب',
    owner: 'مالك',
    super_owner: 'معضل',
  };

  const SYSTEM_ID = '__system__';
  const EX_PREFIX = 'ex:';

  function roleLabel(role) {
    return ROLE_LABELS[role] || role || '';
  }

  class M3DLChat {
    constructor(options) {
      this.opts = options;
      this.user = null;
      this.socket = null;
      this.conversations = [];
      this.messages = [];
      this.selectedUserId = null;
      this.connected = false;
      this.typingTimeout = null;
      // معضل channel + ex-players state
      this.selectedMode = 'chat'; // 'chat' | 'system' | 'ex'
      this.systemUnread = 0;
      this.systemMessages = [];
      this.exPlayers = [];
      this.supportTarget = null;
    }

    async init() {
      const token = Utils.getToken();
      if (!token) {
        this.redirectToLogin();
        return;
      }

      this.user = Utils.getCurrentUser();

      if (!this.user) {
        try {
          const me = await Utils.apiFetch('/auth/me');
          const u = me && (me.user || (me.data && me.data.user));
          if (u) {
            this.user = u;
            localStorage.setItem('user', JSON.stringify(u));
            localStorage.setItem('m3dl_user', JSON.stringify(u));
          }
        } catch (err) {
          console.error('Failed to fetch user profile:', err);
          this.redirectToLogin();
          return;
        }
      }

      if (!this.user || (this.opts.expectedRole && this.user.role !== this.opts.expectedRole)) {
        this.showError('هذا الحساب غير مصرح له بفتح هذه الصفحة');
        return;
      }

      this.connectSocket(token);

      try {
        await this.loadConversations();
        await this.loadExtraContacts();
        await this.loadSystemState();
        if (this.opts.expectedRole === 'coach') {
          await this.loadExPlayers();
        }
        this.renderConversationList();

        const focusId = new URLSearchParams(window.location.search).get('focus');
        if (focusId) {
          // 💌 deep-link: "تواصل مع معضل" button opens the support thread
          const conv = this.conversations.find((c) => c.user.id === focusId);
          if (!conv) this.mergeContact({ id: focusId, name: 'معضل', role: 'super_owner' });
          await this.selectConversation(focusId);
        } else if (this.opts.autoSelectFirst && this.conversations.length) {
          await this.selectConversation(this.conversations[0].user.id);
        }
      } catch (err) {
        this.showError(err.message || 'تعذر تحميل المحادثات');
      }

      this.bindInput();

      // header avatar → profile popup
      if (this.opts.avatarEl) {
        const headerAvatar = document.getElementById(this.opts.avatarEl);
        if (headerAvatar) {
          headerAvatar.style.cursor = 'pointer';
          headerAvatar.addEventListener('click', () => {
            const target = this.selectedMode === 'ex' ? this.selectedExUserId : this.selectedUserId;
            if (target) this.openProfile(target);
          });
        }
      }
    }

    redirectToLogin() {
      const map = {
        trainee: 'login-trainee.html',
        coach: 'login-coach.html',
        owner: 'login-owner.html',
      };
      const target = map[this.opts.expectedRole] || 'login-trainee.html';
      window.location.href = target;
    }

    connectSocket(token) {
      this.socket = Utils.connectSocket(token, {
        'connect': () => {
          this.connected = true;
          this.setConnectionStatus(true);
          this.resyncAfterReconnect();
        },
        'disconnect': () => {
          this.connected = false;
          this.setConnectionStatus(false);
        },
        'connect_error': () => {
          this.connected = false;
          this.setConnectionStatus(false);
        },
        'new_message': (msg) => {
          this.onNewMessage(msg);
        },
        'system_message': (msg) => {
          // 💬 live update for the read-only معضل channel
          if (this.selectedMode === 'system') {
            this.systemMessages.push({ ...msg, id: msg.id || `live-${Date.now()}` });
            this.renderSystemMessages();
            Utils.apiFetch('/system-chat/read-all', { method: 'PUT' }).catch(() => {});
            this.systemUnread = 0;
            this.renderConversationList();
          } else {
            this.systemUnread += 1;
            this.renderConversationList();
          }
        },
        'typing': (data) => {
          if (data.userId === this.selectedUserId) {
            this.showTypingIndicator(data.isTyping);
          }
        },
      });
    }

    /**
     * Polling fallback for serverless hosts (Vercel): a persistent websocket
     * can't survive there, so while the socket is down we silently refresh
     * every 20s — new messages appear without a manual page refresh.
     */
    startPollingFallback() {
      if (this._pollTimer) return;
      this._pollTimer = setInterval(async () => {
        if (this.connected) return; // socket live — no polling needed
        try {
          await this.loadConversations();
          if (this.selectedMode === 'system') {
            await this.selectSystemChannel();
          } else if (this.selectedUserId) {
            await this.resyncAfterReconnect();
          }
        } catch (e) { /* best-effort */ }
      }, 20000);
    }

    setConnectionStatus(online) {
      const el = document.getElementById(this.opts.statusEl);
      if (!el) return;
      el.textContent = online ? 'متصل' : 'غير متصل';
      el.className = online ? 'chat-status-online' : 'chat-status-offline';
    }

    showTypingIndicator(isTyping) {
      const el = document.getElementById(this.opts.typingEl);
      if (!el) return;
      el.style.display = isTyping ? 'block' : 'none';
      el.textContent = isTyping ? 'يكتب...' : '';
    }

    async loadConversations() {
      const res = await Utils.apiFetch('/chat/conversations');
      this.conversations = (res.data || []).filter((c) => c.user);
      this.conversations.sort((a, b) => {
        const ta = a.lastMessage?.createdAt ? new Date(a.lastMessage.createdAt).getTime() : 0;
        const tb = b.lastMessage?.createdAt ? new Date(b.lastMessage.createdAt).getTime() : 0;
        return tb - ta;
      });
      this.updateConversationsCount();
    }

    async loadExtraContacts() {
      if (this.opts.expectedRole === 'coach') {
        const res = await Utils.apiFetch('/coach/trainees');
        (res.data || []).forEach((t) => this.mergeContact({
          id: t.userId,
          name: t.name,
          role: 'trainee',
        }));
      }

      if (this.opts.expectedRole === 'owner') {
        const res = await Utils.apiFetch('/owner/coaches');
        (res.data || []).forEach((u) => this.mergeContact(u));
      }
    }

    mergeContact(user, explicitId) {
      const id = explicitId || user.id;
      if (!id) return;
      const exists = this.conversations.some((c) => c.user.id === id);
      if (exists) return;
      this.conversations.push({
        user: { id, name: user.name, role: user.role || 'coach' },
        lastMessage: null,
        unreadCount: 0,
      });
    }

    updateConversationsCount() {
      const el = document.getElementById(this.opts.conversationsCountEl);
      if (el) el.textContent = String(this.conversations.length);
    }

    renderConversationList() {
      const list = document.getElementById(this.opts.listEl);
      if (!list) return;

      // 📢 pinned read-only معضل channel (all roles)
      const sysBadge = this.systemUnread > 0
        ? `<span class="chat-list-item-badge">${this.systemUnread}</span>`
        : '';
      const systemItem = `
        <div class="chat-list-item chat-list-item-system${this.selectedMode === 'system' ? ' active' : ''}" data-user-id="${SYSTEM_ID}">
          <div class="chat-list-item-avatar chat-avatar-system"><span>📢</span></div>
          <div class="chat-list-item-content">
            <div class="chat-list-item-name"><span>📢 معضل</span></div>
            <div class="chat-list-item-preview">إعلانات وتنبيهات النظام — للعرض فقط</div>
          </div>
          ${sysBadge}
        </div>`;

      const peopleHtml = this.conversations.map((conv) => {
        const u = conv.user;
        const isSupport = u.role === 'super_owner';
        const displayName = isSupport ? 'معضل' : u.name;
        const active = (!isSupport && u.id === this.selectedUserId && this.selectedMode === 'chat') ? ' active' : '';
        const supportActive = (isSupport && u.id === this.selectedUserId && this.selectedMode === 'chat') ? ' active' : '';
        const initial = (displayName || '?').charAt(0);
        const preview = conv.lastMessage
          ? Utils.formatPreview(conv.lastMessage.message)
          : (isSupport ? '💬 الدعم والمساعدة — ابعتلنا أي مشكلة' : 'ابدأ المحادثة');
        const time = conv.lastMessage ? Utils.getTimeAgo(conv.lastMessage.createdAt) : '';
        const badge = conv.unreadCount > 0
          ? `<span class="chat-list-item-badge">${conv.unreadCount}</span>`
          : '';
        const isUnread = conv.unreadCount > 0 ? ' unread-conv' : '';

        return `
          <div class="chat-list-item${active}${supportActive}${isUnread}" data-user-id="${u.id}">
            <div class="chat-list-item-avatar chat-list-item-avatar-btn" data-profile-id="${u.id}" title="عرض الملف">
              <span>${initial}</span>
              <span class="chat-status-dot ${this.connected ? 'online' : 'offline'}"></span>
            </div>
            <div class="chat-list-item-content">
              <div class="chat-list-item-name">
                <span>${displayName}</span>
                <span class="chat-list-item-time">${time}</span>
              </div>
              <div class="chat-list-item-preview">${preview}</div>
            </div>
            ${badge}
          </div>`;
      }).join('');

      // 👻 ex-players (coach only) — gray, read-only snapshots, no chat
      const exHeader = this.exPlayers.length
        ? `<div class="chat-section-title">👥 لاعبين سابقين (سابه)</div>`
        : '';
      const exHtml = this.exPlayers.map((p) => {
        const active = (this.selectedMode === 'ex' && p.userId === this.selectedExUserId) ? ' active' : '';
        const initial = (p.name || '?').charAt(0);
        return `
          <div class="chat-list-item chat-list-item-ex${active}" data-user-id="${EX_PREFIX}${p.userId}">
            <div class="chat-list-item-avatar chat-avatar-ex" data-profile-id="${p.userId}" title="عرض الملف (عرض فقط)">
              <span>${initial}</span>
            </div>
            <div class="chat-list-item-content">
              <div class="chat-list-item-name"><span>${p.name}</span></div>
              <div class="chat-list-item-preview">لاعب سابق 👻 — عرض فقط</div>
            </div>
          </div>`;
      }).join('');

      const emptyHint = (!this.conversations.length && !this.exPlayers.length)
        ? `
          <div class="empty-state" style="padding:24px 16px;text-align:center;">
            <span class="empty-state-icon">💬</span>
            <h3>لا توجد محادثات</h3>
            <p>ابدأ محادثة جديدة عند توفر جهات اتصال</p>
          </div>`
        : '';

      list.innerHTML = systemItem + peopleHtml + exHeader + exHtml + emptyHint;

      list.querySelectorAll('[data-user-id]').forEach((item) => {
        item.addEventListener('click', () => {
          const userId = item.getAttribute('data-user-id');
          if (userId === SYSTEM_ID) {
            this.selectSystemChannel();
          } else if (userId.startsWith(EX_PREFIX)) {
            this.openExPlayer(userId.slice(EX_PREFIX.length));
          } else {
            const name = item.querySelector('.chat-list-item-name span')?.textContent;
            this.selectConversation(userId, name);
          }
          if (typeof this.opts.onMobileSelect === 'function') {
            this.opts.onMobileSelect();
          }
        });
      });

      // 🧑 avatar tap → full profile popup (never opens a chat by itself)
      list.querySelectorAll('[data-profile-id]').forEach((avatar) => {
        avatar.addEventListener('click', (e) => {
          e.stopPropagation();
          this.openProfile(avatar.getAttribute('data-profile-id'));
        });
      });

      this.updateConversationsCount();
    }

    async selectConversation(userId, displayName) {
      this.selectedMode = 'chat';
      this.selectedUserId = userId;
      this.selectedExUserId = null;
      const conv = this.conversations.find((c) => c.user.id === userId);
      const user = conv?.user;
      const isSupport = user?.role === 'super_owner';

      const name = displayName || (isSupport ? 'معضل' : null) || user?.name || 'محادثة';
      const role = user?.role;

      if (this.opts.nameEl) {
        const nameEl = document.getElementById(this.opts.nameEl);
        if (nameEl) nameEl.textContent = name;
      }
      if (this.opts.roleEl) {
        const roleEl = document.getElementById(this.opts.roleEl);
        if (roleEl) roleEl.textContent = isSupport ? '💬 دعم' : roleLabel(role);
      }
      if (this.opts.statusEl) {
        const statusEl = document.getElementById(this.opts.statusEl);
        if (statusEl && this.connected) {
          statusEl.textContent = 'متصل';
          statusEl.className = 'chat-status-online';
        }
      }

      if (this.opts.avatarEl) {
        const avatarEl = document.getElementById(this.opts.avatarEl);
        if (avatarEl) {
          avatarEl.innerHTML = `<span>${name.charAt(0)}</span>`;
          avatarEl.setAttribute('data-profile-id', userId);
        }
      }

      if (this.opts.roomEl) {
        document.getElementById(this.opts.roomEl)?.classList.add('active');
      }

      this.showComposer();
      this.enableInput(true);
      this.renderConversationList();

      try {
        const res = await Utils.apiFetch(`/chat/conversations/${userId}`);
        this.messages = res.data || [];
        this.renderMessages();

        if (conv) conv.unreadCount = 0;
      } catch (err) {
        this.showError(err.message || 'تعذر تحميل الرسائل');
      }
    }

    renderMessages() {
      const area = document.getElementById(this.opts.messagesEl);
      if (!area) return;

      if (!this.messages.length) {
        area.innerHTML = `
          <div class="empty-state" style="flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:40px;">
            <div style="font-size:48px;margin-bottom:16px;">💬</div>
            <p style="color:var(--muted);">لا توجد رسائل بعد — ابدأ المحادثة</p>
          </div>`;
        return;
      }

      area.innerHTML = '';
      let lastDate = null;

      this.messages.forEach((m) => {
        const msgDate = Utils.formatDate(m.createdAt);
        if (msgDate !== lastDate) {
          lastDate = msgDate;
          const sep = document.createElement('div');
          sep.className = 'chat-date-separator';
          sep.textContent = msgDate;
          area.appendChild(sep);
        }
        area.appendChild(this.createBubbleMessage(m));
      });

      // Scroll to bottom smoothly
      requestAnimationFrame(() => {
        area.scrollTop = area.scrollHeight;
      });
    }

    createBubbleMessage(msg) {
      const mine = msg.senderId === this.user.id;
      const div = document.createElement('div');
      const isStoreInquiry = msg.messageType === 'STORE_PRODUCT_INQUIRY';
      const isFoodSystem = msg.messageType === 'food_meal_status' || msg.messageType === 'food_meal_update';
      div.className = `chat-bubble ${mine ? 'sent' : 'received'}${isStoreInquiry ? ' store-inquiry' : ''}${isFoodSystem ? ' store-inquiry' : ''}`;
      div.dataset.id = msg.id;

      if (isStoreInquiry || isFoodSystem) {
        // Store Product Inquiry / Food system message — visually distinguishable from ordinary chat.
        const badge = document.createElement('div');
        badge.className = 'chat-bubble-store-badge';
        badge.textContent = isFoodSystem
          ? (msg.messageType === 'food_meal_update' ? '[معضل] تحديث وجبة من المشرف' : '[معضل] حالة وجبتك المخصصة')
          : '[Store Product Inquiry] استفسار منتج من المتجر';
        div.appendChild(badge);

        const body = String(msg.message || '').split('\n').map((line) => {
          const el = document.createElement('div');
          if (/^Trainee:|^Product:|^Reason:|^The trainee is considering/.test(line)) {
            el.className = 'store-inquiry-line';
          }
          el.textContent = line;
          return el;
        });
        body.forEach((el) => div.appendChild(el));
      } else {
        const textSpan = document.createElement('div');
        textSpan.className = 'chat-bubble-text';
        if (msg.messageType && String(msg.messageType).startsWith('food_meal')) {
          // System food messages use **bold** markers — render them safely
          textSpan.innerHTML = String(msg.message || '')
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            .replace(/\n/g, '<br/>');
        } else {
          textSpan.textContent = msg.message;
        }
        div.appendChild(textSpan);
      }

      const metaSpan = document.createElement('div');
      metaSpan.className = 'chat-bubble-meta';
      metaSpan.textContent = Utils.formatTime(msg.createdAt);

      if (mine) {
        const statusSpan = document.createElement('span');
        statusSpan.className = 'chat-bubble-status';
        statusSpan.textContent = msg.isRead ? '✓✓ مقروءة' : '✓ تم الإرسال';
        metaSpan.appendChild(statusSpan);
      }

      div.appendChild(metaSpan);
      return div;
    }

    async resyncAfterReconnect() {
      if (!this.selectedUserId) return;
      try {
        const res = await Utils.apiFetch(`/chat/conversations/${this.selectedUserId}`);
        this.messages = res.data || [];
        this.renderMessages();
      } catch (err) {
        console.warn('Chat resync after reconnect failed:', err.message);
      }
    }

    upsertMessage(msg) {
      if (!msg?.id || this.messages.some((m) => m.id === msg.id)) {
        return false;
      }
      this.messages.push(msg);
      const area = document.getElementById(this.opts.messagesEl);
      if (!area) return true;

      const empty = area.querySelector('.empty-state');
      if (empty) empty.remove();

      // Check if we need a date separator
      const lastMsg = this.messages[this.messages.length - 2];
      if (lastMsg) {
        const lastDate = Utils.formatDate(lastMsg.createdAt);
        const newDate = Utils.formatDate(msg.createdAt);
        if (lastDate !== newDate) {
          const sep = document.createElement('div');
          sep.className = 'chat-date-separator';
          sep.textContent = newDate;
          area.appendChild(sep);
        }
      }

      area.appendChild(this.createBubbleMessage(msg));
      requestAnimationFrame(() => {
        area.scrollTop = area.scrollHeight;
      });
      return true;
    }

    onNewMessage(msg) {
      if (!msg?.id) return;

      const partnerId = msg.senderId === this.user.id ? msg.receiverId : msg.senderId;

      const conv = this.conversations.find((c) => c.user.id === partnerId);
      if (conv) {
        conv.lastMessage = msg;
        if (msg.senderId !== this.user.id && partnerId !== this.selectedUserId) {
          conv.unreadCount = (conv.unreadCount || 0) + 1;
        }
      } else if (msg.sender) {
        this.conversations.unshift({
          user: msg.sender,
          lastMessage: msg,
          unreadCount: partnerId !== this.selectedUserId ? 1 : 0,
        });
      }

      this.renderConversationList();
      this.updateConversationsCount();

      if (partnerId !== this.selectedUserId) return;

      this.upsertMessage(msg);
    }

    // ================= معضل CHANNEL + EX-PLAYERS + PROFILE =================

    ensureStyles() {
      if (document.getElementById('m3dl-chat-extras-style')) return;
      const css = `
        .chat-list-item-system .chat-list-item-avatar { background: linear-gradient(135deg, var(--warning, #f59e0b), var(--danger, #dc2626)); }
        .chat-list-item-ex { opacity: .75; }
        .chat-list-item-ex .chat-list-item-avatar { background: #6b7280; filter: grayscale(1); }
        .chat-list-item-ex .chat-list-item-name span { color: var(--text-muted, #9ca3af); }
        .chat-list-item-avatar-btn { cursor: pointer; }
        .chat-section-title { font-size: 12px; font-weight: 700; color: var(--text-muted, #9ca3af); padding: 12px 16px 4px; }
        .chat-bubble-system { background: rgba(245, 158, 11, .10); border: 1px solid rgba(245, 158, 11, .35); }
        .chat-bubble-system .chat-bubble-store-badge { color: var(--warning, #b45309); }
        .m3dl-profile-overlay { position: fixed; inset: 0; background: rgba(15, 23, 42, .55); display: flex; align-items: center; justify-content: center; z-index: 9999; padding: 16px; }
        .m3dl-profile-modal { background: var(--surface, #fff); color: var(--text, #1f2937); border-radius: 16px; max-width: 420px; width: 100%; padding: 22px; box-shadow: 0 24px 70px rgba(0,0,0,.35); max-height: 86vh; overflow: auto; position: relative; }
        .m3dl-profile-modal .mpm-close { position: absolute; top: 10px; left: 12px; border: 0; background: transparent; font-size: 20px; cursor: pointer; color: var(--text-muted, #9ca3af); }
        .m3dl-profile-modal .mpm-avatar { width: 76px; height: 76px; border-radius: 50%; background: linear-gradient(135deg, var(--primary, #2563eb), var(--accent, #3b82f6)); color: #fff; display: flex; align-items: center; justify-content: center; font-size: 30px; font-weight: 800; margin: 0 auto 10px; }
        .m3dl-profile-modal .mpm-avatar.ex { background: #6b7280; filter: grayscale(1); }
        .m3dl-profile-modal h3 { margin: 0 0 2px; text-align: center; font-size: 18px; }
        .m3dl-profile-modal .mpm-role { text-align: center; font-size: 13px; color: var(--text-muted, #9ca3af); margin-bottom: 14px; }
        .m3dl-profile-modal .mpm-row { display: flex; justify-content: space-between; gap: 10px; padding: 8px 2px; border-bottom: 1px solid var(--border-light, #f3f4f6); font-size: 14px; }
        .m3dl-profile-modal .mpm-row .k { color: var(--text-muted, #9ca3af); }
        .m3dl-profile-modal .mpm-row .v { font-weight: 600; text-align: left; }
        .m3dl-profile-modal .mpm-note { margin-top: 12px; font-size: 12.5px; color: var(--text-muted, #9ca3af); background: var(--panel-soft, #f8fafc); border-radius: 10px; padding: 10px; }
        .m3dl-profile-modal .mpm-actions { margin-top: 14px; display: flex; gap: 8px; justify-content: center; }
        .m3dl-profile-modal .mpm-btn { border: 0; border-radius: 10px; padding: 10px 18px; font-size: 14px; font-weight: 700; cursor: pointer; background: var(--primary, #2563eb); color: #fff; }
        .m3dl-profile-modal .mpm-btn.ghost { background: var(--panel-soft, #f1f5f9); color: var(--text, #1f2937); }
        .m3dl-excard { padding: 26px 20px; text-align: center; }
        .m3dl-excard .ex-avatar { width: 92px; height: 92px; border-radius: 50%; background: #6b7280; filter: grayscale(1); color: #fff; display: flex; align-items: center; justify-content: center; font-size: 34px; font-weight: 800; margin: 0 auto 12px; }
        .m3dl-excard .ex-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 16px 0; }
        .m3dl-excard .ex-cell { background: var(--panel-soft, #f8fafc); border: 1px solid var(--border, #e5e7eb); border-radius: 12px; padding: 12px; }
        .m3dl-excard .ex-cell .k { font-size: 12px; color: var(--text-muted, #9ca3af); }
        .m3dl-excard .ex-cell .v { font-size: 16px; font-weight: 800; margin-top: 4px; }
        .m3dl-excard .ex-note { font-size: 12.5px; color: var(--text-muted, #9ca3af); margin-top: 12px; }
        .m3dl-system-empty { flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; padding: 40px; }
      `;
      const style = document.createElement('style');
      style.id = 'm3dl-chat-extras-style';
      style.textContent = css;
      document.head.appendChild(style);
    }

    showComposer() {
      this.ensureStyles();
      const box = document.querySelector('.chat-input-box');
      if (box) box.style.display = '';
    }

    hideComposer() {
      this.ensureStyles();
      const box = document.querySelector('.chat-input-box');
      if (box) box.style.display = 'none';
    }

    async loadSystemState() {
      this.ensureStyles();
      try {
        const res = await Utils.apiFetch('/system-chat/unread-count');
        this.systemUnread = res.data?.count || 0;
      } catch (err) {
        this.systemUnread = 0;
      }
    }

    async loadExPlayers() {
      try {
        const res = await Utils.apiFetch('/chat/ex-trainees');
        this.exPlayers = res.data || [];
      } catch (err) {
        this.exPlayers = [];
      }
    }

    // 📢 read-only معضل channel — no composer, no replies
    async selectSystemChannel() {
      this.selectedMode = 'system';
      this.selectedUserId = null;
      this.selectedExUserId = null;

      const nameEl = this.opts.nameEl && document.getElementById(this.opts.nameEl);
      if (nameEl) nameEl.textContent = '📢 معضل';
      const roleEl = this.opts.roleEl && document.getElementById(this.opts.roleEl);
      if (roleEl) roleEl.textContent = 'قناة النظام — للعرض فقط';
      const statusEl = this.opts.statusEl && document.getElementById(this.opts.statusEl);
      if (statusEl) { statusEl.textContent = ''; }
      const avatarEl = this.opts.avatarEl && document.getElementById(this.opts.avatarEl);
      if (avatarEl) { avatarEl.innerHTML = '<span>📢</span>'; avatarEl.removeAttribute('data-profile-id'); }

      this.hideComposer();
      this.enableInput(false);
      this.renderConversationList();

      try {
        const res = await Utils.apiFetch('/system-chat/messages?limit=100');
        this.systemMessages = res.data?.messages || [];
        this.renderSystemMessages();
      } catch (err) {
        this.showError(err.message || 'تعذر تحميل رسائل معضل');
      }

      if (this.systemUnread > 0) {
        this.systemUnread = 0;
        this.renderConversationList();
        try { await Utils.apiFetch('/system-chat/read-all', { method: 'PUT' }); } catch (e) { /* ignore */ }
      }
    }

    renderSystemMessages() {
      const area = document.getElementById(this.opts.messagesEl);
      if (!area) return;

      if (!this.systemMessages.length) {
        area.innerHTML = `
          <div class="m3dl-system-empty">
            <div style="font-size:48px;margin-bottom:12px;">📢</div>
            <p style="color:var(--muted);">لا توجد إشعارات في قناة معضل بعد</p>
          </div>`;
        return;
      }

      area.innerHTML = '';
      let lastDate = null;

      this.systemMessages.forEach((m) => {
        const msgDate = Utils.formatDate(m.createdAt);
        if (msgDate !== lastDate) {
          lastDate = msgDate;
          const sep = document.createElement('div');
          sep.className = 'chat-date-separator';
          sep.textContent = msgDate;
          area.appendChild(sep);
        }

        const div = document.createElement('div');
        div.className = 'chat-bubble received chat-bubble-system';
        if (m.id) div.dataset.id = m.id;

        const badge = document.createElement('div');
        badge.className = 'chat-bubble-store-badge';
        badge.textContent = `${m.icon || '📢'} معضل`;
        div.appendChild(badge);

        const body = document.createElement('div');
        body.className = 'chat-bubble-text';
        body.innerHTML = String(m.message || '')
          .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
          .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
          .replace(/\n/g, '<br/>');
        div.appendChild(body);

        let actionUrl = m.payload && m.payload.actionUrl;
        if (!actionUrl && m.payload && typeof m.payload === 'object') {
          actionUrl = m.payload.url || m.payload.link || null;
        }
        if (actionUrl) {
          const a = document.createElement('a');
          a.href = actionUrl;
          a.className = 'mpm-btn';
          a.style.cssText = 'display:inline-block;margin-top:8px;font-size:12.5px;padding:7px 14px;text-decoration:none;';
          a.textContent = m.payload?.actionLabel || 'فتح';
          div.appendChild(a);
        }

        const meta = document.createElement('div');
        meta.className = 'chat-bubble-meta';
        meta.textContent = Utils.formatTime(m.createdAt);
        div.appendChild(meta);

        area.appendChild(div);
      });

      requestAnimationFrame(() => {
        area.scrollTop = area.scrollHeight;
      });
    }

    // 👻 ex-player — frozen read-only profile, never a chat
    async openExPlayer(userId) {
      this.selectedMode = 'ex';
      this.selectedUserId = null;
      this.selectedExUserId = userId;

      const p = this.exPlayers.find((x) => x.userId === userId);
      const name = p?.name || 'لاعب سابق';

      const nameEl = this.opts.nameEl && document.getElementById(this.opts.nameEl);
      if (nameEl) nameEl.textContent = name;
      const roleEl = this.opts.roleEl && document.getElementById(this.opts.roleEl);
      if (roleEl) roleEl.textContent = 'لاعب سابق 👻 — للعرض فقط';
      const avatarEl = this.opts.avatarEl && document.getElementById(this.opts.avatarEl);
      if (avatarEl) { avatarEl.innerHTML = `<span>${name.charAt(0)}</span>`; avatarEl.setAttribute('data-profile-id', userId); }

      this.hideComposer();
      this.enableInput(false);
      this.renderConversationList();

      const area = document.getElementById(this.opts.messagesEl);
      if (!area) return;
      area.innerHTML = '<div class="m3dl-system-empty"><p style="color:var(--muted);">جارٍ تحميل الملف…</p></div>';

      const REASONS = {
        subscription_expired: 'انتهاء الاشتراك',
        trainee_changed_coach: 'تغيير الكوتش',
        reassigned_by_owner: 'إعادة إسناد من المالك',
        removed_by_owner: 'إزالة من قبل المالك',
        unassigned_by_coach: 'إلغاء الإسناد من الكوتش',
      };

      try {
        const res = await Utils.apiFetch(`/chat/ex-trainees/${userId}`);
        const d = res.data || {};
        const cell = (k, v) => `
          <div class="ex-cell">
            <div class="k">${k}</div>
            <div class="v">${v !== null && v !== undefined && v !== '' ? v : '—'}</div>
          </div>`;
        const endedDate = d.endedAt ? Utils.formatDate(d.endedAt) : '—';
        area.innerHTML = `
          <div class="m3dl-excard">
            <div class="ex-avatar">${(d.name || '?').charAt(0)}</div>
            <h3 style="margin:0;">${d.name}</h3>
            <div style="font-size:13px;color:var(--muted);">لاعب سابق 👻</div>
            <div class="ex-grid">
              ${cell('العمر', d.age)}
              ${cell('الطول (سم)', d.heightCm)}
              ${cell('الوزن (كجم)', d.weightKg)}
              ${cell('الهدف', d.goal)}
            </div>
            <div style="font-size:13px;color:var(--muted);text-align:right;line-height:1.9;">
              <div><strong>تاريخ الانتهاء:</strong> ${endedDate}</div>
              <div><strong>السبب:</strong> ${REASONS[d.endedReason] || d.endedReason || '—'}</div>
            </div>
            <div class="ex-note">${d.isFrozenSnapshot
              ? 'البيانات متجمدة (Snapshot) وقت انتهاء العلاقة.'
              : 'بيانات أرشيفية للعرض فقط.'}<br/>لا يمكن فتح محادثة مع لاعب سابق.</div>
          </div>`;
      } catch (err) {
        area.innerHTML = `<div class="m3dl-system-empty"><p style="color:var(--muted);">${err.message || 'تعذر تحميل الملف'}</p></div>`;
      }
    }

    // 🧑 profile popup — avatar tap anywhere in the list/header
    async openProfile(userId) {
      if (!userId || userId === SYSTEM_ID || userId.startsWith(EX_PREFIX)) return;
      this.ensureStyles();

      document.querySelectorAll('.m3dl-profile-overlay').forEach((el) => el.remove());
      const overlay = document.createElement('div');
      overlay.className = 'm3dl-profile-overlay';
      overlay.innerHTML = `
        <div class="m3dl-profile-modal">
          <button class="mpm-close" aria-label="إغلاق">✕</button>
          <div style="text-align:center;color:var(--text-muted);padding:20px;">جارٍ تحميل الملف…</div>
        </div>`;
      document.body.appendChild(overlay);
      overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
      overlay.querySelector('.mpm-close').addEventListener('click', () => overlay.remove());

      const modal = overlay.querySelector('.m3dl-profile-modal');

      try {
        const res = await Utils.apiFetch(`/chat/contact-profile/${userId}`);
        const d = res.data || {};
        const isEx = d.chatAllowed === false;
        const row = (k, v) => `
          <div class="mpm-row"><span class="k">${k}</span><span class="v">${v !== null && v !== undefined && v !== '' ? v : '—'}</span></div>`;

        let infoRows = '';
        if (d.coach) {
          infoRows += row('التصنيف', d.coach.specialization);
          infoRows += row('سنوات الخبرة', d.coach.yearsOfExperience);
          infoRows += row('اللغات', d.coach.languages);
          infoRows += row('النوع', d.coach.coachType === 'volunteer' ? 'متطوع' : 'كوتش جيم');
          infoRows += row('موثق', d.coach.verifiedCoach ? 'نعم ✅' : 'لا');
          if (d.coach.biography) infoRows += row('نبذة', d.coach.biography);
          if ((d.coach.certificates || []).length) {
            infoRows += row('الشهادات', d.coach.certificates.map((c) => c.name).join('، '));
          }
        } else if (d.trainee) {
          infoRows += row('العمر', d.trainee.age);
          infoRows += row('الطول (سم)', d.trainee.heightCm);
          infoRows += row('الوزن (كجم)', d.trainee.weightKg);
          infoRows += row('الهدف', d.trainee.goal);
          infoRows += row('الخبرة', d.trainee.experience);
        }

        const roleText = d.user?.role === 'super_owner' ? '💬 معضل — الدعم' : roleLabel(d.user?.role);

        modal.innerHTML = `
          <button class="mpm-close" aria-label="إغلاق">✕</button>
          <div class="mpm-avatar${isEx ? ' ex' : ''}">${(d.user?.name || '?').charAt(0)}</div>
          <h3>${d.user?.name || 'ملف'}</h3>
          <div class="mpm-role">${roleText}${isEx ? ' · لاعب سابق 👻' : ''}</div>
          ${infoRows || '<div class="mpm-note">لا توجد بيانات إضافية.</div>'}
          ${isEx ? `<div class="mpm-note">هذا اللاعب سابق — الملف للعرض فقط ولا يمكن فتح محادثة معه.${d.isFrozenSnapshot ? ' البيانات متجمدة وقت انتهاء العلاقة.' : ''}</div>` : ''}
          <div class="mpm-actions">
            ${d.chatAllowed !== false ? `<button class="mpm-btn" data-open-chat="${userId}">💬 فتح المحادثة</button>` : ''}
            <button class="mpm-btn ghost" data-close>إغلاق</button>
          </div>`;

        modal.querySelector('.mpm-close').addEventListener('click', () => overlay.remove());
        modal.querySelector('[data-close]')?.addEventListener('click', () => overlay.remove());
        const openChatBtn = modal.querySelector('[data-open-chat]');
        if (openChatBtn) {
          openChatBtn.addEventListener('click', () => {
            overlay.remove();
            this.selectConversation(userId);
          });
        }
      } catch (err) {
        modal.innerHTML = `
          <button class="mpm-close" aria-label="إغلاق">✕</button>
          <div style="text-align:center;color:var(--text-muted);padding:20px;">${err.message || 'تعذر تحميل الملف'}</div>`;
        modal.querySelector('.mpm-close').addEventListener('click', () => overlay.remove());
      }
    }

    bindInput() {
      const input = document.getElementById(this.opts.inputEl);
      const btn = document.getElementById(this.opts.sendBtnEl);
      if (!input) return;

      const send = () => this.sendMessage();
      btn?.addEventListener('click', send);
      input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          send();
        }
      });

      // Typing indicator
      input.addEventListener('input', () => {
        if (this.socket && this.selectedUserId) {
          this.socket.emit('typing', {
            receiverId: this.selectedUserId,
            isTyping: input.value.trim().length > 0,
          });
          clearTimeout(this.typingTimeout);
          this.typingTimeout = setTimeout(() => {
            if (this.socket) {
              this.socket.emit('typing', {
                receiverId: this.selectedUserId,
                isTyping: false,
              });
            }
          }, 2000);
        }
      });
    }

    enableInput(enabled) {
      const input = document.getElementById(this.opts.inputEl);
      const btn = document.getElementById(this.opts.sendBtnEl);
      if (input) input.disabled = !enabled;
      if (btn) btn.disabled = !enabled;
    }

    async sendMessage() {
      const input = document.getElementById(this.opts.inputEl);
      if (!input || !this.selectedUserId || this.selectedMode !== 'chat') {
        if (this.selectedMode !== 'chat') return; // معضل/ex-players are read-only
        this.showError('اختر محادثة أولاً');
        return;
      }

      const text = input.value.trim();
      if (!text) return;

      input.value = '';
      input.disabled = true;

      try {
        const res = await Utils.apiFetch('/chat/messages', {
          method: 'POST',
          body: JSON.stringify({ receiverId: this.selectedUserId, message: text }),
        });
        const msg = res.data;
        if (msg) this.upsertMessage(msg);

        const conv = this.conversations.find((c) => c.user.id === this.selectedUserId);
        if (conv) conv.lastMessage = msg;
        this.renderConversationList();
      } catch (err) {
        this.showError(err.message || 'فشل إرسال الرسالة');
        input.value = text;
      } finally {
        input.disabled = false;
        input.focus();
      }
    }

    showError(message) {
      if (typeof this.opts.onError === 'function') {
        this.opts.onError(message);
        return;
      }
      console.error(message);
      alert(message);
    }
  }

  global.M3DLChat = {
    init(options) {
      const chat = new M3DLChat(options);
      return chat.init().then(() => chat);
    },
  };
})(typeof window !== 'undefined' ? window : global);