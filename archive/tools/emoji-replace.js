const fs = require('fs');
const path = require('path');

// READY icons from ICON_INVENTORY
const emojiMap = {
  '\u2705': 'approval.png',          // ✅ Success
  '\u274C': 'trash.png',             // ❌ Error
  '\uD83D\uDCCB': 'subscriptions.png', // 📋 Plans
  '\uD83C\uDFCB\uFE0F': 'equipment.png', // 🏋️ Gym
  '\uD83D\uDC64': 'trainee.png',       // 👤 User
  '\uD83D\uDC65': 'coaches.png',       // 👥 Trainees
  '\uD83D\uDCAC': 'chat.png',          // 💬 Chat
  '\uD83D\uDCC8': 'progress.png',      // 📈 Progress
  '\uD83D\uDCE8': 'send.png',          // 📨 Requests
  '\u2795': 'add.png',                // ➕ Add
  '\uD83D\uDCCA': 'bar-chart.png',     // 📊 Analytics
  '\uD83C\uDFE0': 'home page button.png', // 🏠 Home
  '\uD83D\uDCAA': 'exercise.png',      // 💪 Muscle
  '\uD83C\uDF89': 'the best.png',      // 🎉 Celebration
  '\uD83C\uDFC6': '1st place.png',     // 🏆 Trophy
  '\uD83D\uDCDD': 'notes.png',         // 📝 Notes
  '\uD83D\uDD0D': 'back-button.png',   // 🔍 Search
  '\uD83D\uDCB0': 'discount.png',      // 💰 Financial
  '\uD83D\uDCC5': 'save.png',          // 📅 Calendar
  '\uD83D\uDD25': 'streak.png',        // 🔥 Streak
  '\uD83D\uDCE7': 'email.png',         // 📧 Email
  '\u2B50': 'best.png',                // ⭐ Rating
  '\uD83D\uDD04': 'refund.png',        // 🔄 Refresh
  '\uD83D\uDD14': 'bell.png',          // 🔔 Notification
  '\uD83D\uDCB3': 'money.png',         // 💳 Payment
  '\u2699\uFE0F': 'setting.png',       // ⚙️ Settings
  '\uD83E\uDD47': '1st place.png',     // 🥇 1st Place
  '\uD83D\uDD12': 'save.png',          // 🔒 Locked
  '\uD83D\uDC51': 'super-owner.png',   // 👑 Admin
  '\uD83E\uDD48': '2nd place.png',     // 🥈 2nd Place
  '\uD83E\uDD49': '3rd place.png',     // 🥉 3rd Place
  '\uD83C\uDFAF': 'ai.png',            // 🎯 Achievement
  '\uD83D\uDCCE': 'attach file.png',   // 📎 Attach
  '\uD83D\uDCA1': 'ai.png',            // 💡 Tips
  '\uD83D\uDCF1': 'android-logo.png',  // 📱 Mobile
  '\uD83D\uDCCC': 'notes.png',         // 📌 Pin
  '\uD83D\uDC4B': 'user.png',          // 👋 Wave
  '\u2753': 'ai.png',                  // ❓ Help
  '\uD83D\uDC4D': 'approval.png',      // 👍 Like
  '\uD83C\uDF8A': 'the best.png',      // 🎊 Party
  '\uD83C\uDFC5': '1st place.png',     // 🏅 Badge
  '\uD83D\uDDD1\uFE0F': 'trash.png',   // 🗑️ Delete/trash
};

// Missing icons (LEAVE AS-IS)
const missingSet = new Set([
  '\u2715',   // ✕ Close
  '\u2713',   // ✓ Checkmark
  '\u23F3',   // ⏳ Loading
  '\u2139\uFE0F', // ℹ️ Info
  '\uD83C\uDFE2', // 🏢 Gym/Building
  '\u23F0',   // ⏰ Alarm
  '\uD83D\uDD34', // 🔴 Red
  '\uD83D\uDFE2', // 🟢 Green
  '\uD83D\uDC68\u200D\uD83C\uDFEB', // 👨‍🏫 Coach
  '\uD83D\uDD17', // 🔗 Link
  '\uD83D\uDCE2', // 📢 Announcement
  '\uD83D\uDCE5', // 📥 Download
  '\u23F1',   // ⏱ Timer
  '\u23F8\uFE0F', // ⏸️ Pause
  '\u25B6',   // ▶ Play
  '\uD83D\uDC4E', // 👎 Dislike
]);

// Additional missing variants
const missingSetNoVS = new Set([
  '\u23F8',   // ⏸ (without variation selector)
  '\u2699',   // ⚙ (without variation selector)
  '\u2139',    // ℹ (without variation selector)
]);

// Variation selector character
const VS16 = '\uFE0F';

// Root HTML files (not in www/)
const rootDir = '.';
const htmlFiles = fs.readdirSync(rootDir).filter(f => f.endsWith('.html') && fs.statSync(path.join(rootDir, f)).isFile());

let totalReplaced = 0;
let filesWithChanges = [];

for (const file of htmlFiles) {
  const filePath = path.join(rootDir, file);
  let content = fs.readFileSync(filePath, 'utf-8');
  let newContent = content;
  let fileCount = 0;

  // For each emoji-to-icon mapping
  for (const [emoji, iconFile] of Object.entries(emojiMap)) {
    // Get the base emoji (without variation selector)
    const baseEmoji = emoji.replace(VS16, '');
    
    // Try multiple forms: with and without VS16
    const forms = [emoji, baseEmoji];
    
    for (const form of forms) {
      while (newContent.includes(form)) {
        const alt = iconFile.replace('.png', '').replace('.jpg', '');
        const iconTag = `<img src="www/svg/${iconFile}" alt="${alt}" style="width:20px;height:20px;vertical-align:middle;margin-left:4px;" />`;
        newContent = newContent.replace(form, iconTag);
        fileCount++;
        totalReplaced++;
      }
    }
  }

  if (fileCount > 0) {
    fs.writeFileSync(filePath, newContent, 'utf-8');
    filesWithChanges.push({ file, count: fileCount });
    console.log(`${file}: ${fileCount} emojis replaced`);
  }
}

console.log('\n--- Summary ---');
console.log(`Total files modified: ${filesWithChanges.length}`);
console.log(`Total emojis replaced: ${totalReplaced}`);

// Check for remaining emojis (just specific ones)
console.log('\n--- Checking for remaining emojis ---');
for (const file of htmlFiles) {
  const filePath = path.join(rootDir, file);
  const content = fs.readFileSync(filePath, 'utf-8');
  
  // Track which emojis remain
  for (const [emoji, iconFile] of Object.entries(emojiMap)) {
    const baseEmoji = emoji.replace(VS16, '');
    if (content.includes(baseEmoji)) {
      const count = (content.match(new RegExp(baseEmoji.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
      console.log(`  ${file}: ${emoji} (${iconFile}) - ${count} remaining`);
    }
  }
}