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
    super_owner: 'سوبر أونر',
  };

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
          if (me && me.user) {
            this.user = me.user;
            localStorage.setItem('user', JSON.stringify(me.user));
            localStorage.setItem('m3dl_user', JSON.stringify(me.user));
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
        'typing': (data) => {
          if (data.userId === this.selectedUserId) {
            this.showTypingIndicator(data.isTyping);
          }
        },
      });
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
          ? Utils.formatPreview(conv.lastMessage.message)
          : 'ابدأ المحادثة';
        const time = conv.lastMessage ? Utils.getTimeAgo(conv.lastMessage.createdAt) : '';
        const badge = conv.unreadCount > 0
          ? `<span class="chat-list-item-badge">${conv.unreadCount}</span>`
          : '';
        const isUnread = conv.unreadCount > 0 ? ' unread-conv' : '';

        return `
          <div class="chat-list-item${active}${isUnread}" data-user-id="${u.id}">
            <div class="chat-list-item-avatar">
              <span>${initial}</span>
              <span class="chat-status-dot ${this.connected ? 'online' : 'offline'}"></span>
            </div>
            <div class="chat-list-item-content">
              <div class="chat-list-item-name">
                <span>${u.name}</span>
                <span class="chat-list-item-time">${time}</span>
              </div>
              <div class="chat-list-item-preview">${preview}</div>
            </div>
            ${badge}
          </div>`;
      }).join('');

      list.querySelectorAll('[data-user-id]').forEach((item) => {
        item.addEventListener('click', () => {
          const userId = item.getAttribute('data-user-id');
          const name = item.querySelector('.chat-list-item-name span')?.textContent;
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
        if (statusEl && this.connected) {
          statusEl.textContent = 'متصل';
          statusEl.className = 'chat-status-online';
        }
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
          ? (msg.messageType === 'food_meal_update' ? '[سيستم ماسيدج] تحديث وجبة من المشرف' : '[سيستم ماسيدج] حالة وجبتك المخصصة')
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
      if (!input || !this.selectedUserId) {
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