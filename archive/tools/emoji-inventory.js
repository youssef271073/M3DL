/**
 * M3DL Emoji Inventory Generator
 * Scans ALL HTML files and produces:
 * 1. ICON_INVENTORY.md — every emoji with count, files, and replacement status
 * 2. MISSING_ICONS.md — only icons that need to be designed
 */
const fs = require('fs');
const path = require('path');

// All emojis known to exist in the project
const emojiList = {
  '🏠': 'Home / Dashboard',
  '👥': 'Trainees / Users',
  '📋': 'Plans / Clipboard',
  '📈': 'Progress / Charts',
  '💬': 'Chat / Messages',
  '📨': 'Requests / Inbox',
  '👤': 'User / Account',
  '🏋️': 'Gym / Workout',
  '📊': 'Analytics / Charts',
  '💰': 'Financial / Money',
  '📧': 'Email / Notification',
  '🏆': 'Leaderboard / Trophy',
  '🔥': 'Streak / Fire',
  '⚙️': 'Settings / Gear',
  '➕': 'Add / Plus',
  '🗑️': 'Delete / Trash',
  '✅': 'Success / Check',
  '❌': 'Error / Fail / X',
  '⚠️': 'Warning',
  'ℹ️': 'Info',
  '🔍': 'Search / Magnifier',
  '📎': 'Attach / Paperclip',
  '📢': 'Announcement',
  '🎉': 'Celebration / Party',
  '⏳': 'Loading / Hourglass',
  '🔄': 'Refresh / Sync',
  '🔔': 'Notification / Bell',
  '📌': 'Pin / Notes',
  '🎯': 'Achievement / Target',
  '💪': 'Muscle / Workout',
  '⭐': 'Rating / Star',
  '🥇': '1st Place / Gold',
  '🥈': '2nd Place / Silver',
  '🥉': '3rd Place / Bronze',
  '🚀': 'AI / Smart',
  '💡': 'Tips / Lightbulb',
  '📝': 'Notes / Edit',
  '🔒': 'Locked / Security',
  '🔓': 'Unlocked',
  '👑': 'Admin / Super Owner',
  '🎖️': 'Medal / Badge',
  '📅': 'Calendar / Date',
  '📩': 'Incoming Message',
  '❤️': 'Like / Favorite',
  '✔️': 'Check / Verified',
  '🔴': 'Red / Danger',
  '🟢': 'Green / Success',
  '🟡': 'Yellow / Warning',
  '🔵': 'Blue / Info',
  '⏱': 'Timer',
  '⏸️': 'Pause',
  '▶': 'Play',
  '⬅️': 'Back / Left Arrow',
  '➡️': 'Forward / Right Arrow',
  '🔽': 'Down Arrow',
  '🔼': 'Up Arrow',
  '❓': 'Help / Question',
  '👋': 'Wave / Hello',
  '🙏': 'Please / Thanks',
  '👍': 'Like / Thumbs Up',
  '👎': 'Dislike',
  '🎊': 'Confetti',
  '🎈': 'Celebration',
  '📱': 'Mobile / Phone',
  '💻': 'Computer',
  '☀️': 'Sun / Light Mode',
  '🌙': 'Moon / Dark Mode',
  '✕': 'Close / X Mark',
  '✓': 'Checkmark',
  '📥': 'Download / Inbox',
  '📤': 'Upload / Outbox',
  '🔗': 'Link / Social',
  '🧑‍🏫': 'Coach / Trainer',
  '💳': 'Payment / Credit',
  '🏢': 'Gym / Building',
  '⏰': 'Alarm / Reminder',
  '👨‍🏫': 'Coach',
  '🎖️': 'Badge',
  '💀': 'Dead / Error',
};

// Icon library mapping (www/svg/ files)
const iconLibrary = {
  'home page button.png': ['🏠'],
  'coaches.png': ['👥'],
  'plans.png': ['📋'],
  'progress.png': ['📈'],
  'chat.png': ['💬'],
  'user.png': ['👤', '👋'],
  'dumbbell.png': ['🏋️', '💪'],
  'bar-chart.png': ['📊'],
  'money.png': ['💰', '💳'],
  'financial.png': ['💰'],
  'bell.png': ['🔔'],
  'setting.png': ['⚙️'],
  'add.png': ['➕'],
  'trash.png': ['🗑️', '❌'],
  'approval.png': ['✅', '👍'],
  'best.png': ['⭐', '⚠️', '🎖️'],
  'the best.png': ['🎉', '🏆'],
  'back-button.png': ['🔍', '⬅️'],
  'attach file.png': ['📎'],
  'send.png': ['📨', '📩'],
  'save.png': ['🔒', '📅', '📌', '📝'],
  'notes.png': ['📝', '📌'],
  'refund.png': ['🔄'],
  'streak.png': ['🔥'],
  '1st place.png': ['🥇', '🏆'],
  '2nd place.png': ['🥈'],
  '3rd place.png': ['🥉'],
  'ai.png': ['🚀', '🎯', '💡', '❓'],
  'subscriptions.png': ['📋'],
  'discount.png': ['💰'],
  'exercise.png': ['💪'],
  'equipment.png': ['🏋️'],
  'super-owner.png': ['👑'],
  'trainee.png': ['👤'],
  'android-logo.png': ['📱'],
  'email.png': ['📧'],
  'back.png': ['⬅️'],
  'injury.png': ['⚠️'],
};

