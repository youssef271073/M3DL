/**
 * Replace all old spinner implementations with m3dl-spinner
 */
const fs = require('fs');
const path = require('path');

// Files with old spinners and their fixes
const fixes = [
  // trainee-workout.html - CSS + HTML
  { file: 'trainee-workout.html', 
    old: '.loading-state .spinner { width: 40px; height: 40px; border: 4px solid var(--border); border-top-color: var(--primary); border-radius: 50%; animation: spin 0.8s linear infinite; margin: 0 auto 12px; }',
    new: '.loading-state .m3dl-spinner { margin: 0 auto 12px; }' },
  { file: 'trainee-workout.html',
    old: '@keyframes spin { to { transform: rotate(360deg); } }',
    new: '' },
  { file: 'trainee-workout.html',
    old: '<div class="spinner"></div>',
    new: '<div class="m3dl-spinner"></div>' },
  
  // coach-certificates.html
  { file: 'coach-certificates.html',
    old: '<div class="spinner" style="margin:0 auto 12px;"></div>',
    new: '<div class="m3dl-spinner" style="margin:0 auto 12px;"></div>' },
  
  // coach-myacc.html
  { file: 'coach-myacc.html',
    old: '<div class="spinner"></div>',
    new: '<div class="m3dl-spinner"></div>' },
  
  // coach-requests.html
  { file: 'coach-requests.html',
    old: '<div class="spinner"></div>',
    new: '<div class="m3dl-spinner"></div>' },
  
  // owner-notifications.html
  { file: 'owner-notifications.html',
    old: '<div class="spinner" style="margin:0 auto 12px;"></div>',
    new: '<div class="m3dl-spinner" style="margin:0 auto 12px;"></div>' },
  
  // super-owner-certificates.html
  { file: 'super-owner-certificates.html',
    old: '<div class="spinner"></div>',
    new: '<div class="m3dl-spinner"></div>' },
  
  // trainee-exercise-details.html
  { file: 'trainee-exercise-details.html',
    old: '<div class="spinner"></div>',
    new: '<div class="m3dl-spinner"></div>' },
  
  // www/avatar-upload.html
  { file: 'www/avatar-upload.html',
    old: '<div class="loading-spinner"></div>',
    new: '<div class="m3dl-spinner"></div>' },
  
  // www/trainee-diet.html - CSS + HTML
  { file: 'www/trainee-diet.html',
    old: '.diet-loading .spinner {',
    new: '.diet-loading .m3dl-spinner {' },
  { file: 'www/trainee-diet.html',
    old: '<div class="spinner"></div>',
    new: '<div class="m3dl-spinner"></div>' },
  
  // www/trainee-pending-request.html
  { file: 'www/trainee-pending-request.html',
    old: '<span class="spinner"></span>',
    new: '<span class="m3dl-spinner"></span>' },
  
  // www/trainee-progress.html - CSS + HTML
  { file: 'www/trainee-progress.html',
    old: '.progress-loading .spinner {',
    new: '.progress-loading .m3dl-spinner {' },
  { file: 'www/trainee-progress.html',
    old: '<div class="spinner"></div>',
    new: '<div class="m3dl-spinner"></div>' },
  
  // www/trainee-workout.html
  { file: 'www/trainee-workout.html',
    old: '<div class="spinner"></div>',
    new: '<div class="m3dl-spinner"></div>' },
  
  // SVG spinners in buttons - replace with m3dl-spinner-sm
  { file: 'super-owner-home.html',
    old: '<span class="spinner">⏳</span>',
    new: '<span class="m3dl-spinner m3dl-spinner-sm"></span>' },
  { file: 'super-owner-owners.html',
    old: '<span class="spinner">⏳</span>',
    new: '<span class="m3dl-spinner m3dl-spinner-sm"></span>' },
  { file: 'www/super-owner-home.html',
    old: '<span class="spinner">⏳</span>',
    new: '<span class="m3dl-spinner m3dl-spinner-sm"></span>' },
  { file: 'www/super-owner-owners.html',
    old: '<span class="spinner">⏳</span>',
    new: '<span class="m3dl-spinner m3dl-spinner-sm"></span>' },
];

// SVG spinners in forms - replace with m3dl-spinner-sm
const svgFiles = [
  'create-account-coach.html', 'create-account-owner.html', 'create-account-trainee.html',
  'forgot-password.html', 'login-coach.html', 'login-owner.html', 'login-trainee.html',
  'payment-vodafone.html',
  'www/create-account-coach.html', 'www/create-account-owner.html', 'www/create-account-trainee.html',
  'www/forgot-password.html', 'www/login-coach.html', 'www/login-owner.html', 'www/login-trainee.html',
  'www/payment-vodafone.html', 'www/verify-email.html'
];

let totalFixed = 0;
let filesModified = new Set();

// Apply specific text fixes
for (const fix of fixes) {
  try {
    let content = fs.readFileSync(fix.file, 'utf-8');
    if (content.includes(fix.old)) {
      content = content.replace(fix.old, fix.new);
      fs.writeFileSync(fix.file, content, 'utf-8');
      totalFixed++;
      filesModified.add(fix.file);
      console.log('Fixed: ' + fix.file);
    }
  } catch(e) {
    console.log('Error in ' + fix.file + ': ' + e.message);
  }
}

// Fix SVG spinners - replace entire <svg class="spinner"...> with m3dl-spinner-sm
for (const file of svgFiles) {
  try {
    let content = fs.readFileSync(file, 'utf-8');
    let changed = false;
    // Replace <svg class="spinner" ...>...</svg> with m3dl-spinner-sm
    const svgRegex = /<svg\s+class="spinner"[^>]*>.*?<\/svg>/gs;
    const matches = content.match(svgRegex);
    if (matches) {
      for (const match of matches) {
        content = content.replace(match, '<span class="m3dl-spinner m3dl-spinner-sm"></span>');
        changed = true;
        totalFixed++;
      }
    }
    if (changed) {
      fs.writeFileSync(file, content, 'utf-8');
      filesModified.add(file);
      console.log('Fixed SVG spinner: ' + file);
    }
  } catch(e) {
    console.log('Error in ' + file + ': ' + e.message);
  }
}

// Also fix the www/create-account-trainee.html which has a different SVG pattern
try {
  let content = fs.readFileSync('www/create-account-trainee.html', 'utf-8');
  const svgRegex = /<svg\s+class="spinner"[^>]*>.*?<\/svg>/gs;
  const matches = content.match(svgRegex);
  if (matches) {
    for (const match of matches) {
      content = content.replace(match, '<span class="m3dl-spinner m3dl-spinner-sm"></span>');
    }
    fs.writeFileSync('www/create-account-trainee.html', content, 'utf-8');
    filesModified.add('www/create-account-trainee.html');
    console.log('Fixed SVG spinner: www/create-account-trainee.html');
  }
} catch(e) {}

// Also fix the @keyframes spin in trainee-workout.html (already handled above)
// Also fix the .loading-state .spinner CSS in trainee-workout.html (already handled above)

console.log('\n=== Summary ===');
console.log('Total spinner instances fixed: ' + totalFixed);
console.log('Files modified: ' + filesModified.size);
for (const f of filesModified) {
  console.log('  - ' + f);
}