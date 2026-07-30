/**
 * Financial Charts Module
 * Canvas-based charts for the Owner/Super Owner Financial dashboard
 * Uses HTML5 Canvas API with smooth animations
 */

/**
 * Draw a line chart for monthly revenue trend
 * @param {HTMLCanvasElement} canvas
 * @param {Array} data - Array of { month, revenue }
 * @param {object} options - { lineColor, fillColor, pointColor, labelColor, gridColor }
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

  // Clear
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

    // Y-axis labels
    const val = Math.round(maxVal - (maxVal / 4) * i);
    ctx.fillStyle = labelColor;
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatShort(val), pad.left - 6, y + 4);
  }

  // Data points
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

  // Points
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
 * Draw a doughnut chart for revenue sources
 * @param {HTMLCanvasElement} canvas
 * @param {Array} segments - Array of { label, value, color }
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

    // Label line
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

  // Center text
  ctx.fillStyle = '#f0f0f5';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(formatShort(total), cx, cy + 6);
}

/**
 * Draw a stacked bar chart for income vs expenses
 * @param {HTMLCanvasElement} canvas
 * @param {Array} data - Array of { month, income, expense }
 * @param {object} options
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

    // Income bar
    ctx.fillStyle = incomeColor;
    ctx.fillRect(x, yBase - incomeH, barW, incomeH);

    // Expense bar (stacked on top)
    ctx.fillStyle = expenseColor;
    ctx.fillRect(x, yBase - incomeH - expenseH, barW, expenseH);

    // X label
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

function formatShort(val) {
  if (val >= 1000000) return (val / 1000000).toFixed(1) + 'M';
  if (val >= 1000) return (val / 1000).toFixed(1) + 'K';
  return val.toString();
}

// Auto-resize charts when window resizes
function initChartResize(chartContainers, drawFn) {
  const observer = new ResizeObserver(() => {
    drawFn();
  });
  chartContainers.forEach(el => observer.observe(el));
  return observer;
}

export {
  drawLineChart,
  drawDoughnutChart,
  drawStackedBarChart,
  initChartResize,
  formatShort,
};