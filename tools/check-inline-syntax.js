// Inline script syntax checker for M3DL pages
// Usage: node tools/check-inline-syntax.js <file.html> [...]
const fs = require('fs');
let fail = 0;
for (const file of process.argv.slice(2)) {
  const html = fs.readFileSync(file, 'utf8');
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g;
  let m, idx = 0;
  while ((m = re.exec(html)) !== null) {
    idx++;
    try {
      new (require('vm').Script)(m[1], { filename: file + '#inline' + idx });
      console.log('SYNTAX_OK: ' + file + ' #' + idx + ' (' + m[1].length + ' chars)');
    } catch (e) {
      console.log('SYNTAX_FAIL: ' + file + ' #' + idx + ' -> ' + (e.stack || e.message).slice(0, 400));
      fail++;
    }
  }
}
process.exit(fail ? 1 : 0);