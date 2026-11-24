/**
 * Dashboard data bindings — maps UI to existing /api routes.
 */
(function () {
  const API = () => window.M3DLAPI;
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);

  const fetchingMap = new Map();

  const safeFetch = async (path, options = {}) => {
    const res = await window.M3DLAPI.fetch(path, options);
    if (res && res.success === false) {
      throw res;
    }
    return res;
  };

  // Phase 2 — dedupe helper for the audit-flagged endpoints.
  // Uses www/js/api-cache.js when loaded (dedupes concurrent identical calls).
  // Falls back to plain safeFetch so behavior is unchanged if the script is absent.
  const dedupeFetch = (path, options = {}) => {
    const apiCache = window.APICache;
    if (apiCache && typeof apiCache.dedupedApiFetch === 'function') {
      return apiCache.dedupedApiFetch(path, options);
    }
    return safeFetch(path, options);
  };

  const withGuard = (fnName, fn) => async (...args) => {
    if (fetchingMap.get(fnName)) return;
    fetchingMap.set(fnName, true);
    try {
      await fn(...args);
    } catch (err) {
      console.error(fnName + ' error:', err);
      document.querySelectorAll('.skeleton, .loading-state').forEach(el => el.style.display = 'none');
      if (typeof showToast !== 'undefined') {
        showToast(err.message || 'حدث خطأ أثناء تحميل البيانات', 'error');
      } else {
        alert(err.message || 'حدث خطأ أثناء تحميل البيانات');
      }
    } finally {
      fetchingMap.set(fnName, false);
    }
  };


  function pageId() {
    return document.body.getAttribute('data-m3dl-page') || '';
  }

  function setUIError(containerId, message) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">
      <span class="empty-state-icon">⚠️</span>
      <h3>حدث خطأ</h3>
      <p>${message || 'تعذر تحميل البيانات'}</p>
    </div>`;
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
    return safeFetch('/auth/me');
  }

  // ——— TRAINEE ———

  async function _initTraineeHome() {
    if (!API().requireAuth('trainee')) return;
    try {
      const me = await loadAuthMe();
      const name = me.user?.name || '--';
      API().setText('homeFirstName', name.split(' ')[0]);

      // Populate user info card values
      const traineeProfile = me.traineeProfile || {};
      const experienceMap = {
        sedentary: 'قليل الحركة',
        light: 'نشاط خفيف',
        moderate: 'نشاط متوسط',
        active: 'نشط جداً',
        very_active: 'نشط للغاية',
        beginner: 'مبتدئ',
        intermediate: 'متوسط',
        advanced: 'متقدم'
      };
      API().setText('accountMode', me.user?.role === 'trainee' ? 'متدرب' : me.user?.role);
      API().setText('goalText', goalLabel(traineeProfile.goal));
      API().setText('workoutTypeText', traineeProfile.experience ? (experienceMap[traineeProfile.experience] || traineeProfile.experience) : 'عام');
      API().setText('daysPerWeekText', '3 أيام / أسبوع');

      // Coach Name
      const coachLink = traineeProfile.coachRelations?.[0];
      const coachName = coachLink?.coach?.user?.name || 'بدون كوتش';
      API().setText('coachNameText', coachName);

      // Gym Name
      const gymLink = traineeProfile.gymLinks?.[0];
      const gymName = gymLink?.gym?.name || 'بدون جيم شريك';
      API().setText('gymNameText', gymName);

      // Fetch active subscription
      let subData = null;
      try {
        subData = await dedupeFetch('/trainee/subscription');
      } catch (err) {
        console.error('Failed to load subscription:', err);
      }
      
      const status = subData?.status || {};
      const pkg = subData?.subscription?.package;
      let subscriptionText = 'يحتاج اشتراك ⚠️';
      if (status.hasActiveSubscription) {
        subscriptionText = `نشط (${pkg?.nameAr || pkg?.name || 'مفعل'})`;
      } else if (status.hasPendingPayment) {
        subscriptionText = 'قيد المراجعة ⏳';
      } else if (status.isExpired) {
        subscriptionText = 'انتهى الاشتراك ⚠️';
      }
      API().setText('subscriptionText', subscriptionText);

      // Streak load
      try {
        const streak = await safeFetch('/streak/me');
        API().setText('streakBadge', `${streak.currentStreak || 0} يوم`);
        API().setText('currentStreakVal', streak.currentStreak ?? '0');
        API().setText('maxStreakVal', streak.longestStreak ?? '0');
        API().setText('nextWorkoutTime', streak.workedOutToday ? 'اليوم ✓' : 'قريباً');
      } catch {
        API().setText('streakBadge', '0 يوم');
        API().setText('currentStreakVal', '0');
        API().setText('maxStreakVal', '0');
        API().setText('nextWorkoutTime', 'قريباً');
      }

      // Fetch current plan
      let activePlan = null;
      try {
        const planData = await dedupeFetch('/trainee/plan/current');
        activePlan = planData.plan;
      } catch (err) {
        console.error('Failed to load plan:', err);
      }

      API().setText('currentPlanText', activePlan ? activePlan.title : 'لا توجد خطة نشطة بعد.');
      API().setText('heroMainText', activePlan ? `خطتك النشطة: ${activePlan.title}` : 'تواصل مع الكوتش لتفعيل خطة التمرين.');
      
      const exercises = activePlan?.exercises || [];
      API().setText('exerciseCountBadge', String(exercises.length));
      
      const grid = document.getElementById('exercisePreviewGrid');
      if (grid) {
        grid.innerHTML = exercises.slice(0, 6).map((ex) => `
          <div class="exercise-preview-card">
            <strong>${ex.exercise?.name || ex.name || 'تمرين'}</strong>
            <span>${ex.sets || '--'} × ${ex.reps || '--'}</span>
          </div>`).join('') || '<p style="color:var(--muted);">لا توجد تمارين في الخطة.</p>';
      }

      // Smart guidance message
      const smartMessageBox = document.getElementById('smartMessageBox');
      if (smartMessageBox) {
        if (activePlan) {
          smartMessageBox.textContent = `عاش يا بطل! التزم بجدول تمرينك الحالي "${activePlan.title}" وحاول تسجل مجموعاتك وأوزانك أول بأول عشان نتابع تطورك.`;
        } else {
          smartMessageBox.textContent = 'أهلاً بك في معضل! يرجى التواصل مع كابتن الجيم الخاص بك لتحديد وتفعيل خطتك التدريبية، أو قم بتفعيل خطة افتراضية لتبدأ تمرينك اليوم.';
        }
      }

      // Home Warmup Rendering
      if (activePlan && exercises.length > 0) {
        API().setText('homeWarmupDayBadge', `يوم ${activePlan.currentDayIndex !== undefined ? activePlan.currentDayIndex + 1 : 1}`);
        API().setText('homeWarmupDayTitle', activePlan.title || 'تسخين اليوم');
        const homeWarmupGrid = document.getElementById('homeWarmupGrid');
        if (homeWarmupGrid) {
          const warmups = exercises.filter(e => e.isWarmup).length > 0 ? exercises.filter(e => e.isWarmup) : exercises.slice(0, 3);
          homeWarmupGrid.innerHTML = warmups.map(ex => `
            <div class="home-warmup-item">
              <strong>${ex.exercise?.name || ex.name || 'تمرين'}</strong>
              <span>${ex.reps || '15 تكرار'}</span>
            </div>
          `).join('');
        }
      }
      
      // Leaderboard initialization on Trainee Home
      try {
        // 1. Fetch my rank and score
        const rankInfo = await safeFetch('/leaderboard/my-rank');
        if (rankInfo) {
          API().setText('myRankValHome', rankInfo.rank ? `#${rankInfo.rank}` : '--');
          API().setText('myScoreValHome', rankInfo.score !== undefined ? rankInfo.score.toLocaleString('ar-EG') : '0');
        }

        // 2. Fetch my achievements to display count/preview
        const achRes = await safeFetch('/achievements/mine');
        const achs = achRes || [];
        const unlockedCount = achs.filter(a => a.unlocked).length;
        API().setText('myAchievementsValHome', `${unlockedCount} 🏆`);

        // 3. Load top 5 players for overall category
        const listEl = document.getElementById('leaderboardList');
        if (listEl) {
          listEl.innerHTML = '<div class="leaderboard-loading">جاري تحميل التصنيف...</div>';
          const topData = await safeFetch('/leaderboard/full?category=overall&limit=5');
          const entries = topData?.entries || [];
          
          if (entries.length === 0) {
            listEl.innerHTML = '<div class="leaderboard-empty"><p>لا توجد بيانات تصنيف بعد</p></div>';
          } else {
            listEl.innerHTML = entries.map(entry => {
              const rank = Number(entry.rank) || 0;
              const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;
              return `
                <div class="leaderboard-item" style="display:flex; align-items:center; gap:12px; padding:10px 14px; background:var(--panel); border-radius:12px; margin-bottom:8px; border:1px solid var(--border-light);">
                  <span style="font-weight:bold; min-width:24px;">${medal}</span>
                  <div style="flex:1; display:flex; flex-direction:column;">
                    <span style="font-weight:600; font-size:13px;">${escapeHTML(entry.displayName || entry.name)}</span>
                    <span style="font-size:10px; color:var(--muted);">${Number(entry.currentStreak) ? `🔥 ${Number(entry.currentStreak)} يوم ستريك` : ''}</span>
                  </div>
                  <strong style="color:var(--primary); font-size:13px;">${Number(entry.score || 0).toLocaleString('ar-EG')}</strong>
                </div>
              `;
            }).join('');
          }
        }

        // 4. Scope count
        const scopeData = await safeFetch('/leaderboard/scope');
        const count = scopeData?.count || 0;
        API().setText('leaderboardScopeBadge', `${count} متدرب`);
        
        // 5. Category chips handler on Trainee Home
        document.querySelectorAll('#leaderboardCategories .category-chip').forEach(chip => {
          chip.onclick = async () => {
            document.querySelectorAll('#leaderboardCategories .category-chip').forEach(c => c.classList.remove('active'));
            chip.classList.add('active');
            const listEl = document.getElementById('leaderboardList');
            if (listEl) {
              listEl.innerHTML = '<div class="leaderboard-loading">جاري تحميل التصنيف...</div>';
              try {
                const topData = await safeFetch(`/leaderboard/full?category=${chip.dataset.category}&limit=5`);
                const entries = topData?.entries || [];
                if (entries.length === 0) {
                  listEl.innerHTML = '<div class="leaderboard-empty"><p>لا توجد بيانات تصنيف بعد</p></div>';
                } else {
                  listEl.innerHTML = entries.map(entry => {
                    const rank = Number(entry.rank) || 0;
                    const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;
                    return `
                      <div class="leaderboard-item" style="display:flex; align-items:center; gap:12px; padding:10px 14px; background:var(--panel); border-radius:12px; margin-bottom:8px; border:1px solid var(--border-light);">
                        <span style="font-weight:bold; min-width:24px;">${medal}</span>
                        <div style="flex:1; display:flex; flex-direction:column;">
                          <span style="font-weight:600; font-size:13px;">${escapeHTML(entry.displayName || entry.name)}</span>
                          <span style="font-size:10px; color:var(--muted);">${Number(entry.currentStreak) ? `🔥 ${Number(entry.currentStreak)} يوم ستريك` : ''}</span>
                        </div>
                        <strong style="color:var(--primary); font-size:13px;">${Number(entry.score || 0).toLocaleString('ar-EG')}</strong>
                      </div>
                    `;
                  }).join('');
                }
              } catch (e) {
                listEl.innerHTML = '<div class="leaderboard-empty"><p>تعذر تحميل التصنيف ⚠️</p></div>';
              }
            }
          };
        });
      } catch (err) {
        console.error('Failed to load home leaderboard:', err);
        const listEl = document.getElementById('leaderboardList');
        if (listEl) listEl.innerHTML = '<div class="leaderboard-empty"><p>تعذر تحميل التصنيف ⚠️</p></div>';
      }

    } catch (err) {
      console.error('Home load failed:', err);
      const errStatus = err.status || (err.error && err.error.status);
      if (errStatus === 401 || errStatus === 403) {
        window.location.href = 'login-trainee.html';
      } else {
        alert('حدث خطأ في الخادم أثناء تحميل بيانات الرئيسية');
      }
    }
  }

  window.goToWorkout = function goToWorkout() {
    window.location.href = 'trainee-workout.html';
  };

  async function _initTraineeWorkout() {
    if (!API().requireAuth('trainee')) return;
    try {
      const planData = await dedupeFetch('/trainee/plan/current');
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

      // Plan source awareness — "خطتك" (self-built) vs coach plan
      const planSource = planData.source || 'coach';
      const coachName = planData.coachName || null;
      API().setText('workoutSubtitle', planSource === 'self'
        ? (plan.description || 'خطتك — بنيتها بنفسك')
        : (coachName ? `خطة الكوتش ${coachName}` : (plan.description || 'خطة التمرين الحالية')));
      const sourceActions = document.getElementById('planSourceActions');
      if (sourceActions) {
        if (planSource === 'self') {
          sourceActions.innerHTML =
            '<span class="workout-header-badge" style="background:rgba(34,197,94,.15);color:#16a34a;">خطتك — منشئ ذاتي</span>' +
            '<a href="trainee-workout-builder.html" style="display:inline-block;padding:8px 16px;border-radius:10px;background:var(--primary);color:#fff;font-size:13px;font-weight:700;text-decoration:none;">✏️ عدّل خطتك</a>';
        } else {
          sourceActions.innerHTML =
            '<span class="workout-header-badge">خطة الكوتش' + (coachName ? ' ' + coachName : '') + '</span>' +
            '<button type="button" id="requestPlanEditBtn" onclick="requestPlanEdit()" style="padding:8px 16px;border-radius:10px;border:1px solid var(--border);background:var(--panel);color:var(--text);font-size:13px;font-weight:700;cursor:pointer;">📨 طلب تعديل الخطة</button>';
        }
        sourceActions.style.display = 'flex';
      }

      // Load previous logs to check if logged already today
      let loggedToday = [];
      try {
        loggedToday = await safeFetch('/trainee/workout-logs');
      } catch (err) {
        console.error('Failed to load workout logs:', err);
      }

      // Warmup Exercise logic
      const firstEx = exercises[0];
      if (firstEx) {
        API().setText('warmupExerciseNameText', firstEx.exercise?.name || firstEx.name || 'تمرين');
        API().setText('warmupReferenceWeightText', firstEx.baseWeight ? `${firstEx.baseWeight} كجم` : '-- كجم');
        API().setText('warmupBaseWeightText', firstEx.baseWeight ? `${Math.round(firstEx.baseWeight * 0.5)} كجم` : '-- كجم');
        API().setText('warmupSetsCountText', '2 مجموعات');
        
        const warmupSpecificList = document.getElementById('warmupSpecificList');
        if (warmupSpecificList) {
          warmupSpecificList.innerHTML = `
            <div style="display:flex; justify-content:space-between; padding: 6px 12px; background: var(--bg); border-radius: 8px; margin-bottom: 6px;">
              <span>مجموعة تسخين 1:</span>
              <strong>${firstEx.baseWeight ? Math.round(firstEx.baseWeight * 0.4) : '--'} كجم × 12 تكرار</strong>
            </div>
            <div style="display:flex; justify-content:space-between; padding: 6px 12px; background: var(--bg); border-radius: 8px;">
              <span>مجموعة تسخين 2:</span>
              <strong>${firstEx.baseWeight ? Math.round(firstEx.baseWeight * 0.6) : '--'} كجم × 10 تكرار</strong>
            </div>
          `;
        }
        API().setText('warmupInlineNote', 'ابدأ بمجموعات التسخين المذكورة بالأعلى تدريجياً قبل الدخول في مجموعاتك الأساسية.');
      }

      const grid = document.getElementById('workoutGrid');
      if (grid) {
        grid.innerHTML = exercises.map((ex) => {
          const exId = ex.exercise?.id || ex.id || ex.exerciseId;
          const setsCount = ex.sets || 3;
          
          return `
            <div class="workout-card panel-card" style="margin-bottom: 20px; padding: 20px;">
              <h3 style="font-size: 1.15rem; font-weight: 700; margin-bottom: 6px;">${ex.exercise?.name || ex.name || 'تمرين'}</h3>
              <p style="color:var(--text-secondary); margin-bottom: 12px; font-size: 0.9rem;">
                ${setsCount} مجموعات · ${ex.reps || '8-12'} تكرار
              </p>
              
              <div class="sets-log-table" style="background: var(--bg); padding: 12px; border-radius: 12px;">
                ${Array.from({ length: setsCount }).map((_, setIdx) => {
                  const setNum = setIdx + 1;
                  const isLogged = loggedToday.some(l => 
                    l.exerciseId === exId && 
                    l.setNumber === setNum && 
                    new Date(l.loggedAt).toDateString() === new Date().toDateString()
                  );
                  const matchedLog = loggedToday.find(l => 
                    l.exerciseId === exId && 
                    l.setNumber === setNum && 
                    new Date(l.loggedAt).toDateString() === new Date().toDateString()
                  );
                  
                  return `
                    <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 8px; justify-content: space-between;">
                      <span style="font-size: 0.85rem; min-width: 60px;">مجموعة ${setNum}:</span>
                      <div style="display: flex; gap: 6px;">
                        <input type="number" class="weight-input" placeholder="وزن (كجم)" 
                          style="width: 80px; padding: 6px; border-radius: 6px; border: 1px solid var(--border); background: var(--panel); text-align: center;" 
                          data-set="${setNum}" data-ex-id="${exId}" 
                          value="${matchedLog ? matchedLog.weightKg : ''}"
                          ${isLogged ? 'disabled' : ''} />
                        <input type="number" class="reps-input" placeholder="عدات" 
                          style="width: 70px; padding: 6px; border-radius: 6px; border: 1px solid var(--border); background: var(--panel); text-align: center;" 
                          data-set="${setNum}" data-ex-id="${exId}"
                          value="${matchedLog ? matchedLog.reps : ''}"
                          ${isLogged ? 'disabled' : ''} />
                      </div>
                      <button class="main-btn btn-small log-set-btn" 
                        style="padding: 6px 12px; min-width: 64px; background: ${isLogged ? 'var(--success)' : 'var(--primary)'};" 
                        type="button" 
                        data-set="${setNum}" 
                        data-ex-id="${exId}" 
                        data-plan-id="${plan.id}"
                        ${isLogged ? 'disabled' : ''}>
                        ${isLogged ? '✓ تم' : 'سجل'}
                      </button>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          `;
        }).join('');

        // Log button event handler
        grid.querySelectorAll('.log-set-btn').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const exId = btn.dataset.exId;
            const setNum = Number(btn.dataset.set);
            const planId = btn.dataset.planId;
            const card = btn.closest('div');
            const weightInput = card.querySelector(`.weight-input[data-set="${setNum}"][data-ex-id="${exId}"]`);
            const repsInput = card.querySelector(`.reps-input[data-set="${setNum}"][data-ex-id="${exId}"]`);
            const weight = parseFloat(weightInput.value);
            const reps = parseInt(repsInput.value);

            if (!weight || !reps) {
              alert('من فضلك ادخل الوزن والعدات أولاً');
              return;
            }

            try {
              btn.disabled = true;
              btn.textContent = '...';

              await safeFetch('/workout-logs', {
                method: 'POST',
                body: JSON.stringify({
                  exerciseId: exId,
                  planId: planId,
                  dayNumber: 1,
                  setNumber: setNum,
                  weightKg: weight,
                  reps: reps,
                  note: 'Logged from Web UI'
                })
              });

              btn.style.background = 'var(--success)';
              btn.textContent = '✓ تم';
              weightInput.disabled = true;
              repsInput.disabled = true;
            } catch (err) {
              alert('فشل تسجيل المجموعة: ' + err.message);
              btn.disabled = false;
              btn.textContent = 'سجل';
            }
          });
        });
      }

      // Finish workout day
      const finishBtn = document.getElementById('finishWorkoutDayBtn');
      if (finishBtn) {
        finishBtn.onclick = async () => {
          const time = prompt('عاش يا بطل! تم تسجيل تمرين اليوم بنجاح. حابب تتمرن بكره الساعة كام؟ (مثال: 18:00)', '18:00');
          if (time) {
            try {
              await safeFetch('/schedules/notifications', {
                method: 'POST',
                body: JSON.stringify({
                  type: 'workout_reminder',
                  enabled: true,
                  scheduledTime: time
                })
              });
              alert('تم تحديد موعد التمرين! هنفكرك بكره في الميعاد. <img src="svg/streak.png" alt="Streak" style="width:18px;height:18px;vertical-align:middle;margin-left:4px;" /><img src="svg/dumbbell.png" alt="Muscle" style="width:16px;height:16px;vertical-align:middle;margin-left:4px;" />');
            } catch (err) {
              console.error('Failed to schedule reminder', err);
            }
          }
          window.location.href = 'trainee-home.html';
        };
      }
    } catch {
      document.getElementById('workoutEmptyState').style.display = 'block';
      document.getElementById('workoutMainContent').style.display = 'none';
      API().setText('workoutEmptyMessage', 'لا توجد خطة تدريبية نشطة. تواصل مع الكوتش.');
      // Self-builders (gymType=advanced) get a direct path to their builder
      const emptyActions = document.getElementById('workoutEmptyActions');
      if (emptyActions) {
        emptyActions.innerHTML = '';
        try {
          const me = await loadAuthMe();
          if (me.traineeProfile?.gymType === 'advanced') {
            API().setText('workoutEmptyMessage', 'لسه مبنيتش خطتك — ابدأ بناء "خطتك" دلوقتي.');
            emptyActions.innerHTML = '<a href="trainee-workout-builder.html" style="display:inline-block;padding:10px 20px;border-radius:10px;background:var(--primary);color:#fff;font-size:14px;font-weight:700;text-decoration:none;">💪 ابنِ خطتك الآن</a>';
          }
        } catch (e) { /* profile unavailable — keep coach message */ }
      }
    }
  }

  // "طلب تعديل" — coached trainees ask their active coach to adjust the plan
  window.requestPlanEdit = async function () {
    const btn = document.getElementById('requestPlanEditBtn');
    let notes;
    try {
      notes = prompt('تحب تقول إيه للكوتش عن التعديل المطلوب؟ (اختياري)');
    } catch (e) { return; }
    if (notes === null) return;
    notes = notes.trim() || 'طلب تعديل على خطة التمرين';
    try {
      await API().fetch('/coach-requests', { method: 'POST', body: JSON.stringify({ requestType: 'plan_edit', notes }) });
      if (btn) {
        btn.disabled = true;
        btn.textContent = '✓ تم إرسال الطلب';
        btn.style.opacity = '0.7';
        btn.style.cursor = 'default';
      }
      if (typeof showToast !== 'undefined') showToast('تم إرسال طلب التعديل للكوتش', 'success');
    } catch (err) {
      if (typeof showToast !== 'undefined') showToast(err.message || 'فشل إرسال الطلب', 'error');
    }
  };

  async function _initTraineeDiet() {
    if (!API().requireAuth('trainee')) return;
    try {
      const data = await safeFetch('/trainee/diet');
      const plan = data.plan;
      const days = plan?.days || [];
      const day = days[0];
      const meals = day?.meals || [];

      document.getElementById('dietEmptyState').style.display = 'none';
      document.getElementById('dietMainContent').style.display = 'block';

      API().setText('dietHeroText', plan?.title || 'نظامك الغذائي');
      API().setText('dietDayTitleText', day?.title || 'اليوم الأول');
      API().setText('dietDayTypeText', day?.type === 'regular' ? 'يوم عادي' : (day?.type || 'عادي'));
      API().setText('dietCoachNoteText', plan?.coachNote || 'التزم بالوجبات والمياه اليوم.');
      API().setText('dietCurrentDayIndexText', `يوم ${day?.dayNumber || 1}`);

      // Self-built diet ("خطتك الغذائية") awareness + cheat meals schedule
      if (plan?.source === 'self') {
        API().setText('dietCoachNoteTitle', 'ملاحظتك');
        const noteBadge = document.getElementById('dietCoachNoteBadge');
        if (noteBadge) noteBadge.textContent = 'Self';
      }
      const cheatBox = document.getElementById('cheatMealsBox');
      if (cheatBox) {
        const cheats = plan?.cheatMeals || [];
        const cheatList = document.getElementById('cheatMealsList');
        if (cheats.length && cheatList) {
          const dayNames = ['', 'السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
          cheatList.innerHTML = cheats.map((c) =>
            '<span style="padding:6px 12px;border-radius:999px;background:rgba(217,119,6,.12);color:#d97706;font-size:12px;font-weight:700;border:1px solid rgba(217,119,6,.3);">' +
            (dayNames[c.day] || 'يوم ' + c.day) + (c.time ? ' · ' + c.time : '') + (c.note ? ' — ' + c.note : '') + '</span>'
          ).join('');
          cheatBox.style.display = 'block';
        } else {
          cheatBox.style.display = 'none';
        }
      }

      const done = meals.filter((m) => m.isDone).length;
      API().setText('dietMealsDoneStat', `${done} / ${meals.length}`);
      
      const targets = day?.targets || day || {};
      const proteinGoal = targets.proteinGoal || targets.protein || 0;
      const carbsGoal = targets.carbsGoal || targets.carbs || 0;
      const fatsGoal = targets.fatsGoal || targets.fats || 0;
      const waterGoal = targets.waterGoalL || 3.0;

      // معلومات اليوم — دايت فقط (بدون جيم/كوتش)
      const kcalGoal = (proteinGoal && carbsGoal && fatsGoal) ? Math.round((Number(proteinGoal) + Number(carbsGoal)) * 4 + Number(fatsGoal) * 9) : 0;
      const dayKcal = meals.reduce((s, m) => s + (m.calories || 0), 0);
      const doneKcal = meals.reduce((s, m) => s + (m.isDone ? (m.calories || ((m.protein || 0) * 4) + ((m.carbs || 0) * 4) + ((m.fats || 0) * 9)) : 0), 0);
      const mealIds = new Set(meals.map((m) => m.id));
      const skippedToday = (data.skippedMeals || []).filter((s) => mealIds.has(s.mealId)).length;
      API().setText('dietKcalGoalInfo', kcalGoal ? `${kcalGoal} kcal` : '--');
      API().setText('dietKcalLeftInfo', kcalGoal ? `${Math.max(0, kcalGoal - Math.round(doneKcal))} kcal` : '--');
      API().setText('dietMealsDoneInfo', `${done} / ${meals.length}`);
      API().setText('dietSkippedInfo', `${skippedToday}`);

      // Calculate total proteins/carbs/fats completed
      let currentProtein = 0;
      let currentCarbs = 0;
      let currentFats = 0;
      meals.forEach((m) => {
        if (m.isDone) {
          currentProtein += m.protein || 0;
          currentCarbs += m.carbs || 0;
          currentFats += m.fats || 0;
        }
      });

      API().setText('proteinValue', `${currentProtein.toFixed(1)} / ${proteinGoal} g`);
      API().setText('carbsValue', `${currentCarbs.toFixed(1)} / ${carbsGoal} g`);
      API().setText('fatsValue', `${currentFats.toFixed(1)} / ${fatsGoal} g`);

      const proteinBar = document.getElementById('proteinBar');
      if (proteinBar) proteinBar.style.width = `${Math.min(100, (currentProtein / (proteinGoal || 1)) * 100)}%`;
      const carbsBar = document.getElementById('carbsBar');
      if (carbsBar) carbsBar.style.width = `${Math.min(100, (currentCarbs / (carbsGoal || 1)) * 100)}%`;
      const fatsBar = document.getElementById('fatsBar');
      if (fatsBar) fatsBar.style.width = `${Math.min(100, (currentFats / (fatsGoal || 1)) * 100)}%`;

      const waterTotal = (data.waterLogs || []).reduce((s, w) => s + (w.amountLiters || 0), 0);
      API().setText('waterValue', `${waterTotal.toFixed(2)} / ${waterGoal.toFixed(1)} L`);
      API().setText('dietWaterStat', `${waterTotal.toFixed(2)} / ${waterGoal.toFixed(1)} L`);
      const waterBar = document.getElementById('waterBar');
      if (waterBar) waterBar.style.width = `${Math.min(100, (waterTotal / waterGoal) * 100)}%`;

      API().setText('dietStatusBox', waterTotal >= waterGoal ? 'تم إكمال هدف المياه لليوم! 💧✓' : 'اشرب مياه كافية لمساعدة جسمك على حرق الدهون والاستشفاء.');

      const list = document.getElementById('mealsList');
      if (list) {
        // Grams-aware food details (self-built diets carry builderMeta foods)
        const metaMeals = (plan?.builderMeta && Array.isArray(plan.builderMeta.meals)) ? plan.builderMeta.meals : [];
        const foodDetails = {};
        metaMeals.forEach((mm) => {
          const key = (mm.name || '').trim();
          if (key && Array.isArray(mm.foods)) foodDetails[key] = mm.foods;
        });
        const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

        const overBanner = document.getElementById('dietOverLimitBanner');
        if (overBanner) {
          if (kcalGoal > 0 && dayKcal > kcalGoal) {
            const txt = document.getElementById('dietOverLimitText');
            if (txt) txt.textContent = `مجموع سعرات اليوم ${dayKcal} kcal زايد عن هدفك ${kcalGoal} kcal — راجع الكميات في منشئ خطتك الغذائية.`;
            overBanner.style.display = 'flex';
          } else overBanner.style.display = 'none';
        }

        list.innerHTML = meals.map((m) => {
          const details = foodDetails[(m.title || '').trim()] || [];
          const detailHtml = details.length
            ? '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">' + details.map((f) => {
                const pending = f.status === 'pending_approval' ? ' <span style="background:#fef3c7;color:#92400e;border:1px solid #fcd34d;border-radius:10px;font-size:9px;padding:1px 6px;font-weight:700;">بانتظار الاعتماد</span>' : '';
                const rejected = f.status === 'rejected' ? ' <span style="background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;border-radius:10px;font-size:9px;padding:1px 6px;font-weight:700;">مرفوض</span>' : '';
                return '<span style="padding:5px 10px;border-radius:8px;background:var(--panel-soft);border:1px solid var(--border);font-size:11px;">' +
                  '<strong>' + esc(f.name) + '</strong> · ' + (f.grams || 0) + ' جم — ' + (f.calories || 0) + ' kcal · P' + (f.protein || 0) + ' · C' + (f.carbs || 0) + ' · F' + (f.fat || 0) + pending + rejected + '</span>';
              }).join('') + '</div>'
            : '';
          return `
          <div style="padding:16px;background:var(--panel);border:1px solid var(--border);border-radius:12px;margin-bottom:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <div style="flex:1;">
                <strong>${m.title || 'وجبة'}</strong>
                <p style="margin:4px 0 0;font-size:12px;color:var(--muted);">${(m.items || []).join(' · ')}</p>
                <span style="font-size:11px;color:var(--text-secondary);">${m.calories || 0} kcal · بروتين: ${m.protein || 0}g | كارب: ${m.carbs || 0}g | دهون: ${m.fats || 0}g</span>
              </div>
              ${m.isDone
                ? `<div style="display:flex; align-items:center; gap:8px;"><span style="color:var(--success);font-weight:bold;">✅ مكتملة</span> <button class="main-btn btn-small btn-soft" type="button" data-undo-meal-id="${m.id}" style="padding:4px 8px; font-size:11px;">تراجع</button></div>`
                : `<button class="main-btn btn-small" type="button" data-meal-id="${m.id}">تحديد كمكتملة</button>`}
            </div>
            ${detailHtml}
          </div>`;
        }).join('');
        
        list.querySelectorAll('[data-meal-id]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            await safeFetch(`/diet/meals/${btn.dataset.mealId}/done`, { method: 'POST' });
            initTraineeDiet();
          });
        });
        list.querySelectorAll('[data-undo-meal-id]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            await safeFetch(`/diet/meals/${btn.dataset.undoMealId}/undo`, { method: 'POST' });
            initTraineeDiet();
          });
        });
      }

      const logWater = async (ml) => {
        await safeFetch('/water-logs', {
          method: 'POST',
          body: JSON.stringify({ amountLiters: ml / 1000 }),
        });
        initTraineeDiet();
      };
      
      // Remove old listeners to avoid multiple binding bugs
      const d250 = document.getElementById('drink250Btn');
      const d500 = document.getElementById('drink500Btn');
      if (d250) {
        d250.replaceWith(d250.cloneNode(true));
        document.getElementById('drink250Btn').addEventListener('click', () => logWater(250));
      }
      if (d500) {
        d500.replaceWith(d500.cloneNode(true));
        document.getElementById('drink500Btn').addEventListener('click', () => logWater(500));
      }

    } catch {
      document.getElementById('dietEmptyState').style.display = 'block';
      document.getElementById('dietMainContent').style.display = 'none';
      API().setText('dietEmptyMessage', 'لا يوجد نظام غذائي نشط حالياً. تواصل مع الكوتش.');
    }
  }

  async function _initTraineeProgress() {
    if (!API().requireAuth('trainee')) return;
    try {
      const me = await loadAuthMe();
      const profile = me.traineeProfile;
      const logs = await safeFetch('/trainee/workout-logs');
      const streak = await safeFetch('/streak/me');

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

  async function _initTraineeMyacc() {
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

      // "خطتي" entries — only for self-builders (registration: Build Your Own Plan)
      const selfPlanSection = document.getElementById('selfPlanSection');
      if (selfPlanSection && profile.gymType === 'advanced') selfPlanSection.style.display = 'block';

      API().setText('statusPlan', 'من الخادم');
      API().setText('statusAccount', 'نشط');

      const logs = await safeFetch('/trainee/workout-logs');
      API().setText('summaryExercises', String(logs.length));

      document.getElementById('saveProfileBtn')?.addEventListener('click', async () => {
        try {
          const nameVal = document.getElementById('nameInput').value.trim();
          await safeFetch('/auth/profile', {
            method: 'PUT',
            body: JSON.stringify({ name: nameVal })
          });

          await safeFetch('/trainee/profile', {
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
        } catch (err) {
          alert('فشل حفظ البيانات: ' + err.message);
        }
      });
    } catch (err) {
      console.error('Profile load failed:', err);
      const errStatus = err.status || (err.error && err.error.status);
      if (errStatus === 401 || errStatus === 403) {
        window.location.href = 'login-trainee.html';
      } else {
        alert('حدث خطأ أثناء تحميل بيانات الحساب');
      }
    }
  }

  let selectedPackageId = '';

  async function _initTraineeSubscription() {
    if (!API().requireAuth('trainee')) return;
    try {
      const me = await loadAuthMe();
      API().setText('subscriptionTraineeName', me.user?.name || '--');

      const subData = await dedupeFetch('/trainee/subscription');
      const status = subData.status || {};
      const sub = subData.subscription;
      const pkg = sub?.package;

      let statusText = 'يحتاج اشتراك';
      if (status.hasPendingPayment) statusText = 'الدفع قيد المراجعة ⏳';
      else if (status.hasActiveSubscription) statusText = 'نشط ومفعل ✅';
      else if (status.isExpired) statusText = 'انتهى الاشتراك ⚠️';

      API().setText('subscriptionStatusText', statusText);
      API().setText('subscriptionCurrentPackageText', pkg?.nameAr || pkg?.name || 'بدون باقة');

      const packages = await safeFetch('/packages');
      const grid = document.getElementById('subscriptionPackagesGrid');
      if (grid) {
        grid.innerHTML = packages.map((p) => `
          <div class="pricing-card ${selectedPackageId === p.id ? 'selected' : ''}">
            <h3 class="pricing-card-title">${p.nameAr || p.name}</h3>
            <div class="pricing-card-price-container">
              <span class="pricing-card-price">${p.myPrice != null ? p.myPrice : p.price}</span>${p.myPrice != null ? '<span style="display:inline-block;margin-right:6px;font-size:.7rem;font-weight:700;background:rgba(200,245,96,.15);color:#c8f560;border:1px solid rgba(200,245,96,.4);border-radius:999px;padding:2px 8px;vertical-align:middle;">سعرك الخاص الخاص</span>' : ''}
              <span class="pricing-card-currency">EGP</span>
            </div>
            <button class="pricing-card-btn" type="button" data-pkg="${p.id}" data-price="${p.myPrice != null ? p.myPrice : p.price}">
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
          const price = ((q) => q && (q.myPrice != null ? q.myPrice : q.price))(packages.find((p) => p.id === selectedPackageId));
          try {
            await safeFetch('/payment-requests', {
              method: 'POST',
              body: JSON.stringify({ packageId: selectedPackageId, amount: price }),
            });
            selectedPackageId = '';
            alert('تم إرسال طلب تفعيل الاشتراك بنجاح! سنقوم بتحويلك لصفحة الدفع لتأكيد المعاملة.');
            window.location.href = 'payment-vodafone.html';
          } catch (err) {
            alert('خطأ في إرسال طلب الاشتراك: ' + err.message);
          }
        });
      }
    } catch (e) {
      API().setText('subscriptionStatusText', e.message || 'تعذر التحميل');
    }
  }

  // ——— COACH ———

  async function _initCoachHome() {
    if (!API().requireAuth('coach')) return;
    try {
      const me = await loadAuthMe();
      API().setText('coachNameDisplay', me.user?.name ? `كابتن ${me.user.name}` : 'كابتن');

      const dash = await safeFetch('/coach/dashboard');
      const stats = dash.stats || {};
      API().setText('heroTraineesCount', stats.traineesCount ?? 0);
      API().setText('statsTotalTrainees', stats.traineesCount ?? 0);
      API().setText('statsNoPlanTrainees', Math.max(0, (stats.traineesCount || 0) - (stats.activePlans || 0)));

      const trainees = await safeFetch('/coach/trainees');
      let streaks = [];
      try {
        streaks = await safeFetch('/streak/trainees');
      } catch { /* optional */ }

      const withoutPlan = Math.max(0, (stats.traineesCount || 0) - (stats.activePlans || 0));
      const attention = withoutPlan > 0 ? trainees.slice(0, withoutPlan) : [];
      const attGrid = document.getElementById('needsAttentionGrid');
      if (attGrid) {
        attGrid.innerHTML = attention.length
          ? attention.map((t) => `
            <div class="trainee-row-item" style="cursor:pointer;" onclick="window.location.href='coach-manage-trainee.html?traineeId=${t.traineeId}'">
              <div><strong>${t.name}</strong><span style="font-size:12px;color:var(--danger);">بدون خطة</span></div>
              <a href="coach-manage-trainee.html?traineeId=${t.traineeId}" class="coach-btn coach-btn-primary coach-btn-sm" onclick="event.stopPropagation();">عرض</a>
            </div>`).join('')
          : '<p style="color:var(--muted);padding:8px;">لا يوجد متدربين يحتاجون متابعة.</p>';
      }

      const topGrid = document.getElementById('topProgressGrid');
      if (topGrid && streaks.length) {
        topGrid.innerHTML = streaks.slice(0, 5).map((s) => {
          const tId = s.traineeId || s.trainee?.id || s.id || '';
          return `
            <div class="trainee-row-item" style="cursor:pointer;" onclick="window.location.href='coach-manage-trainee.html?traineeId=${tId}'">
              <div><strong>${s.trainee?.name || ''}</strong>
              <span style="font-size:12px;color:var(--muted);">ستريك ${s.currentStreak || 0} يوم</span></div>
            </div>`;
        }).join('');
      }
    } catch (err) {
      console.error('Coach home load failed:', err);
      const errStatus = err.status || (err.error && err.error.status);
      if (errStatus === 401 || errStatus === 403) {
        window.location.href = 'login-coach.html';
      } else {
        alert('حدث خطأ أثناء تحميل بيانات الكوتش');
      }
    }
  }

  function renderCoachTraineeCards(trainees, containerId) {
    const grid = document.getElementById(containerId);
    if (!grid) return;
    if (!trainees.length) {
      grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1;"><span class="empty-state-icon"><img src="svg/trainee.png" alt="Trainees" style="width:22px;height:22px;vertical-align:middle;margin-left:4px;" /></span><h3>لا يوجد متدربين</h3></div>';
      return;
    }
    grid.innerHTML = trainees.map((t) => {
      const frozen = t.freezeState && t.freezeState.status === 'frozen';
      const frozenBadge = frozen
        ? `<span class="badge" style="background:#dbeafe;color:#1e40af;font-weight:800;">🧊 مجمّد${t.freezeState.isExtra ? ' (إضافي)' : ''}</span>`
        : '<span class="badge" style="background:#d1fae5;color:#065f46;">نشط</span>';
      const plan = t.activePlan
        ? `<p>الخطة: ${t.activePlan.title || ''}</p>`
        : '<p style="color:var(--danger);">بدون خطة</p>';
      const frozenInfo = frozen && t.freezeState.endsAt
        ? `<p style="font-size:12px;color:var(--muted);">ينتهي: ${new Date(t.freezeState.endsAt).toLocaleDateString('ar-EG')}</p>`
        : '';
      return `
      <div class="coach-card">
        <h3>${t.name} ${frozenBadge}</h3>
        ${plan}
        ${frozenInfo}
        <a href="coach-manage-trainee.html?traineeId=${t.traineeId}" class="coach-btn coach-btn-sm coach-btn-primary">إدارة</a>
      </div>`;
    }).join('');
  }

  async function _initCoachTrainees() {
    if (!API().requireAuth('coach')) return;
    const trainees = await safeFetch('/coach/trainees');
    API().setText('traineesCount', trainees.length);
    renderCoachTraineeCards(trainees, 'traineesGrid');
    window.__coachTraineesData = trainees;
  }

  async function _initCoachPlans() {
    if (!API().requireAuth('coach')) return;
    const plans = await safeFetch('/plans');
    const trainees = await safeFetch('/coach/trainees');
    const grid = document.getElementById('myPlansGrid');
    const count = document.getElementById('myPlansCount');
    if (count) count.textContent = String(plans.length);
    if (grid) {
      grid.innerHTML = plans.length
        ? plans.map((p) => `
      <div class="coach-card">
        <h3>${p.title || 'خطة'}</h3>
        <p>${p.description || ''}</p>
        <span class="badge badge-purple">${p.level || '—'}</span>
        <div style="margin-top:var(--space-3);display:flex;gap:8px;flex-wrap:wrap;">
          <a href="coach-assign-plan.html?plan=${p.id}" class="coach-btn coach-btn-sm coach-btn-primary">تعيين لمتدرب</a>
        </div>
      </div>`).join('')
        : `<div class="empty-state" style="grid-column:1/-1;">
            <span class="empty-state-icon"><img src="svg/plans.png" alt="Plans" style="width:22px;height:22px;vertical-align:middle;margin-left:4px;" /></span>
            <h3>لا توجد خطط بعد</h3>
            <p>أنشئ خطتك من زر + بالأسفل أو ابدأ من القوالب الجاهزة</p>
            <a href="coach-plan-templates.html" class="coach-btn coach-btn-primary">استعرض الخطط الجاهزة</a>
          </div>`;
    }

    const tSel = document.getElementById('quickAssignTrainee');
    const pSel = document.getElementById('quickAssignPlan');
    if (tSel) {
      tSel.innerHTML = '<option value="">اختر المتدرب</option>' + trainees.map((t) =>
        `<option value="${t.traineeId}">${t.name || 'متدرب'}</option>`).join('');
    }
    if (pSel) {
      pSel.innerHTML = plans.length
        ? '<option value="">اختر الخطة</option>' + plans.map((p) => `<option value="${p.id}">${p.title || 'خطة'}</option>`).join('')
        : '<option value="">لا توجد خطط — أنشئ خطة أولًا</option>';
    }
    // The button must stay usable (it validates the selection) but we hint at
    // the missing prerequisite instead of failing silently on click.
    const btn = document.getElementById('quickAssignBtn');
    if (btn) btn.disabled = false;
  }

  async function _initCoachProgress() {
    if (!API().requireAuth('coach')) return;
    const streaks = await safeFetch('/streak/trainees');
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

  async function _initCoachExercises() {
    if (!API().requireAuth('coach')) return;
    const exercises = await safeFetch('/exercises');
    const grid = document.getElementById('exercisesGrid');
    
    if (grid) {
      if (document.getElementById('exercisesCount')) {
        document.getElementById('exercisesCount').textContent = exercises.length;
      }
      grid.innerHTML = exercises.length
        ? exercises.map((ex) => `
          <div class="coach-card">
            <h3>${ex.name}</h3>
            <p>${ex.primaryMuscle?.name || ex.muscle || ''} · ${ex.category || ''}</p>
            <span class="badge badge-purple">${ex.difficulty || '—'}</span>
          </div>`).join('')
        : '<div class="empty-state" style="grid-column:1/-1;"><h3>لا توجد تمارين</h3></div>';
    }

    const musclesGrid = document.getElementById('musclesGrid');
    if (musclesGrid) {
      const muscles = await safeFetch('/muscles/library');
      if (document.getElementById('musclesCount')) {
        document.getElementById('musclesCount').textContent = muscles.length;
      }
      musclesGrid.innerHTML = muscles.length
        ? muscles.map((m) => `
          <div class="coach-card" style="text-align: center; padding: 15px;">
            <div style="font-size: 24px; margin-bottom: 10px;"><img src="svg/dumbbell.png" alt="Muscle" style="width:16px;height:16px;vertical-align:middle;margin-left:4px;" /></div>
            <h4 style="margin: 0; color: var(--text);">${m.name}</h4>
          </div>`).join('')
        : '<div class="empty-state" style="grid-column:1/-1;"><h3>لا توجد عضلات مسجلة</h3></div>';
    }
  }

  // ——— OWNER ———

  async function getOwnerPrimaryGym() {
    const gyms = await safeFetch('/gyms');
    if (!gyms.length) return null;
    return safeFetch(`/gyms/${gyms[0].id}`);
  }

  async function _initOwnerHome() {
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

      const dash = await safeFetch('/owner/dashboard');
      API().animateCounter('activeSubsCount', dash.stats?.activeSubscriptions || 0);

      try {
        const analytics = await dedupeFetch('/payments/analytics');
        API().setText('totalRevenueDisplay', `EGP ${(analytics.totalRevenue || 0).toLocaleString('ar-EG')}`);
      } catch {
        API().setText('totalRevenueDisplay', 'EGP 0');
      }

      // Fetch top trainees for owner dashboard
      try {
        const trainees = await safeFetch('/leaderboard/top-trainees?limit=5');
        const topTList = document.getElementById('ownerTopTraineesList');
        if (topTList) {
          topTList.innerHTML = trainees.length
            ? trainees.map(t => {
                const medal = t.rank === 1 ? '🥇' : t.rank === 2 ? '🥈' : t.rank === 3 ? '🥉' : `#${t.rank}`;
                return `
                  <div style="display:flex; align-items:center; gap:12px; padding:10px 14px; background:var(--bg); border-radius:12px;">
                    <span style="font-weight:bold;">${medal}</span>
                    <div style="flex:1;"><strong>${t.displayName || t.name}</strong></div>
                    <span style="color:var(--primary); font-weight:700;">${t.score.toLocaleString('ar-EG')}</span>
                  </div>`;
              }).join('')
            : '<div style="color:var(--muted); text-align:center; padding:16px;">لا توجد بيانات متصدرين بعد</div>';
        }
      } catch (err) {
        console.error('Failed to load owner top trainees:', err);
      }

      // Fetch top coaches for owner dashboard
      try {
        const coaches = await safeFetch('/leaderboard/top-coaches?limit=5');
        const topCList = document.getElementById('ownerTopCoachesList');
        if (topCList) {
          topCList.innerHTML = coaches.length
            ? coaches.map(c => {
                const medal = c.rank === 1 ? '🥇' : c.rank === 2 ? '🥈' : c.rank === 3 ? '🥉' : `#${c.rank}`;
                return `
                  <div style="display:flex; align-items:center; gap:12px; padding:10px 14px; background:var(--bg); border-radius:12px;">
                    <span style="font-weight:bold;">${medal}</span>
                    <div style="flex:1;"><strong>${c.name}</strong></div>
                    <span style="color:var(--primary); font-weight:700;">${c.score} متدرب</span>
                  </div>`;
              }).join('')
            : '<div style="color:var(--muted); text-align:center; padding:16px;">لا توجد بيانات متصدرين بعد</div>';
        }
      } catch (err) {
        console.error('Failed to load owner top coaches:', err);
      }
    } catch (err) {
      console.error('Owner home load failed:', err);
      const errStatus = err.status || (err.error && err.error.status);
      if (errStatus === 401 || errStatus === 403) {
        window.location.href = 'login-owner.html';
      } else {
        alert('حدث خطأ أثناء تحميل بيانات لوحة المالك');
      }
    }
  }

  async function _initOwnerCoaches() {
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
              <div class="coach-avatar"><img src="svg/exercise.png" alt="Exercise" style="width:18px;height:18px;vertical-align:middle;margin-left:4px;" /></div>
              <div class="coach-info"><h3>${c?.name || ''}</h3><p>${c?.email || ''}</p></div>
            </div>
          </div>`;
      }).join('')
      : '<div class="empty-state"><div class="empty-state-title">لا يوجد كوتشز</div></div>';
  }

  async function _initOwnerTrainees() {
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
                <div class="coach-avatar"><img src="svg/user.png" alt="User" style="width:18px;height:18px;vertical-align:middle;margin-left:4px;" /></div>
                <div class="coach-info"><h3>${t?.name || ''}</h3><p>${t?.email || ''}</p></div>
              </div>
            </div>`;
        }).join('')
        : '<div class="empty-state"><div class="empty-state-title">لا يوجد متدربين</div></div>';
    }
  }

  async function _initOwnerFinancial() {
    if (!API().requireAuth('owner')) return;
    const analytics = await dedupeFetch('/payments/analytics');
    API().setText('totalRevenue', `EGP ${(analytics.totalRevenue || 0).toLocaleString('ar-EG')}`);
    API().setText('netRevenue', `EGP ${(analytics.totalRevenue || 0).toLocaleString('ar-EG')}`);
    API().setText('activeSubs', analytics.approvedCount ?? 0);
    API().setText('totalDiscounts', 'EGP 0');
  }

  async function _initOwnerCharts() {
    if (!API().requireAuth('owner')) return;
    try {
      const gym = await getOwnerPrimaryGym();
      const traineesCount = gym?.trainees?.length || 0;
      const coachesCount = gym?.coaches?.length || 0;
      
      API().setText('totalTrainees', traineesCount);
      API().setText('activeTrainees', traineesCount);
      API().setText('expiredTrainees', 0); // No real expired count without checking each sub
      API().setText('totalCoaches', coachesCount);

      // Fetch analytics
      const analytics = await dedupeFetch('/payments/analytics');
      const approvedCount = analytics.approvedCount || 0;

      // Update the Monthly Growth Chart with actual data vs dummy
      const chartContainer = document.getElementById('growthChart');
      if (chartContainer) {
        // Since the backend API /payments/analytics only returns totalRevenue and approvedCount,
        // we'll render a simplified chart based on total metrics rather than fake months
        chartContainer.innerHTML = `
          <div class="bar-chart-item" style="flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%;">
            <div class="bar-chart-value" style="font-size: 12px; margin-bottom: 4px; font-weight: bold;">${traineesCount}</div>
            <div class="bar-chart-bar" style="width: 40px; height: ${Math.min(100, traineesCount * 10)}%; background: linear-gradient(to top, var(--nav-light), var(--accent)); border-radius: 6px 6px 0 0; opacity: 0.8;"></div>
            <div class="bar-chart-label" style="font-size: 13px; color: var(--muted); margin-top: 8px;">متدربين</div>
          </div>
          <div class="bar-chart-item" style="flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%;">
            <div class="bar-chart-value" style="font-size: 12px; margin-bottom: 4px; font-weight: bold;">${coachesCount}</div>
            <div class="bar-chart-bar" style="width: 40px; height: ${Math.min(100, coachesCount * 20)}%; background: linear-gradient(to top, var(--nav-light), var(--accent)); border-radius: 6px 6px 0 0; opacity: 0.8;"></div>
            <div class="bar-chart-label" style="font-size: 13px; color: var(--muted); margin-top: 8px;">كباتن</div>
          </div>
          <div class="bar-chart-item" style="flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%;">
            <div class="bar-chart-value" style="font-size: 12px; margin-bottom: 4px; font-weight: bold;">${approvedCount}</div>
            <div class="bar-chart-bar" style="width: 40px; height: ${Math.min(100, approvedCount * 10)}%; background: linear-gradient(to top, var(--nav-light), var(--accent)); border-radius: 6px 6px 0 0; opacity: 0.8;"></div>
            <div class="bar-chart-label" style="font-size: 13px; color: var(--muted); margin-top: 8px;">اشتراكات</div>
          </div>
        `;
      }

      // Top Coaches
      const topCoachesChart = document.getElementById('topCoachesChart');
      if (topCoachesChart) {
        const coaches = gym?.coaches || [];
        topCoachesChart.innerHTML = coaches.length > 0 ? coaches.slice(0, 3).map(link => `
          <div class="list-item">
            <div class="item-info">
              <h4>${link.coach?.user?.name || 'كابتن'}</h4>
              <p>كابتن معتمد</p>
            </div>
          </div>
        `).join('') : '<p style="color:var(--muted)">لا يوجد كباتن</p>';
      }

      // Top Plans
      const topPlansChart = document.getElementById('topPlansChart');
      if (topPlansChart) {
        // Fetch plans from API
        const plans = await safeFetch('/plans');
        topPlansChart.innerHTML = plans.length > 0 ? plans.slice(0, 3).map(p => `
          <div class="list-item">
            <div class="item-info">
              <h4>${p.title || 'خطة تدريبية'}</h4>
              <p>${p.level || 'مستوى عام'}</p>
            </div>
            <span class="badge badge-primary">${p.daysCount || 0} أيام</span>
          </div>
        `).join('') : '<p style="color:var(--muted)">لا توجد خطط</p>';
      }
    } catch (e) {
      console.error('Failed to load owner charts:', e);
    }
  }

  async function _initOwnerSettings() {
    if (!API().requireAuth('owner')) return;
    try {
      const me = await loadAuthMe();
      const gym = await getOwnerPrimaryGym();
      if (gym) {
        document.getElementById('gymNameInput').value = gym.name || '';
        document.getElementById('gymLocationInput').value = gym.address || '';
        document.getElementById('gymPhoneInput').value = gym.phone || '';
      }
      document.getElementById('ownerNameInput').value = me.user?.name || '';
      document.getElementById('ownerEmailInput').value = me.user?.email || '';
      document.getElementById('ownerPhoneInput').value = me.user?.phone || '';

      window.saveOwnerSettings = async function saveOwnerSettings() {
        try {
          const name = document.getElementById('ownerNameInput').value.trim();
          const email = document.getElementById('ownerEmailInput').value.trim();
          const phone = document.getElementById('ownerPhoneInput').value.trim();
          const password = document.getElementById('ownerPasswordInput').value.trim();

          const updateBody = { name, email, phone };
          if (password) updateBody.password = password;

          // Save Owner details
          await safeFetch('/auth/profile', {
            method: 'PUT',
            body: JSON.stringify(updateBody)
          });

          // Save Gym details
          const gyms = await safeFetch('/gyms');
          if (gyms[0]) {
            await safeFetch(`/gyms/${gyms[0].id}`, {
              method: 'PUT',
              body: JSON.stringify({
                name: document.getElementById('gymNameInput').value.trim(),
                address: document.getElementById('gymLocationInput').value.trim(),
                phone: document.getElementById('gymPhoneInput').value.trim(),
              }),
            });
          }

          const msg = document.getElementById('settingsMessage');
          if (msg) msg.innerText = 'تم حفظ الإعدادات وبيانات الجيم بنجاح! ✅';
        } catch (err) {
          alert('خطأ أثناء حفظ البيانات: ' + err.message);
        }
      };
    } catch (err) {
      console.error('Settings load failed:', err);
      const errStatus = err.status || (err.error && err.error.status);
      if (errStatus === 401 || errStatus === 403) {
        window.location.href = 'login-owner.html';
      } else {
        alert('حدث خطأ أثناء تحميل الإعدادات');
      }
    }
  }

  async function _initCoachManageTrainee() {
    if (!API().requireAuth('coach')) return;
    const urlParams = new URLSearchParams(window.location.search);
    const selectedTraineeId = urlParams.get('traineeId');

    const trainees = await safeFetch('/coach/trainees');
    const select = document.getElementById('traineeSelect');
    if (select) {
      select.innerHTML = '<option value="">اختر المتدرب</option>' + 
        trainees.map(t => `<option value="${t.traineeId}" ${t.traineeId === selectedTraineeId ? 'selected' : ''}>${t.name}</option>`).join('');
      
      select.addEventListener('change', (e) => {
        if(e.target.value) window.location.href = `coach-manage-trainee.html?traineeId=${e.target.value}`;
      });
    }

    if (!selectedTraineeId) return;

    try {
      const trainee = trainees.find(t => t.traineeId === selectedTraineeId);
      if (trainee) {
        document.getElementById('traineeStatus').value = trainee.status || 'نشط';
        document.getElementById('traineeName').value = trainee.name || '';
        document.getElementById('traineeAge').value = trainee.age || '';
        document.getElementById('traineeWeight').value = trainee.weightKg || '';
        document.getElementById('traineeHeight').value = trainee.heightCm || '';
        if (trainee.goal) document.getElementById('traineeGoal').value = trainee.goal;
        
        document.getElementById('currentPlan').value = trainee.activePlan?.title || 'بدون خطة';
        document.getElementById('traineeType').value = trainee.experience || 'عام';
      }
    } catch (e) {
      console.error('Failed to load trainee details', e);
    }
  }

  async function _initCoachManagePlan() {
    if (!API().requireAuth('coach')) return;
    const urlParams = new URLSearchParams(window.location.search);
    let planId = urlParams.get('planId');
    // Create mode (no ?planId=): leave the form blank — prefilling it with an
    // arbitrary existing plan made "new plan" silently edit the first one.
    if (!planId) return;

    try {
      const plans = await safeFetch('/plans');
      const plan = planId ? plans.find(p => p.id === planId) : plans[0];
      if (plan) {
        document.getElementById('planName').value = plan.title || '';
        document.getElementById('planGoal').value = plan.goal || '';
        document.getElementById('planLevel').value = plan.level || '';
        document.getElementById('planDays').value = plan.daysCount || '';
        document.getElementById('planDesc').value = plan.description || '';

        document.getElementById('summaryDays').textContent = plan.daysCount || 0;
        document.getElementById('summaryExercises').textContent = plan.exercisesCount || 0;
      }
    } catch (e) {
      console.error('Failed to load plan details', e);
    }
  }

  const INIT = {
    'trainee-home': _initTraineeHome,
    'trainee-workout': _initTraineeWorkout,
    'trainee-diet': _initTraineeDiet,
    'trainee-progress': _initTraineeProgress,
    'trainee-myacc': _initTraineeMyacc,
    'trainee-subscription': _initTraineeSubscription,
    'coach-home': _initCoachHome,
    'coach-trainees': _initCoachTrainees,
    'coach-plans': _initCoachPlans,
    'coach-progress': _initCoachProgress,
    'coach-exercises': _initCoachExercises,
    'coach-manage-trainee': _initCoachManageTrainee,
    'coach-manage-plan': _initCoachManagePlan,
    'owner-home': _initOwnerHome,
    'owner-coaches': _initOwnerCoaches,
    'owner-trainees': _initOwnerTrainees,
    'owner-financial': _initOwnerFinancial,
    'owner-charts': _initOwnerCharts,
    'owner-settings': _initOwnerSettings,
  };

  document.addEventListener('DOMContentLoaded', () => {
    const fn = INIT[pageId()];
    if (fn) fn().catch((err) => console.error('Dashboard load failed:', err));
  });
})();
