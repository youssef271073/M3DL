// Route audit script: verifies all controller imports & method references in routes/index.js resolve
const fs = require('fs');
const path = require('path');

// Load backend .env so controllers that need Supabase/DB env vars can load
const backendDir = path.join(__dirname, '..', 'm3dl-backend');
try {
  require(path.join(backendDir, 'node_modules', 'dotenv')).config({ path: path.join(backendDir, '.env') });
} catch (e) {
  // dotenv not available — continue, some controllers may fail to load
}

const routesFile = path.join(backendDir, 'src', 'routes', 'index.js');
const srcDir = path.join(backendDir, 'src');
const content = fs.readFileSync(routesFile, 'utf8');

// Find all controller requires
const requireRe = /const\s+(\w+)\s*=\s*require\(['"]\.\.\/([^'"]+)['"]\)/g;
let m;
const problems = [];
const controllers = {};

while ((m = requireRe.exec(content)) !== null) {
  const varName = m[1];
  const modPath = path.join(srcDir, m[2] + '.js');
  if (!fs.existsSync(modPath)) {
    problems.push('MISSING MODULE: ' + m[2] + '.js (imported as ' + varName + ')');
    continue;
  }
  try {
    const mod = require(modPath);
    controllers[varName] = mod;
  } catch (e) {
    problems.push('LOAD ERROR: ' + m[2] + '.js -> ' + e.message);
  }
}

// Find handler references like controller.method
const useRe = /\b([a-zA-Z_]\w*)\.([a-zA-Z_]\w*)/g;
let u;
while ((u = useRe.exec(content)) !== null) {
  const base = u[1];
  const method = u[2];
  // Only check if base matches a known controller var and method is lowercase (a method, not property)
  // Skip prisma.* (model access), require-path strings (.controller is a filename suffix), and
  // non-controller property accesses
  if (controllers[base] && /^[a-z]/.test(method) && base !== 'prisma' && method !== 'controller') {
    if (typeof controllers[base][method] !== 'function') {
      problems.push('MISSING METHOD: ' + base + '.' + method + ' in routes (not exported)');
    }
  }
}

// Check controller files that export nothing relevant
for (const name of Object.keys(controllers)) {
  const mod = controllers[name];
  const fns = Object.keys(mod).filter(k => typeof mod[k] === 'function');
  if (fns.length === 0) {
    problems.push('EMPTY CONTROLLER: ' + name + ' exports no functions');
  }
}

if (problems.length === 0) {
  console.log('ALL CONTROLLERS AND ROUTE HANDLER REFERENCES RESOLVE CORRECTLY');
} else {
  console.log(problems.length + ' PROBLEM(S) FOUND:');
  problems.forEach(p => console.log('  - ' + p));
  process.exit(1);
}