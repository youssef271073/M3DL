/**
 * M3DL Settings Module - manages trainee settings
 */
(function (global) {
  function getToken() {
    return localStorage.getItem('token') || localStorage.getItem('m3dl_access_token');
  }

  function getCurrentUser() {
    const raw = localStorage.getItem('user') || localStorage.getItem('m3dl_user');
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return parsed.user || parsed;
    } catch { return null; }
  }

  async function apiFetch(path, options = {}) {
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
    if (!res.ok) throw new Error(data.message || 'Request failed');
    return data.data !== undefined ? data.data : data;
  }

  class M3DLSettings {
    constructor() {
      this.settings = null;
      this.user = getCurrentUser();
    }

    async load() {
      try {
        this.settings = await apiFetch('/trainee/settings');
        return this.settings;
      } catch (err) {
        console.error('Failed to load settings:', err);
        return null;
      }
    }

    async update(data) {
      try {
        this.settings = await apiFetch('/trainee/settings', {
          method: 'PUT',
          body: JSON.stringify(data),
        });
        return this.settings;
      } catch (err) {
        throw err;
      }
    }

    async updateProfile(data) {
      try {
        return await apiFetch('/auth/profile', {
          method: 'PUT',
          body: JSON.stringify(data),
        });
      } catch (err) {
        throw err;
      }
    }

    async changePassword(data) {
      try {
        return await apiFetch('/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify(data),
        });
      } catch (err) {
        throw err;
      }
    }

    async deleteAccount() {
      try {
        // Backend exposes account deletion as DELETE /auth/profile.
        return await apiFetch('/auth/profile', {
          method: 'DELETE',
        });
      } catch (err) {
        throw err;
      }
    }

    logout() {
      localStorage.removeItem('token');
      localStorage.removeItem('m3dl_access_token');
      localStorage.removeItem('user');
      localStorage.removeItem('m3dl_user');
      window.location.href = 'index.html';
    }

    renderSettingsForm() {
      const user = this.user || {};
      return `
        <div class="settings-section">
          <h3 class="settings-section-title">المعلومات الشخصية</h3>
          <div class="settings-grid">
            <div class="settings-field">
              <label>الاسم</label>
              <input type="text" id="settingsName" value="${user.name || ''}" placeholder="الاسم الكامل" />
            </div>
            <div class="settings-field">
              <label>البريد الإلكتروني</label>
              <input type="email" id="settingsEmail" value="${user.email || ''}" placeholder="البريد الإلكتروني" />
            </div>
            <div class="settings-field">
              <label>رقم الهاتف</label>
              <input type="tel" id="settingsPhone" value="${user.phone || ''}" placeholder="رقم الهاتف" />
            </div>
            <div class="settings-field">
              <label>كلمة المرور</label>
              <input type="password" id="settingsPassword" placeholder="كلمة المرور الجديدة" />
            </div>
          </div>
          <button class="main-btn" id="settingsSaveBtn">حفظ التغييرات</button>
        </div>

        <div class="settings-section">
          <h3 class="settings-section-title">صورة الملف الشخصي</h3>
          <div class="settings-avatar-section">
            <div class="settings-current-avatar" id="settingsAvatarPreview">
              ${user.avatarUrl ? `<img src="${user.avatarUrl}" alt="Avatar">` : '<span>' + (user.name || '?').charAt(0) + '</span>'}
            </div>
            <input type="file" id="settingsAvatarInput" accept="image/*" style="display:none" />
            <button class="main-btn" id="settingsAvatarBtn">تغيير الصورة</button>
          </div>
        </div>

        <div class="settings-section">
          <h3 class="settings-section-title">إعدادات التذكيرات</h3>
          <div class="settings-toggle-row">
            <span>تفعيل التذكيرات</span>
            <label class="switch">
              <input type="checkbox" id="settingsReminderToggle" ${this.settings?.reminderEnabled ? 'checked' : ''} />
              <span class="slider"></span>
            </label>
          </div>
        </div>

        <div class="settings-section">
          <h3 class="settings-section-title">تتبع الماء</h3>
          <div class="settings-toggle-row">
            <span>تفعيل تتبع الماء</span>
            <label class="switch">
              <input type="checkbox" id="settingsWaterToggle" ${this.settings?.waterTrackingEnabled ? 'checked' : ''} />
              <span class="slider"></span>
            </label>
          </div>
          <div class="settings-field" style="margin-top:12px;">
            <label>هدف الماء اليومي (لتر)</label>
            <input type="number" id="settingsWaterGoal" value="${this.settings?.waterGoalL || 3.0}" step="0.1" min="0.5" max="10" />
          </div>
        </div>

        <div class="settings-section">
          <h3 class="settings-section-title">الخصوصية</h3>
          <div class="settings-toggle-row">
            <span>إظهار الاسم الحقيقي</span>
            <label class="switch">
              <input type="checkbox" id="settingsShowName" ${user.showRealName !== false ? 'checked' : ''} />
              <span class="slider"></span>
            </label>
          </div>
          <div class="settings-toggle-row">
            <span>إظهار الصورة الشخصية</span>
            <label class="switch">
              <input type="checkbox" id="settingsShowPhoto" ${user.showProfilePicture !== false ? 'checked' : ''} />
              <span class="slider"></span>
            </label>
          </div>
        </div>

        <div class="settings-section settings-danger">
          <h3 class="settings-section-title">منطقة الخطر</h3>
          <button class="logout-btn" id="settingsLogoutBtn" style="margin-bottom:12px;">تسجيل الخروج</button>
          <button class="logout-btn" id="settingsDeleteAccountBtn" style="background:#dc2626;">حذف الحساب</button>
        </div>
      `;
    }
  }

  global.M3DLSettings = M3DLSettings;
  global.m3dlSettings = new M3DLSettings();
})(typeof window !== 'undefined' ? window : global);