/**
 * Financial Charts Module — M3DL www
 * Canvas-based charts for the Owner Financial dashboard.
 * Sprint 17.6: Enhanced with smooth animations, responsive design.
 *
 * Provides:
 *   window.drawLineChart(canvas, data, options)
 *   window.drawDoughnutChart(canvas, segments, options)
 *   window.drawStackedBarChart(canvas, data, options)
 *   window.initChartResize(containers, drawFn)
 *   window.formatShort(val)
 *   window.drawAnimatedLineChart(canvas, data, options)
 *   window.drawAnimatedDoughnutChart(canvas, segments, options)
 *   window.drawAnimatedStackedBarChart(canvas, data, options)
 */

/**
 * Format a number to short form (1K, 1M)
 */
function formatShort(val) {
  if (val >= 1000000) return (val / 1000000).toFixed(1) + 'M';
  if (val >= 1000) return (val / 1000).toFixed(1) + 'K';
  return val.toString();
}

/**
 * Calculate the max value in a data array, with a minimum of 1
 */
function getMaxVal(data, fields) {
  return Math.max(...data.map(d => {
    let sum = 0;
    fields.forEach(f => { sum += (d[f] || 0); });
    return sum;
  }), 1);
}

/**
 * Legacy: Draw a line chart for monthly revenue trend
 */
function drawLineChart(canvas, data, options = {}) {
  if (!canvas || !data || data.length === 0) {
    const ctx = canvas?.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#6b6b82';
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('لا توجد بيانات', canvas.width / 2, canvas.height / 2);
    }
    return;
  }

  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);

  const W = rect.width;
  const H = rect.height;
  const pad = { top: 20, right: 16, bottom: 30, left: 50 };
  const chartW = W - pad.left - pad.right;
  const chartH = H - pad.top - pad.bottom;

  const maxVal = Math.max(...data.map(d => d.revenue), 1);
  const lineColor = options.lineColor || '#00e676';
  const fillColor = options.fillColor || 'rgba(0, 230, 118, 0.1)';
  const pointColor = options.pointColor || '#00e676';
  const labelColor = options.labelColor || '#6b6b82';
  const gridColor = options.gridColor || 'rgba(255,255,255,0.05)';

  ctx.clearRect(0, 0, W, H);

  // Grid lines
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = pad.top + (chartH / 4) * i;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(W - pad.right, y);
    ctx.stroke();

    const val = Math.round(maxVal - (maxVal / 4) * i);
    ctx.fillStyle = labelColor;
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatShort(val), pad.left - 6, y + 4);
  }

  const stepX = chartW / Math.max(data.length - 1, 1);
  const points = data.map((d, i) => ({
    x: pad.left + i * stepX,
    y: pad.top + chartH - (d.revenue / maxVal) * chartH,
    value: d.revenue,
    label: d.month.slice(0, 3),
  }));

  // Fill area
  ctx.beginPath();
  ctx.moveTo(points[0].x, pad.top + chartH);
  points.forEach(p => ctx.lineTo(p.x, p.y));
  ctx.lineTo(points[points.length - 1].x, pad.top + chartH);
  ctx.closePath();
  ctx.fillStyle = fillColor;
  ctx.fill();

  // Line
  ctx.beginPath();
  points.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Data points
  points.forEach(p => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fillStyle = pointColor;
    ctx.fill();
  });

  // X-axis labels
  ctx.fillStyle = labelColor;
  ctx.font = '9px sans-serif';
  ctx.textAlign = 'center';
  points.forEach(p => {
    ctx.fillText(p.label, p.x, H - pad.bottom + 16);
  });
}

/**
 * Legacy: Draw a doughnut chart for revenue sources
 */
