/**
 * معضل Trainee Progress Page - Complete implementation
 * Features: Workout adherence, diet adherence, overall score, weight, strength, macros, charts
 */
(function () {
  const API = () => window.M3DLAPI;

  async function init() {
    if (!API().requireAuth('trainee')) return;
    showLoading();
    try {
      const data = await API().fetch('/trainee/progress');
      renderProgress(data);
      hideLoading();
    } catch (err) {
      hideLoading();
      showError(err.message || 'تعذر تحميل بيانات التطور');
    }
  }

  function renderProgress(data) {
    // Overall Score
    if (data.overallScore) {
      setText('overallScoreValue', data.overallScore.score || 0);
      animateBar('overallScoreBar', data.overallScore.score, 100);
      setText('workoutScoreValue', data.overallScore.workoutScore || 0);
      setText('dietScoreValue', data.overallScore.dietScore || 0);
      setText('progressScoreValue', data.overallScore.progressScore || 0);
      setText('consistencyScoreValue', data.overallScore.consistencyScore || 0);
      if (data.overallScore.waterScore >= 0) {
        setText('waterScoreValue', data.overallScore.waterScore || 0);
        showElement('waterScoreRow');
      } else {
        hideElement('waterScoreRow');
      }
    } else {
      setText('overallScoreValue', '—');
    }

    // Workout
    setText('workoutTotalSessions', data.workout.totalSessions || 0);
    setText('workoutCompletedSessions', data.workout.completedSessions || 0);
    setText('workoutWeeklyCompleted', data.workout.weeklyCompleted || 0);
    setText('workoutAdherence', data.workout.workoutAdherence || '0%');
    setText('progressiveOverloadCount', data.workout.progressiveOverloadCount || 0);
    setText('workoutAvgDuration', data.workout.averageDuration ? `${data.workout.averageDuration} دقيقة` : '—');
    animateBar('workoutAdherenceBar', parseInt(data.workout.workoutAdherence) || 0, 100);

    // Diet
    setText('dietMealsCompleted', data.diet.mealsCompleted || 0);
    setText('dietMealsSkipped', data.diet.mealsSkipped || 0);
    setText('dietTotalMeals', data.diet.totalMeals || 0);
    setText('dietAdherence', data.diet.dietAdherence || '0%');
    setText('dietAvgCalories', data.diet.averageCalories ? `${data.diet.averageCalories} kcal` : '—');
    setText('dietAvgProtein', data.diet.averageProtein ? `${data.diet.averageProtein}g` : '—');
    setText('dietAvgCarbs', data.diet.averageCarbs ? `${data.diet.averageCarbs}g` : '—');
    setText('dietAvgFats', data.diet.averageFats ? `${data.diet.averageFats}g` : '—');
    animateBar('dietAdherenceBar', parseInt(data.diet.dietAdherence) || 0, 100);

    // Water
    if (data.water) {
      showElement('waterProgressSection');
      setText('waterTotalLiters', `${data.water.totalLiters}L`);
      setText('waterGoalLiters', `${data.water.goalLiters}L`);
      animateBar('waterProgressBar', data.water.totalLiters, data.water.goalLiters);
    } else {
      hideElement('waterProgressSection');
    }

    // Progress
    setText('progressWeight', data.progress.weight || '—');
    setText('progressStrength', data.progress.strengthIncrease || '—');
    setText('progressConsistency', `${data.progress.consistency || 0} يوم`);

    // Body measurements
    if (data.bodyMeasurements) {
      setText('bodyWeight', data.bodyMeasurements.weightKg ? `${data.bodyMeasurements.weightKg} كجم` : '—');
      setText('bodyHeight', data.bodyMeasurements.heightCm ? `${data.bodyMeasurements.heightCm} سم` : '—');
      setText('bodyAge', data.bodyMeasurements.age || '—');
    }
  }

  function animateBar(id, current, goal) {
    const el = document.getElementById(id);
    if (!el) return;
    const targetPercent = Math.min(100, (current / (goal || 1)) * 100);
    el.style.transition = 'width 0.6s cubic-bezier(0.4, 0, 0.2, 1)';
    requestAnimationFrame(() => {
      el.style.width = `${targetPercent}%`;
    });
  }

  function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value ?? '—';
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
    const el = document.getElementById('progressLoadingState');
    if (el) el.style.display = 'flex';
  }

  function hideLoading() {
    const el = document.getElementById('progressLoadingState');
    if (el) el.style.display = 'none';
  }

  function showError(message) {
    const el = document.getElementById('progressErrorState');
    if (el) {
      el.style.display = 'block';
      const msgEl = el.querySelector('.error-message');
      if (msgEl) msgEl.textContent = message;
    }
  }

  // Initialize on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();