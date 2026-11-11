// Generate 42 muscle illustration SVGs into www/svg/muscles/.
// Style: dark navy card + slate body pictogram + glowing red-orange highlight
// of the target muscle group. Lightweight (a few KB) and crisp at any size.
const fs = require('fs');
const path = require('path');

const outDir = path.join(__dirname, '..', 'www', 'svg', 'muscles');
fs.mkdirSync(outDir, { recursive: true });

const BODY_FILL = '#394152';

function e(cx, cy, rx, ry, rot, op) {
  const r = rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : '';
  const o = op !== undefined ? ` fill-opacity="${op}"` : '';
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"${r}${o}/>`;
}
function r(x, y, w, h, rx, op) {
  const o = op !== undefined ? ` fill-opacity="${op}"` : '';
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx || 0}"${o}/>`;
}
function p(d, sw, op) {
  const o = op !== undefined ? ` fill-opacity="${op}"` : '';
  return `<path d="${d}" fill="none" stroke-width="${sw}"${o}/>`;
}
function c(cx, cy, rr, op) {
  const o = op !== undefined ? ` fill-opacity="${op}"` : '';
  return `<circle cx="${cx}" cy="${cy}" r="${rr}"${o}/>`;
}

// --- body pictogram (shared by front & back) --------------------------------
function bodyGroup(fill) {
  const f = fill || BODY_FILL;
  return `<g fill="${f}" stroke="${f}" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="200" cy="52" r="26" stroke="none"/>
    ${r(188, 74, 24, 22, 8)}
    ${r(164, 88, 72, 132, 30)}
    <path d="M170,104 L132,152 L126,208" fill="none" stroke-width="26"/>
    <path d="M230,104 L268,152 L274,208" fill="none" stroke-width="26"/>
    <path d="M186,218 L172,284 L166,348" fill="none" stroke-width="34"/>
    <path d="M214,218 L228,284 L234,348" fill="none" stroke-width="34"/>
  </g>`;
}

