// Finds onclick/onsubmit/... handlers that call functions which are not defined
// anywhere in the page (inline scripts + the external scripts it loads).
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const www = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, 'www');

const ATTR_RE = /\bon(?:click|submit|change|input|load|error|blur|focus|keydown|keyup|mouseup|mousedown)\s*=\s*(["'])([\s\S]*?)\1/gi;
const DEF_RES = [
  /(?:^|[^\w$.])(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g,
  /(?:^|[^\w$.])(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/g,
  /(?:^|[^\w$.])(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*\{/g,
  /window\.([A-Za-z_$][\w$]*)\s*=/g,
];

function collectDefs(source, into) {
  for (const re of DEF_RES) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(source)) !== null) into.add(m[1]);
  }
}

const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full);
    else if (e.name.endsWith('.html')) files.push(full);
  }
})(www);

const findings = [];
let handlersChecked = 0;

for (const file of files) {
  const rel = path.relative(www, file).replace(/\\/g, '/');
  const html = fs.readFileSync(file, 'utf8');
  const defs = new Set(['alert', 'confirm', 'prompt', 'setTimeout', 'setInterval', 'clearInterval', 'clearTimeout',
    'fetch', 'parseInt', 'parseFloat', 'isNaN', 'console', 'window', 'document', 'location', 'history', 'JSON',
    'require', 'decodeURIComponent', 'encodeURIComponent', 'escapeHtml', 'showToast', 'requestAnimationFrame']);

  // inline scripts
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (/\bsrc\s*=/i.test(m[1])) continue;
    collectDefs(m[2], defs);
  }

  // external scripts referenced by this page
  for (const m of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
    const src = decodeURIComponent(m[1].split('?')[0]);
    if (/^https?:/i.test(src)) continue;
    const target = path.resolve(path.dirname(file), src);
    if (!fs.existsSync(target)) continue;
    collectDefs(fs.readFileSync(target, 'utf8'), defs);
  }

  let m;
  ATTR_RE.lastIndex = 0;
  while ((m = ATTR_RE.exec(html)) !== null) {
    const handler = m[2];
    const line = html.slice(0, m.index).split('\n').length;
    // calls like  doThing(...) or NS.doThing(...) — only flag bare identifiers
    const callRe = /([A-Za-z_$][\w$]*)\s*\(/g;
    let c;
    while ((c = callRe.exec(handler)) !== null) {
      const name = c[1];
      if (['if', 'for', 'while', 'switch', 'catch', 'function', 'return', 'typeof', 'new', 'await', 'console',
        'eval', 'isNaN', 'parseInt', 'parseFloat', 'Promise', 'Date', 'Array', 'Object', 'String', 'Number', 'Boolean'].includes(name)) continue;
      handlersChecked++;
      if (!defs.has(name)) {
        findings.push({ file: rel, line, fn: name, handler: handler.trim().slice(0, 90) });
      }
    }
  }
}

const seen = new Set();
const unique = findings.filter((f) => {
  const k = `${f.file}:${f.fn}`;
  if (seen.has(k)) return false;
  seen.add(k);
  return true;
});

console.log(`Calls checked in markup handlers: ${handlersChecked}`);
console.log(`Undefined: ${unique.length}`);
for (const f of unique) console.log(`  ${f.fn.padEnd(26)} ${f.file}:${f.line}  ${f.handler}`);
