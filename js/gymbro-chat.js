/**
 * GymBro real-time chat (REST + Socket.IO).
 * Requires: api-config.js, socket.io client CDN, auth token in localStorage.
 */
(function (global) {
  const ROLE_LABELS = {
    coach: 'كوتش',
    trainee: 'متدرب',
    owner: 'مالك',
    super_owner: 'سوبر أونر',
  };

  function getToken() {
    return localStorage.getItem('token') || localStorage.getItem('gymbro_token');
  }

  function getCurrentUser() {
    const raw = localStorage.getItem('user') || localStorage.getItem('gymbro_user');
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return parsed.user || parsed;
    } catch {
      return null;
    }
  }

  function getSocketUrl() {
    if (typeof SOCKET_BASE !== 'undefined') return SOCKET_BASE;
    if (typeof API_BASE !== 'undefined') return API_BASE.replace(/\/api\/?$/, '');
    return 'http://localhost:5000';
  }

  function formatTime(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  }

  function formatPreview(text) {
    if (!text) return 'لا توجد رسائل بعد';
    return text.length > 40 ? `${text.slice(0, 40)}…` : text;
  }

  function roleLabel(role) {
    return ROLE_LABELS[role] || role || '';
  }

  async function apiFetch(path, options) {
    const token = getToken();
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options?.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || 'Request failed');
    }
    return data;
  }

  class GymBroChat {
    constructor(options) {
      this.opts = options;
      this.user = null;
      this.socket = null;
      this.conversations = [];
      this.messages = [];
      this.selectedUserId = null;
      this.connected = false;
    }

    async init() {
      const token = getToken();
      this.user = getCurrentUser();

      if (!token || !this.user) {
        this.redirectToLogin();
        return;
      }

      if (this.opts.expectedRole && this.user.role !== this.opts.expectedRole) {
        this.showError('هذا الحساب غير مصرح له بفتح هذه الصفحة');
        return;
      }

      this.connectSocket(token);

      try {
        await this.loadConversations();
        await this.loadExtraContacts();
        this.renderConversationList();

        if (this.opts.autoSelectFirst && this.conversations.length) {
          await this.selectConversation(this.conversations[0].user.id);
        }
      } catch (err) {
        this.showError(err.message || 'تعذر تحميل المحادثات');
      }

      this.bindInput();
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
      if (typeof io === 'undefined') {
        console.warn('Socket.IO client not loaded');
        return;
      }

      this.socket = io(getSocketUrl(), {
        auth: { token },
        transports: ['websocket', 'polling'],
      });

      this.socket.on('connect', () => {
        this.connected = true;
        this.setConnectionStatus(true);
        this.resyncAfterReconnect();
      });

      this.socket.on('disconnect', () => {
        this.connected = false;
        this.setConnectionStatus(false);
      });

      this.socket.on('connect_error', () => {
        this.connected = false;
        this.setConnectionStatus(false);
      });

      this.socket.on('new_message', (msg) => {
        this.onNewMessage(msg);
      });
    }

    setConnectionStatus(online) {
      const el = document.getElementById(this.opts.statusEl);
      if (!el) return;
      el.textContent = online ? 'متصل' : 'غير متصل';
    }

    async loadConversations() {
      const res = await apiFetch('/chat/conversations');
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
        const res = await apiFetch('/coach/trainees');
        (res.data || []).forEach((t) => this.mergeContact({
          id: t.userId,
          name: t.name,
          role: 'trainee',
        }));
      }

      if (this.opts.expectedRole === 'owner') {
        const res = await apiFetch('/owner/coaches');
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

      if (!this.conversations.length) {
        list.innerHTML = `
          <div class="empty-state" style="padding:24px 16px;text-align:center;">
            <span class="empty-state-icon">💬</span>
            <h3>لا توجد محادثات</h3>
            <p>ابدأ محادثة جديدة عند توفر جهات اتصال</p>
          </div>`;
        return;
      }

      list.innerHTML = this.conversations.map((conv) => {
        const u = conv.user;
        const active = u.id === this.selectedUserId ? ' active' : '';
        const initial = (u.name || '?').charAt(0);
        const preview = conv.lastMessage
          ? formatPreview(conv.lastMessage.message)
          : 'ابدأ المحادثة';
        const time = conv.lastMessage ? formatTime(conv.lastMessage.createdAt) : '';
        const badge = conv.unreadCount > 0
          ? `<span class="chat-list-item-badge">${conv.unreadCount}</span>`
          : '';

        if (this.opts.listStyle === 'owner') {
          return `
            <div class="chat-conversation-item${active}" data-user-id="${u.id}" data-name="${u.name}" data-role="${u.role}">
              <div class="chat-conversation-avatar">${initial}</div>
              <div class="chat-conversation-info">
                <div class="chat-conversation-name">${u.name} ${badge}</div>
                <div class="chat-conversation-preview">${preview}</div>
              </div>
              <div class="chat-conversation-meta">
                <div class="chat-conversation-time">${time}</div>
              </div>
            </div>`;
        }

        return `
          <div class="chat-list-item${active}" data-user-id="${u.id}">
            ${badge}
            <div class="chat-list-item-avatar"><span>${initial}</span></div>
            <div class="chat-list-item-content">
              <div class="chat-list-item-name">
                <span>${u.name}</span>
                <span class="chat-list-item-time">${time}</span>
              </div>
              <div class="chat-list-item-preview">${preview}</div>
            </div>
          </div>`;
      }).join('');

      list.querySelectorAll('[data-user-id]').forEach((item) => {
        item.addEventListener('click', () => {
          const userId = item.getAttribute('data-user-id');
          const name = item.getAttribute('data-name') || item.querySelector('.chat-list-item-name span')?.textContent;
          this.selectConversation(userId, name);
          if (typeof this.opts.onMobileSelect === 'function') {
            this.opts.onMobileSelect();
          }
        });
      });
    }

    async selectConversation(userId, displayName) {
      this.selectedUserId = userId;
      const conv = this.conversations.find((c) => c.user.id === userId);
      const user = conv?.user;

      const name = displayName || user?.name || 'محادثة';
      const role = user?.role;

      if (this.opts.nameEl) {
        const nameEl = document.getElementById(this.opts.nameEl);
        if (nameEl) nameEl.textContent = name;
      }
      if (this.opts.roleEl) {
        const roleEl = document.getElementById(this.opts.roleEl);
        if (roleEl) roleEl.textContent = roleLabel(role);
      }
      if (this.opts.statusEl) {
        const statusEl = document.getElementById(this.opts.statusEl);
        if (statusEl && this.connected) statusEl.textContent = 'متصل';
      }

      if (this.opts.avatarEl) {
        const avatarEl = document.getElementById(this.opts.avatarEl);
        if (avatarEl) avatarEl.innerHTML = `<span>${name.charAt(0)}</span>`;
      }

      if (this.opts.roomEl) {
        document.getElementById(this.opts.roomEl)?.classList.add('active');
      }

      this.enableInput(true);
      this.renderConversationList();

      try {
        const res = await apiFetch(`/chat/conversations/${userId}`);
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
          <div class="empty-state" style="flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;">
            <span class="empty-state-icon">💬</span>
            <p style="color:var(--muted);">لا توجد رسائل بعد — ابدأ المحادثة</p>
          </div>`;
        return;
      }

      if (this.opts.messageStyle === 'bubble') {
        area.innerHTML = '';
        this.messages.forEach((m) => area.appendChild(this.createBubbleMessage(m)));
      } else {
        area.innerHTML = this.messages.map((m) => this.messageHtml(m)).join('');
      }

      area.scrollTop = area.scrollHeight;
    }

    messageHtml(msg) {
      const mine = msg.senderId === this.user.id;
      const cls = mine ? 'sent' : 'received';
      return `
        <div class="chat-message ${cls}" data-id="${msg.id}">
          <div class="chat-message-bubble">
            ${msg.message}
            <span class="chat-message-time">${formatTime(msg.createdAt)}</span>
          </div>
        </div>`;
    }

    createBubbleMessage(msg) {
      const mine = msg.senderId === this.user.id;
      const div = document.createElement('div');
      div.dataset.id = msg.id;
      div.style.maxWidth = '70%';
      div.style.padding = '12px 16px';
      div.style.borderRadius = mine ? '14px 14px 0 14px' : '14px 14px 14px 0';
      div.style.alignSelf = mine ? 'flex-end' : 'flex-start';
      div.style.background = mine
        ? 'linear-gradient(135deg, var(--nav-light, #2563eb), var(--accent, #38bdf8))'
        : 'var(--panel, #fff)';
      div.style.color = mine ? '#fff' : 'var(--text, #111)';
      if (!mine) div.style.border = '1px solid var(--border, #e2e8f0)';
      div.textContent = msg.message;
      return div;
    }

    async resyncAfterReconnect() {
      if (!this.selectedUserId) return;
      try {
        const res = await apiFetch(`/chat/conversations/${this.selectedUserId}`);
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

      if (this.opts.messageStyle === 'bubble') {
        area.appendChild(this.createBubbleMessage(msg));
      } else {
        area.insertAdjacentHTML('beforeend', this.messageHtml(msg));
      }
      area.scrollTop = area.scrollHeight;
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

    bindInput() {
      const input = document.getElementById(this.opts.inputEl);
      const btn = document.getElementById(this.opts.sendBtnEl);
      if (!input) return;

      const send = () => this.sendMessage();
      btn?.addEventListener('click', send);
      input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') send();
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
      if (!input || !this.selectedUserId) {
        this.showError('اختر محادثة أولاً');
        return;
      }

      const text = input.value.trim();
      if (!text) return;

      input.value = '';
      input.disabled = true;

      try {
        const res = await apiFetch('/chat/messages', {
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

  global.GymBroChat = {
    init(options) {
      const chat = new GymBroChat(options);
      return chat.init().then(() => chat);
    },
  };
})(typeof window !== 'undefined' ? window : global);
