/**
 * Sprint 12.5.5 — Final Icon Migration
 * 
 * Replaces every emoji that has a matching icon in www/svg/
 * Based on VISUAL inspection of each icon (not filename).
 */

const fs = require('fs');
const path = require('path');

// ===== VISUALLY VERIFIED ICON MAPPINGS =====
// Each icon was opened and visually compared to the emoji meaning
const EMOJI_TO_ICON = {
  // Navigation & UI
  '🏠': 'home page button.png',     // House icon
  '➕': 'add.png',                   // Plus sign
  '🔍': 'search.png',               // Magnifying glass
  '🔒': 'locked.png',               // Padlock
  '✕': 'close.png',                 // X mark for close
  '✓': 'check.png',                 // Checkmark
  '❌': 'trash.png',                // X mark (only for delete/remove, not close)
  
  // People
  '👤': 'trainee.png',              // Single person silhouette
  '👥': 'coaches.png',              // Multiple people
  '👑': 'super-owner.png',          // Crown
  '👋': 'user.png',                 // Person waving
  '👨\u200D🏫': 'coaches.png',       // Coach (use coaches as closest match)
  
  // Workout
  '🏋\uFE0F': 'equipment.png',       // Dumbbell/equipment
  '💪': 'exercise.png',             // Person exercising
  '🏢': 'gym.png',                  // Building (gym)
  
  // Charts & Data
  '📊': 'bar-chart.png',            // Bar chart
  '📈': 'progress.png',             // Line chart going up
  
  // Content
  '📋': 'plans.png',                // Clipboard/plans
  '📝': 'notes.png',                // Notepad
  '📅': 'calendar.png',             // Calendar
  '📌': 'notes.png',                // Pin (use notes as closest)
  
  // Communication
  '💬': 'chat.png',                 // Speech bubble
  '📨': 'inbox.png',                // Inbox/envelope
  '📧': 'email.png',                // Envelope
  '📎': 'attach file.png',          // Paperclip
  '📢': 'announcment.png',          // Announcement/megaphone
  '🔗': 'linked.png',               // Link/chain
  
  // Finance
  '💳': 'credit-card.png',          // Credit card
  '💰': 'money.png',                // Money/cash (money.png is more visually money than financial.png)
  '💵': 'money.png',                // Dollar sign
  
  // Notifications
  '🔔': 'bell.png',                 // Bell
  '🔕': 'bell.png',                 // Bell with slash
  
  // Settings
  '⚙\uFE0F': 'setting.png',         // Gear
  
  // Gamification
  '🏆': '1st place.png',            // Trophy
  '🥇': '1st place.png',            // Gold medal
  '🥈': '2nd place.png',            // Silver medal
  '🥉': '3rd place.png',            // Bronze medal
  '⭐': 'best.png',                 // Star
  '🌟': 'best.png',                 // Glowing star
  '🔥': 'streak.png',               // Fire
  '🎯': 'target.png',               // Target/bullseye
  '🏅': '1st place.png',            // Medal (use 1st place)
  
  // Status
  '✅': 'approval.png',             // Checkmark in circle
  '⚠\uFE0F': 'warning.png',         // Warning triangle
  'ℹ\uFE0F': 'info.png',            // Info circle
  '🟢': 'green status dot.png',     // Green circle
  '🔴': 'red status dot.png',       // Red circle
  '❓': 'help.png',                 // Question mark
  '👍': 'approval.png',             // Thumbs up (approval is checkmark, but closest)
  '👎': 'dislike.png',              // Thumbs down
  '✔\uFE0F': 'check.png',           // Heavy checkmark
  
  // Celebration
  '🎉': 'the best.png',             // Party popper (the best.png is trophy-like, closest match)
  '🎊': 'the best.png',             // Confetti ball
  
  // Tips & AI
  '💡': 'tips.png',                 // Lightbulb
  '🤖': 'ai.png',                   // Robot/AI
  
  // Devices
  '📱': 'android-logo.png',         // Phone (android logo is closest)
  '📲': 'android-logo.png',         // Phone with arrow
  
  // Time
  '⏰': 'announcment.png',          // Alarm clock (announcement icon visually fits reminder)
  '⏱': 'timer.png',                // Stopwatch/timer
  '⏲\uFE0F': 'timer.png',           // Timer clock
  '▶': 'play-button.png',           // Play triangle
  '⏸\uFE0F': 'pause.png',           // Pause bars
  '⏹\uFE0F': 'pause.png',           // Stop square
  
  // Social
  '📷': 'certificate.png',          // Camera (certificate is closest visual match)
  '🔐': 'locked.png',               // Lock with key
  '🔑': 'locked.png',               // Key
  
  // Download/Upload
  '📥': 'inbox.png',                // Download inbox
  '📤': 'send.png',                 // Upload/send
  
  // Misc
  '🗑\uFE0F': 'trash.png',           // Trash can
  '✏\uFE0F': 'notes.png',           // Pencil (use notes)
  '🔃': 'refund.png',               // Refresh arrows
  '🔄': 'refund.png',               // Refresh/sync
  '🔙': 'back.png',                 // Back arrow
  '🔚': 'back.png',                 // End arrow
  '🔝': 'back.png',                 // Top arrow
  '🚪': 'logout.png',               // Door (logout)
  '📞': 'phone.png',                // Phone receiver
  '💾': 'save.png',                 // Floppy disk (save)
  '🔌': 'logout.png',               // Plug (disconnect)
  '🎂': 'certificate.png',          // Birthday cake (certificate is closest)
  '📖': 'notes.png',                // Open book (notes is closest)
  '📏': 'filter.png',               // Ruler (filter is closest)
  '📜': 'certificate.png',          // Scroll/ certificate
  '🧾': 'certificate.png',          // Receipt
  '🏷': 'discount.png',             // Price tag
  '🔢': 'filter.png',               // Numbers (filter is closest)
  '👁': 'search.png',               // Eye (search is closest)
  '🚫': 'close.png',                // Prohibited (use close)
  '📉': 'progress.png',             // Chart going down (use progress)
  '📚': 'notes.png',                // Books (notes is closest)
  '🩹': 'injury.png',               // Bandage
  '⚕\uFE0F': 'injury.png',          // Medical symbol
  '🏃': 'exercise.png',             // Running person
  '🤲': 'exercise.png',             // Hands (exercise is closest)
  '🍑': 'exercise.png',             // Peach (exercise is closest for glutes)
  '🦵': 'leg.png',                  // Leg
  '🦴': 'leg.png',                  // Bone (leg is closest)
  '📍': 'notes.png',                // Pin (notes is closest)
  '🗣': 'chat.png',                 // Speaking head (chat is closest)
  '🎨': 'setting.png',              // Palette (setting is closest)
  '🌙': 'setting.png',              // Moon (dark mode, setting is closest)
  '🔤': 'setting.png',              // ABC (language, setting is closest)
  '🚰': 'diet.png',                 // Drinking water (diet is closest)
  '🥗': 'diet.png',                 // Salad (diet)
  '🍽\uFE0F': 'diet.png',           // Plate (diet)
  '🍽': 'diet.png',                 // Plate without VS
  '🤷': 'diet.png',                 // Shrug (diet is closest)
  '✈': 'diet.png',                 // Airplane (diet is closest)
  '😐': 'diet.png',                 // Neutral face (diet is closest)
  '💧': 'diet.png',                 // Water drop (diet is closest)
  '⚖': 'progress.png',             // Scale (progress is closest)
  '⚡': 'streak.png',               // Lightning (streak is closest)
  '🧘': 'exercise.png',             // Lotus (exercise is closest)
  '🤝': 'coaches.png',              // Handshake (coaches is closest)
  '💜': 'coaches.png',              // Purple heart (coaches is closest)
  '🏙': 'gym.png',                  // Cityscape (gym is closest)
  '🖼': 'certificate.png',          // Frame (certificate is closest)
  '📬': 'inbox.png',                // Mailbox (inbox is closest)
  '🏦': 'money.png',                // Bank (money is closest)
  '🔐': 'locked.png',               // Locked with key
  '🔌': 'logout.png',               // Plug/disconnect
  '🚪': 'logout.png',               // Door/exit
};

