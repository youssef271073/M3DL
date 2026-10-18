/**
 * Owner Chat — Sprint 17.7 / 17.7.4
 * Three-section chat: System | Direct | Observed
 * Uses shared M3DLChatUtils.
 */
(function (global) {
  'use strict';

  const Utils = global.M3DLChatUtils;

  // Local toast (owner-chat page doesn't load m3dl-reminder.js)
  function showToast(msg, type) {
    const existing = document.querySelector('.oc-toast');
    if (existing) existing.remove();
    const t = document.createElement('div');
    t.className = 'oc-toast';
    t.style.cssText = 'position:fixed;bottom:24px;right:50%;transform:translateX(50%);background:' +
      (type === 'success' ? '#22c55e' : type === 'error' ? '#ef4444' : '#1d4ed8') +
      ';color:#fff;padding:12px 20px;border-radius:12px;font-size:13px;font-weight:600;z-index:99999;max-width:90vw;text-align:center;';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; setTimeout(() => t.remove(), 300); }, 3000);
  }

  const COLLAPSE_STORAGE_KEY = 'oc_collapsed_sections';

  class OwnerChat {
    constructor() {
      this.user = null;
      this.socket = null;
      this.conversations = { system: [], direct: [], observed: [] };
      this.messages = [];
      this.messageIds = new Set();
      this.msgPage = 1;
      this.hasMoreMessages = false;
      this.loadingOlder = false;
      this.selectedConv = null; // { id, type, permission }
      this.broadcastTargets = new Set();
      this.searchTimeout = null;
      this._typingTimeout = null;
      this.collapsedSections = JSON.parse(localStorage.getItem(COLLAPSE_STORAGE_KEY) || '{}');
    }

    async init() {
      const token = Utils.getToken();
      if (!token) return;

      this.user = Utils.getCurrentUser();
      if (!this.user) {
        try {
          const me = await Utils.apiFetch('/auth/me');
          const payload = (me && me.data && me.data.user) ? me.data : me;
          if (payload && payload.user) {
            this.user = payload.user;
            localStorage.setItem('user', JSON.stringify(me.user || payload.user));
            localStorage.setItem('m3dl_user', JSON.stringify(me.user || payload.user));
          }
        } catch (err) {
          console.error('Failed to fetch user:', err);
          return;
        }
      }

      if (!this.user || !['owner', 'super_owner'].includes(this.user.role)) return;

      this.connectSocket(token);
      this.startPollingFallback();
      await this.loadConversations();

      // Sprint 17.10.2: open a conversation deep-link from the Notification Center
      this.openDeepLinkIfPresent();

      this.bindInputs();
    }

    connectSocket(token) {
      this.socket = Utils.connectSocket(token, {
        'message:new': (data) => this.onNewMessage(data),
        'conversation:updated': (data) => this.onConversationUpdated(data),
        'conversation:typing': (data) => this.onTyping(data),
        'message:read': (data) => this.onMessageRead(data),
        'system_message': (data) => this.onSystemMessage(data),
      });

      // Rejoin conversation room on reconnect
      if (this.socket) {
        this.socket.on('connect', () => {
          if (this.selectedConv?.id) {
            this.socket.emit('conversation:join', { conversationId: this.selectedConv.id });
            // Sprint 17.10.2: restore active-conversation state after reconnect
            this.socket.emit('conversation:active', { conversationId: this.selectedConv.id });
          }
        });
      }
    }

    async loadConversations(silent) {
      if (!silent) this.showSidebarSkeleton();
      try {
        const res = await Utils.apiFetch('/conversations');
        const data = res.data || res;
        this.conversations = {
          system: data.system || [],
          direct: data.direct || [],
          observed: data.observed || [],
        };
        this.renderSidebar();
      } catch (err) {
        console.error('Failed to load conversations:', err);
        if (!silent) this.showSidebarError();
      }
    }

    /**
     * Polling fallback for serverless hosts (Vercel): without a persistent
     * websocket, refresh conversations + the open room every 20s while the
     * socket is down so new messages still appear without a manual refresh.
     */
    startPollingFallback() {
      if (this._pollTimer) return;
      this._pollTimer = setInterval(async () => {
        if (this.socket && this.socket.connected) return; // live — no polling
        try {
          await this.loadConversations(true); // silent: no sidebar skeleton flicker
          if (this.selectedConv) await this.loadMessages();
        } catch (e) { /* best-effort */ }
      }, 20000);
    }

    // ============ SIDEBAR RENDERING ============

    showSidebarSkeleton() {
      const list = document.getElementById('ocConvList');
      if (!list) return;
      let html = '';
      for (let i = 0; i < 8; i++) {
        html += `
          <div class="oc-skeleton">
            <div class="oc-skeleton-avatar"></div>
            <div class="oc-skeleton-lines">
              <div class="oc-skeleton-line oc-skeleton-line-70"></div>
              <div class="oc-skeleton-line"></div>
            </div>
          </div>`;
      }
      list.innerHTML = html;
    }

    showSidebarError() {
      const list = document.getElementById('ocConvList');
      if (!list) return;
      list.innerHTML = `
        <div class="oc-empty">
          <div class="oc-empty-icon">⚠️</div>
          <div class="oc-empty-title">حدث خطأ في التحميل</div>
          <button class="btn btn-sm btn-primary oc-retry-btn" onclick="window.ocChat.loadConversations()">إعادة المحاولة</button>
        </div>`;
    }

    isCollapsed(key) {
      return this.collapsedSections[key] === true;
    }

    toggleSection(key) {
      this.collapsedSections[key] = !this.collapsedSections[key];
      localStorage.setItem(COLLAPSE_STORAGE_KEY, JSON.stringify(this.collapsedSections));
      const body = document.querySelector(`[data-section-body="${key}"]`);
      if (body) body.classList.toggle('collapsed', this.collapsedSections[key]);
      const chevron = document.querySelector(`[data-section-toggle="${key}"] .oc-section-chevron`);
      if (chevron) chevron.textContent = this.collapsedSections[key] ? '▼' : '▲';
    }

    renderSidebar() {
      const list = document.getElementById('ocConvList');
      if (!list) return;

      const system = this.conversations.system;
      const direct = this.conversations.direct;
      const observed = this.conversations.observed;

      let html = '';

      // === System Chat (always pinned) ===
      html += this.renderSectionHeader('📢', 'معضل', system.length, 'system');
      html += `<div class="oc-section-body${this.isCollapsed('system') ? ' collapsed' : ''}" data-section-body="system">`;
      if (system.length === 0) {
        html += '<div class="oc-conv-item" onclick="ocChat.selectSystemChat()"><div class="oc-conv-info"><div class="oc-conv-name oc-conv-name-system">📢 معضل</div><div class="oc-conv-preview">إعلانات وتنبيهات النظام — للعرض فقط</div></div></div>';
      } else {
        system.forEach(c => { html += this.renderConvItem(c, 'system', this.selectedConv?.id === c.id); });
      }
      html += '</div>';

      // === Direct Messages ===
      html += this.renderSectionHeader('💬', 'الرسائل المباشرة', direct.length, 'direct');
      html += `<div class="oc-section-body${this.isCollapsed('direct') ? ' collapsed' : ''}" data-section-body="direct">`;
      if (direct.length === 0) {
        html += '<div class="oc-conv-item oc-conv-item-dim"><div class="oc-conv-info"><div class="oc-conv-preview">لا توجد محادثات مباشرة. ابحث عن كوتش أو متدرب للبدء.</div></div></div>';
      } else {
        direct.forEach(c => { html += this.renderConvItem(c, 'owner', this.selectedConv?.id === c.id); });
      }

      // New conversation button
      html += '<div class="oc-conv-item oc-new-chat-item" onclick="ocChat.showNewChatModal()">';
      html += '<div class="oc-conv-avatar oc-conv-avatar-new">+</div>';
      html += '<div class="oc-conv-info"><div class="oc-conv-name oc-conv-name-accent">محادثة جديدة</div><div class="oc-conv-preview">ابحث عن كوتش أو متدرب</div></div></div>';
      html += '</div>';

      // === Observed Conversations (👁 read-only monitoring) ===
      html += this.renderSectionHeader('👁', 'المراقبة', observed.length, 'observed');
      html += `<div class="oc-section-body${this.isCollapsed('observed') ? ' collapsed' : ''}" data-section-body="observed">`;
      if (observed.length === 0) {
        html += '<div class="oc-conv-item oc-conv-item-dim"><div class="oc-conv-info"><div class="oc-conv-preview">لا توجد محادثات قيد المراقبة. افتح محادثة كوتش ↔ متدرب للمشاهدة (عرض فقط).</div></div></div>';
      } else {
        observed.forEach(c => { html += this.renderConvItem(c, 'observed', this.selectedConv?.id === c.id); });
      }
      html += '</div>';

      list.innerHTML = html;

      // Bind section header clicks (collapse/expand)
      list.querySelectorAll('[data-section-toggle]').forEach(el => {
        el.addEventListener('click', () => this.toggleSection(el.getAttribute('data-section-toggle')));
      });

      // Bind conversation clicks
      list.querySelectorAll('[data-conv-id]').forEach(el => {
        el.addEventListener('click', () => {
          const id = el.getAttribute('data-conv-id');
          const type = el.getAttribute('data-conv-type');
          const perm = el.getAttribute('data-conv-perm');
          this.selectConversation(id, type, perm);
        });
      });
    }

    renderSectionHeader(icon, label, count, sectionKey) {
      const collapsed = this.isCollapsed(sectionKey);
      return `<div class="oc-section-header" data-section-toggle="${sectionKey}">
        <span class="oc-section-icon">${icon}</span>
        <span>${label}</span>
        <span class="oc-section-count">${count}</span>
        <span class="oc-section-chevron">${collapsed ? '▼' : '▲'}</span>
      </div>`;
    }

    renderConvItem(conv, avatarType, isActive) {
      const name = conv.participants?.map(p => p.role === 'super_owner' ? 'معضل' : p.name).join(' ↔ ') || 'محادثة';
      const preview = conv.lastMessage?.message ? Utils.formatPreview(conv.lastMessage.message) : 'لا توجد رسائل بعد';
      const time = conv.lastMessage?.createdAt ? Utils.getTimeAgo(conv.lastMessage.createdAt) : '';
      const badge = conv.unreadCount > 0 ? `<span class="oc-conv-badge">${conv.unreadCount}</span>` : '';
      const readonlyBadge = conv.myPermission === 'READ_ONLY' ? '<span class="oc-conv-readonly">عرض فقط</span>' : '';
      const activeClass = isActive ? ' active' : '';

      return `<div class="oc-conv-item${activeClass}" data-conv-id="${conv.id}" data-conv-type="${conv.type}" data-conv-perm="${conv.myPermission}">
        <div class="oc-conv-avatar ${avatarType}">${avatarType === 'system' ? '📢' : name.charAt(0)}</div>
        <div class="oc-conv-info">
          <div class="oc-conv-name">${name} ${readonlyBadge}</div>
          <div class="oc-conv-preview">${preview}</div>
        </div>
        <div class="oc-conv-meta">
          <div class="oc-conv-time">${time}</div>
          ${badge}
        </div>
      </div>`;
    }

    // ============ CONVERSATION SELECTION ============

    async selectConversation(id, type, permission) {
      // Sprint 17.10.2: leave previous active conversation; mark new one active
      if (this.socket) {
        if (this.selectedConv && this.selectedConv.id !== id) {
          this.socket.emit('conversation:inactive', { conversationId: this.selectedConv.id });
        }
        this.socket.emit('conversation:active', { conversationId: id });
      }
      // Sprint 17.10.3: sync sound manager active-conversation state
      if (window.notificationSound) {
        window.notificationSound.setActiveConversation(id);
      }
      this.selectedConv = { id, type, permission };
      this.messages = [];
      this.messageIds = new Set();
      this.msgPage = 1;
      this.hasMoreMessages = false;

      const main = document.getElementById('ocMain');
      if (main) main.classList.add('active');
      const sidebar = document.getElementById('ocSidebar');
      if (sidebar && window.innerWidth < 768) sidebar.classList.add('hidden');

      this.renderSidebar();
      this.showMessageSkeleton();
      this.updateRoomHeader(type, permission);

      await this.loadMessages();
    }

    async selectSystemChat() {
      if (!this.conversations.system.length) {
        // System chat not loaded yet, trigger load
        await this.loadConversations();
        if (this.conversations.system.length) {
          const sys = this.conversations.system[0];
          this.selectConversation(sys.id, sys.type, sys.myPermission);
        }
      }
    }

    async loadMessages() {
      if (!this.selectedConv) return;
      const id = this.selectedConv.id;
      try {
        const res = await Utils.apiFetch(`/conversations/${id}/messages?page=1&limit=50`);
        const data = res.data || res;
        this.messages = data.messages || [];
        this.messageIds = new Set(this.messages.map(m => m.id));
        this.msgPage = data.page || 1;
        this.hasMoreMessages = data.hasMore || false;
        this.renderMessages();
        this.markAsRead(id);

        // Join socket room
        if (this.socket) {
          this.socket.emit('conversation:join', { conversationId: id });
        }
      } catch (err) {
        console.error('Failed to load messages:', err);
        this.showMessageError();
      }
    }

    updateRoomHeader(type, permission) {
      const nameEl = document.getElementById('ocRoomName');
      const statusEl = document.getElementById('ocRoomStatus');
      const badgeEl = document.getElementById('ocRoomBadge');

      if (!nameEl) return;

      if (type === 'SYSTEM_CHAT') {
        nameEl.textContent = '📢 معضل';
        if (statusEl) statusEl.textContent = 'قناة النظام — للعرض فقط';
        if (badgeEl) { badgeEl.textContent = '📢 معضل'; badgeEl.className = 'oc-room-badge system-badge'; }
      } else if (permission === 'READ_ONLY') {
        nameEl.textContent = 'محادثة مشاهدة';
        if (statusEl) statusEl.textContent = 'عرض فقط';
        if (badgeEl) { badgeEl.textContent = '👁 عرض فقط'; badgeEl.className = 'oc-room-badge readonly-badge'; }
      } else {
        const amSuper = this.user?.role === 'super_owner';
        nameEl.textContent = 'محادثة مباشرة';
        if (statusEl) statusEl.textContent = 'متصل';
        if (badgeEl) { badgeEl.textContent = amSuper ? '💬 معضل' : '🛡 مالك'; badgeEl.className = 'oc-room-badge owner-badge'; }
      }

      // Show/hide input based on permission
      const inputArea = document.getElementById('ocInputArea');
      const broadcastArea = document.getElementById('ocBroadcastArea');
      if (inputArea) inputArea.classList.toggle('oc-hidden', permission !== 'WRITE');
      if (broadcastArea) broadcastArea.classList.toggle('oc-hidden', type !== 'SYSTEM_CHAT');
    }

    // ============ MESSAGES ============

    showMessageSkeleton() {
      const area = document.getElementById('ocMessages');
      if (!area) return;
      area.innerHTML = '<div class="oc-empty"><div class="oc-empty-icon oc-empty-icon-big">⏳</div><div class="oc-empty-text">جاري تحميل الرسائل...</div></div>';
    }

    showMessageError() {
      const area = document.getElementById('ocMessages');
      if (!area) return;
      area.innerHTML = `
        <div class="oc-empty">
          <div class="oc-empty-icon">⚠️</div>
          <div class="oc-empty-title">حدث خطأ</div>
          <button class="btn btn-sm btn-primary oc-retry-btn" onclick="ocChat.selectConversation('${this.selectedConv?.id}', '${this.selectedConv?.type}', '${this.selectedConv?.permission}')">إعادة المحاولة</button>
        </div>`;
    }

    renderMessages() {
      const area = document.getElementById('ocMessages');
      if (!area) return;

      if (!this.messages.length) {
        area.innerHTML = '<div class="oc-empty"><div class="oc-empty-icon">💬</div><div class="oc-empty-title">لا توجد رسائل بعد</div></div>';
        return;
      }

      area.innerHTML = '';

      // Load older messages button at the top
      if (this.hasMoreMessages) {
        const btnWrap = document.createElement('div');
        btnWrap.className = 'oc-load-older';
        const btn = document.createElement('button');
        btn.className = 'btn btn-sm btn-primary';
        btn.textContent = 'تحميل الرسائل الأقدم';
        btn.onclick = () => this.loadOlderMessages();
        btnWrap.appendChild(btn);
        area.appendChild(btnWrap);
      }

      let lastDate = null;

      this.messages.forEach(m => {
        const msgDate = Utils.formatDate(m.createdAt);
        if (msgDate !== lastDate) {
          lastDate = msgDate;
          const sep = document.createElement('div');
          sep.className = 'oc-date-sep';
          sep.textContent = msgDate;
          area.appendChild(sep);
        }
        area.appendChild(this.createBubble(m));
      });

      area.scrollTop = area.scrollHeight;
    }

    async loadOlderMessages() {
      if (!this.selectedConv || !this.hasMoreMessages || this.loadingOlder) return;
      this.loadingOlder = true;
      const btnWrap = document.querySelector('.oc-load-older');
      if (btnWrap) btnWrap.classList.add('loading');

      try {
        const nextPage = (this.msgPage || 1) + 1;
        const res = await Utils.apiFetch(`/conversations/${this.selectedConv.id}/messages?page=${nextPage}&limit=50`);
        const data = res.data || res;
        const older = (data.messages || []).filter(m => !this.messageIds.has(m.id));

        const area = document.getElementById('ocMessages');
        const prevScrollHeight = area ? area.scrollHeight : 0;
        const prevScrollTop = area ? area.scrollTop : 0;

        if (older.length > 0) {
          this.messages = [...older, ...this.messages];
          older.forEach(m => this.messageIds.add(m.id));
        }
        this.msgPage = data.page || nextPage;
        this.hasMoreMessages = data.hasMore || false;

        this.renderMessages();

        // Preserve scroll position — no jump
        if (area) {
          area.scrollTop = area.scrollHeight - prevScrollHeight + prevScrollTop;
        }
      } catch (err) {
        console.error('Failed to load older messages:', err);
      } finally {
        this.loadingOlder = false;
        if (btnWrap) btnWrap.classList.remove('loading');
      }
    }

    createBubble(msg) {
      const isMine = msg.senderId === this.user.id;
      const isSystem = this.selectedConv?.type === 'SYSTEM_CHAT';
      const div = document.createElement('div');
      div.className = `oc-message ${isMine ? 'sent' : 'received'}`;
      if (isSystem) div.className = 'oc-message system';
      if (msg.type) div.classList.add('oc-type-' + msg.type);

      const label = document.createElement('div');
      label.className = 'oc-message-label';
      label.textContent = `${msg.sender?.name || ''} · ${Utils.formatTime(msg.createdAt)}`;

      const body = document.createElement('div');
      if (isSystem && typeof msg.message === 'string') {
        // System messages may contain **bold** markers — render safely
        const safe = msg.message
          .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
          .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
          .replace(/\n/g, '<br/>');
        body.innerHTML = safe;
      } else {
        body.textContent = msg.message;
      }

      div.appendChild(label);
      div.appendChild(body);

      // ---- Custom meal request card (سيستم ماسيدج) — super owner approve/reject ----
      if (msg.type === 'food_meal_request' && msg.payload && this.user.role === 'super_owner') {
        const p = msg.payload;
        if (!this._handledRequests) this._handledRequests = new Set();
        const card = document.createElement('div');
        card.className = 'oc-food-card';
        const rows = (Array.isArray(p.components) ? p.components : []).map((c, i) => `
          <div class="oc-food-row">
            <span>${i + 1}. ${String(c.name || '').replace(/</g, '&lt;')}</span>
            <span>${Number(c.grams) || 0} جم</span>
          </div>`).join('');
        const totalG = (Array.isArray(p.components) ? p.components : []).reduce((s, c) => s + (Number(c.grams) || 0), 0);
        card.innerHTML = `
          <div class="oc-food-head">🍽️ وجبة جديدة: ${String(p.name || '').replace(/</g, '&lt;')} <span style="opacity:.7;">(${totalG} جم)</span></div>
          ${p.note ? `<div class="oc-food-note">ملاحظة المتدرب: ${String(p.note).replace(/</g, '&lt;')}</div>` : ''}
          <div class="oc-food-rows">${rows}</div>
          <div class="oc-food-actions">
            <button class="oc-food-approve" data-cmr="${p.customMealId}">🌐 نشر للمنصة + المكروز</button>
            <button class="oc-food-reject" data-cmr="${p.customMealId}">تجاهل</button>
          </div>`;
        div.appendChild(card);
        const approveBtn = card.querySelector('.oc-food-approve');
        const rejectBtn = card.querySelector('.oc-food-reject');
        const done = this._handledRequests.has(p.customMealId);
        if (done) {
          const doneEl = document.createElement('div');
          doneEl.className = 'oc-food-done';
          doneEl.textContent = '✓ تمت مراجعة هذا الطلب';
          card.querySelector('.oc-food-actions').replaceWith(doneEl);
        } else {
          approveBtn.addEventListener('click', () => this.openApproveMealModal(msg));
          rejectBtn.addEventListener('click', async () => {
            if (!confirm('رفض الوجبة "' + p.name + '"؟ هتفضل خاصة بالمتدرب مش هتظهر لحد تاني.')) return;
            try {
              await Utils.apiFetch('/custom-meals/' + p.customMealId + '/reject', { method: 'POST', body: JSON.stringify({}) });
              this._handledRequests.add(p.customMealId);
              rejectBtn.closest('.oc-food-actions').outerHTML = '<div class="oc-food-done">✓ تم الرفض — الوجبة خاصة بالمتدرب</div>';
              showToast('تم رفض الوجبة', 'info');
            } catch (err) { showToast(err.message || 'فشل الرفض', 'error'); }
          });
        }
      } else if (msg.type === 'food_meal_request' && msg.payload && this.user.role === 'owner') {
        const p = msg.payload;
        const note = document.createElement('div');
        note.className = 'oc-food-note';
        note.textContent = 'بانتظار معضل ينشرها للمنصة';
        div.appendChild(note);
      } else if (msg.type === 'coach_signup_request' && msg.payload) {
        const p = msg.payload;
        if (!this._handledSignups) this._handledSignups = new Set();
        const esc = (v) => String(v == null ? '' : v).replace(/</g, '&lt;');
        const rows = [
          ['الاسم', p.name],
          ['البريد', p.email],
          p.phone ? ['الهاتف', p.phone] : null,
          ['نوع الحساب', p.flow === 'volunteer' ? 'متطوع' : 'كوتش جيم'],
          p.experience != null && p.experience !== '' ? ['الخبرة', p.experience + ' سنة'] : null,
          p.specialization ? ['التخصص', p.specialization] : null,
          p.gymName ? ['الجيم', p.gymName] : null,
        ]
          .filter(Boolean)
          .map(([k, v]) => `<div class="oc-food-row"><span>${esc(k)}</span><span>${esc(v)}</span></div>`)
          .join('');
        const card = document.createElement('div');
        card.className = 'oc-food-card';
        card.innerHTML = `
          <div class="oc-food-head">📋 طلب انضمام كوتش: ${esc(p.name)}</div>
          ${p.escalated ? '<div class="oc-food-note">⏰ مرّ عليه أسبوع واتحوّل تلقائياً لمعضل</div>' : ''}
          <div class="oc-food-rows">${rows}</div>
          <div class="oc-food-actions">
            <button class="oc-food-approve" data-su="${esc(p.coachProfileId)}">✔ موافقة وتفعيل</button>
            <button class="oc-food-reject" data-su="${esc(p.coachProfileId)}">✖ رفض</button>
          </div>`;
        div.appendChild(card);

        const suId = p.coachProfileId;
        if (this._handledSignups.has(suId)) {
          const doneEl = document.createElement('div');
          doneEl.className = 'oc-food-done';
          doneEl.textContent = '✓ تمت مراجعة هذا الطلب';
          card.querySelector('.oc-food-actions').replaceWith(doneEl);
        } else {
          card.querySelector('.oc-food-approve').addEventListener('click', async (e) => {
            const btn = e.currentTarget;
            btn.disabled = true;
            btn.textContent = 'جاري التفعيل...';
            try {
              await Utils.apiFetch('/coach-signup/requests/' + suId + '/approve', { method: 'POST', body: JSON.stringify({}) });
              this._handledSignups.add(suId);
              btn.closest('.oc-food-actions').outerHTML = '<div class="oc-food-done">✓ تم الموافقة — الكوتش أصبح نشطاً</div>';
              showToast('تمت الموافقة وتفعيل الكوتش ✓', 'success');
            } catch (err) {
              btn.disabled = false;
              btn.textContent = '✔ موافقة وتفعيل';
              showToast(err.message || 'فشل التفعيل', 'error');
            }
          });
          card.querySelector('.oc-food-reject').addEventListener('click', async (e) => {
            const reason = prompt('سبب الرفض (اختياري):') || '';
            const btn = e.currentTarget;
            btn.disabled = true;
            btn.textContent = 'جاري الرفض...';
            try {
              await Utils.apiFetch('/coach-signup/requests/' + suId + '/reject', {
                method: 'POST',
                body: JSON.stringify({ reason: reason.trim() }),
              });
              this._handledSignups.add(suId);
              btn.closest('.oc-food-actions').outerHTML = '<div class="oc-food-done">✓ تم رفض الطلب</div>';
              showToast('تم رفض طلب الانضمام', 'info');
            } catch (err) {
              btn.disabled = false;
              btn.textContent = '✖ رفض';
              showToast(err.message || 'فشل الرفض', 'error');
            }
          });
        }
      }

      if (isMine) {
        const status = document.createElement('div');
        status.className = 'oc-message-status';
        status.textContent = msg.isRead ? '✓✓ مقروءة' : '✓ تم الإرسال';
        div.appendChild(status);
      }

      return div;
    }

    openApproveMealModal(msg) {
      const p = msg.payload || {};
      const overlay = document.getElementById('ocApproveMealModal');
      if (!overlay) return;
      const list = Array.isArray(p.components) ? p.components : [];
      document.getElementById('ocApproveMealName').textContent = p.name || '--';
      const rows = document.getElementById('ocApproveMealRows');
      rows.innerHTML = list.map((c, i) => `
        <div class="oc-approve-row" data-i="${i}">
          <span class="oc-ar-name">${String(c.name || '').replace(/</g, '&lt;')}</span>
          <input type="number" class="oc-ar-g" value="${Number(c.grams) || 0}" min="1" max="3000" title="جرام"/>
          <input type="number" class="oc-ar-c" placeholder="سعرات" min="0" step="0.1"/>
          <input type="number" class="oc-ar-p" placeholder="بروتين" min="0" step="0.1"/>
          <input type="number" class="oc-ar-cb" placeholder="كربو" min="0" step="0.1"/>
          <input type="number" class="oc-ar-f" placeholder="دهون" min="0" step="0.1"/>
        </div>`).join('');
      overlay.dataset.cmr = p.customMealId;
      overlay.style.display = 'flex';
    }

    async confirmApproveMeal() {
      const overlay = document.getElementById('ocApproveMealModal');
      if (!overlay) return;
      const id = overlay.dataset.cmr;
      const comps = [...overlay.querySelectorAll('.oc-approve-row')].map((r) => ({
        grams: parseInt(r.querySelector('.oc-ar-g').value) || 0,
        calories: parseFloat(r.querySelector('.oc-ar-c').value) || 0,
        protein: parseFloat(r.querySelector('.oc-ar-p').value) || 0,
        carbs: parseFloat(r.querySelector('.oc-ar-cb').value) || 0,
        fat: parseFloat(r.querySelector('.oc-ar-f').value) || 0,
      }));
      const missing = comps.some((c) => !c.grams);
      if (missing) { showToast('لازم تحدد جرام كل مكوّن', 'error'); return; }
      const btn = document.getElementById('ocApproveMealConfirm');
      btn.disabled = true; btn.textContent = 'جاري النشر...';
      try {
        await Utils.apiFetch('/custom-meals/' + id + '/approve', { method: 'POST', body: JSON.stringify({ components: comps }) });
        if (!this._handledRequests) this._handledRequests = new Set();
        this._handledRequests.add(id);
        overlay.style.display = 'none';
        showToast('تم نشر الوجبة للمنصة ✓', 'success');
        this.loadMessages();
      } catch (err) { showToast(err.message || 'فشل النشر', 'error'); }
      btn.disabled = false; btn.textContent = 'نشر الوجبة للمنصة';
    }

    onNewMessage(data) {
      if (!data?.message?.id) return;
      if (data.conversationId !== this.selectedConv?.id) {
        // Update conversation preview
        this.loadConversations();
        return;
      }
      if (this.messageIds.has(data.message.id)) return;
      this.messageIds.add(data.message.id);
      this.messages.push(data.message);
      const area = document.getElementById('ocMessages');
      const empty = area?.querySelector('.oc-empty');
      if (empty) empty.remove();
      // Remove load-older button if present so it stays at top
      const loadOlder = area?.querySelector('.oc-load-older');
      if (loadOlder && area) {
        area.insertBefore(this.createBubble(data.message), loadOlder.nextSibling);
      } else {
        area?.appendChild(this.createBubble(data.message));
      }
      if (area) area.scrollTop = area.scrollHeight;
    }

    onConversationUpdated(data) {
      // Refresh conversation list
      this.loadConversations();
    }

    onTyping(data) {
      const typingEl = document.getElementById('ocTyping');
      if (!typingEl) return;
      if (data.conversationId === this.selectedConv?.id) {
        typingEl.classList.toggle('oc-hidden', !data.isTyping);
        typingEl.textContent = data.isTyping ? 'يكتب...' : '';
      }
    }

    onMessageRead(data) {
      if (!data?.conversationId || data.conversationId !== this.selectedConv?.id) return;
      // Update all my sent messages to read
      this.messages.forEach(m => {
        if (m.senderId === this.user.id) m.isRead = true;
      });
      const area = document.getElementById('ocMessages');
      if (area) {
        area.querySelectorAll('.oc-message-status').forEach(el => {
          el.textContent = '✓✓ مقروءة';
        });
      }
    }

    onSystemMessage() {
      // New system message received via socket — refresh conversation list,
      // and if the System thread is open, reload its (bridged) messages.
      this.loadConversations();
      if (this.selectedConv?.type === 'SYSTEM_CHAT') {
        this.loadMessages();
      }
    }

    async markAsRead(conversationId) {
      try {
        await Utils.apiFetch(`/conversations/${conversationId}/read`, { method: 'PUT' });
      } catch (err) {
        // Silently fail
      }
    }

    // ============ SENDING MESSAGES ============

    async sendMessage() {
      const input = document.getElementById('ocInput');
      if (!input || !this.selectedConv) return;

      const text = input.value.trim();
      if (!text) return;

      input.value = '';
      input.disabled = true;

      try {
        const res = await Utils.apiFetch(`/conversations/${this.selectedConv.id}/messages`, {
          method: 'POST',
          body: JSON.stringify({ message: text }),
        });
        const msg = res.data || res;
        if (msg) {
          this.messages.push(msg);
          this.messageIds.add(msg.id);
          const area = document.getElementById('ocMessages');
          area?.appendChild(this.createBubble(msg));
          if (area) area.scrollTop = area.scrollHeight;
        }
      } catch (err) {
        console.error('Failed to send:', err);
        input.value = text;
      } finally {
        input.disabled = false;
        input.focus();
      }
    }

    // ============ BROADCAST ============

    toggleBroadcastTarget(target) {
      if (this.broadcastTargets.has(target)) {
        this.broadcastTargets.delete(target);
      } else {
        this.broadcastTargets.add(target);
      }
      this.renderBroadcastButtons();
    }

    renderBroadcastButtons() {
      const container = document.getElementById('ocBroadcastTargets');
      if (!container) return;
      const targets = ['الكل', 'كل الكوتشز', 'كل المتدربين'];
      container.innerHTML = targets.map(t => {
        const selected = this.broadcastTargets.has(t) ? ' selected' : '';
        return `<button class="oc-broadcast-target${selected}" onclick="ocChat.toggleBroadcastTarget('${t}')">${t}</button>`;
      }).join('');
    }

    async sendBroadcast() {
      const input = document.getElementById('ocBroadcastInput');
      if (!input) return;
      const text = input.value.trim();
      if (!text || this.broadcastTargets.size === 0) return;

      input.disabled = true;
      const btn = document.getElementById('ocBroadcastSend');
      if (btn) btn.disabled = true;

      const targetMap = {
        'الكل': { everyone: true },
        'كل الكوتشز': { allCoaches: true },
        'كل المتدربين': { allTrainees: true },
      };

      const targets = {};
      this.broadcastTargets.forEach(t => {
        Object.assign(targets, targetMap[t] || {});
      });

      if (Object.keys(targets).length === 0) return;

      try {
        await Utils.apiFetch('/conversations/system/broadcast', {
          method: 'POST',
          body: JSON.stringify({ message: text, targets }),
        });
        input.value = '';
        this.broadcastTargets.clear();
        this.renderBroadcastButtons();
        // Refresh system chat (bridged messages will include the new broadcast)
        if (this.selectedConv?.type === 'SYSTEM_CHAT') {
          this.loadMessages();
        }
      } catch (err) {
        console.error('Broadcast failed:', err);
      } finally {
        input.disabled = false;
        if (btn) btn.disabled = false;
      }
    }

    // ============ NEW CHAT MODAL ============

    showNewChatModal() {
      const overlay = document.getElementById('ocNewChatModal');
      if (overlay) overlay.classList.add('oc-show');
      document.getElementById('ocSearchUsers')?.focus();
    }

    hideNewChatModal() {
      const overlay = document.getElementById('ocNewChatModal');
      if (overlay) overlay.classList.remove('oc-show');
      const input = document.getElementById('ocSearchUsers');
      if (input) input.value = '';
      const results = document.getElementById('ocSearchResults');
      if (results) results.innerHTML = '';
    }

    async searchUsers() {
      const input = document.getElementById('ocSearchUsers');
      if (!input) return;
      const q = input.value.trim();
      const resultsEl = document.getElementById('ocSearchResults');
      if (q.length < 2) {
        if (resultsEl) resultsEl.innerHTML = '';
        return;
      }

      clearTimeout(this.searchTimeout);
      this.searchTimeout = setTimeout(async () => {
        try {
          const res = await Utils.apiFetch(`/conversations/search?q=${encodeURIComponent(q)}`);
          const users = res.data || res;
          const container = document.getElementById('ocSearchResults');
          if (!container) return;
          if (!users.length) {
            container.innerHTML = '<div class="oc-empty oc-empty-sm"><div class="oc-empty-text">لا توجد نتائج</div></div>';
            return;
          }
          container.innerHTML = users.map(u => `
            <div class="oc-conv-item" onclick="ocChat.startDirectChat('${u.id}', '${u.name}')">
              <div class="oc-conv-avatar owner">${u.name.charAt(0)}</div>
              <div class="oc-conv-info">
                <div class="oc-conv-name">${u.name} <span class="oc-user-role-label">${u.role === 'coach' ? 'كوتش' : 'متدرب'}</span></div>
              </div>
            </div>
          `).join('');
        } catch (err) {
          console.error('Search failed:', err);
        }
      }, 300);
    }

    async startDirectChat(userId, userName) {
      this.hideNewChatModal();
      try {
        const res = await Utils.apiFetch('/conversations', {
          method: 'POST',
          body: JSON.stringify({ type: 'OWNER_CHAT', participantId: userId }),
        });
        const data = res.data || res;
        await this.loadConversations();
        this.selectConversation(data.id, 'OWNER_CHAT', 'WRITE');
      } catch (err) {
        console.error('Failed to create conversation:', err);
      }
    }

    // ============ BIND INPUTS ============

    bindInputs() {
      const input = document.getElementById('ocInput');
      const btn = document.getElementById('ocSendBtn');
      if (input) {
        input.addEventListener('keypress', (e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            this.sendMessage();
          }
        });
        // Typing indicator
        input.addEventListener('input', () => {
          if (this.socket && this.selectedConv) {
            this.socket.emit('conversation:typing', {
              conversationId: this.selectedConv.id,
              isTyping: input.value.trim().length > 0,
            });
            clearTimeout(this._typingTimeout);
            this._typingTimeout = setTimeout(() => {
              if (this.socket) {
                this.socket.emit('conversation:typing', {
                  conversationId: this.selectedConv.id,
                  isTyping: false,
                });
              }
            }, 2000);
          }
        });
      }
      if (btn) btn.addEventListener('click', () => this.sendMessage());

      // Search input
      const searchInput = document.getElementById('ocSearchSidebar');
      if (searchInput) {
        searchInput.addEventListener('input', () => {
          // Filter sidebar items
          const q = searchInput.value.trim().toLowerCase();
          document.querySelectorAll('.oc-conv-item').forEach(item => {
            const name = item.querySelector('.oc-conv-name')?.textContent || '';
            item.style.display = name.includes(q) ? 'flex' : 'none';
          });
        });
      }
    }

    // ============ MOBILE ============

    closeMobileChat() {
      // Sprint 17.10.2: closing the conversation clears active state
      this.leaveActiveConversation();
      const main = document.getElementById('ocMain');
      if (main) main.classList.remove('active');
      const sidebar = document.getElementById('ocSidebar');
      if (sidebar) sidebar.classList.remove('hidden');
    }

    // ============ Sprint 17.10.2: Active Conversation / Deep-Link ============

    leaveActiveConversation() {
      if (this.socket && this.selectedConv?.id) {
        this.socket.emit('conversation:inactive', { conversationId: this.selectedConv.id });
      }
      // Sprint 17.10.3: clear sound manager active-conversation state
      if (window.notificationSound) {
        window.notificationSound.setActiveConversation(null);
      }
      this.selectedConv = null;
    }

    openConversationById(convId) {
      if (!convId) return false;
      const all = [
        ...(this.conversations.system || []),
        ...(this.conversations.direct || []),
        ...(this.conversations.observed || []),
      ];
      const conv = all.find(c => c.id === convId);
      if (conv) {
        this.selectConversation(conv.id, conv.type, conv.myPermission);
        return true;
      }
      return false;
    }

    openDeepLinkIfPresent() {
      const params = new URLSearchParams(window.location.search);
      const convId = params.get('conv');
      if (!convId) return;
      // Conversations may still be loading; retry a few times after load
      const attemptOpen = () => this.openConversationById(convId);
      attemptOpen();
      setTimeout(attemptOpen, 1000);
      setTimeout(attemptOpen, 3000);
    }
  }

  global.ocChat = new OwnerChat();

  document.addEventListener('DOMContentLoaded', () => {
    if (document.body.getAttribute('data-m3dl-page') === 'owner-chat') {
      global.ocChat.init();
      // Sprint 17.10.2: clear active-conversation state when navigating away
      window.addEventListener('pagehide', () => {
        if (global.ocChat) global.ocChat.leaveActiveConversation();
      });
    }
  });
})(typeof window !== 'undefined' ? window : global);