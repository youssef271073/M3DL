/**
 * Workout Session Engine
 * Manages workout session states: Waiting → Started → Current Exercise → Rest → Next Exercise → Workout Finished
 * All state persists to localStorage and syncs with backend.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'm3dl_workout_session_state';

  const STATES = {
    WAITING: 'waiting',
    STARTED: 'started',
    IN_EXERCISE: 'in_exercise',
    REST: 'rest',
    EXERCISE_COMPLETE: 'exercise_complete',
    WORKOUT_FINISHED: 'workout_finished',
    SKIPPED: 'skipped',
  };

  class WorkoutSessionEngine {
    constructor() {
      this._state = this._loadState() || this._defaultState();
      this._listeners = {};
      this._restTimerInterval = null;
      this._workoutTimerInterval = null;
      this._autoSkipTimer = null;
    }

    _defaultState() {
      return {
        sessionId: null,
        planId: null,
        dayNumber: 1,
        currentExerciseIndex: 0,
        totalExercises: 0,
        exercises: [],
        completedExercises: [],
        skippedExercises: [],
        completedSets: [],
        status: STATES.WAITING,
        startedAt: null,
        completedAt: null,
        restEndsAt: null,
        restDuration: 90,
        restPaused: false,
        restRemainingOnPause: 0,
        breakWeight: null,
        breakWeightAccepted: false,
        lastSavedAt: null,
        skipReason: null,
        workoutElapsedSeconds: 0,
        warmupLogged: false,
      };
    }

    _loadState() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const state = JSON.parse(raw);
        if (state && state.status) return state;
        return null;
      } catch {
        return null;
      }
    }

    _saveState() {
      this._state.lastSavedAt = new Date().toISOString();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this._state));
    }

    clearSession() {
      localStorage.removeItem(STORAGE_KEY);
      this._state = this._defaultState();
      this._emit('stateChanged', this._state);
      this._clearTimers();
    }

    getState() { return { ...this._state }; }
    getStatus() { return this._state.status; }
    isSessionActive() {
      return this._state.status !== STATES.WAITING && this._state.status !== STATES.WORKOUT_FINISHED && this._state.status !== STATES.SKIPPED;
    }

    on(event, callback) {
      if (!this._listeners[event]) this._listeners[event] = [];
      this._listeners[event].push(callback);
      return () => { this._listeners[event] = this._listeners[event].filter(cb => cb !== callback); };
    }

    _emit(event, data) {
      (this._listeners[event] || []).forEach(cb => { try { cb(data); } catch (e) { console.error('Session engine event error:', e); } });
    }

    _clearTimers() {
      if (this._restTimerInterval) { clearInterval(this._restTimerInterval); this._restTimerInterval = null; }
      if (this._workoutTimerInterval) { clearInterval(this._workoutTimerInterval); this._workoutTimerInterval = null; }
      if (this._autoSkipTimer) { clearTimeout(this._autoSkipTimer); this._autoSkipTimer = null; }
    }

    // ======================== WORKOUT TIMER ========================

    startWorkoutTimer() {
      if (this._workoutTimerInterval) return;
      this._workoutTimerInterval = setInterval(() => {
        if (this._state.startedAt) {
          this._state.workoutElapsedSeconds = Math.floor((Date.now() - new Date(this._state.startedAt).getTime()) / 1000);
          this._emit('workoutTimerTick', this._state.workoutElapsedSeconds);
        }
      }, 1000);
    }

    stopWorkoutTimer() {
      if (this._workoutTimerInterval) {
        clearInterval(this._workoutTimerInterval);
        this._workoutTimerInterval = null;
      }
    }

    getWorkoutElapsed() {
      if (this._state.startedAt) {
        return Math.floor((Date.now() - new Date(this._state.startedAt).getTime()) / 1000);
      }
      return this._state.workoutElapsedSeconds || 0;
    }

    // ======================== Session Lifecycle ========================

    async startSession(planData) {
      const API = global.M3DLAPI;
      if (!API) throw new Error('M3DLAPI not available');

      const dayNumber = planData.currentDayNumber || 1;
      const exercises = planData.exercises || [];
      const planId = planData.plan?.id;

      const session = await API.fetch('/trainee/workout/session/start', {
        method: 'POST',
        body: JSON.stringify({ planId, dayNumber }),
      });

      this._state = this._defaultState();
      this._state.sessionId = session?.session?.id || null;
      this._state.planId = planId;
      this._state.dayNumber = dayNumber;
      this._state.exercises = exercises.map((ex, i) => ({
        index: i,
        id: ex.id,
        exerciseId: ex.exercise?.id,
        name: ex.exercise?.name || 'تمرين',
        nameAr: ex.exercise?.nameAr,
        muscle: ex.exercise?.primaryMuscle || ex.exercise?.muscle,
        equipment: ex.exercise?.equipment || null,
        sets: ex.sets || 3,
        reps: ex.reps || '8-12',
        restSeconds: ex.restSeconds || 120,
        targetWeight: ex.targetWeight || 0,
        previousWeight: ex.previousWeight || 0,
        warmup: ex.warmup || { required: false, sets: [] },
        progressiveOverload: ex.progressiveOverloadSuggestion || null,
        completed: false,
        currentSet: 0,
        logs: [],
        warmupLogs: [],
      }));
      this._state.totalExercises = exercises.length;
      this._state.status = STATES.STARTED;
      this._state.startedAt = new Date().toISOString();
      this._state.currentExerciseIndex = 0;

      this._saveState();
      this._emit('sessionStarted', this._state);
      this.startWorkoutTimer();
      this._startAutoSkipCheck();

      return this._state;
    }

    async nextExercise() {
      if (this._state.status === STATES.WORKOUT_FINISHED) return;

      const currentEx = this._state.exercises[this._state.currentExerciseIndex];
      if (currentEx) {
        currentEx.completed = true;
        if (!this._state.completedExercises.includes(currentEx.index)) {
          this._state.completedExercises.push(currentEx.index);
        }
      }

      const nextIndex = this._state.currentExerciseIndex + 1;

      if (nextIndex >= this._state.totalExercises) {
        this._state.status = STATES.WORKOUT_FINISHED;
        this._state.completedAt = new Date().toISOString();
        this._clearTimers();
        this._saveState();
        this._emit('workoutFinished', this._state);
        return this._state;
      }

      this._state.currentExerciseIndex = nextIndex;
      this._state.status = STATES.IN_EXERCISE;
      this._saveState();
      this._emit('exerciseChanged', this._state);
      return this._state;
    }

    // ======================== REST TIMER ========================

    startRest(durationSeconds) {
      const duration = durationSeconds || this._state.exercises[this._state.currentExerciseIndex]?.restSeconds || 120;
      this._state.status = STATES.REST;
      this._state.restDuration = duration;
      this._state.restEndsAt = new Date(Date.now() + duration * 1000).toISOString();
      this._state.restPaused = false;
      this._state.restRemainingOnPause = 0;

      this._saveState();
      this._emit('restStarted', { duration, endsAt: this._state.restEndsAt });

      this._clearRestTimer();
      this._restTimerInterval = setInterval(() => {
        const remaining = this._getRestRemaining();
        if (remaining <= 0) {
          this._clearRestTimer();
          this._state.status = STATES.IN_EXERCISE;
          this._state.restEndsAt = null;
          this._state.restPaused = false;
          this._saveState();
          this._emit('restEnded', this._state);
        }
        this._emit('restTick', remaining);
      }, 1000);
    }

    _clearRestTimer() {
      if (this._restTimerInterval) {
        clearInterval(this._restTimerInterval);
        this._restTimerInterval = null;
      }
    }

    _getRestRemaining() {
      if (this._state.restPaused) return this._state.restRemainingOnPause;
      if (!this._state.restEndsAt) return 0;
      return Math.max(0, Math.ceil((new Date(this._state.restEndsAt).getTime() - Date.now()) / 1000));
    }

    skipRest() {
      this._clearRestTimer();
      this._state.status = STATES.IN_EXERCISE;
      this._state.restEndsAt = null;
      this._state.restPaused = false;
      this._state.restRemainingOnPause = 0;
      this._saveState();
      this._emit('restEnded', this._state);
    }

    pauseRest() {
      if (this._state.restPaused) return;
      this._state.restPaused = true;
      this._state.restRemainingOnPause = this._getRestRemaining();
      this._clearRestTimer();
      this._saveState();
      this._emit('restPaused', this._state.restRemainingOnPause);
    }

    resumeRest() {
      if (!this._state.restPaused) return;
      const remaining = this._state.restRemainingOnPause;
      this._state.restPaused = false;
      this._state.restRemainingOnPause = 0;
      this._state.restEndsAt = new Date(Date.now() + remaining * 1000).toISOString();
      this._saveState();
      this._emit('restResumed', remaining);
      this.startRest(remaining);
    }

    addExtraRest(seconds = 30) {
      if (this._state.restEndsAt && !this._state.restPaused) {
        const newEnd = new Date(new Date(this._state.restEndsAt).getTime() + seconds * 1000);
        this._state.restEndsAt = newEnd.toISOString();
        this._saveState();
        this._emit('restExtended', { extraSeconds: seconds, endsAt: this._state.restEndsAt });
      }
    }

    getRestRemaining() { return this._getRestRemaining(); }

    // ======================== SET LOGGING ========================

    async logSet(exerciseId, setNumber, weightKg, reps, difficulty, rpe, note, isWarmup = false) {
      const API = global.M3DLAPI;
      if (!API) throw new Error('M3DLAPI not available');

      const log = await API.fetch('/trainee/workout/log-set', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: this._state.sessionId,
          planId: this._state.planId,
          exerciseId,
          planExerciseId: this._state.exercises[this._state.currentExerciseIndex]?.id,
          dayNumber: this._state.dayNumber,
          setNumber,
          weightKg,
          reps,
          difficulty,
          rpe: rpe || null,
          note: note || null,
          isWarmup,
        }),
      });

      this._state.completedSets.push(log);
      if (isWarmup) {
        const currentEx = this._state.exercises[this._state.currentExerciseIndex];
        if (currentEx) {
          if (!currentEx.warmupLogs) currentEx.warmupLogs = [];
          currentEx.warmupLogs.push(log);
          this._state.warmupLogged = true;
        }
      } else {
        const currentEx = this._state.exercises[this._state.currentExerciseIndex];
        if (currentEx) {
          if (!currentEx.logs) currentEx.logs = [];
          currentEx.logs.push(log);
          currentEx.currentSet = setNumber;
        }
      }
      this._saveState();
      this._emit('setLogged', { log, isWarmup });
      return log;
    }

    // ======================== PROGRESSIVE OVERLOAD ========================

    async handleProgressiveOverload(exerciseId, suggestedWeight, approved) {
      const API = global.M3DLAPI;
      if (!API) throw new Error('M3DLAPI not available');

      const result = await API.fetch('/trainee/workout/progressive-overload', {
        method: 'POST',
        body: JSON.stringify({
          exerciseId,
          planExerciseId: this._state.exercises[this._state.currentExerciseIndex]?.id,
          sessionId: this._state.sessionId,
          suggestedWeight,
          approved,
        }),
      });

      if (approved) {
        const currentEx = this._state.exercises[this._state.currentExerciseIndex];
        if (currentEx) {
          currentEx.targetWeight = suggestedWeight;
          this._saveState();
        }
      }

      this._emit('progressiveOverloadHandled', { approved, result });
      return result;
    }

    // ======================== COMPLETION ========================

    async completeWorkoutWithReminder(nextWorkoutDate, nextWorkoutTime) {
      const API = global.M3DLAPI;
      if (!API) throw new Error('M3DLAPI not available');
      if (!this._state.sessionId) throw new Error('No active session');

      const result = await API.fetch('/trainee/workout/complete-with-reminder', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: this._state.sessionId,
          nextWorkoutDate,
          nextWorkoutTime,
        }),
      });

      this._state.status = STATES.WORKOUT_FINISHED;
      this._state.completedAt = new Date().toISOString();
      this._clearTimers();
      this._saveState();
      this._emit('workoutCompleted', { result, nextWorkout: nextWorkoutDate ? { date: nextWorkoutDate, time: nextWorkoutTime } : null });
      return result;
    }

    async skipWorkout(reason) {
      const API = global.M3DLAPI;
      if (!API) throw new Error('M3DLAPI not available');

      if (this._state.sessionId) {
        await API.fetch('/trainee/workout/skip', {
          method: 'POST',
          body: JSON.stringify({ sessionId: this._state.sessionId, reason: reason || 'Skipped by user' }),
        });
      }

      this._state.status = STATES.SKIPPED;
      this._state.skipReason = reason || 'Skipped by user';
      this._state.completedAt = new Date().toISOString();
      this._clearTimers();
      this._saveState();
      this._emit('workoutSkipped', this._state);
    }

    async checkAbandonedSessions() {
      const API = global.M3DLAPI;
      if (!API) return;
      try {
        const result = await API.fetch('/trainee/workout/abandon-check', { method: 'POST', body: JSON.stringify({}) });
        if (result && result.count > 0) this._emit('sessionsAutoSkipped', result);
      } catch (err) { console.error('Abandon check failed:', err); }
    }

    _startAutoSkipCheck() {
      this._autoSkipTimer = setInterval(() => { this.checkAbandonedSessions(); }, 30 * 60 * 1000);
    }

    // ======================== SESSION RESTORE ========================

    async restoreSession() {
      const API = global.M3DLAPI;
      if (!API) return this._restoreFromLocalStorage();

      try {
        const sessionData = await API.fetch('/trainee/workout/session/current');
        if (sessionData && sessionData.session && sessionData.session.status === 'in_progress') {
          const backendSession = sessionData.session;
          const todayData = await API.fetch('/trainee/workout/today');

          this._state = this._defaultState();
          this._state.sessionId = backendSession.id;
          this._state.planId = backendSession.planId;
          this._state.dayNumber = backendSession.dayNumber || 1;
          this._state.startedAt = backendSession.startedAt;
          this._state.status = STATES.IN_EXERCISE;
          this._state.totalExercises = todayData?.exercises?.length || 0;

          if (todayData) {
            const logs = await API.fetch('/trainee/workout-logs');
            const todayLogs = (logs || []).filter(l => {
              const logDate = new Date(l.loggedAt).toDateString();
              return logDate === new Date().toDateString();
            });

            const completedExIds = new Set(todayLogs.filter(l => !l.isWarmup).map(l => l.exerciseId));
            const exercises = todayData.exercises || [];
            let currentExIndex = 0;

            for (let i = 0; i < exercises.length; i++) {
              const exId = exercises[i].exercise?.id;
              if (exId && completedExIds.has(exId)) {
                this._state.completedExercises.push(i);
                currentExIndex = i + 1;
              } else { break; }
            }

            this._state.currentExerciseIndex = Math.min(currentExIndex, exercises.length - 1);
            this._state.exercises = exercises.map((ex, i) => ({
              index: i,
              id: ex.id,
              exerciseId: ex.exercise?.id,
              name: ex.exercise?.name || 'تمرين',
              nameAr: ex.exercise?.nameAr,
              muscle: ex.exercise?.primaryMuscle || ex.exercise?.muscle,
              equipment: ex.exercise?.equipment || null,
              sets: ex.sets || 3,
              reps: ex.reps || '8-12',
              restSeconds: ex.restSeconds || 120,
              targetWeight: ex.targetWeight || 0,
              previousWeight: ex.previousWeight || 0,
              warmup: ex.warmup || { required: false, sets: [] },
              progressiveOverload: ex.progressiveOverloadSuggestion || null,
              completed: this._state.completedExercises.includes(i),
              currentSet: 0,
              logs: todayLogs.filter(l => l.exerciseId === ex.exercise?.id && !l.isWarmup),
              warmupLogs: todayLogs.filter(l => l.exerciseId === ex.exercise?.id && l.isWarmup),
            }));
          }

          if (this._state.currentExerciseIndex >= this._state.totalExercises) {
            this._state.status = STATES.WORKOUT_FINISHED;
          }

          this._saveState();
          this.startWorkoutTimer();
          this._startAutoSkipCheck();
          this._emit('sessionRestored', this._state);

          const localState = this._loadState();
          if (localState && localState.status === STATES.REST && localState.restEndsAt && !localState.restPaused) {
            const remaining = this._getRestRemaining();
            if (remaining > 0) {
              this._state.status = STATES.REST;
              this._state.restEndsAt = localState.restEndsAt;
              this._saveState();
              this.startRest(remaining);
            }
          }
          return this._state;
        }
      } catch (err) {
        console.warn('Failed to restore session from backend, using localStorage:', err.message);
      }
      return this._restoreFromLocalStorage();
    }

    _restoreFromLocalStorage() {
      const saved = this._loadState();
      if (!saved) return null;
      this._state = saved;

      if (saved.status === STATES.STARTED || saved.status === STATES.IN_EXERCISE || saved.status === STATES.REST) {
        const startedAt = new Date(saved.startedAt || saved.lastSavedAt);
        const hoursAgo = (Date.now() - startedAt.getTime()) / (1000 * 60 * 60);
        if (hoursAgo >= 6) {
          this._state.status = STATES.SKIPPED;
          this._state.skipReason = 'Abandoned after 6 hours';
          this._state.completedAt = new Date().toISOString();
          this._clearTimers();
          this._saveState();
          this._emit('sessionAutoSkipped', this._state);
          return this._state;
        }

        if (saved.status === STATES.REST && saved.restEndsAt && !saved.restPaused) {
          const remaining = this._getRestRemaining();
          if (remaining > 0) this.startRest(remaining);
        }

        this.startWorkoutTimer();
        this._startAutoSkipCheck();
        this._emit('sessionRestored', this._state);
      }
      return this._state;
    }

    // ======================== DATA LOADERS ========================

    async loadWorkoutHistory(params = {}) {
      const API = global.M3DLAPI;
      if (!API) throw new Error('M3DLAPI not available');
      const query = new URLSearchParams(params).toString();
      return API.fetch(`/trainee/workout/history${query ? '?' + query : ''}`);
    }

    async loadWorkoutStats() {
      const API = global.M3DLAPI;
      if (!API) throw new Error('M3DLAPI not available');
      return API.fetch('/trainee/workout/stats');
    }

    async loadExerciseProgress(exerciseId) {
      const API = global.M3DLAPI;
      if (!API) return null;
      try { return API.fetch(`/trainee/workout/exercise-progress/${exerciseId}`); } catch { return null; }
    }

    async loadTodayWorkout() {
      const API = global.M3DLAPI;
      if (!API) throw new Error('M3DLAPI not available');
      return API.fetch('/trainee/workout/today');
    }
  }

  global.WorkoutSessionEngine = WorkoutSessionEngine;
  global.workoutSession = new WorkoutSessionEngine();
  global.WORKOUT_STATES = STATES;

})(typeof window !== 'undefined' ? window : this);