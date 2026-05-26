const prisma = require('../config/prisma');

function addMonths(date, months) {
  const result = new Date(date);
  result.setMonth(result.getMonth() + months);
  return result;
}

async function getActiveSubscriptionForTrainee(traineeId) {
  const subscription = await prisma.subscription.findFirst({
    where: { traineeId, isActive: true },
    orderBy: { createdAt: 'desc' },
    include: { package: true },
  });

  if (!subscription) return null;

  const now = new Date();
  const isExpired = subscription.endsAt <= now;

  if (isExpired) {
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: { isActive: false },
    });
    return null;
  }

  return subscription;
}

async function traineeHasActiveSubscription(traineeId) {
  const subscription = await getActiveSubscriptionForTrainee(traineeId);
  return !!subscription;
}

async function getSubscriptionStatusForTrainee(traineeId) {
  const subscription = await getActiveSubscriptionForTrainee(traineeId);

  const pendingRequest = await prisma.paymentRequest.findFirst({
    where: { traineeId, status: 'pending' },
    orderBy: { createdAt: 'desc' },
    include: { package: true },
  });

  return {
    subscription,
    pendingRequest,
    status: {
      hasActiveSubscription: !!subscription,
      hasPendingPayment: !!pendingRequest,
      isExpired: !subscription,
    },
  };
}

async function deactivateActiveSubscriptionsForTrainee(traineeId) {
  return prisma.subscription.updateMany({
    where: { traineeId, isActive: true },
    data: { isActive: false },
  });
}

async function createSubscriptionForPaymentRequest({ traineeId, packageId, package: pkg }) {
  const startsAt = new Date();
  const endsAt = addMonths(startsAt, pkg?.months || 1);

  await deactivateActiveSubscriptionsForTrainee(traineeId);

  return prisma.subscription.create({
    data: {
      traineeId,
      packageId,
      startsAt,
      endsAt,
      isActive: true,
    },
    include: { package: true },
  });
}

module.exports = {
  getActiveSubscriptionForTrainee,
  traineeHasActiveSubscription,
  getSubscriptionStatusForTrainee,
  deactivateActiveSubscriptionsForTrainee,
  createSubscriptionForPaymentRequest,
};