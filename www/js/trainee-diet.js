/**
 * معضل Trainee Diet Page - Complete implementation
 * Features: Meal tracking, skip meal flow, water tracking, animated progress bars
 */
(function () {
  const API = () => window.M3DLAPI;

  let currentData = null;
  let currentMealId = null;

  async function init() {
    if (!API().requireAuth('trainee')) return;
    await loadDiet();
    bindEvents();
  }

  async function loadDiet() {
    showLoading();
    try {
      const data = await API().fetch('/trainee/diet');
      currentData = data;
      const plan = data.plan;
      const days = plan?.days || [];
      const day = days[0];
      const meals = day?.meals || [];

      hideElement('dietEmptyState');
      showElement('dietMainContent');
      hideElement('dietLoadingState');

      setText('dietHeroText', plan?.title || 'نظامك الغذائي');
      setText('dietDayTitleText', day?.title || 'اليوم الأول');
      setText('dietDayTypeText', day?.type === 'regular' ? 'يوم عادي' : (day?.type || 'عادي'));
      setText('dietCoachNoteText', plan?.coachNote || 'التزم بالوجبات والمياه اليوم.');
      setText('dietCurrentDayIndexText', `يوم ${day?.dayNumber || 1}`);

      const done = meals.filter((m) => m.isDone).length;
      setText('dietMealsDoneStat', `${done} / ${meals.length}`);

      const targets = day?.targets || day || {};
      const proteinGoal = targets.protein || targets.proteinGoal || 0;
      const carbsGoal = targets.carbs || targets.carbsGoal || 0;
      const fatsGoal = targets.fats || targets.fatsGoal || 0;
      const waterGoal = targets.waterLiters || day?.waterGoalL || 3.0;

      // Calculate actual nutritional progress
      let currentProtein = 0;
      let currentCarbs = 0;
      let currentFats = 0;
      let currentCalories = 0;
      meals.forEach((m) => {
        if (m.isDone) {
          currentProtein += m.protein || 0;
          currentCarbs += m.carbs || 0;
          currentFats += m.fats || 0;
          currentCalories += m.calories || ((m.protein || 0) * 4) + ((m.carbs || 0) * 4) + ((m.fats || 0) * 9);
        }
      });

      const totalCalGoal = (proteinGoal * 4) + (carbsGoal * 4) + (fatsGoal * 9);

      // Show actual values (e.g., 40 / 180g) not percentages
      setText('proteinValue', `${currentProtein.toFixed(1)} / ${proteinGoal} g`);
      setText('carbsValue', `${currentCarbs.toFixed(1)} / ${carbsGoal} g`);
      setText('fatsValue', `${currentFats.toFixed(1)} / ${fatsGoal} g`);
      setText('caloriesValue', `${Math.round(currentCalories)} / ${Math.round(totalCalGoal)} kcal`);

      // معلومات اليوم — دايت فقط (بدون جيم/كوتش)
      const mealIds = new Set(meals.map((m) => m.id));
      const skippedToday = (data.skippedMeals || []).filter((s) => mealIds.has(s.mealId)).length;
      setText('dietKcalGoalInfo', totalCalGoal ? `${Math.round(totalCalGoal)} kcal` : '--');
      setText('dietKcalLeftInfo', totalCalGoal ? `${Math.max(0, Math.round(totalCalGoal - currentCalories))} kcal` : '--');
      setText('dietMealsDoneInfo', `${done} / ${meals.length}`);
      setText('dietSkippedInfo', `${skippedToday}`);

      // Animated progress bars
      animateBar('proteinBar', currentProtein, proteinGoal);
      animateBar('carbsBar', currentCarbs, carbsGoal);
      animateBar('fatsBar', currentFats, fatsGoal);
      animateBar('caloriesBar', currentCalories, totalCalGoal);

      // Water
      const waterTotal = (data.waterLogs || []).reduce((s, w) => s + (w.amountLiters || 0), 0);
      setText('waterValue', `${waterTotal.toFixed(2)} / ${waterGoal.toFixed(1)} L`);
      setText('dietWaterStat', `${waterTotal.toFixed(2)} / ${waterGoal.toFixed(1)} L`);
      animateBar('waterBar', waterTotal, waterGoal);

      setText('dietStatusBox', waterTotal >= waterGoal ? 'تم إكمال هدف المياه لليوم! 💧✓' : 'اشرب مياه كافية لمساعدة جسمك على حرق الدهون والاستشفاء.');

      // Check water tracking setting
      try {
        const settings = await API().fetch('/trainee/settings/water-status');
        if (!settings.waterTrackingEnabled) {
          hideElement('waterSection');
          hideElement('waterMacroCard');
        } else {
          showElement('waterSection');
          showElement('waterMacroCard');
        }
      } catch (e) {
        // Default to showing water
      }

      renderMeals(meals);
    } catch (err) {
      hideElement('dietLoadingState');
      showElement('dietEmptyState');
      setText('dietEmptyMessage', err.message || 'لا يوجد نظام غذائي نشط حالياً. تواصل مع الكوتش.');
    }
  }

  function animateBar(id, current, goal) {
    const el = document.getElementById(id);
    if (!el) return;
    const targetPercent = Math.min(100, (current / (goal || 1)) * 100);
    // Animate smoothly
    el.style.transition = 'width 0.6s cubic-bezier(0.4, 0, 0.2, 1)';
    requestAnimationFrame(() => {
      el.style.width = `${targetPercent}%`;
    });
  }

  function renderMeals(meals) {
    const list = document.getElementById('mealsList');
    if (!list) return;

    if (!meals.length) {
      list.innerHTML = '<div class="empty-state"><p>لا توجد وجبات لليوم</p></div>';
      return;
    }

    list.innerHTML = meals.map((m) => {
      const cal = m.calories || Math.round(((m.protein || 0) * 4) + ((m.carbs || 0) * 4) + ((m.fats || 0) * 9));
      return `
        <div class="meal-card" data-meal-id="${m.id}">
          <div class="meal-card-header">
            <div class="meal-card-info">
              <strong class="meal-card-title">${m.title || 'وجبة'}</strong>
              ${m.time ? `<span class="meal-card-time">🕐 ${m.time}</span>` : ''}
            </div>
            <div class="meal-card-status">
              ${m.isDone 
                ? '<span class="meal-done-badge">✅ مكتملة</span>' 
                : '<span class="meal-pending-badge">⏳ قيد الانتظار</span>'}
            </div>
          </div>
          <div class="meal-card-foods">
            ${(m.items || []).length > 0 
              ? (m.items || []).map(item => `<span class="meal-food-tag">${item}</span>`).join('')
              : '<span class="meal-no-foods">لا توجد أطعمة محددة</span>'}
          </div>
          <div class="meal-card-macros">
            <span class="macro-tag macro-calories">سعرات: ${cal}</span>
            <span class="macro-tag macro-protein">بروتين: ${m.protein || 0}g</span>
            <span class="macro-tag macro-carbs">كارب: ${m.carbs || 0}g</span>
            <span class="macro-tag macro-fats">دهون: ${m.fats || 0}g</span>
          </div>
          <div class="meal-card-actions">
            ${m.source === 'store' && m.storeProductId
              ? `<a href="trainee-store-product.html?id=${m.storeProductId}" class="main-btn btn-small store-meal-btn" title="افتح منتج الوجبة في المتجر">
                   🛒 اطلب هذه الوجبة من المتجر
                 </a>`
              : !m.isDone 
                ? `<button class="main-btn btn-small meal-complete-btn" data-meal-id="${m.id}">✅ تحديد كمكتملة</button>
                   <button class="main-btn btn-small btn-soft skip-meal-btn" data-meal-id="${m.id}">⏭ تخطي الوجبة</button>`
                : `<button class="main-btn btn-small btn-soft meal-undo-btn" data-meal-id="${m.id}">↩️ تراجع</button>`}
            ${m.source !== 'store'
              ? `<button class="main-btn btn-small btn-outline order-meal-from-store-btn" data-meal-id="${m.id}" data-meal-title="${esc(m.title || 'وجبة')}" title="اطلب هذه الوجبة من متجر معضل">
                   🛒 اطلب من المتجر
                 </button>`
              : ''}
          </div>
        </div>`;
    }).join('');

    // Bind meal complete buttons
    list.querySelectorAll('.meal-complete-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const mealId = btn.dataset.mealId;
        btn.disabled = true;
        btn.textContent = '...';
        try {
          await API().fetch(`/diet/meals/${mealId}/done`, { method: 'POST' });
          await loadDiet();
        } catch (err) {
          showToast(err.message || 'فشل تحديث الوجبة', 'error');
          btn.disabled = false;
          btn.textContent = '✅ تحديد كمكتملة';
        }
      });
    });

    // Bind undo buttons
    list.querySelectorAll('.meal-undo-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const mealId = btn.dataset.mealId;
        btn.disabled = true;
        try {
          await API().fetch(`/diet/meals/${mealId}/undo`, { method: 'POST' });
          await loadDiet();
        } catch (err) {
          showToast(err.message || 'فشل التراجع', 'error');
          btn.disabled = false;
        }
      });
    });

    // Bind skip meal buttons
    list.querySelectorAll('.skip-meal-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        currentMealId = btn.dataset.mealId;
        showSkipMealModal();
      });
    });

    // Bind "Order from store" buttons
    list.querySelectorAll('.order-meal-from-store-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const mealId = btn.dataset.mealId;
        const mealTitle = btn.dataset.mealTitle || 'وجبة';
        // navigate to store filtered to Food & Meals category, passing meal context
        const url = new URL('trainee-store.html', window.location.origin);
        url.searchParams.set('from', 'diet');
        url.searchParams.set('mealId', mealId);
        url.searchParams.set('mealTitle', mealTitle);
        url.searchParams.set('category', 'food_meals');
        window.location.href = url.toString();
      });
    });
  }

  function showSkipMealModal() {
    const modal = document.getElementById('skipMealModal');
    if (!modal) return;
    modal.style.display = 'flex';
    document.getElementById('skipMealCustomReason').style.display = 'none';
    document.getElementById('skipMealCustomInput').value = '';
    document.querySelectorAll('input[name="skipReason"]').forEach(r => r.checked = false);
  }

  function hideSkipMealModal() {
    const modal = document.getElementById('skipMealModal');
    if (modal) modal.style.display = 'none';
  }

  function bindEvents() {
    // Skip meal modal
    document.querySelectorAll('input[name="skipReason"]').forEach(radio => {
      radio.addEventListener('change', () => {
        const customField = document.getElementById('skipMealCustomReason');
        if (customField) {
          customField.style.display = radio.value === 'other' ? 'block' : 'none';
        }
      });
    });

    const confirmSkipBtn = document.getElementById('confirmSkipMeal');
    if (confirmSkipBtn) {
      confirmSkipBtn.addEventListener('click', async () => {
        const selected = document.querySelector('input[name="skipReason"]:checked');
        if (!selected) {
          showToast('يرجى اختيار سبب التخطي', 'error');
          return;
        }
        const reason = selected.value;
        const customReason = reason === 'other' ? document.getElementById('skipMealCustomInput')?.value?.trim() : undefined;
        if (reason === 'other' && !customReason) {
          showToast('يرجى كتابة سبب التخطي', 'error');
          return;
        }

        confirmSkipBtn.disabled = true;
        confirmSkipBtn.textContent = '...';
        try {
          await API().fetch(`/diet/meals/${currentMealId}/skip`, {
            method: 'POST',
            body: JSON.stringify({ reason, customReason }),
          });
          hideSkipMealModal();
          showToast('تم تخطي الوجبة وإشعار الكوتش', 'success');
          await loadDiet();
        } catch (err) {
          showToast(err.message || 'فشل تخطي الوجبة', 'error');
        } finally {
          confirmSkipBtn.disabled = false;
          confirmSkipBtn.textContent = 'تأكيد التخطي';
        }
      });
    }

    const cancelSkipBtn = document.getElementById('cancelSkipMeal');
    if (cancelSkipBtn) {
      cancelSkipBtn.addEventListener('click', hideSkipMealModal);
    }

    // Water buttons
    const logWater = async (ml) => {
      try {
        await API().fetch('/water-logs', {
          method: 'POST',
          body: JSON.stringify({ amountLiters: ml / 1000 }),
        });
        await loadDiet();
      } catch (err) {
        showToast(err.message || 'فشل تسجيل المياه', 'error');
      }
    };

    const d250 = document.getElementById('drink250Btn');
    const d500 = document.getElementById('drink500Btn');
    if (d250) d250.addEventListener('click', () => logWater(250));
    if (d500) d500.addEventListener('click', () => logWater(500));
  }

  // Utility functions
  function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value ?? '--';
  }

  function setBarWidth(id, current, goal) {
    const el = document.getElementById(id);
    if (el) el.style.width = `${Math.min(100, (current / (goal || 1)) * 100)}%`;
  }

  function showElement(id) {
    const el = document.getElementById(id);
    if (el) el.style.display = '';
  }

  function hideElement(id) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  }

  function showLoading() {
    const loading = document.getElementById('dietLoadingState');
    if (loading) loading.style.display = 'flex';
  }

  function showToast(message, type) {
    if (typeof window.showToast === 'function') {
      window.showToast(message, type);
    } else {
      alert(message);
    }
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // Initialize on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();