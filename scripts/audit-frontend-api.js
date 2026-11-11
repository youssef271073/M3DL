// Audits every API call referenced by the frontend (www/) against the routes
// actually defined in m3dl-backend/src/routes/index.js.
// Reports call sites whose path has no matching backend route (broken buttons).
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const wwwDir = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, 'www');
const routesFile = path.join(root, 'm3dl-backend', 'src', 'routes', 'index.js');

// ---- 1. Collect backend routes -------------------------------------------------
const routesContent = fs.readFileSync(routesFile, 'utf8');
const routes = [];
const routeRe = /router\.(get|post|put|delete|patch)\(\s*['"`](\/[^'"`]*)['"`]/g;
let m;
while ((m = routeRe.exec(routesContent)) !== null) {
  routes.push({ method: m[1].toUpperCase(), path: m[2] });
}

function matchRoute(method, p) {
  const clean = p.replace(/\/+$/, '') || '/';
  for (const r of routes) {
    if (r.method !== method) continue;
    const rSeg = r.path.replace(/\/+$/, '').split('/');
    const pSeg = clean.split('/');
    if (rSeg.length !== pSeg.length) continue;
    let ok = true;
    for (let i = 0; i < rSeg.length; i++) {
      // A dynamic segment on the CALL side (a JS variable) may resolve to any
      // route segment, fixed or parameterized: '/gyms/' + id + '/' + action
      // legitimately hits /gyms/:id/suspend and /gyms/:id/reactivate.
      if (pSeg[i] === 'placeholder') continue;
      if (rSeg[i].startsWith(':')) continue;
      if (rSeg[i] !== pSeg[i]) { ok = false; break; }
    }
    if (ok) return r;
  }
  return null;
}

function matchAnyMethod(p) {
  for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
    if (matchRoute(method, p)) return method;
  }
  return null;
}

// ---- 2. Helpers ----------------------------------------------------------------
function callText(content, start) {
  // start points at '(' — return the text of the balanced call
  let depth = 0;
  for (let i = start; i < content.length && i < start + 4000; i++) {
    const c = content[i];
    if (c === '(') depth++;
    else if (c === ')') { depth--; if (depth === 0) return content.slice(start, i + 1); }
    else if (c === "'" || c === '"' || c === '`') {
      const q = c; i++;
      while (i < content.length) {
        if (content[i] === '\\') i += 2;
        else if (content[i] === q) break;
        else i++;
      }
    }
  }
  return content.slice(start, Math.min(content.length, start + 500));
}

