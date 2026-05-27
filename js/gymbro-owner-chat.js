/**
 * Owner read-only chat viewer (coach ↔ trainee under owner's gym).
 */
(function (global) {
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

  class GymBroOwnerChat {
    constructor(options) {
      this.opts = options;
      this.user = null;
      this.socket = null;
      this.conversations = [];
      this.messages = [];
      this.selectedConversationId = null;
    }

    async init() {
      const token = getToken();
      this.user = getCurrentUser();

      if (!token || !this.user) {
        window.location.href = 'login-owner.html';
        return;
      }

      if (!['owner', 'super_owner'].includes(this.user.role)) {
        alert('هذا الحساب غير مصرح له بفتح هذه الصفحة');
        return;
      }

      this.setReadOnlyUi(true);
      this.connectSocket(token);

      try {
        const res = await apiFetch('/owner/chat/conversations');
        this.conversations = res.data || [];
        this.renderConversationList();
      } catch (err) {
        this.showError(err.message || 'تعذر تحميل المحادثات');
      }

      this.bindUi();
    }

    setReadOnlyUi(enabled) {
      const banner = document.getElementById(this.opts.readonlyBannerEl);
      const input = document.getElementById(this.opts.inputEl);
      const btn = document.getElementById(this.opts.sendBtnEl);
      if (banner) banner.style.display = enabled ? 'block' : 'none';
      if (input) {
        input.disabled = true;
        input.placeholder = 'عرض فقط — لا يمكن إرسال رسائل';
      }
      if (btn) btn.disabled = true;
    }

    connectSocket(token) {
      if (typeof io === 'undefined') return;

      this.socket = io(getSocketUrl(), {
        auth: { token },
        transports: ['websocket', 'polling'],
      });

      this.socket.on('connect', () => {
        const statusEl = document.getElementById(this.opts.statusEl);
        if (statusEl) statusEl.textContent = 'متصل — عرض فقط';
        this.resyncAfterReconnect();
      });

      this.socket.on('disconnect', () => {
        const statusEl = document.getElementById(this.opts.statusEl);
        if (statusEl) statusEl.textContent = 'غير متصل';
      });

      this.socket.on('receive_message', (msg) => {
        if (!msg?.id) return;
        if (msg.conversationId !== this.selectedConversationId) {
          this.refreshConversationPreview(msg);
          return;
        }
        this.appendMessage(msg);
      });
    }

    refreshConversationPreview(msg) {
      const conv = this.conversations.find((c) => c.conversationId === msg.conversationId);
      if (conv) {
        conv.lastMessage = msg;
        this.renderConversationList();
      }
    }

    renderConversationList() {
      const list = document.getElementById(this.opts.listEl);
      if (!list) return;

      if (!this.conversations.length) {
        list.innerHTML = `
          <div class="empty-state" style="padding:40px 20px;text-align:center;">
            <div style="font-size:48px;opacity:0.5;margin-bottom:16px;">💬</div>
            <div style="font-weight:bold;color:var(--text);">لا توجد محادثات كوتش ↔ متدرب</div>
            <div style="font-size:14px;color:var(--muted);margin-top:8px;">ستظهر المحادثات عند ربط الكوتش والمتدربين في صالتك</div>
          </div>`;
        return;
      }

      list.innerHTML = this.conversations.map((conv) => {
        const active = conv.conversationId === this.selectedConversationId ? ' active' : '';
        const coachName = conv.coach?.name || 'كوتش';
        const traineeName = conv.trainee?.name || 'متدرب';
        const title = `${coachName} ↔ ${traineeName}`;
        const preview = conv.lastMessage
          ? `${conv.lastMessage.sender?.name || ''}: ${formatPreview(conv.lastMessage.message)}`
          : 'لا توجد رسائل بعد';
        const time = conv.lastMessage ? formatTime(conv.lastMessage.createdAt) : '';

        return `
          <div class="chat-conversation-item${active}" data-conversation-id="${conv.conversationId}" data-title="${title}">
            <div class="chat-conversation-avatar">💬</div>
            <div class="chat-conversation-info">
              <div class="chat-conversation-name">${title}</div>
              <div class="chat-conversation-preview">${preview}</div>
            </div>
            <div class="chat-conversation-meta">
              <div class="chat-conversation-time">${time}</div>
            </div>
          </div>`;
      }).join('');

      list.querySelectorAll('[data-conversation-id]').forEach((item) => {
        item.addEventListener('click', () => {
          const id = item.getAttribute('data-conversation-id');
          const title = item.getAttribute('data-title');
          this.selectConversation(id, title);
          if (typeof this.opts.onMobileSelect === 'function') {
            this.opts.onMobileSelect();
          }
        });
      });
    }

    async selectConversation(conversationId, title) {
      this.selectedConversationId = conversationId;

      const nameEl = document.getElementById(this.opts.nameEl);
      const statusEl = document.getElementById(this.opts.statusEl);
      if (nameEl) nameEl.textContent = title || 'محادثة';
      if (statusEl) statusEl.textContent = 'عرض فقط — متابعة مباشرة';

      document.getElementById(this.opts.roomEl)?.classList.add('active');
      this.renderConversationList();

      try {
        const res = await apiFetch(`/owner/chat/conversation/${conversationId}`);
        this.messages = res.data?.messages || [];
        this.renderMessages();

        if (this.socket) {
          this.socket.emit('join_room', { conversationId }, (ack) => {
            if (ack && !ack.success) {
              console.warn('join_room:', ack.message);
            }
          });
        }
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
            <div style="font-size:48px;opacity:0.3;margin-bottom:16px;">💬</div>
            <div style="color:var(--muted);">لا توجد رسائل في هذه المحادثة بعد</div>
          </div>`;
        return;
      }

      area.innerHTML = '';
      this.messages.forEach((m) => area.appendChild(this.createMessageBubble(m)));
      area.scrollTop = area.scrollHeight;
    }

    createMessageBubble(msg) {
      const isCoach = msg.sender?.role === 'coach';
      const div = document.createElement('div');
      div.dataset.id = msg.id;
      div.style.maxWidth = '75%';
      div.style.padding = '10px 14px';
      div.style.borderRadius = '14px';
      div.style.alignSelf = isCoach ? 'flex-end' : 'flex-start';
      div.style.background = isCoach
        ? 'linear-gradient(135deg, var(--nav-light, #2563eb), var(--accent, #38bdf8))'
        : 'var(--panel, #fff)';
      div.style.color = isCoach ? '#fff' : 'var(--text, #111)';
      if (!isCoach) div.style.border = '1px solid var(--border, #e2e8f0)';

      const label = document.createElement('div');
      label.style.fontSize = '11px';
      label.style.opacity = '0.85';
      label.style.marginBottom = '4px';
      label.textContent = `${msg.sender?.name || ''} · ${formatTime(msg.createdAt)}`;

      const body = document.createElement('div');
      body.textContent = msg.message;

      div.appendChild(label);
      div.appendChild(body);
      return div;
    }

    appendMessage(msg) {
      if (this.messages.some((m) => m.id === msg.id)) return;
      this.messages.push(msg);

      const area = document.getElementById(this.opts.messagesEl);
      const empty = area?.querySelector('.empty-state');
      if (empty) empty.remove();
      area?.appendChild(this.createMessageBubble(msg));
      if (area) area.scrollTop = area.scrollHeight;
    }

    bindUi() {
      const input = document.getElementById(this.opts.inputEl);
      const btn = document.getElementById(this.opts.sendBtnEl);
      const blockSend = (e) => {
        e.preventDefault();
        this.showError('المالك يمكنه المتابعة فقط ولا يمكنه إرسال رسائل');
      };
      input?.addEventListener('keydown', blockSend);
      btn?.addEventListener('click', blockSend);
    }

    showError(message) {
      if (typeof this.opts.onError === 'function') {
        this.opts.onError(message);
      } else {
        console.error(message);
      }
    }
  }

  global.GymBroOwnerChat = {
    init(options) {
      const viewer = new GymBroOwnerChat(options);
      return viewer.init().then(() => viewer);
    },
  };
})(typeof window !== 'undefined' ? window : global);
