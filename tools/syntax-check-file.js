const fs = require('fs');
const fn = process.argv[2];
const code = fs.readFileSync(fn, 'utf8');
const vm = require('vm');
try {
  new vm.Script(code, { filename: fn });
  console.log('SYNTAX_OK');
} catch (e) {
  console.log('SYNTAX_FAIL: ' + (e.stack || e.message || String(e)).slice(0, 500));
  process.exit(1);
}