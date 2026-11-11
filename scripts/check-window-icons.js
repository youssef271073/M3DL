// Verify every `.window` icon reference resolves to a real svg/ asset.
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'www');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.html'));
const svgDir = path.join(dir, 'svg');
const svgs = new Set(fs.existsSync(svgDir) ? fs.readdirSync(svgDir) : []);

let withWindow = 0;
const missing = [];
let totalRefs = 0;

for (const f of files) {
  const src = fs.readFileSync(path.join(dir, f), 'utf8');
  const classMatches = [...src.matchAll(/class=["'][^"']*\bwindow\b[^"']*["']/g)];
  if (classMatches.length) withWindow += 1;
  for (const cm of classMatches) {
    const tagStart = src.lastIndexOf('<', cm.index);
    const tag = src.slice(tagStart, cm.index + cm[0].length);
    const img = tag.match(/src=["']([^"']+)["']/);
    if (img) {
      totalRefs += 1;
      const base = path.basename(img[1]);
      if (!svgs.has(base)) missing.push(`${f} -> ${img[1]}`);
    }
  }
}

console.log('html files:', files.length);
console.log('files using .window:', withWindow);
console.log('window icon refs:', totalRefs);
console.log('svg assets:', svgs.size);
console.log('missing:', missing.length);
missing.slice(0, 15).forEach((m) => console.log('  -', m));
