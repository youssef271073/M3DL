/**
 * M3DL Tips Module - نصائح من معضل
 * Educational content for trainees
 */
(function (global) {
  function getToken() {
    return localStorage.getItem('token') || localStorage.getItem('m3dl_access_token');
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

  const CATEGORY_LABELS = {
    workout: 'التمارين',
    nutrition: 'التغذية',
    recovery: 'التعافي',
    sleep: 'النوم',
    supplements: 'المكملات',
    muscle_knowledge: 'المعرفة العضلية',
    exercises: 'التمارين الرياضية',
    common_mistakes: 'الأخطاء الشائعة',
    beginner_tips: 'نصائح للمبتدئين',
    advanced_tips: 'نصائح متقدمة',
  };

  class M3DLTips {
    constructor() {
      this.tips = [];
      this.categories = [];
      this.currentCategory = null;
      this.currentPage = 1;
      this.hasMore = false;
      this.loading = false;
    }

    async loadCategories() {
      try {
        this.categories = await apiFetch('/tips/categories');
        return this.categories;
      } catch (err) {
        console.error('Failed to load categories:', err);
        return [];
      }
    }

    async loadTips(category, page = 1) {
      if (this.loading) return;
      this.loading = true;

      try {
        const params = new URLSearchParams({ page, limit: 20 });
        if (category) params.set('category', category);

        const result = await apiFetch(`/tips?${params}`);
        
        if (page === 1) {
          this.tips = result.tips || [];
        } else {
          this.tips = [...this.tips, ...(result.tips || [])];
        }

        this.currentPage = page;
        this.hasMore = result.hasMore;
        this.currentCategory = category;

        return result;
      } catch (err) {
        console.error('Failed to load tips:', err);
        return { tips: [], hasMore: false };
      } finally {
        this.loading = false;
      }
    }

    async loadMore() {
      if (this.hasMore && !this.loading) {
        return this.loadTips(this.currentCategory, this.currentPage + 1);
      }
    }

    renderCategoryChips(activeCategory) {
      if (!this.categories.length) return '';
      
      return `
        <div class="tips-category-chips">
          <button class="tips-chip ${!activeCategory ? 'active' : ''}" data-category="">الكل</button>
          ${this.categories.map(c => `
            <button class="tips-chip ${activeCategory === c.key ? 'active' : ''}" data-category="${c.key}">
              ${c.label}
            </button>
          `).join('')}
        </div>
      `;
    }

    renderTipCard(tip) {
      const catLabel = CATEGORY_LABELS[tip.category] || tip.category;
      return `
        <div class="tips-card" data-id="${tip.id}" data-category="${tip.category}">
          ${tip.coverImage ? `<div class="tips-card-image"><img src="${tip.coverImage}" alt="${tip.title}" loading="lazy"></div>` : ''}
          <div class="tips-card-body">
            <div class="tips-card-category">${catLabel}</div>
            <h3 class="tips-card-title">${tip.titleAr || tip.title}</h3>
            <div class="tips-card-meta">
              <span class="tips-card-reading-time">${tip.readingTimeMinutes} دقيقة قراءة</span>
            </div>
            <p class="tips-card-excerpt">${(tip.contentAr || tip.content || '').substring(0, 150)}...</p>
          </div>
        </div>
      `;
    }

    renderTipModal(tip) {
      const catLabel = CATEGORY_LABELS[tip.category] || tip.category;
      
      const overlay = document.createElement('div');
      overlay.className = 'modal-overlay tips-modal-overlay';
      overlay.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.7);z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;backdrop-filter:blur(4px);';
      overlay.innerHTML = `
        <div class="modal tips-modal" style="background:var(--surface);border-radius:18px;max-width:550px;width:100%;max-height:85vh;overflow-y:auto;box-shadow:var(--shadow-xl);padding:20px;border:1px solid var(--border);">
          <div class="modal-header" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;border-bottom:1px solid var(--border-light);padding-bottom:12px;">
            <h2 style="font-size:18px;font-weight:800;color:var(--text);margin:0;">${tip.titleAr || tip.title}</h2>
            <button class="modal-close tips-modal-close" style="background:none;border:none;font-size:20px;cursor:pointer;color:var(--muted);">✕</button>
          </div>
          <div class="modal-body">
            ${tip.coverImage ? `<img src="${tip.coverImage}" alt="${tip.title}" class="tips-modal-image" style="width:100%;max-height:200px;object-fit:cover;border-radius:12px;margin-bottom:14px;" loading="lazy">` : ''}
            <div class="tips-modal-meta" style="display:flex;gap:10px;margin-bottom:14px;">
              <span class="tips-modal-category" style="background:rgba(37,99,235,0.1);color:var(--primary);padding:4px 10px;border-radius:99px;font-size:12px;font-weight:700;">${catLabel}</span>
              <span class="tips-modal-reading-time" style="font-size:12px;color:var(--muted);">${tip.readingTimeMinutes || 2} دقيقة قراءة</span>
            </div>
            <div class="tips-modal-content" style="font-size:14px;line-height:1.7;color:var(--text);white-space:pre-line;">
              ${tip.contentAr || tip.content || ''}
            </div>
          </div>
          <div class="modal-footer" style="margin-top:20px;text-align:left;">
            <button class="main-btn tips-modal-close-btn" style="padding:10px 24px;border-radius:10px;background:var(--primary);color:white;border:none;font-weight:700;cursor:pointer;">إغلاق</button>
          </div>
        </div>
      `;

      const closeHandler = () => overlay.remove();
      overlay.querySelector('.tips-modal-close').onclick = closeHandler;
      overlay.querySelector('.tips-modal-close-btn').onclick = closeHandler;
      overlay.onclick = (e) => { if (e.target === overlay) closeHandler(); };

      return overlay;
    }

    async openTipsExplorerModal() {
      const existing = document.querySelector('.m3dl-tips-explorer-overlay');
      if (existing) existing.remove();

      let isSuperOwner = false;
      try {
        const u = JSON.parse(localStorage.getItem('m3dl_user') || sessionStorage.getItem('m3dl_user') || '{}');
        isSuperOwner = u.role === 'super_owner' || localStorage.getItem('m3dl_user_role') === 'super_owner';
      } catch (e) {}

      const overlay = document.createElement('div');
      overlay.className = 'modal-overlay m3dl-tips-explorer-overlay';
      overlay.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.7);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px;backdrop-filter:blur(4px);';
      overlay.innerHTML = `
        <div class="modal" style="background:var(--surface);border-radius:20px;max-width:650px;width:100%;max-height:85vh;display:flex;flex-direction:column;box-shadow:var(--shadow-xl);padding:24px;border:1px solid var(--border);">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;border-bottom:1px solid var(--border-light);padding-bottom:12px;">
            <div style="display:flex;align-items:center;gap:10px;">
              <h2 style="font-size:20px;font-weight:800;color:var(--text);margin:0;">💡 نصائح من معضل</h2>
              ${isSuperOwner ? `<button id="superOwnerAddTipBtn" style="padding:6px 14px;border-radius:99px;background:var(--primary);color:white;border:none;font-size:12px;font-weight:700;cursor:pointer;">➕ إضافة نصيحة جديدة</button>` : ''}
            </div>
            <button class="close-btn" style="background:none;border:none;font-size:20px;cursor:pointer;color:var(--muted);">✕</button>
          </div>
          <div style="font-size:13px;color:var(--muted);margin-bottom:14px;">نصائح تثقيفية وتغطية شاملة للتمرين والتغذية والتعافي أعدها لك فريق معضل.</div>
          
          <div id="tipsCategoryChips" style="display:flex;gap:8px;overflow-x:auto;padding-bottom:10px;margin-bottom:14px;scrollbar-width:none;">
            <button class="tips-chip active" data-category="" style="padding:6px 14px;border-radius:99px;background:var(--primary);color:white;border:none;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;">الكل</button>
          </div>

          <div id="tipsListContainer" style="flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:12px;padding-right:4px;">
            <div style="text-align:center;padding:30px;color:var(--muted);">جاري تحميل النصائح...</div>
          </div>
        </div>
      `;

      document.body.appendChild(overlay);

      const closeHandler = () => overlay.remove();
      overlay.querySelector('.close-btn').onclick = closeHandler;
      overlay.onclick = (e) => { if (e.target === overlay) closeHandler(); };

      // Handle Super Owner Add Tip button click
      const addTipBtn = overlay.querySelector('#superOwnerAddTipBtn');
      if (addTipBtn) {
        addTipBtn.onclick = () => {
          this.openCreateTipModal(() => renderTips(this.currentCategory || ''));
        };
      }

      // Load categories and tips
      await this.loadCategories();
      const categoriesContainer = overlay.querySelector('#tipsCategoryChips');
      if (this.categories && this.categories.length > 0) {
        categoriesContainer.innerHTML = `
          <button class="tips-chip active" data-category="" style="padding:6px 14px;border-radius:99px;background:var(--primary);color:white;border:none;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;">الكل</button>
          ${this.categories.map(c => `
            <button class="tips-chip" data-category="${c.key}" style="padding:6px 14px;border-radius:99px;background:var(--bg);color:var(--text);border:1px solid var(--border);font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;">
              ${c.label}
            </button>
          `).join('')}
        `;
      }

      const listContainer = overlay.querySelector('#tipsListContainer');

      const renderTips = async (category = '') => {
        listContainer.innerHTML = '<div style="text-align:center;padding:30px;color:var(--muted);">جاري تحميل النصائح...</div>';
        const res = await this.loadTips(category, 1);
        const tips = res.tips || [];

        if (tips.length === 0) {
          listContainer.innerHTML = `
            <div style="text-align:center;padding:40px;color:var(--muted);">
              <div style="font-size:32px;margin-bottom:8px;">💡</div>
              <div style="font-size:14px;font-weight:600;">لا توجد نصائح مضافة بعد في هذا القسم</div>
            </div>
          `;
          return;
        }

        listContainer.innerHTML = tips.map(tip => `
          <div class="tip-card-item" data-id="${tip.id}" style="background:var(--bg);border:1px solid var(--border-light);border-radius:14px;padding:16px;cursor:pointer;transition:0.2s ease;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <span style="background:rgba(37,99,235,0.1);color:var(--primary);font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;">${CATEGORY_LABELS[tip.category] || tip.category}</span>
              <span style="font-size:11px;color:var(--muted);">${tip.readingTimeMinutes || 2} دقيقة قراءة</span>
            </div>
            <h4 style="font-size:15px;font-weight:700;color:var(--text);margin:0 0 6px 0;">${tip.titleAr || tip.title}</h4>
            <p style="font-size:13px;color:var(--text-secondary);margin:0;line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${tip.contentAr || tip.content || ''}</p>
          </div>
        `).join('');

        // Attach click listener for reading details
        listContainer.querySelectorAll('.tip-card-item').forEach(card => {
          card.onclick = () => {
            const tipId = card.dataset.id;
            const tip = tips.find(t => t.id === tipId);
            if (tip) {
              const tipModal = this.renderTipModal(tip);
              document.body.appendChild(tipModal);
            }
          };
        });
      };

      // Filter chips listener
      categoriesContainer.onclick = (e) => {
        const chip = e.target.closest('.tips-chip');
        if (chip) {
          categoriesContainer.querySelectorAll('.tips-chip').forEach(c => {
            c.style.background = 'var(--bg)';
            c.style.color = 'var(--text)';
            c.style.border = '1px solid var(--border)';
            c.classList.remove('active');
          });
          chip.style.background = 'var(--primary)';
          chip.style.color = 'white';
          chip.style.border = 'none';
          chip.classList.add('active');
          renderTips(chip.dataset.category || '');
        }
      };

      // Initial tips render
      await renderTips('');
    }

    openCreateTipModal(onSuccess) {
      const existing = document.querySelector('.m3dl-create-tip-overlay');
      if (existing) existing.remove();

      const overlay = document.createElement('div');
      overlay.className = 'modal-overlay m3dl-create-tip-overlay';
      overlay.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.75);z-index:100001;display:flex;align-items:center;justify-content:center;padding:16px;backdrop-filter:blur(4px);';
      overlay.innerHTML = `
        <div style="background:var(--surface);border-radius:20px;max-width:500px;width:100%;box-shadow:var(--shadow-xl);padding:24px;border:1px solid var(--border);">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;border-bottom:1px solid var(--border-light);padding-bottom:10px;">
            <h3 style="font-size:18px;font-weight:800;color:var(--text);margin:0;">💡 إضافة نصيحة جديدة</h3>
            <button class="close-btn" style="background:none;border:none;font-size:20px;cursor:pointer;color:var(--muted);">✕</button>
          </div>
          <form id="inlineCreateTipForm" style="display:flex;flex-direction:column;gap:12px;">
            <div>
              <label style="display:block;font-size:13px;font-weight:600;margin-bottom:4px;color:var(--text-secondary);">عنوان النصيحة (بالعربية)</label>
              <input type="text" id="inlineTipTitle" required placeholder="مثال: أهمية النوم السليم لبناء العضلات" style="width:100%;padding:10px 14px;border-radius:10px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:14px;" />
            </div>
            <div>
              <label style="display:block;font-size:13px;font-weight:600;margin-bottom:4px;color:var(--text-secondary);">نوع النصيحة (القسم للفلتر)</label>
              <select id="inlineTipCategory" required style="width:100%;padding:10px 14px;border-radius:10px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:14px;">
                <option value="workout">التمارين</option>
                <option value="nutrition">التغذية</option>
                <option value="recovery">التعافي والنوم</option>
                <option value="supplements">المكملات</option>
                <option value="common_mistakes">أخطاء شائعة</option>
                <option value="beginner_tips">نصائح للمبتدئين</option>
                <option value="advanced_tips">نصائح متقدمة</option>
              </select>
            </div>
            <div>
              <label style="display:block;font-size:13px;font-weight:600;margin-bottom:4px;color:var(--text-secondary);">وقت القراءة المقدر (بالدقائق)</label>
              <input type="number" id="inlineTipReadingTime" min="1" max="30" value="2" required style="width:100%;padding:10px 14px;border-radius:10px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:14px;" />
            </div>
            <div>
              <label style="display:block;font-size:13px;font-weight:600;margin-bottom:4px;color:var(--text-secondary);">محتوى النصيحة</label>
              <textarea id="inlineTipContent" required placeholder="اكتب محتوى النصيحة بالتفصيل..." style="width:100%;min-height:100px;padding:10px 14px;border-radius:10px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:14px;resize:vertical;"></textarea>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:10px;">
              <button type="button" class="cancel-btn" style="padding:10px 20px;border-radius:10px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-weight:600;cursor:pointer;">إلغاء</button>
              <button type="submit" class="submit-btn" style="padding:10px 24px;border-radius:10px;border:none;background:var(--primary);color:white;font-weight:700;cursor:pointer;">نشر النصيحة</button>
            </div>
          </form>
        </div>
      `;

      document.body.appendChild(overlay);

      const closeHandler = () => overlay.remove();
      overlay.querySelector('.close-btn').onclick = closeHandler;
      overlay.querySelector('.cancel-btn').onclick = closeHandler;

      overlay.querySelector('#inlineCreateTipForm').onsubmit = async (e) => {
        e.preventDefault();
        const submitBtn = overlay.querySelector('.submit-btn');
        submitBtn.disabled = true;
        submitBtn.textContent = 'جاري النشر...';

        const titleAr = overlay.querySelector('#inlineTipTitle').value.trim();
        const category = overlay.querySelector('#inlineTipCategory').value;
        const readingTimeMinutes = parseInt(overlay.querySelector('#inlineTipReadingTime').value) || 2;
        const contentAr = overlay.querySelector('#inlineTipContent').value.trim();

        try {
          await apiFetch('/tips', {
            method: 'POST',
            body: JSON.stringify({
              titleAr,
              title: titleAr,
              category,
              readingTimeMinutes,
              contentAr,
              content: contentAr,
            }),
          });

          closeHandler();
          if (typeof onSuccess === 'function') onSuccess();
        } catch (err) {
          alert(err.message || 'فشل نشر النصيحة');
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = 'نشر النصيحة';
        }
      };
    }
  }

  global.M3DLTips = M3DLTips;
  global.m3dlTips = new M3DLTips();
  global.TIPS_CATEGORIES = CATEGORY_LABELS;
})(typeof window !== 'undefined' ? window : global);