// Build reverse map: emoji -> icon filename
const emojiToIcon = {};
Object.keys(iconLibrary).forEach(icon => {
  iconLibrary[icon].forEach(emoji => {
    emojiToIcon[emoji] = icon;
  });
});

// Category groupings
const categoryGroups = {
  '🏠': 'Navigation', '⬅️': 'Navigation', '➡️': 'Navigation',
  '🔽': 'Navigation', '🔼': 'Navigation',
  '👥': 'People', '👤': 'People', '👋': 'People', '👨‍🏫': 'People',
  '🧑‍🏫': 'People', '👑': 'People',
  '📋': 'Content', '📝': 'Content', '📌': 'Content', '📅': 'Content',
  '📈': 'Charts', '📊': 'Charts', '📉': 'Charts',
  '💬': 'Chat', '📨': 'Chat', '📩': 'Chat', '📎': 'Chat', '🔍': 'Chat',
  '🔔': 'Notifications', '📢': 'Notifications', '⏰': 'Notifications',
  '💰': 'Finance', '💳': 'Finance', '📧': 'Finance',
  '🏆': 'Gamification', '🥇': 'Gamification', '🥈': 'Gamification',
  '🥉': 'Gamification', '🔥': 'Gamification', '🎯': 'Gamification',
  '⭐': 'Gamification', '🎖️': 'Gamification',
  '✅': 'Status', '❌': 'Status', '⚠️': 'Status', 'ℹ️': 'Status',
  '✔️': 'Status', '🔴': 'Status', '🟢': 'Status', '🟡': 'Status',
  '🔵': 'Status', '⚪': 'Status', '✕': 'Status', '✓': 'Status',
  '💪': 'Workout', '🏋️': 'Workout', '⏱': 'Workout', '⏸️': 'Workout',
  '▶': 'Workout', '🚀': 'Workout',
  '⚙️': 'System', '🔄': 'System', '⏳': 'System', '🔒': 'System',
  '🔓': 'System', '❓': 'System', '💀': 'System',
  '➕': 'Actions', '🗑️': 'Actions', '📥': 'Actions', '📤': 'Actions',
  '🎉': 'Celebration', '🎊': 'Celebration', '🎈': 'Celebration',
  '❤️': 'Social', '👍': 'Social', '👎': 'Social', '🙏': 'Social',
  '🔗': 'Social',
  '📱': 'Devices', '💻': 'Devices',
  '☀️': 'Theme', '🌙': 'Theme',
  '💡': 'Tips', '🏢': 'Gym',
};

// Scan all HTML files
const htmlFiles = fs.readdirSync('.').filter(f => f.endsWith('.html'));
const results = {};
let totalCount = 0;

htmlFiles.forEach(file => {
  try {
    const content = fs.readFileSync(file, 'utf8');
    Object.keys(emojiList).forEach(emoji => {
      let count = 0;
      let pos = 0;
      while ((pos = content.indexOf(emoji, pos)) !== -1) { count++; pos += emoji.length; }
      if (count > 0) {
        totalCount += count;
        if (!results[emoji]) results[emoji] = { name: emojiList[emoji], count: 0, files: {} };
        results[emoji].count += count;
        results[emoji].files[file] = (results[emoji].files[file] || 0) + count;
      }
    });
  } catch(e) {}
});

const readyItems = [];
const missingItems = [];
const sortedEmojis = Object.keys(results).sort((a,b) => results[b].count - results[a].count);

// ============ ICON_INVENTORY.md ============
let md = '# M3DL Complete Icon Inventory\n\n';
md += '**Date:** 2026-07-17\n\n';
md += '## Summary\n\n';
md += '| Metric | Value |\n';
md += '|--------|-------|\n';
md += '| Total emoji instances | ' + totalCount + ' |\n';
md += '| Unique emojis | ' + sortedEmojis.length + ' |\n';
md += '| HTML files scanned | ' + htmlFiles.length + ' |\n';
md += '| Ready for replacement | ' + sortedEmojis.filter(e => emojiToIcon[e]).length + ' |\n';
md += '| Missing icons | ' + sortedEmojis.filter(e => !emojiToIcon[e]).length + ' |\n\n';

md += '## Complete Inventory\n\n';
md += '| # | Emoji | Name | Count | Status | Icon File | Category |\n';
md += '|---|------|------|-------|--------|-----------|----------|\n';