function drawDoughnutChart(canvas, segments, options = {}) {
  if (!canvas || !segments || segments.length === 0) {
    const ctx = canvas?.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#6b6b82';
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('لا توجد بيانات', canvas.width / 2, canvas.height / 2);
    }
    return;
  }

  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);

  const W = rect.width;
  const H = rect.height;
  const cx = W / 2;
  const cy = H / 2;
  const outerR = Math.min(W, H) / 2 - 20;
  const innerR = outerR * 0.6;
  const total = segments.reduce((s, seg) => s + seg.value, 0);

  if (total === 0) {
    ctx.fillStyle = '#6b6b82';
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('لا توجد بيانات', cx, cy);
    return;
  }

  let startAngle = -Math.PI / 2;
  const defaultColors = ['#00e676', '#ffc107', '#6b6b82', '#00bcd4', '#ff5252'];

  segments.forEach((seg, i) => {
    const sliceAngle = (seg.value / total) * Math.PI * 2;
    const color = seg.color || defaultColors[i % defaultColors.length];

    ctx.beginPath();
    ctx.arc(cx, cy, outerR, startAngle, startAngle + sliceAngle);
    ctx.arc(cx, cy, innerR, startAngle + sliceAngle, startAngle, true);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();

    const midAngle = startAngle + sliceAngle / 2;
    const labelR = outerR + 16;
    const lx = cx + Math.cos(midAngle) * labelR;
    const ly = cy + Math.sin(midAngle) * labelR;

    if (seg.value / total > 0.05) {
      ctx.fillStyle = '#a0a0b8';
      ctx.font = '10px sans-serif';
      ctx.textAlign = midAngle > Math.PI / 2 && midAngle < Math.PI * 3 / 2 ? 'right' : 'left';
      ctx.fillText(`${Math.round(seg.value / total * 100)}%`, lx, ly + 4);
    }

    startAngle += sliceAngle;
  });

  // Center total
  ctx.fillStyle = '#f0f0f5';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(formatShort(total), cx, cy + 6);
}

/**
 * Legacy: Draw a stacked bar chart for income vs expenses
 */
function drawStackedBarChart(canvas, data, options = {}) {
  if (!canvas || !data || data.length === 0) {
    const ctx = canvas?.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#6b6b82';
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('لا توجد بيانات', canvas.width / 2, canvas.height / 2);
    }
    return;
  }

  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);

  const W = rect.width;
  const H = rect.height;
  const pad = { top: 20, right: 16, bottom: 30, left: 50 };
  const chartW = W - pad.left - pad.right;
  const chartH = H - pad.top - pad.bottom;

  const maxVal = Math.max(...data.map(d => d.income + d.expense), 1);
  const incomeColor = options.incomeColor || '#00e676';
  const expenseColor = options.expenseColor || '#ff5252';
  const labelColor = options.labelColor || '#6b6b82';
  const gridColor = options.gridColor || 'rgba(255,255,255,0.05)';

  ctx.clearRect(0, 0, W, H);

  // Grid lines
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = pad.top + (chartH / 4) * i;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(W - pad.right, y);
    ctx.stroke();
    const val = Math.round(maxVal - (maxVal / 4) * i);
    ctx.fillStyle = labelColor;
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatShort(val), pad.left - 6, y + 4);
  }

  const barW = chartW / data.length * 0.6;
  const gap = chartW / data.length * 0.4;

  data.forEach((d, i) => {
    const x = pad.left + (chartW / data.length) * i + gap / 2;
    const incomeH = (d.income / maxVal) * chartH;
    const expenseH = (d.expense / maxVal) * chartH;
    const yBase = pad.top + chartH;

    ctx.fillStyle = incomeColor;
    ctx.fillRect(x, yBase - incomeH, barW, incomeH);

    ctx.fillStyle = expenseColor;
    ctx.fillRect(x, yBase - incomeH - expenseH, barW, expenseH);

    ctx.fillStyle = labelColor;
    ctx.font = '9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(d.month.slice(0, 3), x + barW / 2, H - pad.bottom + 16);
  });

  // Legend
  const legendY = 10;
  ctx.fillStyle = incomeColor;
  ctx.fillRect(pad.left, legendY, 10, 10);
  ctx.fillStyle = labelColor;
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('إيرادات', pad.left + 14, legendY + 9);

  ctx.fillStyle = expenseColor;
  ctx.fillRect(pad.left + 80, legendY, 10, 10);
  ctx.fillStyle = labelColor;
  ctx.fillText('مصروفات', pad.left + 94, legendY + 9);
}

// ============================================================
// ENHANCED CHARTS WITH SMOOTH ANIMATION (Sprint 17.6)
// ============================================================

/**
 * Draw an animated line chart with smooth transition
 * @param {HTMLCanvasElement} canvas
 * @param {Array} data - Array of { month, revenue }
 * @param {object} options
 */
