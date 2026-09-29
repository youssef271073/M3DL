// Audits tests/config.js endpoints against backend routes in routes/index.js
// to find endpoints referenced by tests that do not exist in the backend.
const fs = require('fs');
const path = require('path');

const backendDir = path.join(__dirname, '..', 'm3dl-backend');
const routesFile = path.join(backendDir, 'src', 'routes', 'index.js');
const config = require(path.join(__dirname, '..', 'tests', 'config.js'));

const content = fs.readFileSync(routesFile, 'utf8');

// Extract all express route paths + methods
const routeRe = /router\.(get|post|put|delete|patch)\(['"`](\/[^'"`]*)['"`]/g;
let m;
const defined = [];
while ((m = routeRe.exec(content)) !== null) {
  defined.push({ method: m[1].toUpperCase(), path: m[2] });
}

// config.endpoints values are full paths like '/api/health'; strip '/api'
const endpoints = Object.entries(config.endpoints);
const missing = [];
for (const [name, ep] of endpoints) {
  const p = ep.replace(/^\/api/, '');
  const found = defined.some(d => d.path === p);
  if (!found) missing.push(`${name} -> ${ep}`);
}

console.log(`Defined routes: ${defined.length}`);
console.log(`Config endpoints: ${endpoints.length}`);
console.log(`Missing endpoints referenced by config/tests:`);
if (missing.length === 0) console.log('  (none)');
missing.forEach(x => console.log('  - ' + x));