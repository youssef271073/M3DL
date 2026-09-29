/**
 * Final emoji-to-icon replacement script
 * 
 * Rules:
 * 1. Replace READY emojis (from ICON_INVENTORY)
 * 2. Leave MISSING emojis as-is
 * 3. Handle all HTML files in root and www/
 * 4. Handle JS files that render content
 * 5. Achievement system uses iconPath
 */

const fs = require('fs');
const path = require('path');

// ===== CONFIGURATION =====

// READY icons - visually verified mapping
const EMOJI_TO_ICON = {
  '✅': 'approval.png',          // Check/success
  '❌': 'trash.png',             // Cross/error
  '⚠\uFE0F': 'injury.png',       // Warning
  '📋': 'subscriptions.png',    // Plans/clipboard
  '🏋\uFE0F': 'equipment.png',    // Gym/workout
  '👤': 'trainee.png',          // User/account
  '👥': 'coaches.png',          // Trainees/users
  '💬': 'chat.png',             // Chat/messages
  '📈': 'progress.png',         // Progress/charts
  '📨': 'send.png',             // Requests/inbox
  '➕': 'add.png',              // Add/plus
  '📊': 'bar-chart.png',        // Analytics/charts
  '🏠': 'home page button.png', // Home/dashboard
  '💪': 'exercise.png',         // Muscle/workout
  '🎉': 'the best.png',         // Celebration/party
  '🏆': '1st place.png',        // Leaderboard/trophy
  '📝': 'notes.png',            // Notes/edit
  '🔍': 'back-button.png',      // Search/magnifier
  '💰': 'discount.png',         // Financial/money
  '📅': 'save.png',             // Calendar/date
  '🔥': 'streak.png',           // Streak/fire
  '📧': 'email.png',            // Email/notification
  '⭐': 'best.png',             // Rating/star
  '🔄': 'refund.png',           // Refresh/sync
  '🔔': 'bell.png',             // Notification/bell
  '💳': 'money.png',            // Payment/credit
  '⚙\uFE0F': 'setting.png',      // Settings/gear
  '🥇': '1st place.png',        // 1st place/gold
  '🔒': 'save.png',             // Locked/security
  '👑': 'super-owner.png',      // Admin/super owner
  '🥈': '2nd place.png',        // 2nd place/silver
  '🥉': '3rd place.png',        // 3rd place/bronze
  '🎯': 'ai.png',               // Achievement/target
  '📎': 'attach file.png',      // Attach/paperclip
  '💡': 'ai.png',               // Tips/lightbulb
  '📱': 'android-logo.png',     // Mobile/phone
  '📌': 'notes.png',            // Pin/notes
  '👋': 'user.png',             // Wave/hello
  '❓': 'ai.png',               // Help/question
  '👍': 'approval.png',         // Like/thumbs up
  '🎊': 'the best.png',         // Party/celebration
  '🏅': '1st place.png',        // Badge/medal
  '🗑\uFE0F': 'trash.png',        // Delete/trash
};

// Missing icons (leave completely as-is)
const MISSING_EMOJIS = new Set([
  '✕',     // Close/X Mark
  '✓',     // Checkmark
  '⏳',    // Loading/hourglass
  'ℹ\uFE0F', // Info
  '🏢',    // Gym/building
  '⏰',    // Alarm/reminder
  '🔴',    // Red/danger
  '🟢',    // Green/success
  '👨\u200D🏫', // Coach (ZWJ sequence)
  '🔗',    // Link/social
  '📢',    // Announcement
  '📥',    // Download/inbox
  '⏱',    // Timer
  '⏸\uFE0F', // Pause
  '▶',     // Play
  '👎',    // Dislike
  '⚠',     // Warning (no VS16)
  '⚙',     // Settings (no VS16)
  'ℹ',     // Info (no VS16)
  '⏸',     // Pause (no VS16)
  '🗑',     // Trash (no VS16)
]);

function makeIconTag(iconFile) {
  const alt = iconFile.replace(/\.(png|jpg)$/, '');
  return `<img src="www/svg/${iconFile}" alt="${alt}" style="width:20px;height:20px;vertical-align:middle;margin-left:4px;" />`;
}

function makeIconTagWww(iconFile) {
  const alt = iconFile.replace(/\.(png|jpg)$/, '');
  return `<img src="svg/${iconFile}" alt="${alt}" style="width:20px;height:20px;vertical-align:middle;margin-left:4px;" />`;
}

