/**
 * M3DL Trainee Workout - Enhanced Page Controller
 * Complete workout flow management
 */
(function () {
  'use strict';

  const API = window.M3DLAPI;

  // ---- State ----
  let state = {
    session: null,
    exercises: [],
    currentExerciseIndex: 0,
    currentSetIndex: 0,
    plan: null,
    assignedPlanId: null,
    dayNumber: 1,
    totalDays: 1,
    setsLogged: {}, // exerciseId -> { setNumber: true }
    isResting: false,
    isCompletingWorkout: false,
    profile: null,
  };

  // ---- Timer State ----
  let timer = {
    interval: null,
    seconds: 120, // 2 minutes default
    maxSeconds: 120,
    isPaused: false,
    isRunning: false,
  };

  // ---- DOM References ----
  const $ = (id) => document.getElementById(id);

  // ---- Helper: fetch wrapper ----
  async function safeFetch(path, options = {}) {
    const res = await API.fetch(path, options);
    if (res && res.success === false) throw res;
    return res;
  }

  // ---- Helper: format time mm:ss ----
  function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  // ---- Helper: get today's date key ----
  function todayKey() {
    return new Date().toISOString().slice(0, 10);
  }

  // ---- Helper: get exercise display data ----
  function getExerciseMuscle(exercise) {
    return exercise.exercise?.primaryMuscle || exercise.exercise?.muscle || exercise.muscle || '--';
  }

  function getExerciseName(exercise) {
    return exercise.exercise?.name || exercise.name || 'تمرين';
  }

  function getExerciseId(exercise) {
    return exercise.exercise?.id || exercise.id || exercise.exerciseId;
  }

  function getExerciseImage(exercise) {
    return exercise.exercise?.imageUrl || null;
  }

  // ========== TIMER ==========

  function stopTimer() {
    if (timer.interval) {
      clearInterval(timer.interval);
      timer.interval = null;
    }
    timer.isRunning = false;
    timer.isPaused = false;
  }

  function startTimer(durationSeconds) {
    stopTimer();
    timer.seconds = durationSeconds;
    timer.maxSeconds = durationSeconds;
    timer.isRunning = true;
    timer.isPaused = false;
    updateTimerDisplay();

    timer.interval = setInterval(() => {
      if (timer.isPaused) return;
      timer.seconds--;
      if (timer.seconds <= 0) {
        timer.seconds = 0;
        stopTimer();
        onTimerComplete();
      }
      updateTimerDisplay();
    }, 1000);
  }

  function updateTimerDisplay() {
    const display = $('restTimerDisplay');
    if (display) display.textContent = formatTime(timer.seconds);

    const fill = $('restTimerFill');
    if (fill) {
      const pct = timer.maxSeconds > 0 ? (timer.seconds / timer.maxSeconds) * 100 : 0;
      fill.style.width = `${Math.max(0, pct)}%`;
    }
  }

  function onTimerComplete() {
    showRestTimer(false);
    state.isResting = false;
    // Auto-advance: timer done, user can perform next set
    // Enable the current set for input
    renderExercises();
  }

  function showRestTimer(show) {
    const panel = $('restTimerPanel');
    if (!panel) return;
    panel.classList.toggle('show', show);
    if (show) {
      panel.classList.add('rest-timer-sticky');
    } else {
      panel.classList.remove('rest-timer-sticky');
    }
    state.isResting = show;
  }

  function addRestTime(seconds) {
    timer.seconds += seconds;
    timer.maxSeconds += seconds;
    if (!timer.isRunning) {
      startTimer(timer.seconds);
    }
    updateTimerDisplay();
  }

  function setupTimerControls() {
    $('timerAdd15')?.addEventListener('click', () => addRestTime(15));
    $('timerAdd30')?.addEventListener('click', () => addRestTime(30));
    $('timerAdd60')?.addEventListener('click', () => addRestTime(60));
    $('timerSkip')?.addEventListener('click', () => {
      stopTimer();
      showRestTimer(false);
      state.isResting = false;
      renderExercises();
    });
    $('timerPause')?.addEventListener('click', () => {
      timer.isPaused = !timer.isPaused;
      $('timerPause').textContent = timer.isPaused ? 'استئناف' : 'إيقاف مؤقت';
    });
    $('timerReset')?.addEventListener('click', () => {
      stopTimer();
      timer.seconds = timer.maxSeconds;
      timer.isPaused = false;
      $('timerPause').textContent = 'إيقاف مؤقت';
      updateTimerDisplay();
    });
  }

  // ========== COLLECT SET INPUT ==========

  function collectSetInputs(exerciseId, planExerciseId, setNumber, isWarmup) {
    const weightInput = document.querySelector(
      `.weight-input[data-exercise="${exerciseId}"][data-set="${setNumber}"]`
    );
    const repsInput = document.querySelector(
      `.reps-input[data-exercise="${exerciseId}"][data-set="${setNumber}"]`
    );

    const weight = weightInput ? parseFloat(weightInput.value) : 0;
    const reps = repsInput ? parseInt(repsInput.value) : 0;

    return { weight, reps };
  }

  // ========== LOG SET ==========

  async function logSet(exercise, setNumber, difficulty) {
    const exId = getExerciseId(exercise);
    const planExerciseId = exercise.id;
    const { weight, reps } = collectSetInputs(exId, planExerciseId, setNumber, false);

    if (!weight || weight <= 0) {
      const input = document.querySelector(`.weight-input[data-exercise="${exId}"][data-set="${setNumber}"]`);
      showToast('أدخل وزنًا صحيحًا للمجموعة', 'error');
      input?.focus();
      return false;
    }
    if (!reps || reps <= 0) {
      const input = document.querySelector(`.reps-input[data-exercise="${exId}"][data-set="${setNumber}"]`);
      showToast('أدخل عدد تكرارات صحيحًا للمجموعة', 'error');
      input?.focus();
      return false;
    }

    // Disable button
    const btn = document.querySelector(
      `.finish-set-btn[data-exercise="${exId}"][data-set="${setNumber}"]`
    );
    if (btn) {
      btn.disabled = true;
      btn.textContent = '...';
    }

    try {
      await safeFetch('/trainee/workout/log-set', {
        method: 'POST',
        body: JSON.stringify({
          exerciseId: exId,
          planId: state.plan?.id,
          planExerciseId: planExerciseId,
          sessionId: state.session?.id,
          dayNumber: state.dayNumber,
          setNumber: setNumber,
          weightKg: weight,
          reps: reps,
          difficulty: difficulty || 'moderate',
          isWarmup: false,
        }),
      });

      // Mark as logged
      if (!state.setsLogged[exId]) state.setsLogged[exId] = {};
      state.setsLogged[exId][setNumber] = { weight, reps, difficulty: difficulty || 'moderate' };

      // Show difficulty selector
      showDifficultySelector(exId, setNumber);

      // If session doesn't have ID yet, reload
      if (!state.session?.id) {
        await initWorkout();
      } else {
        renderExercises();
      }

      return true;
    } catch (err) {
      showToast('فشل تسجيل المجموعة: ' + (err.message || 'خطأ'), 'error');
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'إنهاء المجموعة';
      }
      return false;
    }
  }

  // ========== LOG WARMUP SET ==========

  async function logWarmupSet(exercise, setNumber, weightKg) {
    const exId = getExerciseId(exercise);

    try {
      await safeFetch('/trainee/workout/log-set', {
        method: 'POST',
        body: JSON.stringify({
          exerciseId: exId,
          planId: state.plan?.id,
          planExerciseId: exercise.id,
          sessionId: state.session?.id,
          dayNumber: state.dayNumber,
          setNumber: setNumber,
          weightKg: weightKg,
          reps: 10,
          difficulty: 'easy',
          isWarmup: true,
        }),
      });

      if (!state.setsLogged[exId]) state.setsLogged[exId] = {};
      state.setsLogged[exId][`warmup${setNumber}`] = { weightKg, reps: 10 };
      renderExercises();
      return true;
    } catch (err) {
      alert('فشل تسجيل التسخين: ' + (err.message || 'خطأ'));
      return false;
    }
  }

  // ========== DIFFICULTY SELECTOR ==========

  function showDifficultySelector(exerciseId, setNumber) {
    const selector = document.querySelector(
      `.difficulty-selector[data-exercise="${exerciseId}"][data-set="${setNumber}"]`
    );
    if (selector) {
      selector.classList.add('show');
    }
  }

  async function handleDifficultySelect(exerciseId, setNumber, difficulty) {
    // Update the logged set with difficulty
    // The actual difficulty was already saved in the initial log, but we can update it
    // For simplicity, we already pass difficulty in logSet
    
    // Hide the selector
    const selector = document.querySelector(
      `.difficulty-selector[data-exercise="${exerciseId}"][data-set="${setNumber}"]`
    );
    if (selector) {
      selector.classList.remove('show');
    }

    // Start rest timer
    startRestTimer();
    renderExercises();
  }

  function startRestTimer() {
    const restSeconds = 120; // Default 2 minutes
    startTimer(restSeconds);
    showRestTimer(true);
  }

  // ========== PROGRESSIVE OVERLOAD ==========

  function showProgressiveOverload(exercise, suggestion) {
    const modal = $('poModal');
    if (!modal) return;

    $('poExerciseName').textContent = getExerciseName(exercise);
    $('poOldWeight').textContent = `${suggestion.currentWeight} كجم`;
    $('poNewWeight').textContent = suggestion.suggestedWeight;
    $('poUnit').textContent = 'كجم';

    modal.classList.add('show');

    // Setup buttons with one-time listeners
    const approveBtn = $('poApprove');
    const rejectBtn = $('poReject');

    const newApprove = approveBtn.cloneNode(true);
    const newReject = rejectBtn.cloneNode(true);
    approveBtn.parentNode.replaceChild(newApprove, approveBtn);
    rejectBtn.parentNode.replaceChild(newReject, rejectBtn);

    newApprove.addEventListener('click', async () => {
      try {
        await safeFetch('/trainee/workout/progressive-overload', {
          method: 'POST',
          body: JSON.stringify({
            exerciseId: getExerciseId(exercise),
            planExerciseId: exercise.id,
            sessionId: state.session?.id,
            suggestedWeight: suggestion.suggestedWeight,
            approved: true,
          }),
        });
        modal.classList.remove('show');
        showToast('تم رفع الوزن إلى ' + suggestion.suggestedWeight + ' كجم!', 'success');
      } catch (err) {
        alert('فشل تأكيد الزيادة: ' + (err.message || 'خطأ'));
      }
    });

    newReject.addEventListener('click', async () => {
      try {
        await safeFetch('/trainee/workout/progressive-overload', {
          method: 'POST',
          body: JSON.stringify({
            exerciseId: getExerciseId(exercise),
            planExerciseId: exercise.id,
            sessionId: state.session?.id,
            suggestedWeight: suggestion.suggestedWeight,
            approved: false,
          }),
        });
        modal.classList.remove('show');
        showToast('تم رفض الزيادة، يبقى الوزن الحالي', 'info');
      } catch (err) {
        alert('فشل رفض الزيادة: ' + (err.message || 'خطأ'));
      }
    });
  }

  // ========== RENDER FUNCTIONS ==========

  function renderHeader() {
    if (!state.plan) return;

    const title = $('workoutTitle');
    const subtitle = $('workoutSubtitle');
    const weekInfo = $('workoutWeekInfo');
    const headerBadge = $('workoutHeaderBadge');
    const dayInfo = $('workoutDayInfo');

    if (title) title.textContent = state.plan.title || 'التمرين';
    
    if (subtitle) {
      // Collect unique muscle groups
      const muscles = [];
      state.exercises.forEach(ex => {
        const m = getExerciseMuscle(ex);
        if (m && m !== '--' && !muscles.includes(m)) muscles.push(m);
      });
      subtitle.textContent = muscles.join(' • ') || 'جاري التحميل...';
    }

    if (weekInfo) {
      weekInfo.textContent = `اليوم ${state.dayNumber} • إجمالي ${state.totalDays} أيام`;
    }

    if (dayInfo) {
      dayInfo.textContent = `اليوم ${state.dayNumber}`;
    }

    if (headerBadge) {
      headerBadge.textContent = `يوم ${state.dayNumber}`;
    }
  }

  function renderProgressBar() {
    const fill = $('workoutProgressFill');
    const text = $('workoutProgressText');
    if (!fill || !text) return;

    let totalSets = 0;
    let completedSets = 0;

    state.exercises.forEach(ex => {
      const exId = getExerciseId(ex);
      const sets = ex.sets || 3;
      totalSets += sets;
      if (state.setsLogged[exId]) {
        Object.keys(state.setsLogged[exId]).forEach(key => {
          if (!key.startsWith('warmup')) completedSets++;
        });
      }
    });

    const pct = totalSets > 0 ? Math.round((completedSets / totalSets) * 100) : 0;
    fill.style.width = `${Math.min(100, pct)}%`;
    fill.setAttribute('aria-valuenow', String(Math.min(100, pct)));
    text.textContent = `${completedSets}/${totalSets}`;
  }

  function renderExercises() {
    const container = $('workoutExercises');
    if (!container) return;

    container.innerHTML = state.exercises.map((ex, exerciseIndex) => {
      const exId = getExerciseId(ex);
      const name = getExerciseName(ex);
      const muscle = getExerciseMuscle(ex);
      const sets = ex.sets || 3;
      const reps = ex.reps || '8-12';
      const restSeconds = ex.restSeconds || 120;
      const notes = ex.notes || null;
      const prevWeight = ex.previousWeight;
      const targetWeight = ex.targetWeight;
      const progressiveOverload = ex.progressiveOverloadSuggestion;
      const warmup = ex.warmup;

      // Get equipment and difficulty from exercise data
      const exData = ex.exercise || ex;
      const equipment = exData.equipment || '';
      const difficulty = exData.difficulty || '';

      // Check if this exercise is completed (all sets done)
      const loggedSets = state.setsLogged[exId] || {};
      const regularSets = Object.keys(loggedSets).filter(k => !k.startsWith('warmup'));
      const allSetsCompleted = regularSets.length >= sets;

      // Determine if this is the current active exercise
      const isActive = exerciseIndex === state.currentExerciseIndex && !allSetsCompleted;

      // Find current set number (first incomplete)
      let currentSetNumber = 1;
      for (let i = 1; i <= sets; i++) {
        if (!loggedSets[i]) {
          currentSetNumber = i;
          break;
        }
        currentSetNumber = i + 1;
      }

      // Difficulty display mapping
      const difficultyMap = {
        'beginner': 'مبتدئ',
        'intermediate': 'متوسط',
        'advanced': 'متقدم',
        'expert': 'خبير',
      };
      const difficultyDisplay = difficultyMap[difficulty.toLowerCase()] || difficulty;

      return `
        <div class="exercise-card ${isActive ? 'active-exercise' : ''} ${allSetsCompleted ? 'completed-exercise' : ''}" data-exercise="${exId}">
          <!-- Exercise Image (rendered by m3dlVisual) -->
          <div class="exercise-visual-container" data-exercise-id="${exId}"></div>

          <!-- Exercise Details -->
          <div class="exercise-details-row">
            <div class="exercise-detail-item">
              <span class="detail-label">الجهاز</span>
              <span class="detail-value">${equipment || 'بدون جهاز'}</span>
            </div>
            <div class="exercise-detail-item">
              <span class="detail-label">المستوى</span>
              <span class="detail-value">${difficultyDisplay || '--'}</span>
            </div>
          </div>

          <div class="exercise-card-header">
            <div>
              <h3>${name}</h3>
              <span class="exercise-muscle-badge">${muscle}</span>
            </div>
            ${isActive ? '<span class="badge" style="background:var(--nav-light,#1d4ed8);color:#fff;">جاري التمرين</span>' : allSetsCompleted ? '<span class="badge" style="background:var(--green,#22c55e);color:#fff;">✓ مكتمل</span>' : ''}
          </div>

          <div class="exercise-meta-row">
            <span class="exercise-meta-item"><strong>${sets}</strong> مجموعات</span>
            <span class="exercise-meta-item"><strong>${reps}</strong> تكرار</span>
            ${restSeconds ? `<span class="exercise-meta-item">راحة <strong>${restSeconds}ث</strong></span>` : ''}
            ${targetWeight ? `<span class="exercise-meta-item">الوزن المستهدف <strong>${targetWeight} كجم</strong></span>` : ''}
          </div>

          ${notes ? `<div class="exercise-coach-note"><strong>ملاحظة الكوتش</strong>${notes}</div>` : ''}

          ${prevWeight ? `
            <div class="prev-weight-display">
              <span>🏆</span> آخر تمرين: <span>${prevWeight} كجم</span>
            </div>
          ` : ''}

          ${ex.isReplacement ? `
            <div class="replacement-banner">
              <span><img src="svg/back-button.png" alt="back-button" style="width:20px;height:20px;vertical-align:middle;margin-left:4px;" /> تم استبدال: <strong>${ex.originalExerciseName}</strong> ← <strong>${name}</strong></span>
              ${regularSets.length === 0 ? `
                <button class="restore-exercise-btn" data-exercise="${exId}" data-plan-exercise="${ex.id}">استعادة التمرين الأصلي</button>
              ` : `
                <span class="restore-disabled" title="تم تسجيل مجموعات، لا يمكن الاستعادة الآن">تم التمرين ✓</span>
              `}
            </div>
          ` : ''}

          ${warmup && warmup.required && warmup.sets && warmup.sets.length > 0 && !loggedSets['warmup_done'] ? `
            <div class="warmup-section">
              <h3>🔥 تسخين</h3>
              <p>${name} - أول تمرين في المجموعة العضلية</p>
              <div class="warmup-sets-list">
                ${warmup.sets.map(ws => `
                  <div class="warmup-set-item">
                    <span>${ws.setNumber === 1 ? 'تسخين 1' : 'تسخين 2'} (${ws.percent}%)</span>
                    <strong>${ws.weight} كجم × ${ws.reps} تكرار</strong>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          <div class="sets-grid">
            ${Array.from({ length: sets }).map((_, idx) => {
              const setNum = idx + 1;
              const isLogged = !!loggedSets[setNum];
              const isCurrent = isActive && setNum === currentSetNumber && !isLogged;
              const isWarmupSet = loggedSets[`warmup${setNum}`];

              return `
                <div class="set-row ${isCurrent && !state.isResting ? 'current-set' : ''} ${isLogged ? 'completed-set' : ''}">
                  <span class="set-number">مجموعة ${setNum}</span>

                  ${isLogged ? `
                    <div class="set-completed-badge">
                      ✓ ${loggedSets[setNum]?.weightKg || loggedSets[setNum]?.weight} كجم × ${loggedSets[setNum]?.reps || 0}
                    </div>
                    ${loggedSets[setNum]?.difficulty ? `
                      <span style="font-size:11px;color:var(--muted);">
                        ${loggedSets[setNum].difficulty === 'easy' ? '🟢 سهل' : loggedSets[setNum].difficulty === 'hard' ? '🔴 صعب' : '🟡 متوسط'}
                      </span>
                    ` : ''}
                  ` : isCurrent ? `
                    <div class="set-input-group">
                      <div class="input-label">
                        <input type="number" class="weight-input" 
                          data-exercise="${exId}" data-set="${setNum}" 
                          placeholder="وزن" aria-label="الوزن بالكيلوجرام، مجموعة ${setNum} من ${name}" step="0.5" min="0" inputmode="decimal"
                          ${state.isResting ? 'disabled' : ''} />
                        <span>كجم</span>
                      </div>
                      <div class="input-label">
                        <input type="number" class="reps-input" 
                          data-exercise="${exId}" data-set="${setNum}" 
                          placeholder="عدات" aria-label="عدد التكرارات، مجموعة ${setNum} من ${name}" min="1" inputmode="numeric"
                          ${state.isResting ? 'disabled' : ''} />
                        <span>تكرار</span>
                      </div>
                    </div>
                    <button class="finish-set-btn" 
                      data-exercise="${exId}" data-set="${setNum}"
                      ${state.isResting ? 'disabled' : ''}>
                      إنهاء
                    </button>
                  ` : `
                    <span style="font-size:12px;color:var(--muted);">بانتظار الدور...</span>
                  `}
                </div>

                ${isCurrent && !isLogged ? `
                  <div class="difficulty-selector" data-exercise="${exId}" data-set="${setNum}">
                    <label>ما مدى صعوبة هذه المجموعة؟</label>
                    <input type="hidden" class="difficulty-value" data-exercise="${exId}" data-set="${setNum}" value="moderate" />
                    <button class="difficulty-btn easy" data-exercise="${exId}" data-set="${setNum}" data-difficulty="easy">🟢 سهل</button>
                    <button class="difficulty-btn moderate selected" data-exercise="${exId}" data-set="${setNum}" data-difficulty="moderate">🟡 متوسط</button>
                    <button class="difficulty-btn hard" data-exercise="${exId}" data-set="${setNum}" data-difficulty="hard">🔴 صعب</button>
                  </div>
                ` : ''}
              `;
            }).join('')}
          </div>
        </div>
      `;
    }).join('');

    // ---- Render Exercise Visuals using m3dlVisual ----
    if (window.m3dlVisual) {
      state.exercises.forEach(ex => {
        const exId = getExerciseId(ex);
        const visualContainer = container.querySelector(`.exercise-visual-container[data-exercise-id="${exId}"]`);
        if (visualContainer) {
          const visualEl = m3dlVisual.createExerciseVisual(ex, {
            aspectRatio: '16/9',
            objectFit: 'contain',
            borderRadius: '12px',
            clickable: true,
          });
          visualContainer.appendChild(visualEl);
        }
      });
    }

    // ---- Attach Event Listeners ----

    // Finish Set buttons
    container.querySelectorAll('.finish-set-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const exId = btn.dataset.exercise;
        const setNum = parseInt(btn.dataset.set);
        const exercise = state.exercises.find(ex => getExerciseId(ex) === exId);
        if (!exercise) return;

        // Get selected difficulty
        const diffEl = document.querySelector(
          `.difficulty-btn.selected[data-exercise="${exId}"][data-set="${setNum}"]`
        );
        const difficulty = diffEl?.dataset?.difficulty || 'moderate';

        await logSet(exercise, setNum, difficulty);
      });
    });

    // Difficulty selection
    container.querySelectorAll('.difficulty-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const exId = btn.dataset.exercise;
        const setNum = btn.dataset.set;
        const difficulty = btn.dataset.difficulty;

        // Deselect siblings
        document.querySelectorAll(
          `.difficulty-btn[data-exercise="${exId}"][data-set="${setNum}"]`
        ).forEach(b => b.classList.remove('selected'));

        btn.classList.add('selected');
      });
    });

    // Restore Original Exercise buttons
    container.querySelectorAll('.restore-exercise-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const exId = btn.dataset.exercise;
        const planExerciseId = btn.dataset.planExercise;
        if (!confirm('هل أنت متأكد من استعادة التمرين الأصلي؟')) return;
        try {
          await safeFetch('/trainee/workout/restore-exercise', {
            method: 'POST',
            body: JSON.stringify({
              planExerciseId: planExerciseId,
              sessionId: state.session?.id,
              dayNumber: state.dayNumber,
            }),
          });
          showToast('تم استعادة التمرين الأصلي', 'success');
          await initWorkout();
        } catch (err) {
          showToast('فشل استعادة التمرين: ' + (err.message || 'خطأ'), 'error');
        }
      });
    });

    // Keep the page at rest after rendering: automatic focus opens mobile
    // keyboards and obscures the workout before the trainee is ready to log.
  }

  function renderSummary(summary) {
    const container = $('workoutSummaryContainer');
    if (!container) return;

    const timeMinutes = Math.floor((summary.totalTimeSeconds || 0) / 60);
    const timeDisplay = timeMinutes > 0 ? `${timeMinutes} دقيقة` : 'أقل من دقيقة';

    // Detect PRs from logged sets
    const prs = summary.prs || [];
    const replacedExercises = summary.replacedExercises || [];
    const hasCoach = state.profile?.coachRelations?.length > 0;

    container.style.display = 'block';
    container.innerHTML = `
      <div class="workout-summary">
        <div class="summary-icon-wrap">
          <span class="summary-icon"><img src="svg/approval.png" alt="approval" style="width:20px;height:20px;vertical-align:middle;margin-left:4px;" /></span>
        </div>
        <h2>أحسنت! تم إكمال التمرين</h2>
        <p class="summary-subtitle">${state.plan?.title || 'تمرين اليوم'}</p>

        <div class="summary-grid">
          <div class="summary-item">
            <span class="summary-value">${summary.exercisesCompleted || 0}</span>
            <span class="summary-label">تمارين مكتملة</span>
          </div>
          <div class="summary-item">
            <span class="summary-value">${summary.setsCompleted || 0}</span>
            <span class="summary-label">مجموعات مكتملة</span>
          </div>
          <div class="summary-item">
            <span class="summary-value">${timeDisplay}</span>
            <span class="summary-label">الوقت الإجمالي</span>
          </div>
          <div class="summary-item">
            <span class="summary-value">${summary.totalVolume || 0} كجم</span>
            <span class="summary-label">الحجم الإجمالي</span>
          </div>
          ${summary.calories ? `
            <div class="summary-item">
              <span class="summary-value">${summary.calories}</span>
              <span class="summary-label">سعرات حرارية</span>
            </div>
          ` : ''}
          ${summary.avgDifficulty ? `
            <div class="summary-item">
              <span class="summary-value">${summary.avgDifficulty}/3</span>
              <span class="summary-label">متوسط الصعوبة</span>
            </div>
          ` : ''}
        </div>

        ${prs.length > 0 ? `
          <div class="summary-section">
            <h3><img src="svg/1st place.png" alt="1st place" style="width:20px;height:20px;vertical-align:middle;margin-left:4px;" /> أرقام قياسية جديدة (PR)</h3>
            <div class="pr-list">
              ${prs.map(pr => `
                <div class="pr-item">
                  <span class="pr-exercise">${pr.exerciseName}</span>
                  <span class="pr-detail">${pr.weight} كجم × ${pr.reps} تكرار</span>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${replacedExercises.length > 0 ? `
          <div class="summary-section">
            <h3><img src="svg/back-button.png" alt="back-button" style="width:20px;height:20px;vertical-align:middle;margin-left:4px;" /> تم استبدال</h3>
            <div class="replaced-list">
              ${replacedExercises.map(re => `
                <div class="replaced-item">
                  <span class="replaced-original">${re.original}</span>
                  <span class="replaced-arrow">←</span>
                  <span class="replaced-new">${re.performed}</span>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${hasCoach ? `
          <div class="summary-section">
            <h3><img src="svg/chat.png" alt="chat" style="width:20px;height:20px;vertical-align:middle;margin-left:4px;" /> مراجعة الكوتش</h3>
            <p class="coach-review-status">${summary.coachReviewStatus || 'بانتظار المراجعة'}</p>
          </div>
        ` : ''}

        <!-- Workout Notes Section -->
        <div class="summary-section" id="workoutNotesSection">
          <h3><img src="svg/notes.png" alt="notes" style="width:20px;height:20px;vertical-align:middle;margin-left:4px;" /> إضافة ملاحظات</h3>
          <p class="section-hint">اختياري. يمكنك إضافة ملاحظة عامة أو اختيار تمرين معين.</p>
          
          <div class="notes-type-selector">
            <button class="note-type-btn active" data-type="general" onclick="selectNoteType('general')">ملاحظة عامة</button>
            <button class="note-type-btn" data-type="exercise" onclick="selectNoteType('exercise')">ملاحظة لتمرين معين</button>
          </div>

          <div id="generalNoteInput" class="note-input-area">
            <textarea id="workoutGeneralNote" placeholder="اكتب ملاحظاتك عن التمرين..." rows="3"></textarea>
          </div>

          <div id="exerciseNoteInput" class="note-input-area" style="display:none;">
            <select id="noteExerciseSelect" class="note-exercise-select">
              <option value="">اختر التمرين</option>
              ${state.exercises.map((ex, i) => {
                const exId = getExerciseId(ex);
                const exName = getExerciseName(ex);
                return `<option value="${exId}">${exName}</option>`;
              }).join('')}
            </select>
            <textarea id="exerciseSpecificNote" placeholder="اكتب ملاحظتك لهذا التمرين..." rows="3"></textarea>
          </div>

          <button class="main-btn" id="saveWorkoutNotesBtn" type="button">حفظ الملاحظات</button>
          <div id="notesSaveMessage" class="notes-save-message" style="display:none;"></div>
        </div>

        <!-- Schedule Next Workout Section -->
        <div class="summary-section" id="scheduleNextSection">
          <h3><img src="svg/calendar.png" alt="calendar" style="width:20px;height:20px;vertical-align:middle;margin-left:4px;" /> جدولة التمرين القادم</h3>
          <p class="section-hint">متى ترغب في التمرين مرة أخرى؟</p>
          
          <div class="schedule-row">
            <div class="schedule-field">
              <label>التاريخ</label>
              <input type="date" id="nextWorkoutDate" class="schedule-input" />
            </div>
            <div class="schedule-field">
              <label>الوقت</label>
              <input type="time" id="nextWorkoutTime" class="schedule-input" />
            </div>
          </div>

          <div class="reminder-row">
            <label>تذكير قبل التمرين</label>
            <div class="reminder-options">
              <label class="reminder-option">
                <input type="radio" name="reminderTime" value="15" /> 15 دقيقة
              </label>
              <label class="reminder-option">
                <input type="radio" name="reminderTime" value="30" checked /> 30 دقيقة
              </label>
              <label class="reminder-option">
                <input type="radio" name="reminderTime" value="60" /> 1 ساعة
              </label>
              <label class="reminder-option">
                <input type="radio" name="reminderTime" value="120" /> 2 ساعة
              </label>
              <label class="reminder-option">
                <input type="radio" name="reminderTime" value="0" /> بدون تذكير
              </label>
            </div>
          </div>

          <button class="main-btn gold-btn" id="scheduleNextBtn" type="button">حفظ وتأكيد</button>
          <div id="scheduleSaveMessage" class="notes-save-message" style="display:none;"></div>
        </div>

        <button class="finish-workout-btn" id="goHomeBtn" style="margin-top:24px;">العودة للرئيسية</button>
      </div>
    `;

    // Set default date to tomorrow
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dateInput = $('nextWorkoutDate');
    if (dateInput) {
      dateInput.value = tomorrow.toISOString().slice(0, 10);
      dateInput.min = new Date().toISOString().slice(0, 10);
    }
    const timeInput = $('nextWorkoutTime');
    if (timeInput) {
      timeInput.value = '18:00';
    }

    // Bind save notes
    const saveNotesBtn = $('saveWorkoutNotesBtn');
    if (saveNotesBtn) {
      saveNotesBtn.addEventListener('click', saveWorkoutNotes);
    }

    // Bind schedule next workout
    const scheduleBtn = $('scheduleNextBtn');
    if (scheduleBtn) {
      scheduleBtn.addEventListener('click', scheduleNextWorkout);
    }

    // Bind go home
    const goHomeBtn = $('goHomeBtn');
    if (goHomeBtn) {
      goHomeBtn.addEventListener('click', () => {
        window.location.href = 'trainee-home.html';
      });
    }

    // Hide main workout content, show summary
    const mainContent = $('workoutMainContent');
    if (mainContent) {
      mainContent.querySelector('#workoutExercises').style.display = 'none';
      mainContent.querySelector('#finishWorkoutBtn').style.display = 'none';
    }
  }

  // ========== NOTE TYPE SELECTOR ==========
  window.selectNoteType = function(type) {
    document.querySelectorAll('.note-type-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.type === type);
    });
    const generalArea = document.getElementById('generalNoteInput');
    const exerciseArea = document.getElementById('exerciseNoteInput');
    if (generalArea) generalArea.style.display = type === 'general' ? 'block' : 'none';
    if (exerciseArea) exerciseArea.style.display = type === 'exercise' ? 'block' : 'none';
  };

  // ========== SAVE WORKOUT NOTES ==========
  async function saveWorkoutNotes() {
    const activeType = document.querySelector('.note-type-btn.active')?.dataset.type || 'general';
    const msgBox = document.getElementById('notesSaveMessage');
    if (!msgBox) return;

    try {
      let noteData = {};
      if (activeType === 'general') {
        const note = document.getElementById('workoutGeneralNote')?.value?.trim();
        if (!note) {
          msgBox.textContent = 'الرجاء كتابة ملاحظة أولاً';
          msgBox.className = 'notes-save-message error';
          msgBox.style.display = 'block';
          return;
        }
        noteData = { type: 'general', note, sessionId: state.session?.id };
      } else {
        const exerciseId = document.getElementById('noteExerciseSelect')?.value;
        const note = document.getElementById('exerciseSpecificNote')?.value?.trim();
        if (!exerciseId || !note) {
          msgBox.textContent = 'الرجاء اختيار التمرين وكتابة الملاحظة';
          msgBox.className = 'notes-save-message error';
          msgBox.style.display = 'block';
          return;
        }
        noteData = { type: 'exercise', exerciseId, note, sessionId: state.session?.id };
      }

      await safeFetch('/trainee/workout/notes', {
        method: 'POST',
        body: JSON.stringify(noteData),
      });

      msgBox.textContent = 'تم حفظ الملاحظات بنجاح';
      msgBox.className = 'notes-save-message success';
      msgBox.style.display = 'block';
      document.getElementById('saveWorkoutNotesBtn').disabled = true;
      document.getElementById('saveWorkoutNotesBtn').textContent = 'تم الحفظ ✓';
    } catch (err) {
      msgBox.textContent = 'فشل حفظ الملاحظات: ' + (err.message || 'خطأ');
      msgBox.className = 'notes-save-message error';
      msgBox.style.display = 'block';
    }
  }

  // ========== SCHEDULE NEXT WORKOUT ==========
  async function scheduleNextWorkout() {
    const date = document.getElementById('nextWorkoutDate')?.value;
    const time = document.getElementById('nextWorkoutTime')?.value;
    const reminderEl = document.querySelector('input[name="reminderTime"]:checked');
    const reminderMinutes = reminderEl ? parseInt(reminderEl.value) : 30;
    const msgBox = document.getElementById('scheduleSaveMessage');
    if (!msgBox) return;

    if (!date || !time) {
      msgBox.textContent = 'الرجاء اختيار التاريخ والوقت';
      msgBox.className = 'notes-save-message error';
      msgBox.style.display = 'block';
      return;
    }

    try {
      await safeFetch('/trainee/workout/schedule-next', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: state.session?.id,
          nextWorkoutDate: date,
          nextWorkoutTime: time,
          reminderMinutes: reminderMinutes,
        }),
      });

      msgBox.textContent = reminderMinutes > 0
        ? `تم جدولة التمرين القادم في ${date} الساعة ${time} مع تذكير قبل ${reminderMinutes} دقيقة`
        : `تم جدولة التمرين القادم في ${date} الساعة ${time}`;
      msgBox.className = 'notes-save-message success';
      msgBox.style.display = 'block';
      document.getElementById('scheduleNextBtn').disabled = true;
      document.getElementById('scheduleNextBtn').textContent = 'تم الحفظ ✓';
    } catch (err) {
      msgBox.textContent = 'فشل جدولة التمرين: ' + (err.message || 'خطأ');
      msgBox.className = 'notes-save-message error';
      msgBox.style.display = 'block';
    }
  }

  // ========== START SESSION ==========

  async function startSession() {
    try {
      const result = await safeFetch('/trainee/workout/session/start', {
        method: 'POST',
        body: JSON.stringify({
          planId: state.plan?.id,
          dayNumber: state.dayNumber,
        }),
      });
      if (!result?.session?.id) throw new Error('لم يصل تأكيد بدء جلسة التمرين من الخادم');
      state.session = result.session;
    } catch (err) {
      console.error('Failed to start session:', err);
      throw err;
    }
  }

  // ========== FINISH WORKOUT ==========

  async function finishWorkout() {
    if (state.isCompletingWorkout) return;
    if (!state.session?.id) {
      showToast('تعذر بدء جلسة التمرين؛ أعد المحاولة قبل إنهائها.', 'error');
      return;
    }

    const completedSets = Object.values(state.setsLogged).reduce((total, sets) =>
      total + Object.keys(sets || {}).filter(key => !key.startsWith('warmup')).length, 0);
    if (completedSets === 0 && !confirm('لم تسجل أي مجموعة بعد. هل تريد إنهاء الجلسة بدون تسجيل تمرين؟')) return;
    if (completedSets > 0 && !confirm(`سجلت ${completedSets} مجموعة. هل تريد إنهاء التمرين الآن؟`)) return;

    state.isCompletingWorkout = true;
    const finishBtn = $('finishWorkoutBtn');
    if (finishBtn) {
      finishBtn.disabled = true;
      finishBtn.textContent = 'جاري الإنهاء...';
    }

    try {
      stopTimer();
      showRestTimer(false);

      const result = await safeFetch('/trainee/workout/session/complete', {
        method: 'POST',
        body: JSON.stringify({ sessionId: state.session.id }),
      });

      // Show summary
      renderSummary(result.summary);
    } catch (err) {
      showToast('فشل إنهاء التمرين: ' + (err.message || 'خطأ'), 'error');
      if (finishBtn) {
        finishBtn.disabled = false;
        finishBtn.textContent = 'إنهاء التمرين';
      }
    } finally {
      state.isCompletingWorkout = false;
    }
  }

  // ========== MAIN INIT ==========

  async function initWorkout() {
    const loading = $('workoutLoading');
    const emptyState = $('workoutEmptyState');
    const mainContent = $('workoutMainContent');
    const finishBtn = $('finishWorkoutBtn');

    if (loading) loading.style.display = 'block';
    if (emptyState) emptyState.style.display = 'none';
    if (mainContent) mainContent.style.display = 'none';
    if (finishBtn) finishBtn.style.display = 'none';

    try {
      const data = await safeFetch('/trainee/workout/today');

      if (!data.hasPlan) {
        if (loading) loading.style.display = 'none';
        if (emptyState) {
          emptyState.style.display = 'block';
          const msg = $('workoutEmptyMessage');
          if (msg) msg.textContent = data.message || 'لا توجد خطة تدريبية نشطة. تواصل مع الكوتش.';
        }
        return;
      }

      state.plan = data.plan;
      state.exercises = data.exercises || [];
      state.dayNumber = data.currentDayNumber;
      state.totalDays = data.totalDays;
      state.assignedPlanId = data.assignedPlanId;
      state.profile = data.profile;

      // Load any existing session
      try {
        const sessionData = await safeFetch('/trainee/workout/session/current');
        if (sessionData.session) {
          state.session = sessionData.session;
          
          // Load logged sets from session logs
          if (sessionData.session.logs) {
            sessionData.session.logs.forEach(log => {
              if (!state.setsLogged[log.exerciseId]) {
                state.setsLogged[log.exerciseId] = {};
              }
              const key = log.isWarmup ? `warmup${log.setNumber}` : log.setNumber;
              state.setsLogged[log.exerciseId][key] = {
                weightKg: log.weightKg,
                reps: log.reps,
                difficulty: log.difficulty,
              };
            });
          }
        }
      } catch (err) {
        console.error('No active session:', err);
      }

      // If no session, start one
      if (!state.session) {
        await startSession();
      }

      // Render
      if (loading) loading.style.display = 'none';
      if (mainContent) mainContent.style.display = 'block';
      if (finishBtn) finishBtn.style.display = 'block';

      renderHeader();
      renderProgressBar();
      renderExercises();

      // Progressive overload check - show if any exercise qualifies
      state.exercises.forEach(ex => {
        if (ex.progressiveOverloadSuggestion && !ex.progressiveOverloadSuggestion.pendingOverloadLogId) {
          // Check if all sets are completed for this exercise
          const exId = getExerciseId(ex);
          const logged = state.setsLogged[exId] || {};
          const completedSets = Object.keys(logged).filter(k => !k.startsWith('warmup')).length;
          if (completedSets >= (ex.sets || 3)) {
            // Show PO modal (debounced - only once)
            setTimeout(() => showProgressiveOverload(ex, ex.progressiveOverloadSuggestion), 500);
          }
        }
      });

    } catch (err) {
      console.error('Workout init failed:', err);
      if (loading) loading.style.display = 'none';
      if (emptyState) {
        emptyState.style.display = 'block';
        const msg = $('workoutEmptyMessage');
        if (msg) msg.textContent = err.message || 'حدث خطأ أثناء تحميل التمرين';
        const actions = $('workoutEmptyActions');
        if (actions) {
          actions.replaceChildren();
          const retry = document.createElement('button');
          retry.type = 'button';
          retry.className = 'main-btn';
          retry.textContent = 'إعادة المحاولة';
          retry.addEventListener('click', initWorkout, { once: true });
          actions.appendChild(retry);
        }
      }
    }
  }

  // ========== TOAST NOTIFICATION ==========

  function showToast(message, type = 'info') {
    const existing = document.querySelector('.m3dl-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = 'm3dl-toast';
    toast.style.cssText = `
      position: fixed;
      bottom: 24px;
      right: 50%;
      transform: translateX(50%);
      background: ${type === 'success' ? 'var(--green, #22c55e)' : type === 'error' ? '#ef4444' : 'var(--nav-light, #1d4ed8)'};
      color: #fff;
      padding: 12px 20px;
      border-radius: 12px;
      font-size: 13px;
      font-weight: 600;
      box-shadow: 0 8px 20px rgba(0,0,0,0.15);
      z-index: 99999;
      max-width: 90vw;
      text-align: center;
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

  // ========== PAGE INIT ==========

  document.addEventListener('DOMContentLoaded', () => {
    if (!API.requireAuth('trainee')) return;

    setupTimerControls();

    // Finish workout button
    const finishBtn = $('finishWorkoutBtn');
    if (finishBtn) {
      finishBtn.addEventListener('click', finishWorkout);
    }

    // Close PO modal
    const poModal = $('poModal');
    if (poModal) {
      poModal.addEventListener('click', (e) => {
        if (e.target === poModal) poModal.classList.remove('show');
      });
    }

    // Exercise Swap Modal
    const swapModal = $('swapModal');
    if (swapModal) {
      swapModal.addEventListener('click', (e) => {
        if (e.target === swapModal) closeSwapModal();
      });
    }

    // Swap search
    const swapSearchInput = $('swapSearchInput');
    if (swapSearchInput) {
      let swapSearchTimeout;
      swapSearchInput.addEventListener('input', function() {
        clearTimeout(swapSearchTimeout);
        const q = this.value.trim();
        if (q.length < 2) { $('swapSearchResults').style.display = 'none'; return; }
        swapSearchTimeout = setTimeout(() => searchSwapExercises(q), 300);
      });
    }

    // Swap cancel
    $('swapCancelBtn')?.addEventListener('click', closeSwapModal);

    // Swap restore
    $('swapRestoreBtn')?.addEventListener('click', async () => {
      try {
        await safeFetch('/trainee/workout/restore-exercise', {
          method: 'POST',
          body: JSON.stringify({
            planExerciseId: window._swapPlanExerciseId,
            sessionId: state.session?.id,
            dayNumber: state.dayNumber,
          }),
        });
        closeSwapModal();
        showToast('Original exercise restored', 'success');
        await initWorkout();
      } catch (err) {
        showToast('Failed to restore: ' + (err.message || 'error'), 'error');
      }
    });

    initWorkout();
  });

  // ========== EXERCISE SWAP ==========
  window.openSwapModal = async function(planExerciseId, exerciseId, exerciseName) {
    window._swapPlanExerciseId = planExerciseId;
    window._swapExerciseId = exerciseId;
    window._swapExerciseName = exerciseName;
    $('swapOriginalName').textContent = exerciseName;

    const suggestionsContainer = $('swapSuggestions');
    suggestionsContainer.innerHTML = '<div class="m3dl-spinner" style="margin:0 auto;"></div>';
    $('swapModal').classList.add('show');
    $('swapRestoreSection').style.display = 'none';
    $('swapSearchInput').value = '';
    $('swapSearchResults').style.display = 'none';

    // Check if restore is available (no sets logged)
    const loggedSets = state.setsLogged[exerciseId] || {};
    const hasLoggedSets = Object.keys(loggedSets).some(k => !k.startsWith('warmup'));
    if (!hasLoggedSets) {
      $('swapRestoreSection').style.display = 'block';
    }

    try {
      const suggestions = await safeFetch('/exercises/' + exerciseId + '/alternatives?limit=5');
      const exs = Array.isArray(suggestions) ? suggestions : [];
      if (exs.length === 0) {
        suggestionsContainer.innerHTML = '<div style="text-align:center;padding:12px;color:var(--muted);font-size:13px;">No alternatives found. Search manually below.</div>';
      } else {
        suggestionsContainer.innerHTML = exs.map(ex => `
          <div class="swap-suggestion" onclick="confirmSwap('${ex.id}', '${(ex.nameAr || ex.name).replace(/'/g, "\\'")}', '${(ex.primaryMuscle?.name || ex.muscle || '').replace(/'/g, "\\'")}', '${(ex.equipment?.name || 'Bodyweight').replace(/'/g, "\\'")}')" style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;cursor:pointer;border-bottom:1px solid var(--border);transition:background 0.2s;" onmouseover="this.style.background='rgba(37,99,235,0.05)'" onmouseout="this.style.background=''">
            <div>
              <div style="font-size:13px;font-weight:600;">${ex.nameAr || ex.name}</div>
              <div style="font-size:11px;color:var(--muted);">${ex.primaryMuscle?.name || ex.muscle || '--'} · ${ex.equipment?.name || 'Bodyweight'}${ex.difficulty ? ' · ' + ex.difficulty : ''}</div>
            </div>
            <button style="padding:4px 10px;border:none;border-radius:6px;background:var(--primary);color:#fff;font-size:11px;font-weight:600;cursor:pointer;">Replace</button>
          </div>
        `).join('');
      }
    } catch (err) {
      suggestionsContainer.innerHTML = '<div style="text-align:center;padding:12px;color:var(--muted);font-size:13px;">Suggestions unavailable. Search manually.</div>';
    }
  };

  async function searchSwapExercises(q) {
    try {
      const data = await window.M3DLAPI.fetch('/exercises/search?q=' + encodeURIComponent(q) + '&limit=10');
      const results = Array.isArray(data) ? data : [];
      const container = $('swapSearchResults');
      if (results.length === 0) {
        container.innerHTML = '<div style="padding:12px;text-align:center;color:var(--muted);font-size:12px;">No results</div>';
      } else {
        container.innerHTML = results.map(ex => `
          <div onclick="confirmSwap('${ex.id}', '${(ex.nameAr || ex.name).replace(/'/g, "\\'")}', '${(ex.primaryMuscle?.name || ex.muscle || '').replace(/'/g, "\\'")}', '${(ex.equipment?.name || 'Bodyweight').replace(/'/g, "\\'")}')" style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;cursor:pointer;border-bottom:1px solid var(--border);font-size:12px;" onmouseover="this.style.background='rgba(37,99,235,0.05)'" onmouseout="this.style.background=''">
            <div><span style="font-weight:600;">${ex.nameAr || ex.name}</span><span style="color:var(--muted);margin-right:8px;">${ex.primaryMuscle?.name || ex.muscle || '--'}</span></div>
            <button style="padding:3px 8px;border:none;border-radius:4px;background:var(--primary);color:#fff;font-size:10px;font-weight:600;cursor:pointer;">Add</button>
          </div>
        `).join('');
      }
      container.style.display = 'block';
    } catch (err) {
      // ignore
    }
  }

  window.confirmSwap = async function(newExerciseId, newName, muscle, equipment) {
    try {
      await safeFetch('/trainee/workout/replace-exercise', {
        method: 'POST',
        body: JSON.stringify({
          planExerciseId: window._swapPlanExerciseId,
          newExerciseId: newExerciseId,
          sessionId: state.session?.id,
          dayNumber: state.dayNumber,
        }),
      });
      closeSwapModal();
      showToast('Replaced with ' + newName, 'success');
      await initWorkout();
    } catch (err) {
      showToast('Failed to replace: ' + (err.message || 'error'), 'error');
    }
  };

  function closeSwapModal() {
    $('swapModal').classList.remove('show');
    $('swapSearchResults').style.display = 'none';
  }

})();
