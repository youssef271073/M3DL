/**
 * Batch conversion script - applies unified navigation/theme to all pages
 * Run: node tools/batch-convert.js
 */
const fs = require('fs');
const path = require('path');

const WWW_DIR = path.join(__dirname, '..', 'www');
const CSS_IMPORTS = `
  <link rel="stylesheet" href="css/theme.css">
  <link rel="stylesheet" href="css/navigation.css">
  <link rel="stylesheet" href="css/components.css">
  <link rel="stylesheet" href="css/forms.css">`;

const NAV_SCRIPT = '  <script src="js/navigation.js"></script>';

// Patterns to remove (old navigation systems)
const REMOVE_PATTERNS = [
  // Trainee navbars
  { pattern: /<nav class="trainee-navbar">[\s\S]*?<\/nav>\s*\n*/g, replacement: '' },
  // Coach navbars
  { pattern: /<nav class="coach-navbar">[\s\S]*?<\/nav>\s*\n*/g, replacement: '' },
  // Owner navbars
  { pattern: /<nav class="owner-navbar">[\s\S]*?<\/nav>\s*\n*/g, replacement: '' },
  // Bottom navs (role-agnostic)
  { pattern: /<nav class="bottom-nav">[\s\S]*?<\/nav>\s*\n*/g, replacement: '' },
  // Old CSS inline
  { pattern: /<link rel="stylesheet" href="trainee-style\.css">/g, replacement: CSS_IMPORTS + '\n  <link rel="stylesheet" href="trainee-style.css">' },
  { pattern: /<link rel="stylesheet" href="coach\.css"\/?>/g, replacement: CSS_IMPORTS + '\n  <link rel="stylesheet" href="coach.css">' },
  { pattern: /<link rel="stylesheet" href="owner-dashboard\.css"\/?>/g, replacement: CSS_IMPORTS + '\n  <link rel="stylesheet" href="owner-dashboard.css">' },
  { pattern: /<link rel="stylesheet" href="trainee-style\.css"\/?>/g, replacement: CSS_IMPORTS + '\n  <link rel="stylesheet" href="trainee-style.css">' },
  // Dark mode script
  { pattern: /<script src="dark-mode-global\.js"><\/script>\s*\n*/g, replacement: '' },
];

// Container class conversions
const CONTAINER_CONVERSIONS = [
  { pattern: /class="trainee-container"/g, replacement: 'class="page-container"' },
  { pattern: /class="coach-container"/g, replacement: 'class="page-container"' },
  { pattern: /class="owner-container"/g, replacement: 'class="page-container"' },
];

// Panel class conversions
const PANEL_CONVERSIONS = [
  { pattern: /class="panel-card"/g, replacement: 'class="panel"' },
  { pattern: /class="coach-panel"/g, replacement: 'class="panel"' },
  { pattern: /class="owner-panel"/g, replacement: 'class="panel"' },
  { pattern: /class="diet-panel"/g, replacement: 'class="panel"' },
  { pattern: /class="progress-panel"/g, replacement: 'class="panel"' },
  { pattern: /class="account-panel"/g, replacement: 'class="panel"' },
];

function processFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  let changed = false;
  let issues = [];

  // Skip if already converted (has navigation.js)
  if (content.includes('js/navigation.js')) {
    return { changed: false, issues: ['Already converted'] };
  }

  // Remove old nav systems
  for (const { pattern, replacement } of REMOVE_PATTERNS) {
    const newContent = content.replace(pattern, replacement);
    if (newContent !== content) {
      content = newContent;
      changed = true;
    }
  }

  // Convert container classes
  for (const { pattern, replacement } of CONTAINER_CONVERSIONS) {
    const newContent = content.replace(pattern, replacement);
    if (newContent !== content) {
      content = newContent;
      changed = true;
    }
  }

  // Convert panel classes
  for (const { pattern, replacement } of PANEL_CONVERSIONS) {
    const newContent = content.replace(pattern, replacement);
    if (newContent !== content) {
      content = newContent;
      changed = true;
    }
  }

  // Add navigation.js before </body>
  if (changed && !content.includes('js/navigation.js')) {
    content = content.replace('</body>', NAV_SCRIPT + '\n</body>');
  }

  // Check for remaining issues
  if (content.includes('trainee-navbar') || content.includes('coach-navbar') || content.includes('owner-navbar')) {
    issues.push('Old navbar still present');
  }
  if (content.includes('class="bottom-nav"')) {
    issues.push('Bottom nav still present');
  }
  if (content.includes('trainee-container') || content.includes('coach-container') || content.includes('owner-container')) {
    issues.push('Old container class still present');
  }
  if (content.includes('class="panel-card"') || content.includes('class="coach-panel"') || content.includes('class="owner-panel"')) {
    issues.push('Old panel class still present');
  }
  if (content.includes('dark-mode-global.js')) {
    issues.push('Old dark mode script still present');
  }
  if (!content.includes('css/theme.css')) {
    issues.push('Theme CSS not found');
  }
  if (!content.includes('js/navigation.js')) {
    issues.push('Navigation JS not found');
  }

  if (changed) {
    fs.writeFileSync(filePath, content, 'utf8');
    return { changed: true, issues };
  }
  return { changed: false, issues };
}

function walkDir(dir) {
  const files = fs.readdirSync(dir);
  let results = { converted: [], failed: [], skipped: [], issues: {} };
  
  for (const file of files) {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    
    if (stat.isDirectory() && !file.startsWith('.') && file !== 'node_modules' && file !== 'css' && file !== 'js' && file !== 'svg' && file !== 'android') {
      const sub = walkDir(filePath);
      results.converted.push(...sub.converted);
      results.failed.push(...sub.failed);
      results.skipped.push(...sub.skipped);
      Object.assign(results.issues, sub.issues);
    } else if (stat.isFile() && file.endsWith('.html')) {
      const relPath = path.relative(WWW_DIR, filePath);
      try {
        const result = processFile(filePath);
        if (result.changed) {
          results.converted.push(relPath);
          if (result.issues.length > 0) {
            results.issues[relPath] = result.issues;
          }
        } else {
          results.skipped.push(relPath);
        }
      } catch (err) {
        results.failed.push({ file: relPath, error: err.message });
      }
    }
  }
  
  return results;
}

// Main
console.log('=== معضل Batch Conversion ===\n');
const results = walkDir(WWW_DIR);

console.log(`Converted: ${results.converted.length} pages`);
console.log(`Skipped: ${results.skipped.length} pages`);
console.log(`Failed: ${results.failed.length} pages\n`);

if (results.converted.length > 0) {
  console.log('--- Converted Pages ---');
  results.converted.forEach(f => console.log(`  ✅ ${f}`));
}

if (results.failed.length > 0) {
  console.log('\n--- Failed Pages ---');
  results.failed.forEach(f => console.log(`  ❌ ${f.file}: ${f.error}`));
}

if (Object.keys(results.issues).length > 0) {
  console.log('\n--- Pages with Remaining Issues ---');
  for (const [file, issues] of Object.entries(results.issues)) {
    console.log(`  ⚠️ ${file}:`);
    issues.forEach(i => console.log(`    - ${i}`));
  }
}

console.log('\n=== Done ===');