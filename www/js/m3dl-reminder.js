/**
 * M3DL Smart Workout Reminder Module v2
 * Uses Capacitor Local Notifications for production-ready reminders.
 * Backend is source of truth — localStorage is only a sync cache.
 * 
 * Features:
 *   - Post-workout reminder modal with native time picker
 *   - Capacitor Local Notifications (works when app is closed/locked/offline)
 *   - Backend-first sync (multi-device safe)
 *   - Missed reminder detection (max 2 notifications)
 *   - AI suggestion based on last 14 workouts
 *   - Full settings UI with test notification and restore defaults
 */
(function (global) {
  'use strict';

  const API = global.M3DLAPI;

  // ============================================================
  // CAPACITOR LOCAL NOTIFICATIONS
  // ============================================================
  let Capacitor = null;
  try {
    Capacitor = global.Capacitor || (global.window && global.window.Capacitor);
  } catch (e) { /* not in Capacitor environment */ }

  const isCapacitor = !!(Capacitor && Capacitor.Plugins && Capacitor.Plugins.LocalNotifications);

  async function scheduleCapacitorNotification(timeStr, title, body) {
    if (!isCapacitor) {
      console.warn('Capacitor LocalNotifications not available. Reminder will not be scheduled natively.');
      return false;
    }

    try {
      const [hours, minutes] = (timeStr || '18:00').split(':').map(Number);
      const now = new Date();
      const target = new Date(now);
      target.setHours(hours, minutes, 0, 0);
      if (target <= now) target.setDate(target.getDate() + 1);

      const { LocalNotifications } = Capacitor.Plugins;

      // Cancel existing workout reminders first
      await LocalNotifications.cancel({ notifications: [{ id: 1 }] });

      // Schedule new
      await LocalNotifications.schedule({
        notifications: [{
          id: 1,
          title: title || '💪 M3DL',
          body: body || "It's workout time. Let's beat last week's performance!",
          schedule: { at: target, every: 'day' },
          sound: 'default',
          attachments: null,
          actionTypeId: '',
          extra: { link: 'trainee-workout.html' },
        }],
      });

      // Also schedule missed reminder (1 hour later, max 2)
      const missedTime = new Date(target.getTime() + 60 * 60 * 1000);
      await LocalNotifications.schedule({
        notifications: [{
          id: 2,
          title: '💪 M3DL',
          body: 'Still time to complete today\'s workout! 💪',
          schedule: { at: missedTime },
          sound: 'default',
          extra: { link: 'trainee-workout.html', isMissed: true },
        }],
      });

      return true;
    } catch (e) {
      console.error('Failed to schedule Capacitor notification:', e);
      return false;
    }
  }

  async function cancelCapacitorNotifications() {
    if (!isCapacitor) return;
    try {
      const { LocalNotifications } = Capacitor.Plugins;
      await LocalNotifications.cancel({ notifications: [{ id: 1 }, { id: 2 }] });
    } catch (e) { /* ignore */ }
  }

  // ============================================================
  // POST-WORKOUT REMINDER MODAL
  // ============================================================
  function showPostWorkoutReminderModal(onSave, onSkip) {
    const existing = document.querySelector('.m3dl-reminder-modal');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.className = 'm3dl-reminder-modal';
    overlay.style.cssText = `
      position: fixed; inset: 0; background: rgba(15,23,42,0.6);
      z-index: 100000; display: flex; align-items: center; justify-content: center;
      padding: 20px; animation: m3dlFadeIn 0.2s ease;
    `;

    const modal = document.createElement('div');
    modal.style.cssText = `
      width: 100%; max-width: 400px; background: var(--panel, #fff);
      border-radius: var(--radius-xl, 16px); box-shadow: 0 20px 50px rgba(0,0,0,0.2);
      overflow: hidden; direction: rtl;
    `;

    modal.innerHTML = `
      <div style="background: linear-gradient(135deg, var(--nav-dark, #0f172a), var(--nav-light, #1d4ed8)); color: #fff; padding: 20px; text-align: center;">
        <span style="font-size: 36px; display: block; margin-bottom: 8px;">⏰</span>
        <h2 style="margin: 0; font-size: 20px; font-weight: 800;">متى تريد التمرن غداً؟</h2>
        <p style="margin: 4px 0 0; font-size: 13px; opacity: 0.8;">حدد الوقت المفضل للتمرين غداً</p>
      </div>
      <div style="padding: 20px;">
        <div style="margin-bottom: 20px;">
          <label style="display: block; font-size: 13px; font-weight: 700; color: var(--muted, #64748b); margin-bottom: 8px;">اختر الوقت</label>
          <input type="time" id="m3dlReminderTime" value="18:00"
            style="width: 100%; padding: 12px; border: 2px solid var(--border, #e2e8f0); border-radius: 12px; font-size: 18px; font-weight: 700; text-align: center; outline: none; background: var(--panel-soft, #f1f5f9); color: var(--text, #0f172a);" />
        </div>
        <div style="display: flex; gap: 10px;">
          <button id="m3dlReminderSave" style="flex: 1; padding: 12px; border: none; border-radius: 12px; font-size: 14px; font-weight: 700; cursor: pointer; background: var(--nav-light, #1d4ed8); color: #fff; transition: all 0.2s;">
            💾 حفظ التذكير
          </button>
          <button id="m3dlReminderSkip" style="flex: 1; padding: 12px; border: 1px solid var(--border, #e2e8f0); border-radius: 12px; font-size: 14px; font-weight: 700; cursor: pointer; background: var(--panel, #fff); color: var(--muted, #64748b); transition: all 0.2s;">
            تخطي
          </button>
        </div>
      </div>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    const saveBtn = modal.querySelector('#m3dlReminderSave');
    const skipBtn = modal.querySelector('#m3dlReminderSkip');
    const timeInput = modal.querySelector('#m3dlReminderTime');

    // Load existing reminder time if available
    getReminder().then(reminder => {
      if (reminder && reminder.preferredTime) {
        timeInput.value = reminder.preferredTime;
      }
    }).catch(() => {});

    saveBtn.addEventListener('click', async () => {
      const time = timeInput.value || '18:00';
      saveBtn.disabled = true;
      saveBtn.textContent = '...';
      try {
        if (onSave) await onSave(time);
      } catch (e) {
        console.error('Reminder save failed:', e);
      }
      overlay.remove();
    });

    skipBtn.addEventListener('click', () => {
      overlay.remove();
      if (onSkip) onSkip();
    });

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        overlay.remove();
        if (onSkip) onSkip();
      }
    });

    return overlay;
  }

  // ============================================================
  // SAVE REMINDER TO BACKEND (source of truth)
  // ============================================================
  async function saveReminderToBackend(preferredTime) {
    try {
      const result = await API.fetch('/trainee/reminder', {
        method: 'POST',
        body: JSON.stringify({
          preferredTime,
          reminderEnabled: true,
        }),
      });
      // Sync to local cache
      syncReminderToCache(result);
      // Schedule Capacitor notification
      await scheduleCapacitorNotification(preferredTime, '💪 M3DL', "It's workout time. Let's beat last week's performance!");
      return result;
    } catch (err) {
      console.error('Failed to save reminder:', err);
      throw err;
    }
  }

  // ============================================================
  // GET REMINDER FROM BACKEND (source of truth)
  // ============================================================
  async function getReminder() {
    try {
      const result = await API.fetch('/trainee/reminder');
      if (result) syncReminderToCache(result);
      return result;
    } catch (err) {
      // Fallback to local cache
      return getReminderFromCache();
    }
  }

  // ============================================================
  // LOCAL CACHE (sync from backend)
  // ============================================================
  function syncReminderToCache(reminder) {
    if (!reminder) return;
    try {
      localStorage.setItem('m3dl_reminder_cache', JSON.stringify({
        preferredTime: reminder.preferredTime,
        preferredDays: reminder.preferredDays,
        reminderEnabled: reminder.reminderEnabled,
        notificationSound: reminder.notificationSound,
        vibration: reminder.vibration,
        nextReminder: reminder.nextReminder,
        lastSynced: Date.now(),
      }));
    } catch (e) { /* ignore */ }
  }

  function getReminderFromCache() {
    try {
      const cached = localStorage.getItem('m3dl_reminder_cache');
      if (cached) return JSON.parse(cached);
    } catch (e) { /* ignore */ }
    return null;
  }

  // ============================================================
  // LOG WORKOUT STARTED
  // ============================================================
  async function logWorkoutStarted() {
    try {
      await API.fetch('/trainee/reminder/log-workout-started', { method: 'POST' });
    } catch (err) {
      console.warn('Failed to log workout start for reminder:', err);
    }
  }

  // ============================================================
  // GET AI SUGGESTION (last 14 workouts)
  // ============================================================
  async function getAISuggestion() {
    try {
      return await API.fetch('/trainee/reminder/ai-suggestion');
    } catch (err) {
      return { suggested: false };
    }
  }

  // ============================================================
  // REMINDER SETTINGS UI
  // ============================================================
  function renderReminderSettings(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    container.innerHTML = `
      <div class="reminder-settings-panel">
        <h3 style="font-size: 16px; font-weight: 800; margin: 0 0 16px; color: var(--text, #0f172a);">
          ⏰ تذكير التمرين
        </h3>

        <div class="reminder-toggle-row">
          <span style="font-size: 13px; font-weight: 600; color: var(--text, #0f172a);">تفعيل التذكير</span>
          <label class="m3dl-switch">
            <input type="checkbox" id="reminderEnabled" checked />
            <span class="m3dl-slider"></span>
          </label>
        </div>

        <div id="reminderTimeSection" style="margin-top: 12px;">
          <label style="display: block; font-size: 12px; font-weight: 600; color: var(--muted, #64748b); margin-bottom: 6px;">وقت التذكير</label>
          <input type="time" id="reminderTime" value="18:00"
            style="width: 100%; padding: 10px; border: 1px solid var(--border, #e2e8f0); border-radius: 8px; font-size: 16px; font-weight: 700; text-align: center; background: var(--panel, #fff); color: var(--text, #0f172a);" />
        </div>

        <div class="reminder-toggle-row" style="margin-top: 12px;">
          <span style="font-size: 13px; font-weight: 600; color: var(--text, #0f172a);">صوت التنبيه</span>
          <label class="m3dl-switch">
            <input type="checkbox" id="reminderSound" checked />
            <span class="m3dl-slider"></span>
          </label>
        </div>

        <div class="reminder-toggle-row" style="margin-top: 8px;">
          <span style="font-size: 13px; font-weight: 600; color: var(--text, #0f172a);">اهتزاز</span>
          <label class="m3dl-switch">
            <input type="checkbox" id="reminderVibration" checked />
            <span class="m3dl-slider"></span>
          </label>
        </div>

        <div id="aiSuggestionContainer" style="margin-top: 16px; display: none;">
          <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 12px;">
            <p id="aiSuggestionText" style="font-size: 12px; color: #1e40af; margin: 0 0 8px; line-height: 1.6;"></p>
            <div style="display: flex; gap: 8px;">
              <button id="applyAISuggestion" style="flex: 1; padding: 6px 14px; border: none; border-radius: 8px; font-size: 12px; font-weight: 700; cursor: pointer; background: var(--nav-light, #1d4ed8); color: #fff;">
                تحديث
              </button>
              <button id="dismissAISuggestion" style="flex: 1; padding: 6px 14px; border: 1px solid var(--border, #e2e8f0); border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer; background: var(--panel, #fff); color: var(--muted, #64748b);">
                البقاء على الحالي
              </button>
            </div>
          </div>
        </div>

        <div style="display: flex; gap: 8px; margin-top: 12px;">
          <button id="testReminderNotification" style="flex: 1; padding: 8px; border: 1px solid var(--border, #e2e8f0); border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer; background: var(--panel, #fff); color: var(--text, #0f172a);">
            🔔 اختبار الإشعار
          </button>
          <button id="restoreReminderDefaults" style="flex: 1; padding: 8px; border: 1px solid var(--border, #e2e8f0); border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer; background: var(--panel, #fff); color: var(--muted, #64748b);">
            🔄 استعادة الإعدادات
          </button>
        </div>

        <button id="saveReminderSettings" style="width: 100%; margin-top: 12px; padding: 12px; border: none; border-radius: 12px; font-size: 14px; font-weight: 700; cursor: pointer; background: var(--nav-light, #1d4ed8); color: #fff;">
          💾 حفظ الإعدادات
        </button>
      </div>
    `;

    // Add toggle switch styles
    if (!document.getElementById('m3dl-reminder-switch-style')) {
      const style = document.createElement('style');
      style.id = 'm3dl-reminder-switch-style';
      style.textContent = `
        .m3dl-switch { position: relative; display: inline-block; width: 44px; height: 24px; }
        .m3dl-switch input { opacity: 0; width: 0; height: 0; }
        .m3dl-slider { position: absolute; cursor: pointer; inset: 0; background: var(--border, #cbd5e1); border-radius: 24px; transition: 0.3s; }
        .m3dl-slider::before { content: ""; position: absolute; height: 18px; width: 18px; left: 3px; bottom: 3px; background: white; border-radius: 50%; transition: 0.3s; }
        .m3dl-switch input:checked + .m3dl-slider { background: var(--nav-light, #1d4ed8); }
        .m3dl-switch input:checked + .m3dl-slider::before { transform: translateX(20px); }
        .reminder-toggle-row { display: flex; justify-content: space-between; align-items: center; }
      `;
      document.head.appendChild(style);
    }

    // Load settings from backend
    loadReminderSettings();

    // Event listeners
    const enabledCheckbox = document.getElementById('reminderEnabled');
    const timeSection = document.getElementById('reminderTimeSection');
    const saveBtn = document.getElementById('saveReminderSettings');
    const testBtn = document.getElementById('testReminderNotification');
    const restoreBtn = document.getElementById('restoreReminderDefaults');

    enabledCheckbox.addEventListener('change', () => {
      timeSection.style.opacity = enabledCheckbox.checked ? '1' : '0.4';
      timeSection.style.pointerEvents = enabledCheckbox.checked ? 'auto' : 'none';
    });

    saveBtn.addEventListener('click', saveReminderSettings);

    testBtn.addEventListener('click', async () => {
      testBtn.disabled = true;
      testBtn.textContent = '...';
      if (isCapacitor) {
        try {
          const { LocalNotifications } = Capacitor.Plugins;
          await LocalNotifications.schedule({
            notifications: [{
              id: 999,
              title: '💪 M3DL',
              body: 'هذا إشعار تجريبي! التذكير يعمل بشكل صحيح ✅',
              schedule: { at: new Date(Date.now() + 3000) },
              sound: 'default',
            }],
          });
          showToast('سيظهر الإشعار التجريبي بعد 3 ثوانٍ', 'success');
        } catch (e) {
          showToast('فشل اختبار الإشعار', 'error');
        }
      } else {
        showToast('الإشعارات غير متاحة في هذا البيئة', 'info');
      }
      testBtn.disabled = false;
      testBtn.textContent = '🔔 اختبار الإشعار';
    });

    restoreBtn.addEventListener('click', async () => {
      const timeInput = document.getElementById('reminderTime');
      const enabledCheckbox = document.getElementById('reminderEnabled');
      const soundCheckbox = document.getElementById('reminderSound');
      const vibrationCheckbox = document.getElementById('reminderVibration');
      if (timeInput) timeInput.value = '18:00';
      if (enabledCheckbox) enabledCheckbox.checked = true;
      if (soundCheckbox) soundCheckbox.checked = true;
      if (vibrationCheckbox) vibrationCheckbox.checked = true;
      showToast('تم استعادة الإعدادات الافتراضية. اضغط حفظ لتأكيد', 'info');
    });

    // Load AI suggestion
    loadAISuggestion();
  }

  async function loadReminderSettings() {
    try {
      const reminder = await getReminder();
      if (reminder) {
        const enabledCheckbox = document.getElementById('reminderEnabled');
        const timeInput = document.getElementById('reminderTime');
        const soundCheckbox = document.getElementById('reminderSound');
        const vibrationCheckbox = document.getElementById('reminderVibration');

        if (enabledCheckbox) enabledCheckbox.checked = reminder.reminderEnabled !== false;
        if (timeInput) timeInput.value = reminder.preferredTime || '18:00';
        if (soundCheckbox) soundCheckbox.checked = reminder.notificationSound !== false;
        if (vibrationCheckbox) vibrationCheckbox.checked = reminder.vibration !== false;

        if (enabledCheckbox) {
          const timeSection = document.getElementById('reminderTimeSection');
          if (timeSection) {
            timeSection.style.opacity = enabledCheckbox.checked ? '1' : '0.4';
            timeSection.style.pointerEvents = enabledCheckbox.checked ? 'auto' : 'none';
          }
        }
      }
    } catch (e) {
      console.warn('Failed to load reminder settings:', e);
    }
  }

  async function saveReminderSettings() {
    const enabledCheckbox = document.getElementById('reminderEnabled');
    const timeInput = document.getElementById('reminderTime');
    const soundCheckbox = document.getElementById('reminderSound');
    const vibrationCheckbox = document.getElementById('reminderVibration');
    const saveBtn = document.getElementById('saveReminderSettings');

    if (!saveBtn) return;

    saveBtn.disabled = true;
    saveBtn.textContent = '...';

    try {
      const data = {
        preferredTime: timeInput?.value || '18:00',
        reminderEnabled: enabledCheckbox?.checked !== false,
        notificationSound: soundCheckbox?.checked !== false,
        vibration: vibrationCheckbox?.checked !== false,
      };

      const result = await API.fetch('/trainee/reminder', {
        method: 'POST',
        body: JSON.stringify(data),
      });

      // Sync to local cache
      syncReminderToCache(result);

      // Schedule or cancel Capacitor notifications
      if (data.reminderEnabled) {
        await scheduleCapacitorNotification(data.preferredTime, '💪 M3DL', "It's workout time. Let's beat last week's performance!");
      } else {
        await cancelCapacitorNotifications();
      }

      showToast('تم حفظ إعدادات التذكير', 'success');
    } catch (err) {
      showToast('فشل حفظ الإعدادات: ' + (err.message || 'خطأ'), 'error');
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = '💾 حفظ الإعدادات';
    }
  }

  async function loadAISuggestion() {
    try {
      const suggestion = await getAISuggestion();
      const container = document.getElementById('aiSuggestionContainer');
      const text = document.getElementById('aiSuggestionText');
      const applyBtn = document.getElementById('applyAISuggestion');
      const dismissBtn = document.getElementById('dismissAISuggestion');

      if (suggestion && suggestion.suggested && container && text && applyBtn && dismissBtn) {
        container.style.display = 'block';
        text.textContent = suggestion.reason || suggestion.reasonEn || '';

        applyBtn.addEventListener('click', async () => {
          const timeInput = document.getElementById('reminderTime');
          if (timeInput) {
            timeInput.value = suggestion.suggestedTime;
          }
          container.style.display = 'none';
          showToast('تم تطبيق الاقتراح. اضغط حفظ لتأكيد التغيير', 'info');
        });

        dismissBtn.addEventListener('click', () => {
          container.style.display = 'none';
          showToast('تم الاحتفاظ بالتذكير الحالي', 'info');
        });
      }
    } catch (e) {
      console.warn('AI suggestion load failed:', e);
    }
  }

  // ============================================================
  // TOAST
  // ============================================================
  function showToast(message, type = 'info') {
    const existing = document.querySelector('.m3dl-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = 'm3dl-toast';
    toast.style.cssText = `
      position: fixed; bottom: 24px; right: 50%; transform: translateX(50%);
      background: ${type === 'success' ? 'var(--green, #22c55e)' : type === 'error' ? '#ef4444' : 'var(--nav-light, #1d4ed8)'};
      color: #fff; padding: 12px 20px; border-radius: 12px; font-size: 13px; font-weight: 600;
      box-shadow: 0 8px 20px rgba(0,0,0,0.15); z-index: 99999; max-width: 90vw; text-align: center;
      animation: toastIn 0.3s ease;
    `;
    toast.textContent = message;
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.3s';
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  // ============================================================
  // INIT
  // ============================================================
  function init() {
    // On page load, sync reminder from backend
    getReminder().then(reminder => {
      if (reminder && reminder.reminderEnabled && reminder.preferredTime) {
        scheduleCapacitorNotification(reminder.preferredTime, '💪 M3DL', "It's workout time. Let's beat last week's performance!");
      }
    }).catch(() => {});
  }

  // ============================================================
  // PUBLIC API
  // ============================================================
  const m3dlReminder = {
    showPostWorkoutReminderModal,
    saveReminderToBackend,
    getReminder,
    logWorkoutStarted,
    getAISuggestion,
    renderReminderSettings,
    scheduleCapacitorNotification,
    cancelCapacitorNotifications,
    init,
  };

  global.m3dlReminder = m3dlReminder;

  // Auto-init
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }

})(window);