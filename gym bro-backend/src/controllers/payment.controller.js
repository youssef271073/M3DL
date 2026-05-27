const prisma = require('../config/prisma');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { successWithClientFields } = require('../utils/clientResponse');
const { getTraineeProfileForUser } = require('../utils/access');
const { getSubscriptionStatusForTrainee } = require('../services/subscription.service');

const normalizeString = (v) => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s || null;
};

const normalizeNumber = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
};

const addMonths = (date, months) => {
  const result = new Date(date);
  const d = result.getDate();
  result.setMonth(result.getMonth() + Number(months || 1));
  if (result.getDate() !== d) {
    result.setDate(0);
  }
  return result;
};

// ==================== PACKAGES ====================

const createPackage = asyncHandler(async (req, res) => {
  const { name, nameAr, months, price, hasCoach, features, maxTrainees, description } = req.body;

  const pkg = await prisma.subscriptionPackage.create({
    data: {
      name: normalizeString(name),
      nameAr: normalizeString(nameAr),
      months: normalizeNumber(months) || 1,
      price: normalizeNumber(price) || 0,
      hasCoach: !!hasCoach,
      features: Array.isArray(features) ? features : [],
      maxTrainees: normalizeNumber(maxTrainees),
      description: normalizeString(description),
      isActive: true,
    },
  });

  success(res, pkg, 'Package created', 201);
});

const getPackages = asyncHandler(async (req, res) => {
  const packages = await prisma.subscriptionPackage.findMany({
    where: { isActive: true },
    orderBy: { price: 'asc' },
  });

  success(res, packages, 'Packages loaded');
});

// ==================== PAYMENT REQUESTS ====================

const createPaymentRequest = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  const { packageId, paymentMethod, note, transactionId, screenshot } = req.body;

  const pkg = await prisma.subscriptionPackage.findFirst({
    where: { id: packageId, isActive: true },
  });

  if (!pkg) throw new AppError('Package not found', 404, 'NOT_FOUND');

  const existingPending = await prisma.paymentRequest.findFirst({
    where: { traineeId: traineeProfile.id, status: 'pending' },
  });

  if (existingPending) {
    throw new AppError('You already have a pending payment request', 400, 'PENDING_EXISTS');
  }

  const request = await prisma.paymentRequest.create({
    data: {
      traineeId: traineeProfile.id,
      packageId: pkg.id,
      paymentMethod: normalizeString(paymentMethod) || 'vodafone_cash',
      transactionId: normalizeString(transactionId),
      screenshot: normalizeString(screenshot),
      note: normalizeString(note),
      status: 'pending',
      amount: pkg.price,
    },
    include: { package: true },
  });

  success(res, request, 'Payment request created', 201);
});

const getPaymentRequests = asyncHandler(async (req, res) => {
  const { status, page, limit } = req.query;
  const where = {};
  if (status) where.status = status;

  const skip = (parseInt(page) - 1) * parseInt(limit) || 0;
  const take = parseInt(limit) || 50;

  const [requests, total] = await Promise.all([
    prisma.paymentRequest.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: 'desc' },
      include: {
        trainee: {
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
        },
        package: true,
        reviewedBy: { select: { id: true, name: true, email: true } },
      },
    }),
    prisma.paymentRequest.count({ where }),
  ]);

  success(res, requests, 'Payment requests loaded', 200, {
    page: parseInt(page) || 1,
    limit: take,
    total,
    pages: Math.ceil(total / take),
  });
});

const getMyPaymentRequests = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);

  const requests = await prisma.paymentRequest.findMany({
    where: { traineeId: traineeProfile.id },
    orderBy: { createdAt: 'desc' },
    include: { package: true },
  });

  success(res, requests, 'My payment requests loaded');
});

// ==================== PAYMENT APPROVAL/REJECTION ====================

const approvePayment = asyncHandler(async (req, res) => {
  const request = await prisma.paymentRequest.findUnique({
    where: { id: req.params.id },
    include: { package: true, trainee: true },
  });

  if (!request) throw new AppError('Payment request not found', 404, 'NOT_FOUND');
  if (request.status !== 'pending') {
    throw new AppError('Payment request already reviewed', 400, 'ALREADY_REVIEWED');
  }

  const startsAt = new Date();
  const endsAt = addMonths(startsAt, request.package.months);

  // Deactivate old subscriptions
  await prisma.subscription.updateMany({
    where: { traineeId: request.traineeId, isActive: true },
    data: { isActive: false },
  });

  const subscription = await prisma.subscription.create({
    data: {
      traineeId: request.traineeId,
      packageId: request.packageId,
      startsAt,
      endsAt,
      isActive: true,
      paymentRequestId: request.id,
    },
    include: { package: true },
  });

  const updatedRequest = await prisma.paymentRequest.update({
    where: { id: request.id },
    data: {
      status: 'approved',
      reviewedById: req.user.id,
      reviewedAt: new Date(),
    },
  });

  success(res, {
    request: updatedRequest,
    subscription,
  }, 'Payment approved and subscription activated');
});