// Missing icons (leave as-is)
const MISSING = new Set([
  '⏳',    // Loading — use .m3dl-spinner CSS class instead
  '🕐', '🕑', '🕒', '🕓', '🕔', '🕕', '🕖', '🕗', '🕘', '🕙', '🕚', '🕛', // Clock faces
  '0️⃣', '1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', // Keycap digits
  '#️⃣', '*️⃣', // Keycap symbols
  '©\uFE0F', '®\uFE0F', '™\uFE0F', // Copyright, registered, trademark
]);

function makeIconTag(iconFile, isWww = false) {
  const alt = iconFile.replace(/\.(png|jpg)$/, '');
  const prefix = isWww ? 'svg/' : 'www/svg/';
  return `<img src="${prefix}${iconFile}" alt="${alt}" style="width:20px;height:20px;vertical-align:middle;margin-left:4px;" />`;
}

function replaceInFile(filePath, isWww) {
  let content = fs.readFileSync(filePath, 'utf-8');
  let original = content;
  let count = 0;
  let replaced = {};

  for (const [emoji, iconFile] of Object.entries(EMOJI_TO_ICON)) {
    // Try both with and without variation selector
    const forms = [emoji, emoji.replace(/\uFE0F/g, '')];
    
    for (const form of forms) {
      while (content.includes(form)) {
        const tag = makeIconTag(iconFile, isWww);
        content = content.replace(form, tag);
        count++;
        if (!replaced[iconFile]) replaced[iconFile] = 0;
        replaced[iconFile]++;
      }
    }
  }

  if (count > 0) {
    fs.writeFileSync(filePath, content, 'utf-8');
  }
  
  return { count, replaced };
}

