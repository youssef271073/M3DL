// Verifies all pages, CSS, JS files referenced in tests/config.js exist in www/
const fs = require('fs');
const path = require('path');

const wwwDir = path.join(__dirname, '..', 'www');
const config = require(path.join(__dirname, '..', 'tests', 'config.js'));

const missing = [];

// Pages
for (const [name, url] of Object.entries(config.pages)) {
  if (url === '/') {
    if (!fs.existsSync(path.join(wwwDir, 'index.html'))) missing.push('PAGE: / -> index.html');
    continue;
  }
  const file = url.replace(/^\//, '');
  if (!fs.existsSync(path.join(wwwDir, file))) {
    missing.push('PAGE: /' + file);
  }
}

// CSS files (check root AND css/ subdirectory — static server falls back to css/)
for (const css of config.cssFiles) {
  const file = css.replace(/^\//, '');
  if (!fs.existsSync(path.join(wwwDir, file)) && !fs.existsSync(path.join(wwwDir, 'css', path.basename(file)))) {
    missing.push('CSS: /' + file);
  }
}

// JS files
for (const js of config.jsFiles) {
  const file = js.replace(/^\//, '');
  if (!fs.existsSync(path.join(wwwDir, file))) {
    missing.push('JS: /' + file);
  }
}

// All pages for batch verification
const allPages = (config.allPageUrls ? config.allPageUrls() : []);
for (const p of allPages) {
  const file = p.replace(/^\//, '');
  if (!fs.existsSync(path.join(wwwDir, file))) {
    missing.push('ALLPAGE: /' + file);
  }
}

if (missing.length === 0) {
  console.log('ALL FRONTEND ASSETS REFERENCED IN TESTS EXIST');
} else {
  console.log(missing.length + ' FRONTEND ASSET(S) MISSING:');
  missing.forEach(m => console.log('  - ' + m));
  process.exit(1);
}