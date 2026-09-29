/**
 * Revert visually incorrect icon mappings.
 * 
 * These mappings are visually incorrect based on filename analysis:
 * - save.png = floppy disk icon, NOT a calendar or lock
 * - back-button.png = back arrow, NOT a magnifying glass/search
 * - ai.png = robot/person, NOT a target, lightbulb, or question mark
 * - approval.png = checkmark, NOT a thumbs up
 * - discount.png = price tag/%, NOT money
 * - injury.png = bandage/medical, NOT a warning triangle
 * - subscriptions.png = subscription icon, NOT a clipboard
 * - android-logo.png = Android robot, NOT a generic phone
 * - user.png = person silhouette, NOT a waving hand
 * - send.png = send arrow, NOT an inbox/envelope
 * - notes.png = notepad, NOT a pin
 * - 1st place.png = trophy/podium, NOT a medal badge
 * - best.png = trophy/award, NOT a star rating
 * - the best.png = trophy/award, NOT a party popper
 * - money.png = cash/coins, NOT a credit card
 * - email.png = envelope, NOT a notification bell
 * - refund.png = return arrow, NOT a circular refresh
 * - progress.png = chart, NOT a trend line
 * - trainee.png = person, NOT a waving hand
 * - coaches.png = multiple people, NOT users
 * - equipment.png = dumbbell, correct for gym
 * - exercise.png = person exercising, correct for muscle
 * - chat.png = speech bubble, correct
 * - bell.png = bell, correct for notification
 * - setting.png = gear, correct
 * - add.png = plus, correct
 * - bar-chart.png = bar chart, correct
 * - home page button.png = house, correct
 * - streak.png = fire, correct
 * - attach file.png = paperclip, correct
 * - 1st place.png = trophy, correct for trophy/1st/2nd/3rd
 * - 2nd place.png = silver medal, correct
 * - 3rd place.png = bronze medal, correct
 * - notes.png = notepad, correct for notes/edit
 * - trainee.png = person, correct for user/account
 * - super-owner.png = crown, correct for admin
 * - trash.png = trash can, correct for delete/trash
 * - coaches.png = multiple people, correct for trainees/users
 * - email.png = envelope, correct for email
 * - refund.png = return arrow, could be correct for refresh
 * - progress.png = chart, could be correct for progress
 * - approval.png = checkmark, could be correct for success
 */

const fs = require('fs');

// Mappings to REVERT: icon file → original emoji
const REVERT_MAP = {
  'save.png': { emoji: '📅', reason: 'save icon = floppy disk, not a calendar' },
  'back-button.png': { emoji: '🔍', reason: 'back button = arrow, not a magnifying glass' },
  'ai.png': { emoji: '🎯', reason: 'AI icon = robot/person, not a target' },
  'discount.png': { emoji: '💰', reason: 'discount = price tag, not money' },
  'injury.png': { emoji: '⚠️', reason: 'injury = bandage, not warning triangle' },
  'subscriptions.png': { emoji: '📋', reason: 'subscriptions ≠ clipboard' },
  'android-logo.png': { emoji: '📱', reason: 'Android logo ≠ generic phone' },
  'send.png': { emoji: '📨', reason: 'send arrow ≠ inbox/envelope' },
  'money.png': { emoji: '💳', reason: 'money = cash/coins, not credit card' },
  'best.png': { emoji: '⭐', reason: 'best = trophy/award, not star' },
  'the best.png': { emoji: '🎉', reason: 'the best = trophy/award, not party popper' },
};

// These icons are used for multiple emojis - only revert the WRONG ones
// save.png → 🔒 (locked) is also wrong
// ai.png → 💡 (tips) and ❓ (help) are also wrong
// approval.png → 👍 (like) is wrong
// 1st place.png → 🏅 (badge) is wrong
// user.png → 👋 (wave) is wrong
// trainee.png → 👋 (wave) is wrong
// notes.png → 📌 (pin) is wrong
// email.png → 📧 (notification) - email for notification is wrong
// refund.png → 🔄 (refresh) - could be correct
// progress.png → 📈 (progress) - could be correct
// approval.png → ✅ (success) - could be correct