const rejectPayment = asyncHandler(async (req, res) => {
  const { reason } = req.body;
  const request = await prisma.paymentRequest.findUnique({
    where: { id: req.params.id },
  });

  if (!request) throw new AppError('Payment request not found', 404, 'NOT_FOUND');
  if (request.status !== 'pending') {
    throw new AppError('Payment request already reviewed', 400, 'ALREADY_REVIEWED');
  }

  const updated = await prisma.paymentRequest.update({
    where: { id: request.id },
    data: {
      status: 'rejected',
      note: normalizeString(reason) || request.note,
      reviewedById: req.user.id,
      reviewedAt: new Date(),
    },
  });

  success(res, updated, 'Payment rejected');
});

// ==================== SUBSCRIPTION ====================

const getMySubscription = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);

  const subscription = await prisma.subscription.findFirst({
    where: { traineeId: traineeProfile.id, isActive: true },
    orderBy: { createdAt: 'desc' },
    include: { package: true },
  });

  const pendingRequest = await prisma.paymentRequest.findFirst({
    where: { traineeId: traineeProfile.id, status: 'pending' },
    orderBy: { createdAt: 'desc' },
    include: { package: true },
  });

  const history = await prisma.paymentRequest.findMany({
    where: { 
      traineeId: traineeProfile.id,
      status: { in: ['approved', 'rejected'] },
    },
    orderBy: { createdAt: 'desc' },
    include: { package: true },
  });

  const now = new Date();
  const isExpired = subscription ? subscription.endsAt < now : true;

  if (subscription && isExpired && subscription.isActive) {
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: { isActive: false },
    });
  }

  success(res, {
    subscription,
    pendingRequest,
    history,
    status: {
      hasActiveSubscription: !!subscription && !isExpired,
      isExpired,
      hasPendingPayment: !!pendingRequest,
    },
  }, 'Subscription status loaded');
});

const getCurrentSubscription = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  const { subscription, pendingRequest, status } = await getSubscriptionStatusForTrainee(traineeProfile.id);

  const pkg = pendingRequest?.package || subscription?.package || null;

  const payload = {
    amountDue: pendingRequest?.amount ?? pkg?.price ?? 0,
    planName: pkg?.nameAr || pkg?.name || 'اشتراك GymBro',
    duration: pkg?.months ?? 1,
    planBadge: pkg?.name || 'GymBro',
    isActive: status.hasActiveSubscription,
    hasPendingPayment: status.hasPendingPayment,
    subscriptionId: subscription?.id || null,
    packageId: pkg?.id || null,
    pendingRequestId: pendingRequest?.id || null,
  };

  successWithClientFields(res, payload, 'Current subscription loaded');
});

const submitVodafoneCash = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  const body = req.body || {};

  const transactionCode = normalizeString(body.transactionCode);
  const transferAmount = normalizeNumber(body.transferAmount);
  const senderPhone = normalizeString(body.senderPhone);
  const packageId = normalizeString(body.packageId);

  if (!transactionCode) {
    throw new AppError('Transaction code is required', 400, 'VALIDATION_ERROR');
  }

  let pendingRequest = await prisma.paymentRequest.findFirst({
    where: { traineeId: traineeProfile.id, status: 'pending' },
    orderBy: { createdAt: 'desc' },
    include: { package: true },
  });

  const screenshotFile = req.files?.screenshot?.[0] || req.files?.paymentScreenshot?.[0];
  const screenshotData = screenshotFile
    ? `data:${screenshotFile.mimetype};base64,${screenshotFile.buffer.toString('base64')}`
    : null;

  const paymentNote = [
    senderPhone ? `Sender phone: ${senderPhone}` : null,
    transferAmount ? `Transfer amount: ${transferAmount}` : null,
  ].filter(Boolean).join(' | ');

  if (pendingRequest) {
    pendingRequest = await prisma.paymentRequest.update({
      where: { id: pendingRequest.id },
      data: {
        transactionId: transactionCode,
        paymentMethod: 'vodafone_cash',
        amount: transferAmount || pendingRequest.amount,
        screenshot: screenshotData || pendingRequest.screenshot,
        note: paymentNote || pendingRequest.note,
      },
      include: { package: true },
    });
  } else {
    let pkg = null;
    if (packageId) {
      pkg = await prisma.subscriptionPackage.findFirst({
        where: { id: packageId, isActive: true },
      });
    }
    if (!pkg) {
      pkg = await prisma.subscriptionPackage.findFirst({
        where: { isActive: true },
        orderBy: { price: 'asc' },
      });
    }
    if (!pkg) {
      throw new AppError('No subscription package available', 404, 'NOT_FOUND');
    }

    pendingRequest = await prisma.paymentRequest.create({
      data: {
        traineeId: traineeProfile.id,
        packageId: pkg.id,
        paymentMethod: 'vodafone_cash',
        transactionId: transactionCode,
        screenshot: screenshotData,
        note: paymentNote,
        status: 'pending',
        amount: transferAmount || pkg.price,
      },
      include: { package: true },
    });
  }

  success(res, pendingRequest, 'Vodafone Cash payment submitted', 201);
});

