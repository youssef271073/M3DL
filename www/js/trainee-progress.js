/**
 * معضل Trainee Progress Page - Complete implementation
 * Features: Workout adherence, diet adherence, overall score, weight, strength, macros, charts
 */
(function () {
  const API = () => window.M3DLAPI;

  async function init() {
    if (!API().requireAuth('trainee')) return;
    showLoading();
    hideElement('progressErrorState');
    try {
      const data = await API().fetch('/trainee/progress');
      if (data?.success === false) {
        throw new Error(data.error?.message || data.message || 'تعذر تحميل بيانات التطور');
      }
      renderProgress(data);
      showElement('progressMainContent');
      hideLoading();
      loadWeeklySummaries();
    } catch (err) {
      hideLoading();
      showError(err.message || 'تعذر تحميل بيانات التطور');
    }
  }

  function renderProgress(data) {
    data = data || {};
    const workout = data.workout || {};
    const diet = data.diet || {};
    const progress = data.progress || {};

    // Overall Score
    if (data.overallScore) {
      setText('overallScoreValue', formatScore(data.overallScore.score));
      animateBar('overallScoreBar', data.overallScore.score, 100);
      setText('workoutScoreValue', formatScore(data.overallScore.workoutScore));
      setText('dietScoreValue', formatScore(data.overallScore.dietScore));
      setText('progressScoreValue', formatScore(data.overallScore.progressScore));
      setText('consistencyScoreValue', formatScore(data.overallScore.consistencyScore));
      if (data.overallScore.waterScore != null && Number.isFinite(Number(data.overallScore.waterScore))) {
        setText('waterScoreValue', formatScore(data.overallScore.waterScore));
        showElement('waterScoreRow');
      } else {
        hideElement('waterScoreRow');
      }
    } else {
      setText('overallScoreValue', '—');
      ['workoutScoreValue', 'dietScoreValue', 'progressScoreValue', 'consistencyScoreValue'].forEach(id => setText(id, '—'));
      hideElement('waterScoreRow');
    }

    // Workout
    setText('workoutTotalSessions', formatCount(workout.totalSessions));
    setText('workoutCompletedSessions', formatCount(workout.completedSessions));
    setText('workoutWeeklyCompleted', formatCount(workout.weeklyCompleted));
    setText('workoutAdherence', Number(workout.totalSessions) > 0 ? formatPercent(workout.workoutAdherence) : '—');
    setText('progressiveOverloadCount', formatCount(workout.progressiveOverloadCount));
    setText('workoutAvgDuration', Number(workout.completedSessions) > 0 && Number.isFinite(Number(workout.averageDuration)) ? `${formatCount(workout.averageDuration)} دقيقة` : '—');
    const previousCompleted = workout.previousCompletedSessions;
    if (previousCompleted != null && workout.completedSessions != null) {
      const delta = Number(workout.completedSessions) - Number(previousCompleted);
      const change = delta > 0 ? `+${formatCount(delta)}` : formatCount(delta);
      setText('workoutComparison', `${change} عن الفترة السابقة (${formatCount(previousCompleted)})`);
    } else {
      setText('workoutComparison', '—');
    }
    animateBar('workoutAdherenceBar', parsePercent(workout.workoutAdherence), 100);
    renderWeeklyTrend(workout.weeklyTrend || []);

    // Diet
    setText('dietMealsCompleted', formatCount(diet.mealsCompleted));
    setText('dietMealsSkipped', formatCount(diet.mealsSkipped));
    setText('dietTotalMeals', formatCount(diet.totalMeals));
    setText('dietAdherence', Number(diet.totalMeals) > 0 ? formatPercent(diet.dietAdherence) : '—');
    setText('dietAvgCalories', Number(diet.mealsCompleted) > 0 ? formatMetric(diet.averageCalories, ' kcal') : '—');
    setText('dietAvgProtein', Number(diet.mealsCompleted) > 0 ? formatMetric(diet.averageProtein, 'g') : '—');
    setText('dietAvgCarbs', Number(diet.mealsCompleted) > 0 ? formatMetric(diet.averageCarbs, 'g') : '—');
    setText('dietAvgFats', Number(diet.mealsCompleted) > 0 ? formatMetric(diet.averageFats, 'g') : '—');
    animateBar('dietAdherenceBar', parsePercent(diet.dietAdherence), 100);

    // Water
    if (data.water) {
      showElement('waterProgressSection');
      setText('waterTotalLiters', formatMetric(data.water.totalLiters, 'L'));
      setText('waterGoalLiters', formatMetric(data.water.goalLiters, 'L'));
      animateBar('waterProgressBar', Number(data.water.totalLiters) || 0, Number(data.water.goalLiters) || 0);
    } else {
      hideElement('waterProgressSection');
    }

    // Progress
    setText('progressWeight', progress.weight || '—');
    setText('progressStrength', progress.strengthIncrease || '—');
    setText('progressConsistency', progress.consistency != null ? `${progress.consistency} يوم` : '—');

    // Body measurements
    if (data.bodyMeasurements) {
      setText('bodyWeight', data.bodyMeasurements.weightKg != null ? `${data.bodyMeasurements.weightKg} كجم` : '—');
      setText('bodyHeight', data.bodyMeasurements.heightCm != null ? `${data.bodyMeasurements.heightCm} سم` : '—');
      setText('bodyAge', data.bodyMeasurements.age != null ? data.bodyMeasurements.age : '—');
    }
  }

  function formatScore(value) {
    return value == null ? '—' : `${value}%`;
  }

  function formatCount(value) {
    return value == null ? '—' : Number(value).toLocaleString('ar-EG');
  }

  function formatMetric(value, suffix) {
    return value == null ? '—' : `${Number(value).toLocaleString('ar-EG')}${suffix}`;
  }

  function parsePercent(value) {
    const number = typeof value === 'string' ? parseFloat(value) : Number(value);
    return Number.isFinite(number) ? Math.max(0, Math.min(100, number)) : 0;
  }

  function formatPercent(value) {
    return value == null ? '—' : `${formatCount(parsePercent(value))}%`;
  }

  async function loadWeeklySummaries() {
    const container = document.getElementById('weeklySummariesList');
    if (!container) return;
    try {
      const summaries = await API().fetch('/trainee/weekly-summaries');
      if (summaries?.success === false) throw new Error(summaries.error?.message || 'تعذر تحميل الملخصات');
      renderWeeklySummaries(Array.isArray(summaries) ? summaries : []);
    } catch (err) {
      container.replaceChildren(createSummaryMessage('تعذر تحميل الملخصات الأسبوعية. يمكنك إعادة تحميل الصفحة للمحاولة.', true));
    }
  }

  function renderWeeklySummaries(summaries) {
    const container = document.getElementById('weeklySummariesList');
    if (!container) return;
    if (!summaries.length) {
      container.replaceChildren(createSummaryMessage('ستظهر ملخصاتك هنا بعد تسجيل نشاطك الأسبوعي.'));
      return;
    }

    const cards = summaries.map(record => {
      let summary = {};
      try { summary = typeof record.summaryData === 'string' ? JSON.parse(record.summaryData) : (record.summaryData || {}); } catch (_) { summary = {}; }
      const workout = summary.workout || {};
      const card = document.createElement('article');
      card.className = 'progress-card weekly-summary-card';
      const heading = document.createElement('h3');
      heading.textContent = formatWeek(record.weekStart, record.weekEnd);
      const details = document.createElement('p');
      details.textContent = `تمارين مكتملة: ${workout.completedWorkouts ?? '—'} · الالتزام: ${workout.workoutAdherence || '—'} · النتيجة: ${summary.progress?.overallScore ?? '—'}`;
      card.append(heading, details);
      return card;
    });
    container.replaceChildren(...cards);
  }

  function createSummaryMessage(message, isError = false) {
    const card = document.createElement('div');
    card.className = 'progress-card';
    card.setAttribute('role', isError ? 'alert' : 'status');
    card.textContent = message;
    return card;
  }

  function formatWeek(start, end) {
    const formatter = new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'short' });
    const from = new Date(start);
    const to = new Date(end);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return 'ملخص أسبوعي';
    return `الأسبوع ${formatter.format(from)} – ${formatter.format(to)}`;
  }

  function renderWeeklyTrend(days) {
    const container = document.getElementById('weeklyWorkoutTrend');
    if (!container) return;
    if (!Array.isArray(days) || days.length === 0) {
      container.replaceChildren(createSummaryMessage('لا توجد جلسات مسجلة خلال هذا الأسبوع بعد.'));
      return;
    }
    const max = Math.max(1, ...days.map(day => Number(day.completed) || 0));
    const formatter = new Intl.DateTimeFormat('ar-EG', { weekday: 'short' });
    const columns = days.map(day => {
      const date = new Date(`${day.date}T12:00:00`);
      const count = Number(day.completed) || 0;
      const column = document.createElement('div');
      column.className = 'weekly-trend-day';
      column.setAttribute('aria-label', `${formatter.format(date)}: ${count} تمارين مكتملة`);
      const countLabel = document.createElement('strong');
      countLabel.textContent = formatCount(count);
      const bar = document.createElement('div');
      bar.className = 'weekly-trend-bar';
      const fill = document.createElement('span');
      fill.style.height = `${count ? Math.max(8, (count / max) * 100) : 0}%`;
      bar.appendChild(fill);
      const dayLabel = document.createElement('span');
      dayLabel.textContent = formatter.format(date);
      column.append(countLabel, bar, dayLabel);
      return column;
    });
    container.setAttribute('aria-label', `التمارين المكتملة خلال الأسبوع: ${days.map(day => `${day.date}: ${day.completed}`).join('، ')}`);
    container.replaceChildren(...columns);
  }

  function animateBar(id, current, goal) {
    const el = document.getElementById(id);
    if (!el) return;
    const targetPercent = Math.min(100, (current / (goal || 1)) * 100);
    const track = el.closest('[role="progressbar"]');
    if (track) track.setAttribute('aria-valuenow', String(Math.round(targetPercent)));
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
    hideElement('progressMainContent');
  }

  function hideLoading() {
    const el = document.getElementById('progressLoadingState');
    if (el) el.style.display = 'none';
  }

  function showError(message) {
    const el = document.getElementById('progressErrorState');
    if (el) {
      el.style.display = 'block';
      hideElement('progressMainContent');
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
