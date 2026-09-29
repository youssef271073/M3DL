// Frontend integrity scan: every local src/href in www/*.html must exist
const fs = require('fs');
const path = require('path');
const ROOT = 'd:/m3dll/www';
const files = fs.readdirSync(ROOT).filter(f => f.endsWith('.html'));
let missing = [];
let checked = 0;
for (const f of files) {
  const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
  const re = /(?:src|href)=["']([^"']+)["']/g;
  let m;
  while ((m = re.exec(html))) {
    let ref = m[1];
    if (!ref || ref.startsWith('http') || ref.startsWith('#') || ref.startsWith('data:') ||
        ref.startsWith('mailto:') || ref.startsWith('tel:') || ref.includes('://') ||
        ref.startsWith('javascript:')) continue;
    // strip query/fragment
    ref = ref.split(/[?#]/)[0];
    if (!ref) continue;
    // resolve relative to file dir (all files at root)
    let p = path.join(ROOT, ref).replace(/\\/g, '/');
    if (!fs.existsSync(p)) {
      missing.push({ file: f, ref: m[1] });
    }
    checked++;
  }
}
console.log('Total refs checked:', checked);
console.log('Missing refs:', missing.length);
const uniq = {};
for (const x of missing) {
  const k = x.ref;
  uniq[k] = uniq[k] || [];
  uniq[k].push(x.file);
}
for (const k of Object.keys(uniq)) {
  console.log('  MISSING:', k, '<-', uniq[k].slice(0, 5).join(', '));
}