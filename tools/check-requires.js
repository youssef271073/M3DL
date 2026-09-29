const fs = require('fs');
const path = require('path');

const dir = 'd:/m3dll/m3dl-backend/src';

function walk(d) {
  let r = [];
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) r = r.concat(walk(p));
    else if (f.endsWith('.js')) r.push(p);
  }
  return r;
}

const files = walk(dir);
let issues = [];

for (const f of files) {
  const content = fs.readFileSync(f, 'utf8');
  const re = /require\(['"](\.[^'"]+)['"]\)/g;
  let m;
  while ((m = re.exec(content))) {
    const ref = path.resolve(path.dirname(f), m[1]);
    if (!fs.existsSync(ref) && !fs.existsSync(ref + '.js') && !fs.existsSync(ref + '.json')) {
      issues.push(path.relative(dir, f) + ' -> ' + m[1]);
    }
  }
}

console.log(issues.length ? issues.join('\n') : 'All requires OK');