function extractPaths(text, helper) {
  const paths = [];
  // helper called with a literal first argument: apiPost('/owners', {...})
  if (helper !== 'fetch') {
    const direct = /^\(\s*(['"`])(\/[^'"`]*)\1/.exec(text);
    if (direct) {
      const first = direct[2];
      // Concatenated first argument: '/a/' + id + '/b'  ->  '/a/__dyn__/b'
      // Split the argument on top-level '+' (quote-aware) so the fixed suffix
      // after a path parameter is kept — otherwise every route like
      // /notifications/:id/read is reported as a false positive.
      const afterFirst = text.slice(direct[0].length);
      if (/^\s*\+/.test(afterFirst)) {
        const argEnd = findArgEnd(text, direct[0].length);
        // slice(1, ...) skips the call's opening '(' so splitTopLevel sees
        // depth 0 for the top-level '+' operators.
        const expr = text.slice(1, argEnd);
        paths.push(rebuildConcatPath(expr));
      } else {
        paths.push(first);
      }
    }
  }
  // `${API_BASE}/path` or API_BASE + '/path'
  const tpl = /\$\{\s*API_BASE\s*\}([^`]*)`/g;
  let mm;
  while ((mm = tpl.exec(text)) !== null) {
    paths.push(mm[1].replace(/\$\{[^}]*\}/g, '__dyn__'));
  }
  const concat = /API_BASE\s*\+\s*['"`]([^'"`]*)['"`](\s*\+)?/g;
  while ((mm = concat.exec(text)) !== null) paths.push(mm[1] + (mm[2] ? '__dyn__' : ''));
  const abs = /['"`](\/api\/[^'"`]*)['"`]/g;
  while ((mm = abs.exec(text)) !== null) paths.push(mm[1].replace(/^\/api/, ''));
  return paths;
}

// Find the index just past the first argument of a call starting at `from`
// (the position right after the opening paren's first literal), skipping
// nested parens/braces and quoted strings.
function findArgEnd(text, from) {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if (c === "'" || c === '"' || c === '`') {
      const q = c; i++;
      while (i < text.length) {
        if (text[i] === '\\') i += 2;
        else if (text[i] === q) break;
        else i++;
      }
    } else if (c === '(' || c === '{' || c === '[') depth++;
    else if (c === ')' || c === '}' || c === ']') {
      if (depth === 0) return i;
      depth--;
    } else if (c === ',' && depth === 0) return i;
  }
  return text.length;
}

// Rebuild a '+'-concatenated path expression into one canonical path with
// __dyn__ standing in for every non-literal segment.
function rebuildConcatPath(expr) {
  const parts = splitTopLevel(expr, '+');
  let out = '';
  for (const raw of parts) {
    const p = raw.trim();
    const lit = /^(['"`])([^'"`]*)\1$/.exec(p);
    if (lit) out += lit[2];
    else if (p) out += '__dyn__';
  }
  return out;
}

// Split on a single-character operator at paren/brace/bracket depth 0,
// ignoring operators inside quoted strings.
function splitTopLevel(s, op) {
  const parts = [];
  let depth = 0, cur = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "'" || c === '"' || c === '`') {
      const q = c; cur += c; i++;
      while (i < s.length) {
        cur += s[i];
        if (s[i] === '\\') { i++; if (i < s.length) cur += s[i]; }
        else if (s[i] === q) break;
        i++;
      }
      continue;
    }
    if (c === '(' || c === '{' || c === '[') depth++;
    else if (c === ')' || c === '}' || c === ']') depth--;
    if (c === op && depth === 0) { parts.push(cur); cur = ''; continue; }
    cur += c;
  }
  parts.push(cur);
  return parts;
}

const helperDefaultMethod = {
  apiGet: 'GET', apiPost: 'POST', apiPut: 'PUT', apiDelete: 'DELETE', apiPatch: 'PATCH',
};

// ---- 3. Scan the frontend ------------------------------------------------------
function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (/\.(html|js)$/.test(entry.name)) yield full;
  }
}

const findings = [];
let callsChecked = 0;

const callRe = /\b(apiGet|apiPost|apiPut|apiDelete|apiPatch|apiFetch|fetch)\s*\(/g;

for (const file of walk(wwwDir)) {
  const rel = path.relative(wwwDir, file).replace(/\\/g, '/');
  const content = fs.readFileSync(file, 'utf8');
  callRe.lastIndex = 0;
  let mm;
  while ((mm = callRe.exec(content)) !== null) {
    const helper = mm[1];
    const text = callText(content, mm.index + mm[0].length - 1);
    if (helper !== 'fetch' && !/['"`]\/[^'"`]/.test(text)) continue; // helper called with a variable

    const paths = extractPaths(text, helper);
    if (paths.length === 0) continue;

    const explicit = /method:\s*['"](\w+)['"]/.exec(text);
    const method = explicit ? explicit[1].toUpperCase() : (helperDefaultMethod[helper] || 'GET');

    for (const raw of paths) {
      if (!raw) continue;
      const apiPath = raw.split('?')[0].replace(/\$\{[^}]*\}/g, '__dyn__');
      if (!apiPath.startsWith('/')) continue;
      callsChecked++;
      const testPath = apiPath.replace(/__dyn__/g, 'placeholder');
      if (!matchRoute(method, testPath)) {
        findings.push({
          file: rel,
          method,
          path: apiPath,
          actualMethod: matchAnyMethod(testPath),
          line: content.slice(0, mm.index).split('\n').length,
        });
      }
    }
  }
}

const seen = new Set();
const unique = findings.filter((f) => {
  const k = `${f.method} ${f.path} ${f.file}`;
  if (seen.has(k)) return false;
  seen.add(k);
  return true;
});

console.log(`Backend routes: ${routes.length}`);
console.log(`Frontend call sites checked: ${callsChecked}`);
console.log(`Unmatched: ${unique.length}`);
for (const f of unique) {
  const hint = f.actualMethod ? ` (path exists as ${f.actualMethod})` : ' (NO route)';
  console.log(`  ${f.method.padEnd(6)} ${f.path.padEnd(52)} ${f.file}:${f.line}${hint}`);
}