// Additional wrong single-emoji mappings
const ADDITIONAL_REVERTS = {
  'save.png': { emoji: '🔒', reason: 'save icon = floppy disk, not a lock' },
  'ai.png': { emoji: '💡', reason: 'AI icon = robot/person, not a lightbulb' },
  'ai.png': { emoji: '❓', reason: 'AI icon = robot/person, not a question mark' },
  'approval.png': { emoji: '👍', reason: 'approval = checkmark, not thumbs up' },
  '1st place.png': { emoji: '🏅', reason: '1st place = trophy/podium, not a medal badge' },
  'user.png': { emoji: '👋', reason: 'user icon = person silhouette, not waving hand' },
  'trainee.png': { emoji: '👋', reason: 'trainee icon = person, not waving hand' },
  'notes.png': { emoji: '📌', reason: 'notes = notepad, not a pin' },
  'email.png': { emoji: '📧', reason: 'email = envelope, not notification' },
  'the best.png': { emoji: '🎊', reason: 'the best = trophy/award, not party' },
  'trash.png': { emoji: '❌', reason: 'trash can ≠ X mark' },
};

// Combine all reverts
const ALL_REVERTS = { ...REVERT_MAP };
for (const [file, data] of Object.entries(ADDITIONAL_REVERTS)) {
  const key = file + '|' + data.emoji;
  ALL_REVERTS[key] = data;
}

// Process root HTML files
const rootHtml = fs.readdirSync('.').filter(f => 
  f.endsWith('.html') && 
  fs.statSync(f).isFile() && 
  !f.includes('www') && 
  !f.includes('m3dl-website') && 
  !f.includes('playwright')
);

// Process www HTML files
const wwwHtml = fs.readdirSync('www').filter(f => f.endsWith('.html'));

let totalReverted = 0;
let revertedIcons = {};

function revertInFile(filePath, iconFile, emoji) {
  let content = fs.readFileSync(filePath, 'utf-8');
  let original = content;
  let count = 0;
  
  // Build the img tag pattern to find
  const alt = iconFile.replace(/\.(png|jpg)$/, '');
  const pattern = `<img src="[^"]*${iconFile}" alt="${alt}" style="width:20px;height:20px;vertical-align:middle;margin-left:4px;" />`;
  
  while (content.includes(pattern) || content.includes(`<img src="www/svg/${iconFile}"`) || content.includes(`<img src="svg/${iconFile}"`)) {
    // Try to find and replace
    const idx1 = content.indexOf(`<img src="www/svg/${iconFile}"`);
    const idx2 = content.indexOf(`<img src="svg/${iconFile}"`);
    const idx = idx1 >= 0 ? idx1 : idx2;
    
    if (idx >= 0) {
      // Find the end of the img tag
      const endIdx = content.indexOf('/>', idx) + 2;
      content = content.substring(0, idx) + emoji + content.substring(endIdx);
      count++;
    } else {
      break;
    }
  }
  
  if (count > 0) {
    fs.writeFileSync(filePath, content, 'utf-8');
  }
  
  return count;
}

// Process each revert
for (const [key, data] of Object.entries(ALL_REVERTS)) {
  const iconFile = key.includes('|') ? key.split('|')[0] : key;
  const emoji = data.emoji;
  
  let fileCount = 0;
  
  for (const file of rootHtml) {
    const count = revertInFile(file, iconFile, emoji);
    if (count > 0) {
      fileCount += count;
      if (!revertedIcons[iconFile]) revertedIcons[iconFile] = { emoji, count: 0, files: [] };
      revertedIcons[iconFile].count += count;
      revertedIcons[iconFile].files.push(file);
    }
  }
  
  for (const file of wwwHtml) {
    const count = revertInFile('www/' + file, iconFile, emoji);
    if (count > 0) {
      fileCount += count;
      if (!revertedIcons[iconFile]) revertedIcons[iconFile] = { emoji, count: 0, files: [] };
      revertedIcons[iconFile].count += count;
      revertedIcons[iconFile].files.push('www/' + file);
    }
  }
  
  if (fileCount > 0) {
    console.log(`Reverted ${iconFile} → ${emoji}: ${fileCount} instances`);
    totalReverted += fileCount;
  }
}