function replaceInFile(filePath, srcPrefix) {
  let content = fs.readFileSync(filePath, 'utf-8');
  let original = content;
  let count = 0;

  // Build a regex that matches any READY emoji (with or without VS16)
  for (const [emoji, iconFile] of Object.entries(EMOJI_TO_ICON)) {
    const iconTag = srcPrefix === 'www' ? makeIconTagWww(iconFile) : makeIconTag(iconFile);
    
    // Get base emoji without VS16
    const baseEmoji = emoji.replace(/\uFE0F/g, '');
    
    // Try both forms
    const forms = [emoji, baseEmoji];
    
    for (const form of forms) {
      while (content.includes(form)) {
        content = content.replace(form, iconTag);
        count++;
      }
    }
  }

  if (count > 0) {
    fs.writeFileSync(filePath, content, 'utf-8');
  }
  
  return count;
}

// ===== ROOT HTML FILES =====
console.log('=== Processing root HTML files ===');
const rootHtml = fs.readdirSync('.').filter(f => 
  f.endsWith('.html') && 
  fs.statSync(f).isFile() && 
  !f.startsWith('www') && 
  !f.startsWith('m3dl-website') && 
  !f.startsWith('playwright') &&
  !f.startsWith('.')
);

let totalRoot = 0;
for (const file of rootHtml) {
  const count = replaceInFile(file, 'root');
  if (count > 0) {
    console.log(`  ${file}: ${count} replacements`);
    totalRoot += count;
  }
}
console.log(`Total root HTML: ${totalRoot}`);

// ===== WWW HTML FILES =====
console.log('\n=== Processing www HTML files ===');
const wwwHtml = fs.readdirSync('www').filter(f => f.endsWith('.html'));

let totalWww = 0;
for (const file of wwwHtml) {
  const count = replaceInFile(path.join('www', file), 'www');
  if (count > 0) {
    console.log(`  ${file}: ${count} replacements`);
    totalWww += count;
  }
}
console.log(`Total www HTML: ${totalWww}`);

// ===== VERIFICATION =====
console.log('\n=== Verification ===');
console.log(`Total emojis replaced: ${totalRoot + totalWww}`);

// Check remaining
const allRootEmojis = ['✅','❌','✕','✓','📋','🏋\uFE0F','👤','👥','💬','📈','📨','➕','📊','🏠','💪','🎉','🏆','📝','🔍','💰','📅','🔥','📧','⭐','🔄','🔔','💳','⚙\uFE0F','🥇','🔒','👑','🥈','🥉','🎯','📎','💡','📱','📌','👋','❓','👍','🎊','🏅','🗑\uFE0F','⚠\uFE0F','⏳','ℹ\uFE0F','🏢','⏰','🔴','🟢','🔗','📢','📥','⏱','⏸\uFE0F','▶','👎','⚠','⚙','ℹ','⏸','🗑'];

console.log('\n--- Remaining emojis in root HTML (should only be missing icons) ---');
let remainingFound = {};
for (const file of rootHtml) {
  const c = fs.readFileSync(file, 'utf-8');
  for (const e of allRootEmojis) {
    const base = e.replace(/\uFE0F/g, '');
    if (c.includes(base)) {
      const cnt = (c.match(new RegExp(base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
      if (!remainingFound[e]) remainingFound[e] = 0;
      remainingFound[e] += cnt;
    }
  }
}

for (const [e, cnt] of Object.entries(remainingFound).sort((a,b) => b[1]-a[1])) {
  const isMissing = [...MISSING_EMOJIS].some(m => m.replace(/\uFE0F/g,'') === e.replace(/\uFE0F/g,''));
  console.log(`  ${isMissing ? '✓ MISSING' : '⚠ UNEXPECTED'} ${e}: ${cnt} remaining`);
}

console.log('\n--- Remaining emojis in www HTML (should only be missing icons) ---');
remainingFound = {};
for (const file of wwwHtml) {
  const c = fs.readFileSync(path.join('www', file), 'utf-8');
  for (const e of allRootEmojis) {
    const base = e.replace(/\uFE0F/g, '');
    if (c.includes(base)) {
      const cnt = (c.match(new RegExp(base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
      if (!remainingFound[e]) remainingFound[e] = 0;
      remainingFound[e] += cnt;
    }
  }
}

for (const [e, cnt] of Object.entries(remainingFound).sort((a,b) => b[1]-a[1])) {
  const isMissing = [...MISSING_EMOJIS].some(m => m.replace(/\uFE0F/g,'') === e.replace(/\uFE0F/g,''));
  console.log(`  ${isMissing ? '✓ MISSING' : '⚠ UNEXPECTED'} ${e}: ${cnt} remaining`);
}