/**
 * M3DL Notification Sound Manager — Sprint 17.10.3
 * Configurable chat notification sounds for the WhatsApp-like experience.
 *
 * Responsibilities:
 *  - Preload/cache chat sound files
 *  - Play the selected chat sound
 *  - Control volume (0.0 - 1.0)
 *  - Enable/disable sounds
 *  - Prevent duplicate sound spam (cooldown)
 *  - Respect active conversation state
 *  - Respect browser visibility
 *  - Handle browser autoplay restrictions
 *  - Fail gracefully if audio is unavailable
 *
 * Sound files (bundled, supplied separately by project owner):
 *  /sounds/chat-default.mp3
 *  /sounds/chat-pop.mp3
 *  /sounds/chat-chime.mp3
 */
(function (global) {
  'use strict';

  const SOUND_FILES = {
    default: '/sounds/chat-default.mp3',
    pop: '/sounds/chat-pop.mp3',
    chime: '/sounds/chat-chime.mp3',
  };

  const VALID_SOUND_IDS = ['default', 'pop', 'chime', 'none'];
  const DEFAULT_SOUND_ID = 'default';
  const DEFAULT_VOLUME = 0.7;
  const MIN_VOLUME = 0.0;
  const MAX_VOLUME = 1.0;
  const COOLDOWN_MS = 2000; // max one chat sound every 2 seconds

  // Sprint 17.10.3 — Capacitor Local Notifications for chat.
  // Uses a separate ID range (10000+) so it never collides with Workout
  // Reminders (IDs 1 and 2 in m3dl-reminder.js).
  const CHAT_NOTIF_ID_BASE = 10000;
  const CHAT_NOTIF_ID_MAX = 19999;
  let _chatNotifCounter = 0;
  let _capacitor = null;
  try {
    _capacitor = (typeof window !== 'undefined' && window.Capacitor) || null;
  } catch (e) { /* not in Capacitor */ }
  const _isCapacitor = !!(_capacitor && _capacitor.Plugins && _capacitor.Plugins.LocalNotifications);

  class NotificationSoundManager {
    constructor() {
      this._audioCache = {}; // soundId -> HTMLAudioElement
      this._enabled = true;
      this._volume = DEFAULT_VOLUME;
      this._soundId = DEFAULT_SOUND_ID;
      this._unlocked = false;
      this._lastPlayedAt = 0;
      this._activeConversationId = null;
      this._preloadStarted = false;
    }

    /**
     * Initialize: load persisted settings and preload sounds.
     * Does NOT play any sound on page load.
     */
    init() {
      this._loadSettings();
      this._preload();
      this._bindUnlock();
    }

    /**
     * Load settings from localStorage (persisted by the Notification Center).
     * Falls back to safe defaults if missing/invalid.
     */
    _loadSettings() {
      try {
        const raw = localStorage.getItem('m3dl_chat_sound_settings');
        if (raw) {
          const s = JSON.parse(raw);
          if (typeof s.enabled === 'boolean') this._enabled = s.enabled;
          if (typeof s.volume === 'number' && s.volume >= MIN_VOLUME && s.volume <= MAX_VOLUME) {
            this._volume = s.volume;
          }
          if (VALID_SOUND_IDS.includes(s.soundId)) this._soundId = s.soundId;
        }
      } catch (e) {
        // Invalid stored settings — keep defaults
      }
    }

    /**
     * Persist current settings to localStorage.
     */
    _saveSettings() {
      try {
        localStorage.setItem('m3dl_chat_sound_settings', JSON.stringify({
          enabled: this._enabled,
          volume: this._volume,
          soundId: this._soundId,
        }));
      } catch (e) {
        // Ignore storage failures
      }
    }

    /**
     * Preload/cache audio instances. Missing files fail gracefully.
     */
    _preload() {
      if (this._preloadStarted) return;
      this._preloadStarted = true;
      Object.keys(SOUND_FILES).forEach((id) => {
        try {
          const audio = new Audio(SOUND_FILES[id]);
          audio.preload = 'auto';
          audio.volume = this._volume;
          audio.addEventListener('error', () => {
            // Missing/decode error — log safe warning, do not crash
            console.warn('[NotificationSound] Failed to load sound:', SOUND_FILES[id]);
          });
          this._audioCache[id] = audio;
        } catch (e) {
          console.warn('[NotificationSound] Audio unavailable for:', id);
        }
      });
    }

    /**
     * Unlock audio on first legitimate user interaction (autoplay policy).
     * Binds once to click/pointerdown/keydown/touchstart.
     */
    _bindUnlock() {
      const unlock = () => {
        this._unlocked = true;
        // Attempt to "warm up" cached audio so playback is allowed later
        Object.keys(this._audioCache).forEach((id) => {
          const a = this._audioCache[id];
          if (a) {
            try {
              a.volume = this._volume;
              a.load();
            } catch (e) { /* ignore */ }
          }
        });
        // Remove listeners after first unlock
        ['click', 'pointerdown', 'keydown', 'touchstart'].forEach((evt) => {
          document.removeEventListener(evt, unlock, { capture: true });
        });
      };
      ['click', 'pointerdown', 'keydown', 'touchstart'].forEach((evt) => {
        document.addEventListener(evt, unlock, { capture: true, once: true });
      });
    }

    /**
     * Explicitly unlock (called from UI test button / user interaction).
     */
    unlock() {
      this._unlocked = true;
    }

    /**
     * Set active conversation. When a chat notification arrives for the
     * active conversation, no sound is played (user is already viewing it).
     */
    setActiveConversation(conversationId) {
      this._activeConversationId = conversationId || null;
    }

    /**
     * Play the selected chat sound.
     * Returns true if a sound was played, false otherwise.
     */
    playChatSound(conversationId) {
      // Respect active conversation: no sound if viewing the same conversation
      if (conversationId && this._activeConversationId === conversationId) {
        return false;
      }
      // Respect enable/disable
      if (!this._enabled) return false;
      // Respect "none" selection
      if (this._soundId === 'none') return false;
      // Respect browser visibility
      if (typeof document !== 'undefined' && document.hidden) return false;
      // Respect autoplay unlock
      if (!this._unlocked) return false;

      // Cooldown: max one sound every 2 seconds
      const now = Date.now();
      if (now - this._lastPlayedAt < COOLDOWN_MS) return false;
      this._lastPlayedAt = now;

      const audio = this._audioCache[this._soundId];
      if (!audio) return false;

      try {
        audio.volume = this._volume;
        audio.currentTime = 0;
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            // Autoplay blocked or decode error — silently fail, notification still shows
          });
        }
        return true;
      } catch (e) {
        // Audio failure must never break notifications
        return false;
      }
    }

    /**
     * Enable/disable chat sounds.
     */
    setEnabled(enabled) {
      this._enabled = !!enabled;
      this._saveSettings();
    }

    /**
     * Set volume (clamped to 0.0 - 1.0).
     */
    setVolume(volume) {
      const v = Number(volume);
      if (Number.isNaN(v)) return;
      this._volume = Math.min(MAX_VOLUME, Math.max(MIN_VOLUME, v));
      // Update cached audio volumes
      Object.keys(this._audioCache).forEach((id) => {
        if (this._audioCache[id]) this._audioCache[id].volume = this._volume;
      });
      this._saveSettings();
    }

    /**
     * Set the selected sound ID (restricted to known IDs).
     */
    setSound(soundId) {
      if (!VALID_SOUND_IDS.includes(soundId)) return;
      this._soundId = soundId;
      this._saveSettings();
    }

    /**
     * Get current settings.
     */
    getSettings() {
      return {
        enabled: this._enabled,
        volume: this._volume,
        soundId: this._soundId,
      };
    }

    /**
     * Sprint 17.10.3 — Capacitor Local Notification for a chat message.
     * Uses a separate ID range (10000+) so it never collides with Workout
     * Reminders (IDs 1 and 2 in m3dl-reminder.js).
     *
     * Respects chatSoundEnabled: when disabled, sound is null.
     * Native/bundled sound behavior is platform-dependent — we use the
     * Capacitor default sound when enabled and null when muted.
     *
     * @param {object} opts { title, body, conversationId }
     * @returns {Promise<boolean>} true if scheduled
     */
    async scheduleChatNotification(opts) {
      if (!_isCapacitor) return false;
      try {
        const { LocalNotifications } = _capacitor.Plugins;
        _chatNotifCounter = (_chatNotifCounter + 1) % (CHAT_NOTIF_ID_MAX - CHAT_NOTIF_ID_BASE + 1);
        const id = CHAT_NOTIF_ID_BASE + _chatNotifCounter;

        await LocalNotifications.schedule({
          notifications: [{
            id,
            title: opts.title || 'رسالة جديدة',
            body: opts.body || '',
            sound: this._enabled ? 'default' : null,
            attachments: null,
            actionTypeId: '',
            extra: { link: 'owner-chat.html?conv=' + encodeURIComponent(opts.conversationId || '') },
          }],
        });
        return true;
      } catch (e) {
        // Capacitor failure must never break notifications
        console.warn('[NotificationSound] Capacitor chat notification failed:', e.message);
        return false;
      }
    }
  }

  // Singleton
  const manager = new NotificationSoundManager();

  // Expose globally
  global.NotificationSoundManager = NotificationSoundManager;
  global.notificationSound = manager;

  // Auto-init on DOM ready (does not play sound)
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => manager.init());
    } else {
      manager.init();
    }
  }
})(typeof window !== 'undefined' ? window : global);