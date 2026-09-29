/**
 * System Chat Service - Integrates system messages into all relevant events
 * Called from controllers when important events occur
 */
const prisma = require('../config/prisma');

async function sendToUser(userId, message, type = 'system', icon = '💪') {
  try {
    const systemMessage = await prisma.systemMessage.create({
      data: { userId, message, type, icon },
    });
    return systemMessage;
  } catch (err) {
    console.error('System chat send error:', err.message);
    return null;
  }
}

async function broadcastToAll(message, type = 'announcement', icon = '📢') {
  try {
    const users = await prisma.user.findMany({ select: { id: true } });
    await prisma.systemMessage.createMany({
      data: users.map(u => ({
        userId: u.id,
        message,
        type,
        icon,
      })),
    });
  } catch (err) {
    console.error('System chat broadcast error:', err.message);
  }
}

async function broadcastToRole(role, message, type = 'announcement', icon = '📢') {
  try {
    const users = await prisma.user.findMany({ where: { role }, select: { id: true } });
    if (users.length === 0) return;
    await prisma.systemMessage.createMany({
      data: users.map(u => ({
        userId: u.id,
        message,
        type,
        icon,
      })),
    });
  } catch (err) {
    console.error('System chat role broadcast error:', err.message);
  }
}

// ================= INTEGRATION HOOKS =================

async function onWeeklySummaryGenerated(userId, role, weekLabel) {
  const title = role === 'coach' ? '📊 الملخص الأسبوعي للكوتش' : '📊 الملخص الأسبوعي';
  const body = role === 'coach'
    ? `الملخص الأسبوعي للفترة ${weekLabel} جاهز. تصفح أداء متدربيك.`
    : `الملخص الأسبوعي للفترة ${weekLabel} جاهز. تعرف على تقدمك!`;
  
  await sendToUser(userId, `${title}\n${body}`, 'weekly_summary', '📊');
}

async function onSubscriptionApproved(userId, packageName) {
  await sendToUser(userId, 
    `✅ **تمت الموافقة على الاشتراك**\nالباقة: ${packageName}\nمرحباً بك في العائلة! 🎉`,
    'subscription_approved', '✅'
  );
}

async function onSubscriptionExpiring(userId, daysLeft, packageName) {
  await sendToUser(userId,
    `⚠️ **الاشتراك على وشك الانتهاء**\nالباقة: ${packageName}\nمتبقي ${daysLeft} أيام. جدد اشتراكك الآن!`,
    'subscription_expiring', '⚠️'
  );
}

async function onCoachAccepted(userId, coachName) {
  await sendToUser(userId,
    `👨‍🏫 **تم قبول طلب الكوتش**\nالكوتش ${coachName} أصبح متاحاً لك الآن!`,
    'coach_accepted', '👨‍🏫'
  );
}

async function onGymAccepted(userId, gymName) {
  await sendToUser(userId,
    `🏋️ **تم ربطك بالجيم**\n${gymName} — يمكنك الآن الاستفادة من خدمات الجيم!`,
    'gym_accepted', '🏋️'
  );
}

async function onPaymentApproved(userId, amount, packageName) {
  await sendToUser(userId,
    `💰 **تم تأكيد الدفع**\nالمبلغ: ${amount} جنيه\nالباقة: ${packageName}`,
    'payment_approved', '💰'
  );
}

async function onNewUpdate(title, body) {
  await broadcastToAll(`📢 **${title}**\n${body}`, 'announcement', '📢');
}

async function onImportantAnnouncement(userId, title, body) {
  await sendToUser(userId, `📢 **${title}**\n${body}`, 'announcement', '📢');
}

async function onWorkoutReminder(userId, daysSinceLastWorkout) {
  await sendToUser(userId,
    `⏰ **تذكير تمرين**\nلم تمارس التمرين منذ ${daysSinceLastWorkout} أيام. حان وقت التمرين! 💪`,
    'workout_reminder', '⏰'
  );
}

module.exports = {
  sendToUser,
  broadcastToAll,
  broadcastToRole,
  onWeeklySummaryGenerated,
  onSubscriptionApproved,
  onSubscriptionExpiring,
  onCoachAccepted,
  onGymAccepted,
  onPaymentApproved,
  onNewUpdate,
  onImportantAnnouncement,
  onWorkoutReminder,
};