function drawAnimatedLineChart(canvas, data, options = {}) {
  if (!canvas || !data || data.length === 0) {
    drawEmptyState(canvas, 'لا توجد بيانات');
    return;
  }

  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);

  const W = rect.width;
  const H = rect.height;
  const pad = { top: 24, right: 16, bottom: 32, left: 56 };
  const chartW = W - pad.left - pad.right;
  const chartH = H - pad.top - pad.bottom;

  const maxVal = getMaxVal(data, ['revenue']);
  const lineColor = options.lineColor || '#00e676';
  const fillColor = options.fillColor || 'rgba(0, 230, 118, 0.08)';
  const pointColor = options.pointColor || '#00e676';
  const labelColor = options.labelColor || '#6b6b82';
  const gridColor = options.gridColor || 'rgba(255,255,255,0.05)';
  const duration = options.duration || 800;

  const stepX = chartW / Math.max(data.length - 1, 1);
  const targetPoints = data.map((d, i) => ({
    x: pad.left + i * stepX,
    y: pad.top + chartH - ((d.revenue || 0) / maxVal) * chartH,
    value: d.revenue || 0,
    label: d.month.slice(0, 3),
  }));

  function renderFrame(progress) {
    const eased = 1 - Math.pow(1 - progress, 3);
    ctx.clearRect(0, 0, W, H);

    // Grid lines
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = pad.top + (chartH / 4) * i;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(W - pad.right, y);
      ctx.stroke();
      const val = Math.round(maxVal - (maxVal / 4) * i);
      ctx.fillStyle = labelColor;
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(formatShort(val), pad.left - 6, y + 4);
    }

    // Animated points
    const points = targetPoints.map(p => ({
      ...p,
      y: pad.top + chartH - (p.value / maxVal) * chartH * eased,
    }));

    // Fill area
    ctx.beginPath();
    ctx.moveTo(points[0].x, pad.top + chartH);
    points.forEach(p => ctx.lineTo(p.x, p.y));
    ctx.lineTo(points[points.length - 1].x, pad.top + chartH);
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();

    // Line
    ctx.beginPath();
    points.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Data points
    points.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = pointColor;
      ctx.fill();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });

    // X-axis labels
    ctx.fillStyle = labelColor;
    ctx.font = '9px sans-serif';
    ctx.textAlign = 'center';
    points.forEach(p => {
      ctx.fillText(p.label, p.x, H - pad.bottom + 16);
    });
  }

  animate(renderFrame, duration);
}

/**
 * Draw an animated doughnut chart with smooth transition
 * @param {HTMLCanvasElement} canvas
 * @param {Array} segments - Array of { label, value, color }
 */
function drawAnimatedDoughnutChart(canvas, segments, options = {}) {
  if (!canvas || !segments || segments.length === 0) {
    drawEmptyState(canvas, 'لا توجد بيانات');
    return;
  }

  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);

  const W = rect.width;
  const H = rect.height;
  const cx = W / 2;
  const cy = H / 2;
  const outerR = Math.min(W, H) / 2 - 24;
  const innerR = outerR * 0.55;
  const total = segments.reduce((s, seg) => s + seg.value, 0);
  const duration = options.duration || 600;

  if (total === 0) {
    drawEmptyState(canvas, 'لا توجد بيانات');
    return;
  }

  const defaultColors = ['#00e676', '#00bcd4', '#6b6b82', '#ffc107', '#ff5252'];

  function renderFrame(progress) {
    const eased = 1 - Math.pow(1 - progress, 3);
    ctx.clearRect(0, 0, W, H);

    let startAngle = -Math.PI / 2;

    segments.forEach((seg, i) => {
      const sliceAngle = (seg.value / total) * Math.PI * 2 * eased;
      const color = seg.color || defaultColors[i % defaultColors.length];

      ctx.beginPath();
      ctx.arc(cx, cy, outerR, startAngle, startAngle + sliceAngle);
      ctx.arc(cx, cy, innerR, startAngle + sliceAngle, startAngle, true);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();

      const midAngle = startAngle + sliceAngle / 2;

      if (progress >= 0.9 && seg.value / total > 0.05) {
        const labelR = outerR + 14;
        const lx = cx + Math.cos(midAngle) * labelR;
        const ly = cy + Math.sin(midAngle) * labelR;
        ctx.fillStyle = '#a0a0b8';
        ctx.font = '10px sans-serif';
        ctx.textAlign = midAngle > Math.PI / 2 && midAngle < Math.PI * 3 / 2 ? 'right' : 'left';
        ctx.fillText(`${Math.round(seg.value / total * 100)}%`, lx, ly + 4);
      }

      startAngle += sliceAngle;
    });

    // Center total
    ctx.fillStyle = '#f0f0f5';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(formatShort(total), cx, cy + 6);
  }

  animate(renderFrame, duration);
}

