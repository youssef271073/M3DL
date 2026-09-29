const fs = require('fs');
const file = process.argv[2];
const out = process.argv[3];
const html = fs.readFileSync(file, 'utf8');
const m = html.match(/<script>([\s\S]*?)<\/script>/);
if (!m) { console.log('NO_INLINE'); process.exit(1); }
fs.writeFileSync(out, m[1]);
console.log('extracted', m[1].length, 'chars');