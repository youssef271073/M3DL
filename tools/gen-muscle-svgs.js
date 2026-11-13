#!/usr/bin/env node
/**
 * Generates the anatomical muscle illustrations in www/svg/muscles/.
 * Run: node tools/gen-muscle-svgs.js
 *
 * Style: dark card + muted body silhouette + a glowing highlighted region for
 * the target muscle (anatomy-chart look), with muscle-fiber texture lines.
 * Output is deterministic — re-run to regenerate all 42 files.
 */
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'www', 'svg', 'muscles');

/* ---------- shape data helpers ---------- */
const E = (cx, cy, rx, ry, r = 0) => ({ t: 'e', cx, cy, rx, ry, r });
const R = (x, y, w, h, r = 0) => ({ t: 'r', x, y, w, h, r });
const P = (d) => ({ t: 'p', d });
const HEART = (cx, cy, s) =>
  P(
    `M${cx},${cy + s * 0.72} C${cx - s * 0.95},${cy + s * 0.05} ${cx - s * 0.95},${cy - s * 0.7} ${cx - s * 0.45},${cy - s * 0.7}` +
      ` C${cx - s * 0.15},${cy - s * 0.7} ${cx - s * 0.02},${cy - s * 0.4} ${cx},${cy - s * 0.22}` +
      ` C${cx + s * 0.02},${cy - s * 0.4} ${cx + s * 0.15},${cy - s * 0.7} ${cx + s * 0.45},${cy - s * 0.7}` +
      ` C${cx + s * 0.95},${cy - s * 0.7} ${cx + s * 0.95},${cy + s * 0.05} ${cx},${cy + s * 0.72} Z`
  );

/* ---------- body silhouette (shared front/back stylisation) ---------- */
const BODY = `
  <ellipse cx="200" cy="52" rx="25" ry="29"/>
  <rect x="189" y="74" width="22" height="24" rx="10"/>
  <path d="M162,96 C150,100 143,110 143,124 C143,142 150,158 154,172 C157,188 156,204 155,218 C153,232 150,244 154,256 L246,256 C250,244 247,232 245,218 C244,204 243,188 246,172 C250,158 257,142 257,124 C257,110 250,100 238,96 Z"/>
  <ellipse cx="146" cy="117" rx="16" ry="19"/>
  <ellipse cx="254" cy="117" rx="16" ry="19"/>
  <path d="M143,120 C134,134 129,152 128,172 C127,192 130,214 134,234 C136,244 145,246 149,238 C153,230 150,212 148,196 C146,178 148,158 153,140 Z"/>
  <path d="M257,120 C266,134 271,152 272,172 C273,192 270,214 266,234 C264,244 255,246 251,238 C247,230 250,212 252,196 C254,178 252,158 247,140 Z"/>
  <path d="M154,254 C151,282 154,308 159,336 C162,356 165,370 167,381 L194,381 C196,358 197,336 197,312 C197,288 197,268 197,254 Z"/>
  <path d="M246,254 C249,282 246,308 241,336 C238,356 235,370 233,381 L206,381 C204,358 203,336 203,312 C203,288 203,268 203,254 Z"/>
  <ellipse cx="176" cy="384" rx="15" ry="7"/>
  <ellipse cx="224" cy="384" rx="15" ry="7"/>`;