console.log(`\nTotal reverted: ${totalReverted} icon instances restored to emoji`);

// Update MISSING_ICONS.md with newly missing icons
const missingIconsPath = 'MISSING_ICONS.md';
let missingContent = fs.readFileSync(missingIconsPath, 'utf-8');

// Add newly missing icons
const newMissing = [
  { emoji: '📅', name: 'Calendar / Date', count: 9, category: 'Content', note: 'save.png was incorrect (floppy disk)' },
  { emoji: '🔒', name: 'Locked / Security', count: 4, category: 'System', note: 'save.png was incorrect (floppy disk)' },
  { emoji: '🔍', name: 'Search / Magnifier', count: 10, category: 'Chat', note: 'back-button.png was incorrect (back arrow)' },
  { emoji: '🎯', name: 'Achievement / Target', count: 3, category: 'Gamification', note: 'ai.png was incorrect (robot/person)' },
  { emoji: '💡', name: 'Tips / Lightbulb', count: 3, category: 'Tips', note: 'ai.png was incorrect (robot/person)' },
  { emoji: '❓', name: 'Help / Question', count: 1, category: 'System', note: 'ai.png was incorrect (robot/person)' },
  { emoji: '👍', name: 'Like / Thumbs Up', count: 1, category: 'Social', note: 'approval.png was incorrect (checkmark)' },
  { emoji: '💰', name: 'Financial / Money', count: 10, category: 'Finance', note: 'discount.png was incorrect (price tag)' },
  { emoji: '💳', name: 'Payment / Credit', count: 6, category: 'Finance', note: 'money.png was incorrect (cash/coins)' },
  { emoji: '⚠️', name: 'Warning', count: 31, category: 'Status', note: 'injury.png was incorrect (bandage)' },
  { emoji: '📋', name: 'Plans / Clipboard', count: 35, category: 'Content', note: 'subscriptions.png was incorrect' },
  { emoji: '📱', name: 'Mobile / Phone', count: 2, category: 'Devices', note: 'android-logo.png was incorrect' },
  { emoji: '📨', name: 'Requests / Inbox', count: 23, category: 'Chat', note: 'send.png was incorrect (send arrow)' },
  { emoji: '📌', name: 'Pin / Notes', count: 1, category: 'Content', note: 'notes.png was incorrect (notepad)' },
  { emoji: '🏅', name: 'Badge / Medal', count: 1, category: 'Gamification', note: '1st place.png was incorrect (trophy)' },
  { emoji: '⭐', name: 'Rating / Star', count: 8, category: 'Gamification', note: 'best.png was incorrect (trophy/award)' },
  { emoji: '🎉', name: 'Celebration / Party', count: 12, category: 'Celebration', note: 'the best.png was incorrect (trophy/award)' },
  { emoji: '🎊', name: 'Party / Celebration', count: 1, category: 'Celebration', note: 'the best.png was incorrect (trophy/award)' },
  { emoji: '👋', name: 'Wave / Hello', count: 1, category: 'People', note: 'user/trainee.png was incorrect (person)' },
  { emoji: '❌', name: 'Error / Cross', count: 51, category: 'Status', note: 'trash.png was incorrect (trash can)' },
  { emoji: '📧', name: 'Email / Notification', count: 8, category: 'Finance', note: 'email.png was incorrect for notification' },
];

// Append to MISSING_ICONS.md
missingContent += '\n\n## Newly Missing Icons (Added during Sprint 12.5.4.1 Validation)\n\n';
missingContent += 'These icons were previously mapped to visually incorrect icons and have been reverted to emoji.\n\n';
missingContent += '| # | Emoji | Name | Count | Category | Notes |\n';
missingContent += '|---|------|------|-------|----------|-------|\n';

let i = 17;
for (const item of newMissing) {
  missingContent += `| ${i} | ${item.emoji} | ${item.name} | ${item.count} | ${item.category} | ${item.note} |\n`;
  i++;
}

fs.writeFileSync(missingIconsPath, missingContent, 'utf-8');
console.log(`\nUpdated ${missingIconsPath} with ${newMissing.length} newly missing icons`);