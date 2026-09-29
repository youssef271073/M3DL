// Extract inline <script> blocks from login pages and syntax-check them
const fs = require('fs');
const vm = require('vm');
const files = ['login-trainee.html', 'login-coach.html', 'login-owner.html', 'index.html'];
let ok = true;
for (const f of files) {
  const html = fs.readFileSync('d:/m3dll/www/' + f, 'utf8');
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m, count = 0;
  while ((m = re.exec(html))) {
    const code = m[1];
    if (!code.trim()) continue;
    count++;
    try {
      new vm.Script(code, { filename: f + '#script' + count });
    } catch (e) {
      ok = false;
      console.log('SYNTAX ERROR in ' + f + ' script#' + count + ': ' + e.message);
    }
  }
  console.log(f + ': checked ' + count + ' inline script(s)');
}
console.log(ok ? 'ALL LOGIN SCRIPTS OK' : 'SYNTAX ERRORS FOUND');