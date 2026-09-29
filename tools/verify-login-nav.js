// Frontend login/dashboard flow verification
const fs = require('fs');
const www = 'd:/m3dll/www/';

// 1. Login pages list
const logins = ['login-trainee.html', 'login-owner.html', 'login-coach.html'];
for (const l of logins) {
  const c = fs.readFileSync(www + l, 'utf8');
  console.log('=== ' + l + ' ===');
  // find redirect targets
  const targets = new Set();
  for (const m of c.matchAll(/location(?:\.href|\.replace|)=\s*[`'"]?([^`'"\s;]+)/g)) targets.add(m[1]);
  for (const m of c.matchAll(/(?:href|action)=["']([^"']+\.html)/g)) targets.add(m[1]);
  console.log('  targets:', [...targets].join(', '));
  console.log('  has data-m3dl-page:', /data-m3dl-page/.test(c));
  console.log('  loads navigation.js:', c.includes('js/navigation.js'));
}

// 2. Every HTML page with data-m3dl-page must load navigation.js (except owner-myacc which has its own nav)
let pages = fs.readdirSync(www).filter((f) => f.endsWith('.html'));
let missingNav = [];
for (const f of pages) {
  const c = fs.readFileSync(www + f, 'utf8');
  const hasPageAttr = /data-m3dl-page=/.test(c);
  const hasNav = c.includes('js/navigation.js') || /<nav[^>]*owner-navbar/.test(c);
  if (hasPageAttr && !hasNav) missingNav.push(f);
}
console.log('\nPages with data-m3dl-page but NO navigation.js/owner-navbar:', missingNav.length ? missingNav.join(', ') : 'NONE');

// 3. Verify each role's primary dashboard exists (per nav config)
const dashboards = ['trainee-home.html', 'coach-home.html', 'owner-home.html', 'super-owner-home.html'];
for (const d of dashboards) console.log('dashboard exists:', d, '=>', fs.existsSync(www + d));