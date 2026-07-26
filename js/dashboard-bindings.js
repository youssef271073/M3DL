/**
 * Dashboard data bindings — maps UI to existing /api routes.
 * Sprint 7: Added coach-manage-trainee, coach-manage-plan initializers + drill-down improvements
 */
(function () {
  const API = () => window.GymBroAPI;

  function pageId() {
    return document.body.getAttribute('data-gymbro-page') || '';
  }

  function getQueryParam(name) {
    const params = new URLSearchParams(window.location.search);
    return params.get(name) || '';
  }

  function goalLabel(goal) {
    const map = {
      muscle: 'بناء عضلات',
      fat_loss: 'خسارة دهون',
      fatloss: 'خسارة دهون',
      strength: 'قوة',
      fitness: 'لياقة',
      recomp: 'شد الجسم',
    };
    return map[goal] || goal || '--';
  }

  function statusBadge(status) {
    const map = {
      active: '<span class="badge badge-success">نشط</span>',
      inactive: '<span class="badge badge-gray">غير نشط</span>',
      review: '<span class="badge badge-warning">متابعة</span>',
      noPlan: '<span class="badge badge-danger">بدون خطة</span>',
    };
    return map[status] || '<span class="badge badge-gray">--</span>';
  }

  async function loadAuthMe() {
    return API().fetch('/auth/me');
  }

  function showLoading(el) {
    if (el) el.innerHTML = '<div class="loading-spinner" style="padding:40px;text-align:center;"><div class="spinner"></div><p style="margin-top:12px;color:var(--muted);">جاري التحميل...</p></div>';
  }

  function showError(el, msg, retryFn) {
    if (!el) return;
    el.innerHTML = '<div class="empty-state" style="padding:32px;text-align:center;"><span class="empty-state-icon">⚠️</span><h3>حدث خطأ</h3><p>' + (msg || 'تعذر تحميل البيانات') + '</p><button class="coach-btn coach-btn-primary" style="margin-top:12px;" onclick="location.reload()">🔄 إعادة المحاولة</button></div>';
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
      API().setText('statsActiveToday', stats.todayWorkouts ?? 0);
      API().setText('statsNeedsAttention', stats.pendingChats ?? 0);
      API().setText('statsNoPlanTrainees', Math.max(0, (stats.traineesCount || 0) - (stats.activePlans || 0)));

      // Make stat cards clickable for drill-down
      document.querySelectorAll('.coach-stat-card').forEach(function(card, index) {
        card.style.cursor = 'pointer';
        card.addEventListener('click', function() {
          const targets = ['coach-trainees.html', 'coach-progress.html', 'coach-messages.html', 'coach-plans.html'];
          window.location.href = targets[index] || 'coach-trainees.html';
        });
      });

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
            <div class="trainee-row-item" style="cursor:pointer;" onclick="window.location.href='coach-manage-trainee.html?traineeId=${t.traineeId}'">
              <div><strong>${t.name}</strong><span style="font-size:12px;color:var(--danger);margin-right:8px;">⚠️ بدون خطة</span></div>
              <a href="coach-manage-trainee.html?traineeId=${t.traineeId}" class="coach-btn coach-btn-primary coach-btn-sm">إدارة</a>
            </div>`).join('')
          : '<div class="empty-state" style="padding:32px;text-align:center;"><span class="empty-state-icon">✅</span><h3>كل اللاعبين ملتزمون حالياً!</h3><p>لم يتم العثور على أي متدرب متأخر عن المتابعة.</p></div>';
      }

      const topGrid = document.getElementById('topProgressGrid');
      if (topGrid) {
        if (streaks.length) {
          topGrid.innerHTML = streaks.slice(0, 5).map((s) => `
            <div class="trainee-row-item" style="cursor:pointer;" onclick="window.location.href='coach-manage-trainee.html?traineeId=${s.trainee?.user?.id || ''}'">
              <div><strong>${s.trainee?.user?.name || ''}</strong>
              <span style="font-size:12px;color:var(--muted);margin-right:8px;">🔥 ستريك ${s.currentStreak || 0} يوم</span></div>
            </div>`).join('');
        } else {
          topGrid.innerHTML = '<div class="empty-state" style="padding:32px;text-align:center;"><span class="empty-state-icon">📈</span><h3>لا توجد بيانات كافية</h3><p>سيتم عرض الأبطال عندما يتوفر نشاط كافٍ.</p></div>';
        }
      }
    } catch {
      window.location.href = 'login-coach.html';
    }
  }

  function renderCoachTraineeCards(trainees, containerId) {
    const grid = document.getElementById(containerId);
    if (!grid) return;
    if (!trainees.length) {
      grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1;"><span class="empty-state-icon">👥</span><h3>لا يوجد متدربين</h3><p>لم يتم تعيين أي متدربين بعد.</p></div>';
      return;
    }
    grid.innerHTML = trainees.map((t) => `
      <div class="coach-card" style="cursor:pointer;transition:transform 0.2s;" onclick="window.location.href='coach-manage-trainee.html?traineeId=${t.traineeId}'">
        <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:8px;">
          <h3 style="font-size:16px;font-weight:800;">${t.name}</h3>
          ${t.activePlan ? '<span class="badge badge-success">في خطة</span>' : '<span class="badge badge-danger">بدون خطة</span>'}
        </div>
        <p style="font-size:13px;">🎯 الهدف: ${goalLabel(t.goal)}</p>
        <p style="font-size:13px;">⚖️ الوزن: ${t.weightKg || '--'} كجم</p>
        ${t.activePlan ? '<p style="font-size:12px;color:var(--muted);">📋 ' + (t.activePlan.title || '') + '</p>' : ''}
        <div style="margin-top:12px;">
          <a href="coach-manage-trainee.html?traineeId=${t.traineeId}" class="coach-btn coach-btn-sm coach-btn-primary">👤 إدارة</a>
          <a href="coach-messages.html?userId=${t.userId}" class="coach-btn coach-btn-sm coach-btn-outline-dark" style="margin-right:8px;">💬</a>
        </div>
      </div>`).join('');
  }

  async function initCoachTrainees() {
    if (!API().requireAuth('coach')) return;
    const grid = document.getElementById('traineesGrid');
    showLoading(grid);
    try {
      const trainees = await API().fetch('/coach/trainees');
      API().setText('traineesCount', trainees.length);
      renderCoachTraineeCards(trainees, 'traineesGrid');

      // Connect search and filter
      const searchInput = document.getElementById('traineeSearch');
      const statusFilter = document.getElementById('statusFilter');
      const chips = document.querySelectorAll('.coach-chip');

      function filterTrainees() {
        const q = (searchInput?.value || '').toLowerCase();
        const status = statusFilter?.value || 'all';
        const filtered = trainees.filter(t => {
          const nameMatch = !q || t.name.toLowerCase().includes(q);
          let statusMatch = true;
          if (status === 'noPlan') statusMatch = !t.activePlan;
          else if (status === 'needsAttention') statusMatch = !t.activePlan;
          else if (status === 'inactive') statusMatch = false; // backend doesn't return inactive yet
          return nameMatch && statusMatch;
        });
        renderCoachTraineeCards(filtered, 'traineesGrid');
        document.getElementById('traineesCount').textContent = filtered.length;
      }

      if (searchInput) searchInput.addEventListener('input', filterTrainees);
      if (statusFilter) statusFilter.addEventListener('change', filterTrainees);
      chips.forEach(chip => {
        chip.addEventListener('click', function() {
          chips.forEach(c => c.classList.remove('active'));
          this.classList.add('active');
          const filter = this.dataset.filter;
          if (statusFilter) statusFilter.value = filter;
          filterTrainees();
        });
      });
    } catch (err) {
      showError(grid, err.message || 'فشل تحميل المتدربين');
    }
  }

  async function initCoachPlans() {
    if (!API().requireAuth('coach')) return;
    const grid = document.getElementById('myPlansGrid');
    showLoading(grid);
    try {
      const plans = await API().fetch('/plans');
      if (!plans || !plans.length) {
        grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1;"><span class="empty-state-icon">📋</span><h3>لا توجد خطط</h3><p>لم تقم بإنشاء أي خطط بعد.</p><div style="margin-top:12px;"><a href="coach-manage-plan.html" class="coach-btn coach-btn-primary">➕ إنشاء خطة جديدة</a></div></div>';
        return;
      }
      grid.innerHTML = plans.map((p) => `
        <div class="coach-card" style="cursor:pointer;" onclick="window.location.href='coach-manage-plan.html?planId=${p.id}'">
          <h3 style="font-size:16px;font-weight:800;">${p.title}</h3>
          <p style="font-size:13px;">${p.description || ''}</p>
          <div style="margin-top:8px;display:flex;gap:4px;flex-wrap:wrap;">
            <span class="badge badge-purple">${p.level || '—'}</span>
            <span class="badge badge-primary">${goalLabel(p.goal)}</span>
          </div>
          <div style="margin-top:12px;">
            <a href="coach-manage-plan.html?planId=${p.id}" class="coach-btn coach-btn-sm coach-btn-primary">⚙️ إدارة</a>
            <a href="coach-assign-plan.html?planId=${p.id}" class="coach-btn coach-btn-sm coach-btn-outline-dark" style="margin-right:8px;">📋 تعيين</a>
          </div>
        </div>`).join('');
      API().setText('myPlansCount', plans.length);

      // Load trainees for quick assign
      const trainees = await API().fetch('/coach/trainees');
      const tSel = document.getElementById('quickAssignTrainee');
      const pSel = document.getElementById('quickAssignPlan');
      if (tSel) {
        tSel.innerHTML = '<option value="">اختر المتدرب</option>' + trainees.map(t =>
          `<option value="${t.traineeId}">${t.name}</option>`).join('');
      }
      if (pSel) {
        pSel.innerHTML = '<option value="">اختر الخطة</option>' + plans.map(p =>
          `<option value="${p.id}">${p.title}</option>`).join('');
      }

      // Connect quick assign button
      const assignBtn = document.querySelector('.coach-btn-primary.coach-btn-full[onclick*="سيتم التعيين"]');
      if (assignBtn) {
        assignBtn.onclick = null;
        assignBtn.addEventListener('click', async function() {
          const traineeId = tSel?.value;
          const planId = pSel?.value;
          if (!traineeId || !planId) {
            showToast('اختر المتدرب والخطة أولاً', 'error');
            return;
          }
          try {
            await API().fetch(`/plans/${planId}/assign`, {
              method: 'POST',
              body: JSON.stringify({ traineeId }),
            });
            showToast('✅ تم تعيين الخطة بنجاح', 'success');
          } catch (err) {
            showToast(err.message || 'فشل تعيين الخطة', 'error');
          }
        });
      }
    } catch (err) {
      showError(grid, err.message || 'فشل تحميل الخطط');
    }
  }

  async function initCoachProgress() {
    if (!API().requireAuth('coach')) return;
    const grid = document.getElementById('progressGrid');
    showLoading(grid);
    try {
      const streaks = await API().fetch('/streak/trainees');
      const trainees = await API().fetch('/coach/trainees');
      const traineeMap = {};
      trainees.forEach(t => { traineeMap[t.traineeId] = t; });

      if (!grid) return;
      grid.innerHTML = streaks.length
        ? streaks.map((s) => {
            const traineeId = s.trainee?.user?.id || '';
            const t = traineeMap[traineeId] || {};
            return `
            <div class="coach-card" style="cursor:pointer;" onclick="window.location.href='coach-manage-trainee.html?traineeId=${traineeId}'">
              <h3 style="font-size:16px;font-weight:800;">${s.trainee?.user?.name || 'متدرب'}</h3>
              <p style="font-size:13px;">🔥 الستريك الحالي: ${s.currentStreak || 0} يوم</p>
              <p style="font-size:13px;">🏆 أطول ستريك: ${s.longestStreak || 0}</p>
              <p style="font-size:13px;">📊 تسجيلات حديثة: ${(s.recentLogs || []).length}</p>
              <div style="margin-top:12px;">
                <a href="coach-manage-trainee.html?traineeId=${traineeId}" class="coach-btn coach-btn-sm coach-btn-primary">👤 عرض الملف</a>
              </div>
            </div>`).join('')
        : '<div class="empty-state" style="grid-column:1/-1;"><span class="empty-state-icon">📈</span><h3>لا توجد بيانات تطور</h3><p>سيتم عرض بيانات التطور عند توفر نشاط للمتدربين.</p></div>';

      // Connect search
      const searchInput = document.getElementById('progressSearch');
      if (searchInput) {
        const originalCards = grid.innerHTML;
        searchInput.addEventListener('input', function() {
          const q = this.value.toLowerCase().trim();
          if (!q) { initCoachProgress(); return; }
          const cards = grid.querySelectorAll('.coach-card');
          cards.forEach(card => {
            const name = card.querySelector('h3')?.textContent?.toLowerCase() || '';
            card.style.display = name.includes(q) ? '' : 'none';
          });
        });
      }
    } catch (err) {
      showError(grid, err.message || 'فشل تحميل بيانات التطور');
    }
  }

  async function initCoachExercises() {
    if (!API().requireAuth('coach')) return;
    const grid = document.getElementById('exercisesGrid');
    showLoading(grid);
    try {
      const exercises = await API().fetch('/exercises');
      if (!grid) return;
      grid.innerHTML = exercises.length
        ? exercises.map((ex) => `
          <div class="coach-card" style="cursor:pointer;">
            <h3 style="font-size:16px;font-weight:800;">${ex.name}</h3>
            <p style="font-size:13px;">💪 ${ex.muscle || ''} · ${ex.category || ''}</p>
            <p style="font-size:12px;color:var(--muted);">${ex.difficulty || ''} · ${ex.equipment || ''}</p>
            <div style="margin-top:12px;">
              <button class="coach-btn coach-btn-sm coach-btn-outline-dark" onclick="showToast('📋 سيتم فتح تفاصيل التمرين قريباً', 'info')">🔍 عرض</button>
            </div>
          </div>`).join('')
        : '<div class="empty-state" style="grid-column:1/-1;"><span class="empty-state-icon">🏋️</span><h3>لا توجد تمارين</h3><p>المكتبة فارغة حالياً.</p></div>';
      API().setText('exercisesCount', exercises.length);

      // Connect search and filter
      const searchInput = document.getElementById('exerciseSearch');
      const muscleFilter = document.getElementById('muscleFilter');
      const typeFilter = document.getElementById('typeFilter');
      const difficultyFilter = document.getElementById('difficultyFilter');

      function filterExercises() {
        const q = (searchInput?.value || '').toLowerCase();
        const muscle = muscleFilter?.value || '';
        const type = typeFilter?.value || '';
        const diff = difficultyFilter?.value || '';
        const filtered = exercises.filter(ex => {
          if (q && !ex.name.toLowerCase().includes(q)) return false;
          if (muscle && ex.muscle !== muscle) return false;
          if (type && ex.category !== type) return false;
          if (diff && ex.difficulty !== diff) return false;
          return true;
        });
        grid.innerHTML = filtered.length
          ? filtered.map((ex) => `
            <div class="coach-card">
              <h3>${ex.name}</h3>
              <p>💪 ${ex.muscle || ''} · ${ex.category || ''}</p>
            </div>`).join('')
          : '<div class="empty-state" style="grid-column:1/-1;"><h3>لا توجد نتائج</h3><p>حاول تغيير معايير البحث.</p></div>';
      }

      if (searchInput) searchInput.addEventListener('input', filterExercises);
      if (muscleFilter) muscleFilter.addEventListener('change', filterExercises);
      if (typeFilter) typeFilter.addEventListener('change', filterExercises);
      if (difficultyFilter) difficultyFilter.addEventListener('change', filterExercises);
    } catch (err) {
      showError(grid, err.message || 'فشل تحميل التمارين');
    }
  }

  // ——— COACH MANAGE TRAINEE ———

  async function initCoachManageTrainee() {
    if (!API().requireAuth('coach')) return;
    const traineeId = getQueryParam('traineeId');
    if (!traineeId) {
      document.querySelector('.sub-page-header h1').textContent = '⚠️ لم يتم تحديد متدرب';
      return;
    }

    try {
      const trainees = await API().fetch('/coach/trainees');
      const trainee = trainees.find(t => t.traineeId === traineeId || t.userId === traineeId);

      if (!trainee) {
        showToast('المتدرب غير موجود', 'error');
        return;
      }

      // Fill overview tab
      document.getElementById('traineeName').value = trainee.name || '';
      document.getElementById('traineeAge').value = trainee.age || '';
      document.getElementById('traineeWeight').value = trainee.weightKg || '';
      document.getElementById('traineeHeight').value = trainee.heightCm || '';
      document.getElementById('traineeGoal').value = trainee.goal || '';
      document.getElementById('traineeStatusSelect').value = trainee.status || 'active';
      document.getElementById('currentPlan').value = trainee.activePlan?.title || 'لا توجد خطة';
      document.getElementById('traineeStatus').value = trainee.status === 'active' ? 'نشط' : 'غير نشط';

      // Update quick action links
      const chatBtn = document.querySelector('a[href="coach-messages.html"]');
      if (chatBtn) chatBtn.href = `coach-messages.html?userId=${trainee.userId}`;

      // Make save button work
      const saveBtn = document.querySelector('.coach-btn-primary[onclick*="سيتم الحفظ عند الربط"]');
      if (saveBtn) {
        saveBtn.onclick = null;
        saveBtn.addEventListener('click', async function() {
          try {
            await API().fetch(`/coach/trainees/${traineeId}`, {
              method: 'PUT',
              body: JSON.stringify({
                goal: document.getElementById('traineeGoal').value,
                status: document.getElementById('traineeStatusSelect').value,
                weightKg: Number(document.getElementById('traineeWeight').value),
                heightCm: Number(document.getElementById('traineeHeight').value),
              }),
            });
            showToast('✅ تم حفظ التعديلات', 'success');
          } catch (err) {
            showToast(err.message || 'فشل الحفظ', 'error');
          }
        });
      }

      // Load workout logs for progress tab
      try {
        const logs = await API().fetch(`/coach/trainees/${traineeId}/workout-logs`);
        const startWeight = logs.length > 0 ? logs[0]?.weightKg || trainee.weightKg : trainee.weightKg;
        const currentWeight = trainee.weightKg || '--';
        const changePct = startWeight && currentWeight ? ((currentWeight - startWeight) / startWeight * 100).toFixed(1) : '--';
        document.querySelector('#tab-progress .coach-stat-card:nth-child(1) .coach-stat-value').textContent = startWeight + ' كجم';
        document.querySelector('#tab-progress .coach-stat-card:nth-child(2) .coach-stat-value').textContent = currentWeight + ' كجم';
        document.querySelector('#tab-progress .coach-stat-card:nth-child(3) .coach-stat-value').textContent = changePct !== '--' ? `${changePct}%` : '--';
        document.querySelector('#tab-progress .coach-stat-card:nth-child(4) .coach-stat-value').textContent = new Set(logs.map(l => l.loggedAt?.slice(0, 10))).size + ' يوم';
      } catch { /* stats stay as -- */ }

    } catch (err) {
      showToast(err.message || 'فشل تحميل بيانات المتدرب', 'error');
    }
  }

  // ——— COACH REQUESTS ———

  async function initCoachRequests() {
    if (!API().requireAuth('coach')) return;
    // The page loads its own data in coach-requests.html inline script
    // This just ensures auth is valid
  }

  // ——— COACH TEMPLATES ———

  async function initCoachTemplates() {
    if (!API().requireAuth('coach')) return;
    const grid = document.getElementById('templatesGrid');
    showLoading(grid);
    try {
      const plans = await API().fetch('/plans');
      if (!plans || !plans.length) {
        grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1;"><span class="empty-state-icon">📚</span><h3>لا توجد خطط جاهزة</h3><p>المكتبة فارغة حالياً. يمكنك إنشاء خطط جديدة من صفحة الخطط.</p><div style="margin-top:12px;"><a href="coach-manage-plan.html" class="coach-btn coach-btn-primary">➕ إنشاء خطة</a></div></div>';
        return;
      }
      grid.innerHTML = plans.map(function(p) {
        return '<div class="coach-card" style="cursor:pointer;" onclick="window.location.href=\'coach-manage-plan.html?planId=' + p.id + '\'">' +
          '<h3 style="font-size:16px;font-weight:800;">' + (p.title || '') + '</h3>' +
          '<p style="font-size:13px;">' + (p.description || '') + '</p>' +
          '<div style="margin-top:8px;display:flex;gap:4px;flex-wrap:wrap;">' +
          '<span class="badge badge-purple">' + (p.level || '—') + '</span>' +
          '<span class="badge badge-primary">' + goalLabel(p.goal) + '</span>' +
          '</div>' +
          '<div style="margin-top:12px;">' +
          '<a href="coach-manage-plan.html?planId=' + p.id + '" class="coach-btn coach-btn-sm coach-btn-primary">⚙️ إدارة</a>' +
          '<a href="coach-assign-plan.html?planId=' + p.id + '" class="coach-btn coach-btn-sm coach-btn-outline-dark" style="margin-right:8px;">📋 تعيين</a>' +
          '</div></div>';
      }).join('');
      API().setText('templatesCount', plans.length);

      // Connect search/filter
      var searchInput = document.getElementById('templateSearch');
      var goalFilter = document.getElementById('templateGoal');
      var levelFilter = document.getElementById('templateLevel');

      function filterTemplates() {
        var q = (searchInput?.value || '').toLowerCase();
        var goal = goalFilter?.value || '';
        var level = levelFilter?.value || '';
        var filtered = plans.filter(function(p) {
          if (q && !(p.title || '').toLowerCase().includes(q)) return false;
          if (goal && p.goal !== goal) return false;
          if (level && p.level !== level) return false;
          return true;
        });
        grid.innerHTML = filtered.length
          ? filtered.map(function(p) {
              return '<div class="coach-card" style="cursor:pointer;" onclick="window.location.href=\'coach-manage-plan.html?planId=' + p.id + '\'">' +
                '<h3>' + (p.title || '') + '</h3><p>' + (p.description || '') + '</p>' +
                '<span class="badge badge-purple">' + (p.level || '—') + '</span>' +
                '</div>';
            }).join('')
          : '<div class="empty-state" style="grid-column:1/-1;"><h3>لا توجد نتائج</h3><p>حاول تغيير معايير البحث.</p></div>';
      }

      if (searchInput) searchInput.addEventListener('input', filterTemplates);
      if (goalFilter) goalFilter.addEventListener('change', filterTemplates);
      if (levelFilter) levelFilter.addEventListener('change', filterTemplates);
    } catch (err) {
      showError(grid, err.message || 'فشل تحميل الخطط');
    }
  }

  // ——— COACH MANAGE PLAN ———

  async function initCoachManagePlan() {
    if (!API().requireAuth('coach')) return;
    const planId = getQueryParam('planId');
    if (!planId) return;

    try {
      const plan = await API().fetch(`/plans/${planId}`);
      document.getElementById('planName').value = plan.title || '';
      document.getElementById('planGoal').value = plan.goal || '';
      document.getElementById('planLevel').value = plan.level || '';
      document.getElementById('planDays').value = plan.days || '';
      document.getElementById('planDesc').value = plan.description || '';

      document.getElementById('summaryDays').textContent = plan.days || '0';
      document.getElementById('summaryExercises').textContent = plan.exercises?.length || '0';
    } catch (err) {
      showToast(err.message || 'فشل تحميل الخطة', 'error');
    }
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
    'coach-manage-trainee': initCoachManageTrainee,
    'coach-manage-plan': initCoachManagePlan,
    'coach-templates': initCoachTemplates,
    'coach-requests': initCoachRequests,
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

  // Expose showToast globally for inline onclick handlers
  function showToast(message, type) {
    var container = document.getElementById('toastContainer');
    if (!container) return;
    var toast = document.createElement('div');
    toast.className = 'toast ' + (type || 'info');
    toast.innerHTML = '<span>' + message + '</span><button class="toast-close" onclick="this.parentElement.remove()">✕</button>';
    container.appendChild(toast);
    setTimeout(function() { toast.remove(); }, 4000);
  }
  window.showToast = showToast;
})();