/* ---------- per-muscle highlighted regions ---------- */
const MUSCLES = {
  chest: { label: 'Chest', shapes: [E(176, 131, 27, 20, -10), E(224, 131, 27, 20, 10)] },
  'upper-chest': { label: 'Upper Chest', shapes: [E(177, 115, 25, 12, -14), E(223, 115, 25, 12, 14)] },
  'middle-chest': { label: 'Middle Chest', shapes: [E(183, 131, 20, 17, -6), E(217, 131, 20, 17, 6)] },
  'lower-chest': { label: 'Lower Chest', shapes: [E(177, 144, 25, 12, 8), E(223, 144, 25, 12, -8)] },
  abs: { label: 'Abs', shapes: [R(181, 150, 38, 66, 10)] },
  'upper-abs': { label: 'Upper Abs', shapes: [R(181, 150, 38, 33, 10)] },
  'lower-abs': { label: 'Lower Abs', shapes: [R(181, 183, 38, 33, 10)] },
  obliques: { label: 'Obliques', shapes: [E(166, 187, 11, 30, -8), E(234, 187, 11, 30, 8)] },
  'transverse-abdominis': { label: 'Transverse Abdominis', shapes: [R(177, 190, 46, 26, 13)] },
  biceps: { label: 'Biceps', shapes: [E(137, 162, 11, 27, -6), E(263, 162, 11, 27, 6)] },
  brachialis: { label: 'Brachialis', shapes: [E(133, 178, 8, 17, -8), E(267, 178, 8, 17, 8)] },
  brachioradialis: { label: 'Brachioradialis', shapes: [E(129, 204, 8, 24, -10), E(271, 204, 8, 24, 10)] },
  forearms: { label: 'Forearms', shapes: [E(131, 212, 10, 32, -7), E(269, 212, 10, 32, 7)] },
  'front-delts': { label: 'Front Delts', shapes: [E(150, 114, 13, 17, -18), E(250, 114, 13, 17, 18)] },
  'side-delts': { label: 'Side Delts', shapes: [E(141, 124, 10, 16, 12), E(259, 124, 10, 16, -12)] },
  'rear-delts': { label: 'Rear Delts', shapes: [E(150, 118, 13, 16, 18), E(250, 118, 13, 16, -18)] },
  shoulders: {
    label: 'Shoulders',
    shapes: [E(150, 114, 13, 17, -18), E(250, 114, 13, 17, 18), E(141, 127, 10, 15, 12), E(259, 127, 10, 15, -12)],
  },
  quadriceps: { label: 'Quadriceps', shapes: [E(175, 300, 17, 50, -3), E(225, 300, 17, 50, 3)] },
  adductors: { label: 'Adductors', shapes: [E(192, 296, 9, 44, 5), E(208, 296, 9, 44, -5)] },
  abductors: { label: 'Abductors', shapes: [E(161, 292, 9, 44, -5), E(239, 292, 9, 44, 5)] },
  'hip-flexors': { label: 'Hip Flexors', shapes: [E(173, 258, 12, 17, -22), E(227, 258, 12, 17, 22)] },
  'serratus-anterior': {
    label: 'Serratus Anterior',
    shapes: [
      E(161, 156, 7, 10, -25), E(164, 170, 7, 10, -25), E(167, 184, 7, 10, -25),
      E(239, 156, 7, 10, 25), E(236, 170, 7, 10, 25), E(233, 184, 7, 10, 25),
    ],
  },
  neck: { label: 'Neck', shapes: [E(200, 87, 11, 15, 0), R(190, 74, 20, 20, 9)] },
  cardio: {
    label: 'Cardio',
    shapes: [HEART(191, 131, 20)],
    extra:
      '<path d="M170,131 L183,131 L187,122 L192,142 L197,131 L214,131" fill="none" stroke="#FFE3D6" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  'full-body': { label: 'Full Body', full: true },
  traps: { label: 'Traps', shapes: [P('M200,92 L240,112 L228,154 L172,154 L160,112 Z')] },
  'upper-traps': { label: 'Upper Traps', shapes: [P('M200,90 L234,106 L224,128 L176,128 L166,106 Z')] },
  'mid-traps': { label: 'Mid Traps', shapes: [R(175, 128, 50, 30, 5)] },
  'lower-traps': { label: 'Lower Traps', shapes: [P('M180,160 L220,160 L210,196 L190,196 Z')] },
  back: {
    label: 'Back',
    shapes: [P('M164,104 Q200,96 236,104 L244,152 Q242,190 232,214 L168,214 Q158,190 156,152 Z')],
  },
  'upper-back': { label: 'Upper Back', shapes: [P('M164,104 Q200,96 236,104 L242,148 L158,148 Z')] },
  'mid-back': { label: 'Mid Back', shapes: [R(170, 146, 60, 40, 4)] },
  'lower-back': { label: 'Lower Back', shapes: [R(179, 186, 42, 30, 7)] },
  lats: { label: 'Lats', shapes: [E(172, 162, 13, 38, -12), E(228, 162, 13, 38, 12)] },
  rhomboids: { label: 'Rhomboids', shapes: [R(184, 126, 32, 30, 4)] },
  'rotator-cuff': { label: 'Rotator Cuff', shapes: [E(164, 131, 11, 14, 30), E(236, 131, 11, 14, -30)] },
  'teres-major': { label: 'Teres Major', shapes: [E(171, 147, 8, 14, 40), E(229, 147, 8, 14, -40)] },
  triceps: { label: 'Triceps', shapes: [E(137, 164, 10, 28, -6), E(263, 164, 10, 28, 6)] },
  glutes: { label: 'Glutes', shapes: [E(178, 244, 20, 20, 12), E(222, 244, 20, 20, -12)] },
  hamstrings: { label: 'Hamstrings', shapes: [E(176, 306, 16, 46, -3), E(224, 306, 16, 46, 3)] },
  calves: { label: 'Calves', shapes: [E(174, 352, 11, 26, -5), E(226, 352, 11, 26, 5)] },
  tibialis: { label: 'Tibialis', shapes: [E(173, 355, 9, 27, -3), E(227, 355, 9, 27, 3)] },
};

/* ---------- rendering ---------- */
function shapeToSvg(s) {
  if (s.t === 'e') {
    const rot = s.r ? ` transform="rotate(${s.r} ${s.cx} ${s.cy})"` : '';
    return `<ellipse cx="${s.cx}" cy="${s.cy}" rx="${s.rx}" ry="${s.ry}"${rot}/>`;
  }
  if (s.t === 'r') {
    const rot = s.r ? ` transform="rotate(${s.r} ${s.x + s.w / 2} ${s.y + s.h / 2})"` : '';
    return `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="10"${rot}/>`;
  }
  return `<path d="${s.d}"/>`;
}

function fibersToSvg(s) {
  const lines = [];
  if (s.t === 'e') {
    const vert = s.ry >= s.rx;
    for (const k of [-0.5, 0, 0.5]) {
      if (vert) {
        const dx = k * s.rx;
        const hh = s.ry * Math.sqrt(Math.max(0, 1 - k * k)) * 0.8;
        lines.push([s.cx + dx, s.cy - hh, s.cx + dx, s.cy + hh, s.r, s.cx, s.cy]);
      } else {
        const dy = k * s.ry;
        const hw = s.rx * Math.sqrt(Math.max(0, 1 - k * k)) * 0.8;
        lines.push([s.cx - hw, s.cy + dy, s.cx + hw, s.cy + dy, s.r, s.cx, s.cy]);
      }
    }
  } else if (s.t === 'r') {
    const cx = s.x + s.w / 2;
    const cy = s.y + s.h / 2;
    if (s.h >= s.w) {
      for (const f of [0.22, 0.5, 0.78]) {
        const y = s.y + s.h * f;
        lines.push([s.x + s.w * 0.16, y, s.x + s.w * 0.84, y, s.r, cx, cy]);
      }
    } else {
      for (const f of [0.25, 0.5, 0.75]) {
        const x = s.x + s.w * f;
        lines.push([x, s.y + s.h * 0.16, x, s.y + s.h * 0.84, s.r, cx, cy]);
      }
    }
  }
  return lines
    .map(([x1, y1, x2, y2, r, cx, cy]) => {
      const rot = r ? `<g transform="rotate(${r} ${cx} ${cy})">` : '<g>';
      return `${rot}<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/></g>`;
    })
    .join('');
}

function svgFor(slug, def) {
  const label = def.label || slug;
  const highlight = def.full
    ? `<g filter="url(#glow)" fill="url(#hl)" opacity="0.9" stroke="#FFB69B" stroke-width="1.5">${BODY}</g>`
    : (() => {
        const shapes = def.shapes.map(shapeToSvg).join('');
        const fibers = def.shapes.map(fibersToSvg).join('');
        const extra = def.extra ? `<g clip-path="url(#region)">${def.extra}</g>` : '';
        return (
          `<g filter="url(#glow)" fill="url(#hl)" opacity="0.94" stroke="#FFC2AC" stroke-width="1.5">${shapes}</g>` +
          `<g clip-path="url(#region)" stroke="#FFE3D6" stroke-width="2" stroke-linecap="round" opacity="0.5">${fibers}</g>` +
          extra
        );
      })();

  const clip = def.full ? '' : `<clipPath id="region">${def.shapes.map(shapeToSvg).join('')}</clipPath>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400" role="img" aria-label="${label}">
  <defs>
    <linearGradient id="hl" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FF8A50"/>
      <stop offset="1" stop-color="#E63946"/>
    </linearGradient>
    <radialGradient id="bg" cx="0.5" cy="0.34" r="0.95">
      <stop offset="0" stop-color="#1C2230"/>
      <stop offset="1" stop-color="#0F1115"/>
    </radialGradient>
    <linearGradient id="body" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3D4559"/>
      <stop offset="1" stop-color="#2A3040"/>
    </linearGradient>
    <filter id="glow" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="6" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    ${clip}
  </defs>
  <rect width="400" height="400" rx="26" fill="url(#bg)"/>
  <rect x="8" y="8" width="384" height="384" rx="20" fill="none" stroke="#2A3140" stroke-width="2"/>
  <g fill="url(#body)" stroke="#4A5468" stroke-width="1.5" stroke-linejoin="round">${BODY}</g>
  ${highlight}
</svg>
`;
}

/* ---------- write all files ---------- */
fs.mkdirSync(OUT, { recursive: true });
let count = 0;
for (const [slug, def] of Object.entries(MUSCLES)) {
  fs.writeFileSync(path.join(OUT, slug + '.svg'), svgFor(slug, def), 'utf8');
  count++;
}
console.log('wrote ' + count + ' SVGs to ' + OUT);
