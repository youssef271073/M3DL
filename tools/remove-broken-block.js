// Remove the broken leftover 'startAutoRefresh' block in super-owner-home.html.
// The block: from the '// ---- Auto Refresh ----' line that is directly followed by
// 'function startAutoRefresh() {' whose body contains the ADD-GYM toast,
// up to (not including) the following 'async function submitNewOwner'.
const fs = require('fs');
const file = process.argv[2];
const raw = fs.readFileSync(file, 'utf8');
const lines = raw.split(/\r?\n/);
let start = -1;
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('// ---- Auto Refresh ----') &&
      i + 1 < lines.length &&
      lines[i + 1].includes('function startAutoRefresh() {') &&
      lines[i + 2] && lines[i + 2].includes('showToast') &&
      lines[i + 2].includes('approval.png')) {
    start = i;
    break;
  }
}
if (start === -1) { console.log('BROKEN_BLOCK_NOT_FOUND'); process.exit(1); }
let end = start;
while (end < lines.length && !lines[end].startsWith('async function submitNewOwner')) end++;
if (end >= lines.length) { console.log('END_NOT_FOUND'); process.exit(1); }
const removed = lines.slice(start, end);
const newLines = lines.slice(0, start).concat(lines.slice(end));
fs.writeFileSync(file, newLines.join('\n'), 'utf8');
console.log('removed', removed.length, 'lines');