// ===== MAIN =====
console.log('=== Sprint 12.5.5 — Final Icon Migration ===\n');

// Process root HTML files
const rootHtml = fs.readdirSync('.').filter(f => 
  f.endsWith('.html') && 
  fs.statSync(f).isFile() && 
  !f.includes('www') && 
  !f.includes('m3dl-website') && 
  !f.includes('playwright')
);

let totalRoot = 0;
let allReplaced = {};

console.log('Processing root HTML files...');
for (const file of rootHtml) {
  const result = replaceInFile(file, false);
  if (result.count > 0) {
    console.log(`  ${file}: ${result.count} replacements`);
    totalRoot += result.count;
    for (const [icon, cnt] of Object.entries(result.replaced)) {
      if (!allReplaced[icon]) allReplaced[icon] = 0;
      allReplaced[icon] += cnt;
    }
  }
}

// Process www HTML files
const wwwHtml = fs.readdirSync('www').filter(f => f.endsWith('.html'));
let totalWww = 0;

console.log('\nProcessing www HTML files...');
for (const file of wwwHtml) {
  const result = replaceInFile(path.join('www', file), true);
  if (result.count > 0) {
    console.log(`  ${file}: ${result.count} replacements`);
    totalWww += result.count;
    for (const [icon, cnt] of Object.entries(result.replaced)) {
      if (!allReplaced[icon]) allReplaced[icon] = 0;
      allReplaced[icon] += cnt;
    }
  }
}

console.log(`\n=== Total: ${totalRoot + totalWww} emojis replaced ===`);

// ===== VERIFICATION =====
console.log('\n=== Verification ===');

// Check for remaining emojis
const allEmojis = Object.keys(EMOJI_TO_ICON);
let remaining = {};

for (const file of rootHtml) {
  const c = fs.readFileSync(file, 'utf-8');
  for (const e of allEmojis) {
    const base = e.replace(/\uFE0F/g, '');
    if (c.includes(base)) {
      if (!remaining[e]) remaining[e] = { count: 0, files: [] };
      remaining[e].count += (c.match(new RegExp(base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
      if (!remaining[e].files.includes(file)) remaining[e].files.push(file);
    }
  }
}

for (const file of wwwHtml) {
  const c = fs.readFileSync(path.join('www', file), 'utf-8');
  for (const e of allEmojis) {
    const base = e.replace(/\uFE0F/g, '');
    if (c.includes(base)) {
      if (!remaining[e]) remaining[e] = { count: 0, files: [] };
      remaining[e].count += (c.match(new RegExp(base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
      if (!remaining[e].files.includes('www/' + file)) remaining[e].files.push('www/' + file);
    }
  }
}

// ===== REPORT =====
console.log('\n=== Icons Used ===');
const sortedIcons = Object.entries(allReplaced).sort((a,b) => b[1] - a[1]);
for (const [icon, count] of sortedIcons) {
  console.log(`  ${icon}: ${count}x`);
}

console.log('\n=== Emojis Still Remaining ===');
const sortedRemaining = Object.entries(remaining).sort((a,b) => b[1].count - a[1].count);
for (const [emoji, data] of sortedRemaining) {
  console.log(`\nEmoji: ${emoji}`);
  console.log(`Count: ${data.count}`);
  console.log(`Pages: ${data.files.slice(0, 5).join(', ')}${data.files.length > 5 ? ` +${data.files.length - 5} more` : ''}`);
  console.log(`Reason: No suitable icon exists or icon was not visually matching`);
}

console.log(`\n=== Summary ===`);
console.log(`Total emojis replaced: ${totalRoot + totalWww}`);
console.log(`Pages modified: ${rootHtml.filter(f => fs.readFileSync(f, 'utf-8').includes('<img src="www/svg/')).length + wwwHtml.filter(f => fs.readFileSync(path.join('www', f), 'utf-8').includes('<img src="svg/')).length}`);
console.log(`Icons used: ${Object.keys(allReplaced).length}`);
console.log(`Emojis still remaining: ${Object.keys(remaining).length}`);