/**
 * Draw an animated stacked bar chart with smooth transition
 * @param {HTMLCanvasElement} canvas
 * @param {Array} data - Array of { month, income, expense }
 */
function drawAnimatedStackedBarChart(canvas, data, options = {}) {
  if (!canvas || !data || data.length === 0) {
    drawEmptyState(canvas, 'لا توجد بيانات');
    return;
  }

  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);

  const W = rect.width;
  const H = rect.height;
  const pad = { top: 28, right: 16, bottom: 32, left: 56 };
  const chartW = W - pad.left - pad.right;
  const chartH = H - pad.top - pad.bottom;

  const maxVal = getMaxVal(data, ['income', 'expense']);
  const incomeColor = options.incomeColor || '#00e676';
  const expenseColor = options.expenseColor || '#ff5252';
  const labelColor = options.labelColor || '#6b6b82';
  const gridColor = options.gridColor || 'rgba(255,255,255,0.05)';
  const duration = options.duration || 700;

  const barW = chartW / data.length * 0.55;
  const gap = chartW / data.length * 0.45;

  function renderFrame(progress) {
    const eased = 1 - Math.pow(1 - progress, 3);
    ctx.clearRect(0, 0, W, H);

    // Grid lines
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = pad.top + (chartH / 4) * i;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(W - pad.right, y);
      ctx.stroke();
      const val = Math.round(maxVal - (maxVal / 4) * i);
      ctx.fillStyle = labelColor;
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(formatShort(val), pad.left - 6, y + 4);
    }

    data.forEach((d, i) => {
      const x = pad.left + (chartW / data.length) * i + gap / 2;
      const incomeVal = (d.income || 0) * eased;
      const expenseVal = (d.expense || 0) * eased;
      const incomeH = (incomeVal / maxVal) * chartH;
      const expenseH = (expenseVal / maxVal) * chartH;
      const yBase = pad.top + chartH;

      // Income bar (bottom)
      ctx.fillStyle = incomeColor;
      ctx.fillRect(x, yBase - incomeH, barW, incomeH);

      // Expense bar (top, stacked)
      ctx.fillStyle = expenseColor;
      ctx.fillRect(x, yBase - incomeH - expenseH, barW, expenseH);

      // Month label
      ctx.fillStyle = labelColor;
      ctx.font = '9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(d.month.slice(0, 3), x + barW / 2, H - pad.bottom + 16);
    });

    // Legend
    const legendY = 10;
    ctx.fillStyle = incomeColor;
    ctx.fillRect(pad.left, legendY, 12, 12);
    ctx.fillStyle = labelColor;
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('إيرادات', pad.left + 18, legendY + 10);

    ctx.fillStyle = expenseColor;
    ctx.fillRect(pad.left + 90, legendY, 12, 12);
    ctx.fillStyle = labelColor;
    ctx.fillText('مصروفات', pad.left + 108, legendY + 10);
  }

  animate(renderFrame, duration);
}

/**
 * Draw an empty state message on canvas
 */
function drawEmptyState(canvas, message = 'لا توجد بيانات') {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);
  ctx.fillStyle = '#6b6b82';
  ctx.font = '14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(message, rect.width / 2, rect.height / 2);
}

/**
 * Animation helper using requestAnimationFrame
 */
function animate(renderFrame, duration) {
  const startTime = performance.now();
  function frame(currentTime) {
    const elapsed = currentTime - startTime;
    const progress = Math.min(elapsed / duration, 1);
    renderFrame(progress);
    if (progress < 1) {
      requestAnimationFrame(frame);
    }
  }
  requestAnimationFrame(frame);
}

/**
 * Auto-resize charts when container size changes
 */
function initChartResize(chartContainers, drawFn) {
  const observer = new ResizeObserver(() => {
    drawFn();
  });
  chartContainers.forEach(el => observer.observe(el));
  return observer;
}

// Expose to global scope
window.drawLineChart = drawLineChart;
window.drawDoughnutChart = drawDoughnutChart;
window.drawStackedBarChart = drawStackedBarChart;
window.drawAnimatedLineChart = drawAnimatedLineChart;
window.drawAnimatedDoughnutChart = drawAnimatedDoughnutChart;
window.drawAnimatedStackedBarChart = drawAnimatedStackedBarChart;
window.formatShort = formatShort;
window.initChartResize = initChartResize;