#!/usr/bin/env node
// Syntax-check every .js file under a directory with `node --check`.
// Usage: node scripts/check-all.js [dir=src]
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const dir = process.argv[2] || 'src';

function collect(base) {
  const out = [];
  for (const name of fs.readdirSync(base)) {
    const full = path.join(base, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) out.push(...collect(full));
    else if (name.endsWith('.js')) out.push(full);
  }
  return out;
}

const files = collect(path.join(ROOT, dir));
let failures = 0;
for (const f of files) {
  const res = spawnSync(process.execPath, ['--check', f]);
  if (res.status !== 0) {
    const relF = f.slice(ROOT.length + 1);
    console.error(`FAIL ${relF}: ${res.stderr}`);
    failures += 1;
  }
}
console.log(`Checked ${files.length} files under ${dir} — failures: ${failures}`);
process.exit(failures ? 1 : 0);