sortedEmojis.forEach((emoji, i) => {
  const r = results[emoji];
  const hasIcon = emojiToIcon[emoji];
  const status = hasIcon ? '✅ READY' : '❌ MISSING';
  const iconFile = hasIcon || '—';
  const category = categoryGroups[emoji] || 'Other';
  md += '| ' + (i+1) + ' | ' + emoji + ' | ' + r.name + ' | ' + r.count + ' | ' + status + ' | ' + iconFile + ' | ' + category + ' |\n';
  
  if (hasIcon) {
    readyItems.push({ emoji, name: r.name, count: r.count, icon: hasIcon, files: Object.keys(r.files) });
  } else {
    missingItems.push({ emoji, name: r.name, count: r.count, files: Object.keys(r.files) });
  }
});

md += '\n## Per-File Breakdown\n\n';
htmlFiles.sort().forEach(file => {
  let found = [];
  Object.keys(results).forEach(emoji => {
    if (results[emoji].files[file]) {
      found.push(emoji + ' (' + results[emoji].files[file] + 'x)');
    }
  });
  if (found.length) {
    md += '### ' + file + ' (' + found.length + ' unique)\n';
    found.forEach(f => md += '- ' + f + '\n');
    md += '\n';
  }
});

fs.writeFileSync('ICON_INVENTORY.md', md);
console.log('✅ ICON_INVENTORY.md generated — ' + sortedEmojis.length + ' emojis, ' + readyItems.length + ' ready, ' + missingItems.length + ' missing');

// ============ MISSING_ICONS.md ============
const categoryOrder = ['Workout', 'Gamification', 'Notifications', 'Chat', 'Status', 'Navigation', 'People', 'Charts', 'Finance', 'Content', 'Actions', 'System', 'Celebration', 'Social', 'Devices', 'Theme', 'Tips', 'Gym', 'Other'];

let md2 = '# Missing Icons Report\n\n';
md2 += '**Date:** 2026-07-17\n\n';
md2 += '## Summary\n\n';
md2 += '**' + missingItems.length + ' icons** are missing from the project icon library (`www/svg/`).\n\n';
md2 += 'These must be designed and added before Sprint 12.5.3 (emoji replacement).\n\n';
md2 += '| # | Emoji | Name | Count | Category | Files (top 5) |\n';
md2 += '|---|------|------|-------|----------|---------------|\n';

missingItems.sort((a,b) => b.count - a.count).forEach((item, i) => {
  const cat = categoryGroups[item.emoji] || 'Other';
  md2 += '| ' + (i+1) + ' | ' + item.emoji + ' | ' + item.name + ' | ' + item.count + ' | ' + cat + ' | ' + item.files.slice(0, 5).join(', ') + ' |\n';
});

md2 += '\n## By Category\n\n';
categoryOrder.forEach(cat => {
  const relevant = missingItems.filter(m => (categoryGroups[m.emoji] || 'Other') === cat);
  if (relevant.length) {
    md2 += '### ' + cat + ' (' + relevant.length + ')\n\n';
    relevant.forEach(r => {
      md2 += '- ' + r.emoji + ' **' + r.name + '** (' + r.count + 'x) — Files: ' + r.files.slice(0, 3).join(', ') + '\n';
    });
    md2 += '\n';
  }
});

// Achievement-specific icons
const achievementIcons = ['🎯', '🏆', '🥇', '🥈', '🥉', '🎖️', '🔥', '⭐'];
const missingAchievement = missingItems.filter(m => achievementIcons.includes(m.emoji));
md2 += '### Achievement Icons Specific Audit\n\n';
md2 += 'The achievement system requires these icons:\n\n';
achievementIcons.forEach(icon => {
  const has = emojiToIcon[icon];
  const missing = missingItems.find(m => m.emoji === icon);
  md2 += '- ' + icon + ' **' + emojiList[icon] + '** — ' + (has ? '✅ Exists: ' + has : '❌ MISSING') + '\n';
});
md2 += '\n';
// Check if achievement-detail page has custom icons
try {
  const achContent = fs.readFileSync('trainee-achievement-details.html', 'utf8');
  const achMatches = achContent.match(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu) || [];
  const uniqueAch = [...new Set(achMatches)];
  md2 += '### Custom Achievement Emojis in trainee-achievement-details.html\n\n';
  md2 += uniqueAch.map(e => '- ' + e + ' ' + (emojiList[e] || 'Unknown') + (emojiToIcon[e] ? ' ✅ Exists: ' + emojiToIcon[e] : ' ❌ MISSING')).join('\n');
  md2 += '\n\n';
} catch(e) {}

fs.writeFileSync('MISSING_ICONS.md', md2);
console.log('✅ MISSING_ICONS.md generated — ' + missingItems.length + ' missing icons documented');