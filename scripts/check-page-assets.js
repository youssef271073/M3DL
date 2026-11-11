// Verify every local asset referenced by a page actually exists on disk.
// Usage: node scripts/check-page-assets.js notifications.html
const fs = require('fs');
const path = require('path');

const file = process.argv[2];
if (!file) { console.log('usage: node scripts/check-page-assets.js <page.html>'); process.exit(1); }

const www = path.join(__dirname, '..', 'www');
const full = path.join(www, file);
if (!fs.existsSync(full)) { console.log('PAGE NOT FOUND:', full); process.exit(1); }

const src = fs.readFileSync(full, 'utf8');
const refs = new Set();
for (const m of src.matchAll(/(?:src|href)=["']([^"']+)["']/g)) refs.add(m[1]);

const missing = [];
const external = [];
for (const r of refs) {
  if (/^(https?:)?\/\//i.test(r) || r.startsWith('data:') || r.startsWith('#') || r.startsWith('mailto:')) {
    external.push(r);
    continue;
  }
  const clean = r.split('?')[0].split('#')[0];
  if (!clean) continue;
  const target = path.join(www, clean);
  if (!fs.existsSync(target)) missing.push(r);
}

console.log('page:', file);
console.log('refs:', refs.size, '| external:', external.length, '| missing:', missing.length);
missing.forEach((m) => console.log('  MISSING ->', m));
external.forEach((e) => console.log('  external ->', e));