// ==================== REFUND (New Feature) ====================

const requestRefund = asyncHandler(async (req, res) => {
  const traineeProfile = await getTraineeProfileForUser(req.user.id);
  const { subscriptionId, reason } = req.body;

  const subscription = await prisma.subscription.findFirst({
    where: { 
      id: subscriptionId,
      traineeId: traineeProfile.id,
      isActive: true,
    },
    include: { package: true },
  });

  if (!subscription) {
    throw new AppError('Active subscription not found', 404, 'NOT_FOUND');
  }

  const existingRefund = await prisma.refundRequest.findFirst({
    where: { subscriptionId, status: 'pending' },
  });

  if (existingRefund) {
    throw new AppError('You already have a pending refund request', 400, 'PENDING_REFUND_EXISTS');
  }

  const refund = await prisma.refundRequest.create({
    data: {
      subscriptionId,
      traineeId: traineeProfile.id,
      reason: normalizeString(reason),
      amount: subscription.package.price,
      status: 'pending',
    },
    include: { subscription: { include: { package: true } } },
  });

  success(res, refund, 'Refund request created', 201);
});

const getRefundRequests = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const where = {};
  if (status) where.status = status;

  const refunds = await prisma.refundRequest.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      trainee: {
        include: {
          user: { select: { id: true, name: true, email: true } },
        },
      },
      subscription: { include: { package: true } },
      reviewedBy: { select: { id: true, name: true } },
    },
  });

  success(res, refunds, 'Refund requests loaded');
});

const approveRefund = asyncHandler(async (req, res) => {
  const refund = await prisma.refundRequest.findUnique({
    where: { id: req.params.id },
    include: { subscription: true },
  });

  if (!refund) throw new AppError('Refund request not found', 404, 'NOT_FOUND');
  if (refund.status !== 'pending') {
    throw new AppError('Refund request already reviewed', 400, 'ALREADY_REVIEWED');
  }

  // Deactivate subscription
  await prisma.subscription.update({
    where: { id: refund.subscriptionId },
    data: { isActive: false },
  });

  const updatedRefund = await prisma.refundRequest.update({
    where: { id: refund.id },
    data: {
      status: 'approved',
      reviewedById: req.user.id,
      reviewedAt: new Date(),
    },
  });

  success(res, updatedRefund, 'Refund approved and subscription cancelled');
});

const rejectRefund = asyncHandler(async (req, res) => {
  const { note } = req.body;
  const refund = await prisma.refundRequest.findUnique({
    where: { id: req.params.id },
  });

  if (!refund) throw new AppError('Refund request not found', 404, 'NOT_FOUND');
  if (refund.status !== 'pending') {
    throw new AppError('Refund request already reviewed', 400, 'ALREADY_REVIEWED');
  }

  const updated = await prisma.refundRequest.update({
    where: { id: refund.id },
    data: {
      status: 'rejected',
      note: normalizeString(note),
      reviewedById: req.user.id,
      reviewedAt: new Date(),
    },
  });

  success(res, updated, 'Refund rejected');
});

// ==================== ANALYTICS (Admin) ====================

const getPaymentAnalytics = asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;
  
  const where = {};
  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) where.createdAt.gte = new Date(startDate);
    if (endDate) where.createdAt.lte = new Date(endDate);
  }

  const [totalRevenue, totalRequests, approvedCount, rejectedCount, pendingCount] = await Promise.all([
    prisma.paymentRequest.aggregate({
      where: { ...where, status: 'approved' },
      _sum: { amount: true },
    }),
    prisma.paymentRequest.count({ where }),
    prisma.paymentRequest.count({ where: { ...where, status: 'approved' } }),
    prisma.paymentRequest.count({ where: { ...where, status: 'rejected' } }),
    prisma.paymentRequest.count({ where: { ...where, status: 'pending' } }),
  ]);

  const monthlyRevenue = await prisma.paymentRequest.groupBy({
    by: ['createdAt'],
    where: { status: 'approved', ...where },
    _sum: { amount: true },
  });

  success(res, {
    totalRevenue: totalRevenue._sum.amount || 0,
    totalRequests,
    approvedCount,
    rejectedCount,
    pendingCount,
    monthlyRevenue,
  }, 'Payment analytics loaded');
});

module.exports = {
  createPackage,
  getPackages,
  createPaymentRequest,
  getPaymentRequests,
  getMyPaymentRequests,
  approvePayment,
  rejectPayment,
  getMySubscription,
  getCurrentSubscription,
  submitVodafoneCash,
  requestRefund,
  getRefundRequests,
  approveRefund,
  rejectRefund,
  getPaymentAnalytics,
};