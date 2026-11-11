/**
 * Finds "load*" data functions that are defined but never invoked at startup
 * — the exact defect found in super-owner-owners.html (page rendered an empty
 * list because loadOwners() was only reachable from a save handler).
 *
 * For every www/*.html with inline JS, extract `async function loadX()` /
 * `function loadX(` definitions and check whether `loadX(` appears anywhere
 * else in the file. Report only those never called.
 */
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'www');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.html'));

const suspects = [];

for (const file of files) {
  const src = fs.readFileSync(path.join(dir, file), 'utf8');
  const defs = new Map();
  const re = /(?:async\s+)?function\s+(load[A-Za-z0-9_$]*)\s*\(/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    defs.set(m[1], m.index);
  }
  for (const [name, defIndex] of defs) {
    // count call sites: occurrences of `name(` excluding its own definition
    const callRe = new RegExp('\\b' + name.replace(/\$/g, '\\$') + '\\s*\\(', 'g');
    let calls = 0;
    let c;
    while ((c = callRe.exec(src)) !== null) {
      if (Math.abs(c.index - defIndex) > 2) calls += 1; // skip the definition itself
    }
    if (calls === 0) suspects.push({ file, fn: name });
  }
}

if (suspects.length === 0) {
  console.log('OK — every load* function is invoked somewhere.');
} else {
  console.log(`SUSPECTS (${suspects.length}) — defined but never called:`);
  suspects.forEach((s) => console.log(`  ${s.file}  →  ${s.fn}()`));
}
