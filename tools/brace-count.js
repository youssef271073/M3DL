// Report line-by-line brace depth to find imbalance location.
const fs = require('fs');
const code = fs.readFileSync(process.argv[2], 'utf8');
let depth = 0;
let inStr = null, esc = false, inLineComment = false, inBlockComment = false;
let line = 1;
for (let i = 0; i < code.length; i++) {
  const ch = code[i];
  const next = code[i + 1];
  if (ch === '\n') { line++; }
  if (inLineComment) { if (ch === '\n') inLineComment = false; continue; }
  if (inBlockComment) { if (ch === '*' && next === '/') { inBlockComment = false; i++; } continue; }
  if (inStr) {
    if (esc) { esc = false; continue; }
    if (ch === '\\') { esc = true; continue; }
    if (ch === inStr) inStr = null;
    continue;
  }
  if (ch === '/' && next === '/') { inLineComment = true; i++; continue; }
  if (ch === '/' && next === '*') { inBlockComment = true; i++; continue; }
  if (ch === "'" || ch === '"' || ch === '`') { inStr = ch; continue; }
  if (ch === '{') { depth++; if (depth > 4) console.log('LINE ' + line + ' { depth->' + depth); }
  if (ch === '}') { if (depth < 0) console.log('LINE ' + line + ' } NEGATIVE'); depth--; }
}
console.log('final depth =', depth);