// --- per-muscle highlight definitions ---------------------------------------
// view: 'front' | 'back' | 'both' ; full: whole body glows
const MUSCLES = {
  'Abductors': { v: 'front', s: [e(163, 262, 14, 34, -8), e(237, 262, 14, 34, 8)] },
  'Abs': { v: 'front', s: [r(178, 156, 20, 18, 6), r(202, 156, 20, 18, 6), r(178, 178, 20, 18, 6), r(202, 178, 20, 18, 6), r(178, 200, 20, 16, 6), r(202, 200, 20, 16, 6)] },
  'Adductors': { v: 'front', s: [e(187, 266, 12, 32, -6), e(213, 266, 12, 32, 6)] },
  'Back': { v: 'back', s: [r(166, 104, 68, 92, 26)] },
  'Biceps': { v: 'front', s: [p('M168,108 L141,146', 24), p('M232,108 L259,146', 24)] },
  'Brachialis': { v: 'front', s: [e(145, 152, 9, 15, -24), e(255, 152, 9, 15, 24)] },
  'Brachioradialis': { v: 'front', s: [e(131, 180, 9, 27, -9), e(269, 180, 9, 27, 9)] },
  'Calves': { v: 'back', s: [e(172, 314, 13, 26), e(228, 314, 13, 26)] },
  'Cardio': { v: 'front', s: ['<path d="M200,150 C190,136 170,140 170,157 C170,174 191,186 200,194 C209,186 230,174 230,157 C230,140 210,136 200,150 Z"/>'] },
  'Chest': { v: 'front', s: [e(182, 124, 18, 14, -10), e(218, 124, 18, 14, 10)] },
  'Forearms': { v: 'front', s: [e(130, 182, 10, 28, -8), e(270, 182, 10, 28, 8)] },
  'Front Delts': { v: 'front', s: [c(166, 103, 16), c(234, 103, 16)] },
  'Full Body': { v: 'front', full: true },
  'Glutes': { v: 'back', s: [e(184, 214, 17, 16), e(216, 214, 17, 16)] },
  'Hamstrings': { v: 'back', s: [e(180, 262, 15, 32), e(220, 262, 15, 32)] },
  'Hip Flexors': { v: 'front', s: [e(179, 212, 12, 16, -18), e(221, 212, 12, 16, 18)] },
  'Lats': { v: 'back', s: [e(172, 158, 15, 34, -16), e(228, 158, 15, 34, 16)] },
  'Lower Abs': { v: 'front', s: [r(179, 196, 19, 17, 6), r(202, 196, 19, 17, 6), r(179, 214, 19, 14, 6), r(202, 214, 19, 14, 6)] },
  'Lower Back': { v: 'back', s: [r(185, 190, 30, 28, 9)] },
  'Lower Chest': { v: 'front', s: [e(184, 141, 16, 10, 12), e(216, 141, 16, 10, -12)] },
  'Lower Traps': { v: 'back', s: [p('M200,148 L177,190', 14), p('M200,148 L223,190', 14)] },
  'Mid Back': { v: 'back', s: [r(174, 130, 52, 46, 15)] },
  'Mid Traps': { v: 'back', s: [r(180, 116, 40, 46, 13)] },
  'Middle Chest': { v: 'front', s: [e(200, 127, 15, 17)] },
  'Neck': { v: 'front', s: [r(189, 75, 22, 24, 9), e(184, 98, 11, 9), e(216, 98, 11, 9)] },
  'Obliques': { v: 'front', s: [e(170, 180, 12, 27, 10), e(230, 180, 12, 27, -10)] },
  'Quadriceps': { v: 'front', s: [e(179, 262, 16, 34, -4), e(221, 262, 16, 34, 4)] },
  'Rear Delts': { v: 'back', s: [c(166, 105, 15), c(234, 105, 15)] },
  'Rhomboids': { v: 'back', s: [r(182, 132, 36, 30, 11)] },
  'Rotator Cuff': { v: 'back', s: [e(175, 118, 13, 12, -15), e(225, 118, 13, 12, 15)] },
  'Serratus Anterior': { v: 'front', s: [r(163, 146, 18, 7, 3, 1), r(165, 159, 18, 7, 3, 1), r(167, 172, 18, 7, 3, 1), r(219, 146, 18, 7, 3, 1), r(217, 159, 18, 7, 3, 1), r(215, 172, 18, 7, 3, 1)].map((x, i) => i < 3 ? x.replace('/>', ` transform="rotate(18 ${172 + i * 2} ${149 + i * 13})"/>`) : x.replace('/>', ` transform="rotate(-18 ${228 - (i - 3) * 2} ${149 + (i - 3) * 13})"/>`)) },
  'Shoulders': { v: 'front', s: [c(164, 101, 19), c(236, 101, 19), e(156, 118, 12, 15), e(244, 118, 12, 15)] },
  'Side Delts': { v: 'front', s: [e(158, 108, 12, 19), e(242, 108, 12, 19)] },
  'Teres Major': { v: 'back', s: [e(177, 141, 13, 9, 22), e(223, 141, 13, 9, -22)] },
  'Tibialis': { v: 'front', s: [e(170, 316, 11, 30, -5), e(230, 316, 11, 30, 5)] },
  'Transverse Abdominis': { v: 'front', s: [r(175, 188, 50, 28, 12, 0.9)] },
  'Traps': { v: 'back', s: ['<path d="M200,84 L168,120 L200,154 L232,120 Z"/>'] },
  'Triceps': { v: 'back', s: [p('M232,108 L259,148', 24), p('M168,108 L141,148', 24)] },
  'Upper Abs': { v: 'front', s: [r(178, 156, 20, 18, 6), r(202, 156, 20, 18, 6), r(178, 178, 20, 18, 6), r(202, 178, 20, 18, 6)] },
  'Upper Back': { v: 'back', s: [r(172, 106, 56, 52, 17)] },
  'Upper Chest': { v: 'front', s: [e(184, 108, 16, 9, -14), e(216, 108, 16, 9, 14)] },
  'Upper Traps': { v: 'back', s: [e(186, 95, 15, 15, -18), e(214, 95, 15, 15, 18)] },
};

function svgFor(name, def) {
  const backView = def.v === 'back';
  const spine = backView
    ? `<path d="M200,96 L200,208" stroke="#4A5266" stroke-width="4" fill="none" stroke-linecap="round"/>`
    : '';
  const highlight = def.full
    ? ''
    : `<g fill="url(#hl)" stroke="url(#hl)" stroke-linecap="round" stroke-linejoin="round" filter="url(#glow)">${(def.s || []).join('')}</g>`;
  const body = def.full ? bodyGroup('url(#hl)') : bodyGroup();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400" role="img" aria-label="${name}">
  <defs>
    <linearGradient id="hl" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FF7A45"/>
      <stop offset="1" stop-color="#E63946"/>
    </linearGradient>
    <radialGradient id="bg" cx="0.5" cy="0.34" r="0.95">
      <stop offset="0" stop-color="#1C2230"/>
      <stop offset="1" stop-color="#0F1115"/>
    </radialGradient>
    <filter id="glow" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="5" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <rect width="400" height="400" rx="26" fill="url(#bg)"/>
  <rect x="8" y="8" width="384" height="384" rx="20" fill="none" stroke="#2A3140" stroke-width="2"/>
  ${body}
  ${spine}
  ${highlight}
</svg>
`;
}

const slug = (n) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

let ok = 0;
const missing = [];
for (const name of Object.keys(MUSCLES)) {
  const def = MUSCLES[name];
  if (!def.full && (!def.s || !def.s.length)) { missing.push(name); continue; }
  fs.writeFileSync(path.join(outDir, slug(name) + '.svg'), svgFor(name, def));
  ok++;
}
console.log(`Generated ${ok} muscle SVGs into www/svg/muscles/`);
if (missing.length) console.log('MISSING SHAPES:', missing.join(', '));
