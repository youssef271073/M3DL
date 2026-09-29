/**
 * M3DL Achievement System - Global achievement component
 * Used across the entire application
 */
(function (global) {
  function getToken() {
    return localStorage.getItem('token') || localStorage.getItem('m3dl_access_token');
  }

  function getApiBase() {
    return window.API_BASE || window.M3DLAPI?.BASE_URL || 'https://api.m3dl.com/api';
  }

  async function apiFetch(path, options = {}) {
    const token = getToken();
    const res = await fetch(`${getApiBase()}${path}`, {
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

  class M3DLAchievements {
    constructor() {
      this.achievements = [];
      this.stats = null;
      this.popupQueue = [];
      this.showingPopup = false;
      this._injectStyles();
    }

    _injectStyles() {
      if (document.getElementById('m3dl-achievement-styles')) return;
      const style = document.createElement('style');
      style.id = 'm3dl-achievement-styles';
      style.textContent = `
        .achievement-card{display:flex;align-items:center;gap:12px;padding:12px;border-radius:12px;background:var(--bg);border:1px solid var(--border);transition:all .3s}
        .achievement-card.unlocked{background:linear-gradient(135deg,#fef9c3,#fef3c7);border-color:#fde68a}
        .achievement-card.locked{opacity:.7}
        .achievement-icon{font-size:28px;width:44px;text-align:center;flex-shrink:0}
        .achievement-info{flex:1;min-width:0}
        .achievement-name{font-size:13px;font-weight:700;color:var(--text);margin-bottom:2px}
        .achievement-desc{font-size:11px;color:var(--muted)}
        .achievement-date{font-size:10px;color:var(--muted);margin-top:2px}
        .achievement-progress-bar{height:4px;background:var(--border);border-radius:2px;margin-top:6px;overflow:hidden}
        .achievement-progress-fill{height:100%;background:linear-gradient(90deg,var(--primary),var(--accent));border-radius:2px;transition:width .5s ease}
        .achievement-progress-text{font-size:10px;color:var(--muted);margin-top:2px}
        .achievement-check{color:#22c55e;font-size:18px;font-weight:700}
        .achievement-lock{font-size:14px;opacity:.5}
        .achievement-stats-card{background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:16px;margin-bottom:12px}
        .achievement-stats-header{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
        .achievement-stats-label{font-size:13px;font-weight:700;color:var(--text)}
        .achievement-stats-count{font-size:13px;font-weight:700;color:var(--primary)}
        .achievement-stats-bar{height:8px;background:var(--border);border-radius:4px;overflow:hidden;margin-bottom:4px}
        .achievement-stats-fill{height:100%;background:linear-gradient(90deg,var(--primary),var(--accent));border-radius:4px;transition:width .5s ease}
        .achievement-stats-pct{font-size:11px;color:var(--muted);text-align:left}
        .achievement-popup-overlay{position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;z-index:9999;opacity:0;transition:opacity .3s;pointer-events:none}
        .achievement-popup-overlay.show{opacity:1;pointer-events:all}
        .achievement-popup{background:var(--panel);border-radius:20px;padding:32px;text-align:center;max-width:320px;width:90%;box-shadow:0 20px 60px rgba(0,0,0,.3);animation:popIn .4s ease}
        @keyframes popIn{0%{transform:scale(.5);opacity:0}50%{transform:scale(1.1)}100%{transform:scale(1);opacity:1}}
        .achievement-popup-icon{font-size:64px;margin-bottom:12px;animation:bounce 1s ease infinite}
        @keyframes bounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}
        .achievement-popup-title{font-size:14px;color:var(--gold);font-weight:700;margin-bottom:8px;text-transform:uppercase;letter-spacing:1px}
        .achievement-popup-name{font-size:20px;font-weight:900;color:var(--text);margin-bottom:6px}
        .achievement-popup-desc{font-size:13px;color:var(--muted);margin-bottom:20px}
        .achievement-popup-btn{background:linear-gradient(135deg,var(--primary),var(--accent));color:#fff;border:none;padding:12px 32px;border-radius:999px;font-size:14px;font-weight:700;cursor:pointer;transition:all .2s}
        .achievement-popup-btn:hover{transform:scale(1.05)}
      `;
      document.head.appendChild(style);
    }

    async load() {
      try {
        const [achievements, stats] = await Promise.all([
          apiFetch('/achievements/mine'),
          apiFetch('/achievements/stats'),
        ]);
        this.achievements = Array.isArray(achievements) ? achievements : [];
        this.stats = stats || { total: 0, unlocked: 0, percentage: 0, categories: {} };
        return { achievements: this.achievements, stats: this.stats };
      } catch (err) {
        console.error('Failed to load achievements:', err);
        return { achievements: [], stats: { total: 0, unlocked: 0, percentage: 0, categories: {} } };
      }
    }

    getByCategory(category) {
      return this.achievements.filter(a => a.category === category);
    }

    getUnlocked() {
      return this.achievements.filter(a => a.unlocked);
    }

    getLocked() {
      return this.achievements.filter(a => !a.unlocked);
    }

    getCompletionPercentage() {
      return this.stats?.percentage || 0;
    }

    getTotalUnlocked() {
      return this.stats?.unlocked || 0;
    }

    getTotal() {
      return this.stats?.total || 0;
    }

    renderAchievementCard(achievement, options = {}) {
      const progressPercent = achievement.goalValue > 0
        ? Math.min(100, Math.round((achievement.progress / achievement.goalValue) * 100))
        : 0;

      const detailsUrl = `trainee-achievement-details.html?key=${encodeURIComponent(achievement.key || achievement._id)}`;
      const clickable = options.clickable !== false;

      // Use iconPath if available, otherwise fall back to emoji icon
      let iconHtml;
      if (achievement.iconPath) {
        iconHtml = `<img src="${achievement.iconPath}" alt="${achievement.nameAr || achievement.name || ''}" style="width:28px;height:28px;object-fit:contain;vertical-align:middle;" />`;
      } else {
        iconHtml = achievement.icon || '🏆';
      }

      return `
        <div class="achievement-card ${achievement.unlocked ? 'unlocked' : 'locked'} ${clickable ? 'clickable-achievement' : ''}" 
             data-key="${achievement.key || achievement._id}" data-category="${achievement.category}"
             ${clickable ? `onclick="window.location.href='${detailsUrl}'" style="cursor:pointer;"` : ''}>
          <div class="achievement-icon">${iconHtml}</div>
          <div class="achievement-info">
            <div class="achievement-name">${achievement.nameAr || achievement.name}</div>
            <div class="achievement-desc">${achievement.descriptionAr || achievement.description}</div>
            ${achievement.unlocked ? `
              <div class="achievement-date">${achievement.unlockedAt ? new Date(achievement.unlockedAt).toLocaleDateString('ar-EG') : ''}</div>
            ` : `
              <div class="achievement-progress-bar">
                <div class="achievement-progress-fill" style="width:${progressPercent}%"></div>
              </div>
              <div class="achievement-progress-text">${Math.floor(achievement.progress)} / ${Math.floor(achievement.goalValue)}</div>
            `}
          </div>
          ${achievement.unlocked ? '<div class="achievement-check">✓</div>' : '<div class="achievement-lock">🔒</div>'}
        </div>
      `;
    }

    renderAchievementGrid(achievements) {
      if (!achievements || achievements.length === 0) {
        return '<div class="empty-state"><p>لا توجد إنجازات</p></div>';
      }
      return achievements.map(a => this.renderAchievementCard(a)).join('');
    }

    renderStats() {
      const pct = this.getCompletionPercentage();
      return `
        <div class="achievement-stats-card">
          <div class="achievement-stats-header">
            <span class="achievement-stats-label">الإنجازات</span>
            <span class="achievement-stats-count">${this.getTotalUnlocked()} / ${this.getTotal()}</span>
          </div>
          <div class="achievement-stats-bar">
            <div class="achievement-stats-fill" style="width:${pct}%"></div>
          </div>
          <div class="achievement-stats-pct">${pct}% مكتمل</div>
        </div>
      `;
    }

    showUnlockPopup(achievement) {
      this.popupQueue.push(achievement);
      if (!this.showingPopup) {
        this._processQueue();
      }
    }

    _processQueue() {
      if (this.popupQueue.length === 0) {
        this.showingPopup = false;
        return;
      }

      this.showingPopup = true;
      const achievement = this.popupQueue.shift();

      const overlay = document.createElement('div');
      overlay.className = 'achievement-popup-overlay';
      
      // Use iconPath in popup if available
      let iconHtml;
      if (achievement.iconPath) {
        iconHtml = `<img src="${achievement.iconPath}" alt="" style="width:64px;height:64px;object-fit:contain;" />`;
      } else {
        iconHtml = achievement.icon || '🏆';
      }
      
      overlay.innerHTML = `
        <div class="achievement-popup">
          <div class="achievement-popup-icon">${iconHtml}</div>
          <div class="achievement-popup-title">إنجاز جديد!</div>
          <div class="achievement-popup-name">${achievement.nameAr || achievement.name}</div>
          <div class="achievement-popup-desc">${achievement.rewardLabel ? 'المكافأة: ' + achievement.rewardLabel : (achievement.descriptionAr || achievement.description)}</div>
          <button class="achievement-popup-btn" id="popupDismissBtn">تم</button>
        </div>
      `;

      document.body.appendChild(overlay);

      requestAnimationFrame(() => {
        overlay.classList.add('show');
      });

      overlay.querySelector('#popupDismissBtn').addEventListener('click', () => {
        overlay.classList.remove('show');
        setTimeout(() => {
          overlay.remove();
          this._processQueue();
        }, 300);
      });

      setTimeout(() => {
        if (document.body.contains(overlay)) {
          overlay.classList.remove('show');
          setTimeout(() => {
            if (document.body.contains(overlay)) overlay.remove();
            this._processQueue();
          }, 300);
        }
      }, 5000);
    }
  }

  global.M3DLAchievements = M3DLAchievements;
  global.m3dlAchievements = new M3DLAchievements();
})(typeof window !== 'undefined' ? window : global);