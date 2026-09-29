/**
 * Compare icon file hashes to detect duplicates and visually inspect mismatches.
 */
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');

const iconsDir = path.join(__dirname, '..', 'www', 'svg');
const files = fs.readdirSync(iconsDir).filter(f => f.endsWith('.png') || f.endsWith('.jpg'));

const hashes = {};
for (const file of files) {
  const content = fs.readFileSync(path.join(iconsDir, file));
  const hash = crypto.createHash('md5').update(content).digest('hex');
  if (!hashes[hash]) hashes[hash] = [];
  hashes[hash].push(file);
}

console.log('=== Duplicate/Hash Analysis ===');
let dupCount = 0;
for (const [hash, fileList] of Object.entries(hashes)) {
  if (fileList.length > 1) {
    console.log(`\nDUPLICATE (${hash}):`);
    for (const f of fileList) {
      console.log(`  - ${f} (${fs.statSync(path.join(iconsDir, f)).size} bytes)`);
    }
    dupCount++;
  }
}

if (dupCount === 0) {
  console.log('No duplicate icons found - all images are unique.');
}

console.log('\n=== Suspicious Mapping Review ===');

// Map of suspicious icons and their file sizes
const suspicious = {
  'save.png': { size: fs.statSync(path.join(iconsDir, 'save.png')).size, mappedTo: ['📅 Calendar', '🔒 Locked'] },
  'back-button.png': { size: fs.statSync(path.join(iconsDir, 'back-button.png')).size, mappedTo: ['🔍 Search'] },
  'ai.png': { size: fs.statSync(path.join(iconsDir, 'ai.png')).size, mappedTo: ['🎯 Achievement/Target', '💡 Tips', '❓ Help'] },
  'approval.png': { size: fs.statSync(path.join(iconsDir, 'approval.png')).size, mappedTo: ['✅ Success/Check', '👍 Like'] },
  'discount.png': { size: fs.statSync(path.join(iconsDir, 'discount.png')).size, mappedTo: ['💰 Financial/Money'] },
  'the best.png': { size: fs.statSync(path.join(iconsDir, 'the best.png')).size, mappedTo: ['🎉 Celebration/Party', '🎊 Party'] },
  'best.png': { size: fs.statSync(path.join(iconsDir, 'best.png')).size, mappedTo: ['⭐ Rating/Star'] },
  '1st place.png': { size: fs.statSync(path.join(iconsDir, '1st place.png')).size, mappedTo: ['🏆 Trophy', '🥇 1st Place', '🏅 Badge'] },
  '2nd place.png': { size: fs.statSync(path.join(iconsDir, '2nd place.png')).size, mappedTo: ['🥈 2nd Place'] },
  '3rd place.png': { size: fs.statSync(path.join(iconsDir, '3rd place.png')).size, mappedTo: ['🥉 3rd Place'] },
  'trash.png': { size: fs.statSync(path.join(iconsDir, 'trash.png')).size, mappedTo: ['❌ Error/Cross', '🗑️ Delete/Trash'] },
  'injury.png': { size: fs.statSync(path.join(iconsDir, 'injury.png')).size, mappedTo: ['⚠️ Warning'] },
  'subscriptions.png': { size: fs.statSync(path.join(iconsDir, 'subscriptions.png')).size, mappedTo: ['📋 Plans/Clipboard'] },
  'equipment.png': { size: fs.statSync(path.join(iconsDir, 'equipment.png')).size, mappedTo: ['🏋️ Gym/Workout'] },
  'trainee.png': { size: fs.statSync(path.join(iconsDir, 'trainee.png')).size, mappedTo: ['👤 User/Account', '👋 Wave'] },
  'coaches.png': { size: fs.statSync(path.join(iconsDir, 'coaches.png')).size, mappedTo: ['👥 Trainees/Users'] },
  'money.png': { size: fs.statSync(path.join(iconsDir, 'money.png')).size, mappedTo: ['💳 Payment/Credit'] },
};

console.log('\nSuspicious icons based on filename vs meaning mismatch:');
for (const [file, info] of Object.entries(suspicious)) {
  console.log(`\n${file} (${info.size} bytes) → ${info.mappedTo.join(', ')}`);
  console.log('  STATUS: Needs visual inspection - cannot determine from filename alone');
}

// Check if specific icons share the same hash (same visual content)
console.log('\n=== Same-content check for key groups ===');

// Check if 1st, 2nd, 3rd place are different
const p1 = fs.readFileSync(path.join(iconsDir, '1st place.png'));
const p2 = fs.readFileSync(path.join(iconsDir, '2nd place.png'));
const p3 = fs.readFileSync(path.join(iconsDir, '3rd place.png'));
const h1 = crypto.createHash('md5').update(p1).digest('hex');
const h2 = crypto.createHash('md5').update(p2).digest('hex');
const h3 = crypto.createHash('md5').update(p3).digest('hex');
console.log(`1st place.png: ${h1}`);
console.log(`2nd place.png: ${h2}`);
console.log(`3rd place.png: ${h3}`);
console.log(`All different: ${h1 !== h2 && h2 !== h3 && h1 !== h3}`);

// Check save vs other icons
const save = fs.readFileSync(path.join(iconsDir, 'save.png'));
const sub = fs.readFileSync(path.join(iconsDir, 'subscriptions.png'));
const note = fs.readFileSync(path.join(iconsDir, 'notes.png'));
console.log(`\nsave.png vs subscriptions.png same: ${crypto.createHash('md5').update(save).digest('hex') === crypto.createHash('md5').update(sub).digest('hex')}`);
console.log(`save.png vs notes.png same: ${crypto.createHash('md5').update(save).digest('hex') === crypto.createHash('md5').update(note).digest('hex')}`);

// Check the best vs best
const theBest = fs.readFileSync(path.join(iconsDir, 'the best.png'));
const bestImg = fs.readFileSync(path.join(iconsDir, 'best.png'));
console.log(`\nthe best.png vs best.png same: ${crypto.createHash('md5').update(theBest).digest('hex') === crypto.createHash('md5').update(bestImg).digest('hex')}`);

// Check trash vs other
const trash = fs.readFileSync(path.join(iconsDir, 'trash.png'));
console.log(`\ntrash.png hash: ${crypto.createHash('md5').update(trash).digest('hex')}`);