/**
 * Dashboard data bindings — maps UI to existing /api routes.
 */
(function () {
  const API = () => window.GymBroAPI;

  function pageId() {
    return document.body.getAttribute('data-gymbro-page') || '';
  }

  function goalLabel(goal) {
    const map = {
      muscle: 'بناء عضلات',
      fat_loss: 'خسارة دهون',
      strength: 'قوة',
      fitness: 'لياقة',
    };
    return map[goal] || goal || '--';
  }

  async function loadAuthMe() {
    return API().fetch('/auth/me');
  }

  // ——— TRAINEE ———

  async function initTraineeHome() {
    if (!API().requireAuth('trainee')) return;
    try {
      const me = await loadAuthMe();
      const name = me.user?.name || '--';
      API().setText('homeFirstName', name.split(' ')[0]);

      try {
        const streak = await API().fetch('/streak/me');
        API().setText('streakBadge', `${streak.currentStreak || 0} يوم`);
        API().setText('currentStreakVal', streak.currentStreak ?? '--');
        API().setText('maxStreakVal', streak.longestStreak ?? '--');
        API().setText('nextWorkoutTime', streak.workedOutToday ? 'اليوم ✓' : 'قريباً');
      } catch {
        API().setText('heroMainText', 'سجّل تمرينك اليوم لبناء الستريك.');
      }

      try {
        const planData = await API().fetch('/trainee/plan/current');
        const plan = planData.plan;
        const exercises = plan?.exercises || [];
        API().setText('heroMainText', plan ? `خطتك: ${plan.title}` : 'لا توجد خطة نشطة بعد.');
        API().setText('exerciseCountBadge', String(exercises.length));
        const grid = document.getElementById('exercisePreviewGrid');
        if (grid) {
          grid.innerHTML = exercises.slice(0, 6).map((ex) => `
            <div class="exercise-preview-card">
              <strong>${ex.exercise?.name || ex.name || 'تمرين'}</strong>
              <span>${ex.sets || '--'} × ${ex.reps || '--'}</span>
            </div>`).join('') || '<p style="color:var(--muted);">لا توجد تمارين في الخطة.</p>';
        }
      } catch {
        API().setText('heroMainText', 'تواصل مع الكوتش لتفعيل خطة التمرين.');
      }
    } catch {
      window.location.href = 'login-trainee.html';
    }
  }

  window.goToWorkout = function goToWorkout() {
    window.location.href = 'trainee-workout.html';
  };

  async function initTraineeWorkout() {
    if (!API().requireAuth('trainee')) return;
    try {
      const planData = await API().fetch('/trainee/plan/current');
      const plan = planData.plan;
      const exercises = plan?.exercises || [];
      document.getElementById('workoutEmptyState').style.display = 'none';
      document.getElementById('workoutMainContent').style.display = 'block';
      API().setText('workoutTitle', plan.title || 'التمرين');
      API().setText('workoutSubtitle', plan.description || 'خطة التمرين الحالية');
      API().setText('workoutPlanText', plan.title || '--');
      API().setText('workoutDayTitleText', `يوم 1`);
      API().setText('exerciseCountText', String(exercises.length));
      API().setText('workoutStateText', 'جاهز');
      const grid = document.getElementById('workoutGrid');
      if (grid) {
        grid.innerHTML = exercises.map((ex) => `
          <div class="workout-card panel-card">
            <h3>${ex.exercise?.name || 'تمرين'}</h3>
            <p>${ex.sets || '--'} مجموعات · ${ex.reps || '--'} تكرار</p>
          </div>`).join('');
      }
    } catch {
      document.getElementById('workoutEmptyState').style.display = 'block';
      document.getElementById('workoutMainContent').style.display = 'none';
      API().setText('workoutEmptyMessage', 'لا توجد خطة تدريبية نشطة. تواصل مع الكوتش.');
    }
  }

  async function initTraineeDiet() {
    if (!API().requireAuth('trainee')) return;
    try {
      const data = await API().fetch('/trainee/diet');
      const plan = data.plan;
      const days = plan?.days || [];
      const day = days[0];
      const meals = day?.meals || [];

      API().setText('dietHeroText', plan?.title || 'نظامك الغذائي');
      API().setText('dietDayTitleText', day?.title || 'اليوم الأول');
      API().setText('dietCoachNoteText', plan?.coachNote || '—');
      API().setText('dietMealsCountText', `${meals.length} وجبات`);

      const done = meals.filter((m) => m.isDone).length;
      API().setText('dietMealsDoneStat', `${done} / ${meals.length}`);
      const targets = day?.targets || {};
      API().setText('proteinValue', `0 / ${targets.protein || 0} g`);
      API().setText('carbsValue', `0 / ${targets.carbs || 0} g`);
      API().setText('fatsValue', `0 / ${targets.fats || 0} g`);

      const waterTotal = (data.waterLogs || []).reduce((s, w) => s + (w.amountMl || 0), 0) / 1000;
      API().setText('waterValue', `${waterTotal.toFixed(1)} / 3.0 L`);
      API().setText('dietWaterStat', `${waterTotal.toFixed(1)} / 3.0 L`);

      const list = document.getElementById('mealsList');
      if (list) {
        list.innerHTML = meals.map((m) => `
          <div style="padding:16px;background:var(--panel);border:1px solid var(--border);border-radius:12px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;">
            <div>
              <strong>${m.title || 'وجبة'}</strong>
              <p style="margin:4px 0 0;font-size:12px;color:var(--muted);">${(m.items || []).join(' · ')}</p>
            </div>
            ${m.isDone
    ? '<span style="color:var(--success);font-weight:bold;">✅ مكتملة</span>'
    : `<button class="main-btn btn-small" type="button" data-meal-id="${m.id}">تحديد كمكتملة</button>`}
          </div>`).join('');
        list.querySelectorAll('[data-meal-id]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            await API().fetch(`/diet/meals/${btn.dataset.mealId}/done`, { method: 'POST' });
            initTraineeDiet();
          });
        });
      }

      const logWater = async (ml) => {
        await API().fetch('/water-logs', {
          method: 'POST',
          body: JSON.stringify({ amountMl: ml }),
        });
        initTraineeDiet();
      };
      document.getElementById('drink250Btn')?.addEventListener('click', () => logWater(250));
      document.getElementById('drink500Btn')?.addEventListener('click', () => logWater(500));

      document.getElementById('dietMainContent').style.display = 'block';
    } catch {
      API().setText('dietHeroText', 'لا يوجد نظام غذائي نشط حالياً.');
    }
  }

  async function initTraineeProgress() {
    if (!API().requireAuth('trainee')) return;
    try {
      const me = await loadAuthMe();
      const profile = me.traineeProfile;
      const logs = await API().fetch('/trainee/workout-logs');
      const streak = await API().fetch('/streak/me');

      API().setText('progressCurrentWeight', profile?.weightKg ? `${profile.weightKg} كجم` : '--');
      API().setText('progressStartWeight', profile?.weightKg ? `${profile.weightKg} كجم` : '--');
      API().setText('progressCommitmentDays', `${streak.currentStreak || 0} يوم`);
      API().setText('completedWorkoutDaysText', String(new Set(logs.map((l) => l.loggedAt?.slice(0, 10))).size));
      API().setText('summaryGoal', goalLabel(profile?.goal));
      API().setText('summaryCommitment', `${streak.currentStreak || 0} يوم`);
      API().setText('summaryTopMuscle', logs[0]?.muscle || '--');
      API().setText('summaryLastUpdate', logs[0]?.loggedAt
        ? new Date(logs[0].loggedAt).toLocaleDateString('ar-EG')
        : '--');

      const muscles = {};
      logs.forEach((l) => {
        const m = l.muscle || 'أخرى';
        if (!muscles[m]) muscles[m] = [];
        muscles[m].push(l);
      });
      const list = document.getElementById('achievementList');
      if (list) {
        list.innerHTML = Object.keys(muscles).length
          ? Object.entries(muscles).map(([m, entries]) => `
            <div class="tip-item"><strong>${m}</strong> — ${entries.length} تسجيل</div>`).join('')
          : '<div class="tip-item">ابدأ التمرين لبناء سجل التطور.</div>';
      }
    } catch {
      API().setText('progressHeroText', 'تعذر تحميل بيانات التطور.');
    }
  }

  async function initTraineeMyacc() {
    if (!API().requireAuth('trainee')) return;
    try {
      const me = await loadAuthMe();
      const user = me.user;
      const profile = me.traineeProfile || {};
      document.getElementById('nameInput').value = user.name || '';
      document.getElementById('ageInput').value = profile.age ?? '';
      document.getElementById('heightInput').value = profile.heightCm ?? '';
      document.getElementById('weightInput').value = profile.weightKg ?? '';
      if (profile.goal) document.getElementById('goalInput').value = profile.goal;

      API().setText('statusPlan', 'من الخادم');
      API().setText('statusAccount', 'نشط');

      const logs = await API().fetch('/trainee/workout-logs');
      API().setText('summaryExercises', String(logs.length));

      document.getElementById('saveProfileBtn')?.addEventListener('click', async () => {
        await API().fetch('/trainee/profile', {
          method: 'PUT',
          body: JSON.stringify({
            age: Number(document.getElementById('ageInput').value),
            heightCm: Number(document.getElementById('heightInput').value),
            weightKg: Number(document.getElementById('weightInput').value),
            goal: document.getElementById('goalInput').value,
          }),
        });
        const box = document.getElementById('profileMessageBox');
        if (box) {
          box.textContent = 'تم حفظ البيانات على الخادم ✅';
          box.style.display = 'block';
        }
      });
    } catch {
      window.location.href = 'login-trainee.html';
    }
  }

  let selectedPackageId = '';

  async function initTraineeSubscription() {
    if (!API().requireAuth('trainee')) return;
    try {
      const me = await loadAuthMe();
      API().setText('subscriptionTraineeName', me.user?.name || '--');

      const subData = await API().fetch('/trainee/subscription');
      const status = subData.status || {};
      const sub = subData.subscription;
      const pkg = sub?.package;

      let statusText = 'يحتاج اشتراك';
      if (status.hasPendingPayment) statusText = 'الدفع قيد المراجعة ⏳';
      else if (status.hasActiveSubscription) statusText = 'نشط ومفعل ✅';
      else if (status.isExpired) statusText = 'انتهى الاشتراك ⚠️';

      API().setText('subscriptionStatusText', statusText);
      API().setText('subscriptionCurrentPackageText', pkg?.nameAr || pkg?.name || 'بدون باقة');

      const packages = await API().fetch('/packages');
      const grid = document.getElementById('subscriptionPackagesGrid');
      if (grid) {
        grid.innerHTML = packages.map((p) => `
          <div class="pricing-card ${selectedPackageId === p.id ? 'selected' : ''}">
            <h3 class="pricing-card-title">${p.nameAr || p.name}</h3>
            <div class="pricing-card-price-container">
              <span class="pricing-card-price">${p.price}</span>
              <span class="pricing-card-currency">EGP</span>
            </div>
            <button class="pricing-card-btn" type="button" data-pkg="${p.id}" data-price="${p.price}">
              ${selectedPackageId === p.id ? '✓ تم الاختيار' : 'اختيار'}
            </button>
          </div>`).join('') + `
          <div style="grid-column:1/-1;text-align:center;margin-top:16px;">
            <button class="main-btn" type="button" id="submitPaymentRequestBtn">إرسال طلب تفعيل الاشتراك</button>
          </div>`;

        grid.querySelectorAll('[data-pkg]').forEach((btn) => {
          btn.addEventListener('click', () => {
            selectedPackageId = btn.dataset.pkg;
            initTraineeSubscription();
          });
        });
        document.getElementById('submitPaymentRequestBtn')?.addEventListener('click', async () => {
          if (!selectedPackageId) return;
          const price = packages.find((p) => p.id === selectedPackageId)?.price;
          await API().fetch('/payment-requests', {
            method: 'POST',
            body: JSON.stringify({ packageId: selectedPackageId, amount: price }),
          });
          selectedPackageId = '';
          initTraineeSubscription();
        });
      }
    } catch (e) {
      API().setText('subscriptionStatusText', e.message || 'تعذر التحميل');
    }
  }

  // ——— COACH ———

  async function initCoachHome() {
    if (!API().requireAuth('coach')) return;
    try {
      const me = await loadAuthMe();
      API().setText('coachNameDisplay', me.user?.name ? `كابتن ${me.user.name}` : 'كابتن');

      const dash = await API().fetch('/coach/dashboard');
      const stats = dash.stats || {};
      API().setText('heroTraineesCount', stats.traineesCount ?? 0);
      API().setText('statsTotalTrainees', stats.traineesCount ?? 0);
      API().setText('statsNoPlanTrainees', Math.max(0, (stats.traineesCount || 0) - (stats.activePlans || 0)));

      const trainees = await API().fetch('/coach/trainees');
      let streaks = [];
      try {
        streaks = await API().fetch('/streak/trainees');
      } catch { /* optional */ }

      const withoutPlan = Math.max(0, (stats.traineesCount || 0) - (stats.activePlans || 0));
      const attention = withoutPlan > 0 ? trainees.slice(0, withoutPlan) : [];
      const attGrid = document.getElementById('needsAttentionGrid');
      if (attGrid) {
        attGrid.innerHTML = attention.length
          ? attention.map((t) => `
            <div class="trainee-row-item">
              <div><strong>${t.name}</strong><span style="font-size:12px;color:var(--danger);">بدون خطة</span></div>
              <a href="coach-trainees.html" class="coach-btn coach-btn-primary coach-btn-sm">عرض</a>
            </div>`).join('')
          : '<p style="color:var(--muted);padding:8px;">لا يوجد متدربين يحتاجون متابعة.</p>';
      }

      const topGrid = document.getElementById('topProgressGrid');
      if (topGrid && streaks.length) {
        topGrid.innerHTML = streaks.slice(0, 5).map((s) => `
          <div class="trainee-row-item">
            <div><strong>${s.trainee?.name || ''}</strong>
            <span style="font-size:12px;color:var(--muted);">ستريك ${s.currentStreak || 0} يوم</span></div>
          </div>`).join('');
      }
    } catch {
      window.location.href = 'login-coach.html';
    }
  }

  function renderCoachTraineeCards(trainees, containerId) {
    const grid = document.getElementById(containerId);
    if (!grid) return;
    if (!trainees.length) {
      grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1;"><h3>لا يوجد متدربين</h3></div>';
      return;
    }
    grid.innerHTML = trainees.map((t) => `
      <div class="coach-card">
        <h3>${t.name}</h3>
        <p>الهدف: ${goalLabel(t.goal)}</p>
        <p>الوزن: ${t.weightKg || '--'} كجم</p>
        <a href="coach-manage-trainee.html?traineeId=${t.traineeId}" class="coach-btn coach-btn-sm coach-btn-primary">إدارة</a>
      </div>`).join('');
  }

  async function initCoachTrainees() {
    if (!API().requireAuth('coach')) return;
    const trainees = await API().fetch('/coach/trainees');
    API().setText('traineesCount', trainees.length);
    renderCoachTraineeCards(trainees, 'traineesGrid');
  }

  async function initCoachPlans() {
    if (!API().requireAuth('coach')) return;
    const plans = await API().fetch('/plans');
    const grid = document.getElementById('myPlansGrid');
    if (!grid) return;
    if (!plans.length) return;
    grid.innerHTML = plans.map((p) => `
      <div class="coach-card">
        <h3>${p.title}</h3>
        <p>${p.description || ''}</p>
        <span class="badge badge-purple">${p.level || '—'}</span>
      </div>`).join('');

    const trainees = await API().fetch('/coach/trainees');
    const tSel = document.getElementById('quickAssignTrainee');
    const pSel = document.getElementById('quickAssignPlan');
    if (tSel) {
      tSel.innerHTML = '<option value="">اختر المتدرب</option>' + trainees.map((t) =>
        `<option value="${t.traineeId}">${t.name}</option>`).join('');
    }
    if (pSel) {
      pSel.innerHTML = '<option value="">اختر الخطة</option>' + plans.map((p) =>
        `<option value="${p.id}">${p.title}</option>`).join('');
    }
  }

  async function initCoachProgress() {
    if (!API().requireAuth('coach')) return;
    const streaks = await API().fetch('/streak/trainees');
    const grid = document.getElementById('progressGrid');
    if (!grid) return;
    grid.innerHTML = streaks.length
      ? streaks.map((s) => `
        <div class="coach-card">
          <h3>${s.trainee?.name || ''}</h3>
          <p>الستريك الحالي: ${s.currentStreak || 0} يوم</p>
          <p>أطول ستريك: ${s.longestStreak || 0}</p>
          <p>تسجيلات حديثة: ${(s.recentLogs || []).length}</p>
        </div>`).join('')
      : '<div class="empty-state" style="grid-column:1/-1;"><h3>لا توجد بيانات تطور</h3></div>';
  }

  async function initCoachExercises() {
    if (!API().requireAuth('coach')) return;
    const exercises = await API().fetch('/exercises');
    const grid = document.getElementById('exercisesGrid');
    if (!grid) return;
    grid.innerHTML = exercises.length
      ? exercises.map((ex) => `
        <div class="coach-card">
          <h3>${ex.name}</h3>
          <p>${ex.muscle || ''} · ${ex.category || ''}</p>
        </div>`).join('')
      : '<div class="empty-state" style="grid-column:1/-1;"><h3>لا توجد تمارين</h3></div>';
  }

  // ——— OWNER ———

  async function getOwnerPrimaryGym() {
    const gyms = await API().fetch('/gyms');
    if (!gyms.length) return null;
    return API().fetch(`/gyms/${gyms[0].id}`);
  }

  async function initOwnerHome() {
    if (!API().requireAuth('owner')) return;
    try {
      const me = await loadAuthMe();
      API().setText('ownerWelcome', `أهلاً بك، ${me.user?.name || 'المالك'} 👋`);

      const gym = await getOwnerPrimaryGym();
      if (gym) {
        API().setText('currentGymName', gym.name);
        API().setText('gymLocation', gym.address || '--');
        API().setText('gymPhone', gym.phone || '--');
        API().setText('gymEmail', gym.owner?.email || me.user?.email || '--');
        API().setText('gymCode', gym.code || '--');
        API().animateCounter('coachesCount', gym.coaches?.length || 0);
        API().animateCounter('traineesCount', gym.trainees?.length || 0);
      }

      const dash = await API().fetch('/owner/dashboard');
      API().animateCounter('activeSubsCount', dash.stats?.activeSubscriptions || 0);

      try {
        const analytics = await API().fetch('/payments/analytics');
        API().setText('totalRevenueDisplay', `EGP ${(analytics.totalRevenue || 0).toLocaleString('ar-EG')}`);
      } catch {
        API().setText('totalRevenueDisplay', 'EGP 0');
      }
    } catch {
      window.location.href = 'login-owner.html';
    }
  }

  async function initOwnerCoaches() {
    if (!API().requireAuth('owner')) return;
    const gym = await getOwnerPrimaryGym();
    const coaches = gym?.coaches || [];
    API().setText('totalCoaches', coaches.length);
    API().setText('activeCoaches', coaches.length);
    const list = document.getElementById('coachesList');
    if (!list) return;
    list.innerHTML = coaches.length
      ? coaches.map((link) => {
        const c = link.coach?.user;
        return `
          <div class="coach-card">
            <div class="coach-header">
              <div class="coach-avatar">🏋️</div>
              <div class="coach-info"><h3>${c?.name || ''}</h3><p>${c?.email || ''}</p></div>
            </div>
          </div>`;
      }).join('')
      : '<div class="empty-state"><div class="empty-state-title">لا يوجد كوتشز</div></div>';
  }

  async function initOwnerTrainees() {
    if (!API().requireAuth('owner')) return;
    const gym = await getOwnerPrimaryGym();
    const trainees = gym?.trainees || [];
    const list = document.getElementById('traineesList');
    if (list) {
      list.innerHTML = trainees.length
        ? trainees.map((link) => {
          const t = link.trainee?.user;
          return `
            <div class="coach-card">
              <div class="coach-header">
                <div class="coach-avatar">👤</div>
                <div class="coach-info"><h3>${t?.name || ''}</h3><p>${t?.email || ''}</p></div>
              </div>
            </div>`;
        }).join('')
        : '<div class="empty-state"><div class="empty-state-title">لا يوجد متدربين</div></div>';
    }
  }

  async function initOwnerFinancial() {
    if (!API().requireAuth('owner')) return;
    const analytics = await API().fetch('/payments/analytics');
    API().setText('totalRevenue', `EGP ${(analytics.totalRevenue || 0).toLocaleString('ar-EG')}`);
    API().setText('netRevenue', `EGP ${(analytics.totalRevenue || 0).toLocaleString('ar-EG')}`);
    API().setText('activeSubs', analytics.approvedCount ?? 0);
    API().setText('totalDiscounts', 'EGP 0');
  }

  async function initOwnerCharts() {
    if (!API().requireAuth('owner')) return;
    const gym = await getOwnerPrimaryGym();
    const trainees = gym?.trainees?.length || 0;
    const coaches = gym?.coaches?.length || 0;
    API().setText('totalTrainees', trainees);
    API().setText('activeTrainees', trainees);
    API().setText('expiredTrainees', 0);
    API().setText('totalCoaches', coaches);
  }

  async function initOwnerSettings() {
    if (!API().requireAuth('owner')) return;
    try {
      const me = await loadAuthMe();
      const gym = await getOwnerPrimaryGym();
      if (gym) {
        document.getElementById('gymNameInput').value = gym.name || '';
        document.getElementById('gymLocationInput').value = gym.address || '';
        document.getElementById('gymPhoneInput').value = gym.phone || '';
        document.getElementById('gymEmailInput').value = me.user?.email || '';
      }
      document.getElementById('ownerNameInput').value = me.user?.name || '';

      window.saveOwnerSettings = async function saveOwnerSettings() {
        const gyms = await API().fetch('/gyms');
        if (!gyms[0]) return;
        await API().fetch(`/gyms/${gyms[0].id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: document.getElementById('gymNameInput').value.trim(),
            address: document.getElementById('gymLocationInput').value.trim(),
            phone: document.getElementById('gymPhoneInput').value.trim(),
          }),
        });
        const msg = document.getElementById('settingsMessage');
        if (msg) msg.innerText = 'تم حفظ بيانات الجيم على الخادم.';
      };
    } catch {
      window.location.href = 'login-owner.html';
    }
  }

  const INIT = {
    'trainee-home': initTraineeHome,
    'trainee-workout': initTraineeWorkout,
    'trainee-diet': initTraineeDiet,
    'trainee-progress': initTraineeProgress,
    'trainee-myacc': initTraineeMyacc,
    'trainee-subscription': initTraineeSubscription,
    'coach-home': initCoachHome,
    'coach-trainees': initCoachTrainees,
    'coach-plans': initCoachPlans,
    'coach-progress': initCoachProgress,
    'coach-exercises': initCoachExercises,
    'owner-home': initOwnerHome,
    'owner-coaches': initOwnerCoaches,
    'owner-trainees': initOwnerTrainees,
    'owner-financial': initOwnerFinancial,
    'owner-charts': initOwnerCharts,
    'owner-settings': initOwnerSettings,
  };

  document.addEventListener('DOMContentLoaded', () => {
    const fn = INIT[pageId()];
    if (fn) fn().catch((err) => console.error('Dashboard load failed:', err));
  });
})();
