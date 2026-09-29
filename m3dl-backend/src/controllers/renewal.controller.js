const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const cacheService = require('../services/cache.service');

/**
 * Renew subscription (one-click using previous package)
 * POST /trainee/renew
 */
const renewSubscription = asyncHandler(async (req, res) => {
  const traineeProfile = await prisma.traineeProfile.findUnique({ where: { userId: req.user.id } });
  if (!traineeProfile) throw new AppError('الملف الشخصي غير موجود', 404, 'NOT_FOUND');

  // Get current/previous subscription
  const currentSub = await prisma.subscription.findFirst({
    where: { traineeId: traineeProfile.id },
    orderBy: { createdAt: 'desc' },
    include: { package: true },
  });
  if (!currentSub) throw new AppError('لا يوجد اشتراك سابق', 404, 'NO_SUBSCRIPTION');

  // Create new subscription
  const startsAt = new Date();
  const endsAt = new Date(startsAt);
  endsAt.setMonth(endsAt.getMonth() + (currentSub.package.months || 1));

  const subscription = await prisma.subscription.create({
    data: {
      traineeId: traineeProfile.id,
      packageId: currentSub.packageId,
      startsAt,
      endsAt,
      isActive: true,
    },
  });

  // Phase 3 — renewed subscription -> gate + dashboards + financial aggregates
  // invalidated AFTER the successful DB commit.
  try {
    await cacheService.invalidatePaymentSubscriptionWrite(traineeProfile.id);
  } catch (cacheErr) {
    console.error('[Phase 3] subscription cache invalidation failed:', cacheErr.message);
  }

  // Notify owner
  const myGym = await prisma.gymTrainee.findFirst({
    where: { traineeId: traineeProfile.id },
    include: { gym: { include: { owner: true } } },
  });
  if (myGym?.gym?.owner) {
    await prisma.chatMessage.create({
      data: {
        senderId: req.user.id,
        receiverId: myGym.gym.owner.id,
        message: `🔄 تجديد الاشتراك\nالمتدرب: ${req.user.name}\nالباقة: ${currentSub.package.name}\nتاريخ الانتهاء: ${endsAt.toLocaleDateString('ar-EG')}`,
        messageType: 'system',
      },
    });
  }

  success(res, { subscription, package: currentSub.package }, 'تم تجديد الاشتراك بنجاح');
});

/**
 * Get trainee subscription status for UI
 * GET /trainee/subscription/status
 */
const getSubscriptionStatus = asyncHandler(async (req, res) => {
  const traineeProfile = await prisma.traineeProfile.findUnique({ where: { userId: req.user.id } });
  if (!traineeProfile) throw new AppError('الملف الشخصي غير موجود', 404, 'NOT_FOUND');

  const subscription = await prisma.subscription.findFirst({
    where: { traineeId: traineeProfile.id },
    orderBy: { createdAt: 'desc' },
    include: { package: true },
  });

  if (!subscription) {
    return success(res, { hasSubscription: false, isExpired: false, status: 'none' }, 'لا يوجد اشتراك');
  }

  const now = new Date();
  const isExpired = !subscription.isActive || subscription.endsAt < now;
  const daysUntilExpiry = Math.ceil((subscription.endsAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  const daysSinceExpired = Math.ceil((now.getTime() - subscription.endsAt.getTime()) / (1000 * 60 * 60 * 24));

  success(res, {
    hasSubscription: true,
    isExpired,
    status: isExpired ? 'expired' : 'active',
    daysUntilExpiry: daysUntilExpiry > 0 ? daysUntilExpiry : 0,
    daysSinceExpired: daysSinceExpired > 0 ? daysSinceExpired : 0,
    subscription,
    package: subscription.package,
    endsAt: subscription.endsAt,
    startsAt: subscription.startsAt,
  }, 'حالة الاشتراك');
});

module.exports = { renewSubscription, getSubscriptionStatus };