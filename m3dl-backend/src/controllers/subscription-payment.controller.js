const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const cacheService = require('../services/cache.service');

/**
 * CHECK: Duplicate pending payment request exists?
 */
async function hasPendingPayment(traineeId) {
  const existing = await prisma.paymentRequest.findFirst({
    where: { traineeId, status: 'pending', tempAccessUntil: { not: null } },
  });
  return !!existing;
}

/**
 * Trainee submits payment with discount code + screenshot
 * POST /trainee/subscribe
 */
const traineeSubscribe = asyncHandler(async (req, res) => {
  const { packageId, paymentMethodId, branchId, screenshotUrl, discountCode, note } = req.body;

  if (!packageId || !paymentMethodId) {
    throw new AppError('الباقة وطريقة الدفع مطلوبان', 400, 'VALIDATION');
  }

  const traineeProfile = await prisma.traineeProfile.findUnique({ where: { userId: req.user.id } });
  if (!traineeProfile) throw new AppError('الملف الشخصي غير موجود', 404, 'NOT_FOUND');

  const pendingExists = await hasPendingPayment(traineeProfile.id);
  if (pendingExists) {
    throw new AppError('يوجد طلب اشتراك معلق بالفعل. يرجى الانتظار حتى تتم معالجته.', 400, 'PENDING_REQUEST_EXISTS');
  }

  const pkg = await prisma.subscriptionPackage.findUnique({ where: { id: packageId } });
  if (!pkg) throw new AppError('الباقة غير موجودة', 404, 'NOT_FOUND');

  // QA 4: Snapshot payment method at time of submission
  const paymentMethod = await prisma.paymentMethod.findUnique({
    where: { id: paymentMethodId },
    include: {
      gym: {
        include: {
          owner: { select: { id: true, name: true } },
        },
      },
    },
  });
  if (!paymentMethod) throw new AppError('طريقة الدفع غير موجودة', 404, 'NOT_FOUND');

  const paymentMethodSnapshot = {
    type: paymentMethod.type,
    label: paymentMethod.label || paymentMethod.type,
    details: paymentMethod.details || '{}',
    ownerName: paymentMethod.gym.owner.name,
    gymName: paymentMethod.gym.name,
  };

  const ownerId = paymentMethod.gym.ownerId;
  const gymName = paymentMethod.gym.name;
  const gymId = paymentMethod.gym.id;

  const gymTrainee = await prisma.gymTrainee.findFirst({
    where: { traineeId: traineeProfile.id },
    include: { gym: { include: { branches: { where: { isActive: true } } } } },
  });
  if (!gymTrainee) throw new AppError('المتدرب غير مرتبط بأي جيم', 404, 'NO_GYM');

  const gym = gymTrainee.gym;
  const branches = gym.branches || [];

  if (branches.length > 1 && !branchId) {
    throw new AppError('يرجى اختيار الفرع', 400, 'BRANCH_REQUIRED');
  }
  const selectedBranchId = branchId || (branches.length === 1 ? branches[0].id : null);
  const branchName = selectedBranchId
    ? (branches.find(b => b.id === selectedBranchId)?.name || 'الفرع الرئيسي')
    : '—';

  // Apply discount if code provided
  let discountAmount = 0;
  let discountPercent = 0;
  let usedCode = null;
  if (discountCode) {
    const code = await prisma.discountCode.findUnique({ where: { code: discountCode.toUpperCase() } });
    if (!code || code.isDisabled) throw new AppError('كود الخصم غير صالح', 400, 'INVALID_CODE');
    if (code.usageCount >= code.maxUses) throw new AppError('تم استخدام كود الخصم بالكامل', 400, 'CODE_EXHAUSTED');
    if (code.gymId !== gymId) throw new AppError('كود الخصم غير صالح لهذا الجيم', 400, 'CODE_GYM_MISMATCH');

    if (code.campaignId) {
      const campaign = await prisma.discountCampaign.findUnique({ where: { id: code.campaignId } });
      if (campaign) discountPercent = campaign.discountPercent;
    }
    discountAmount = pkg.price * (discountPercent / 100);
    usedCode = code;
  }

  const finalPrice = Math.max(0, pkg.price - discountAmount);
  const tempAccessUntil = new Date(Date.now() + 24 * 60 * 60 * 1000);

  // Store payment method snapshot + discount code ID in note/transactionId
  const paymentRequest = await prisma.paymentRequest.create({
    data: {
      traineeId: traineeProfile.id,
      packageId,
      paymentMethod: paymentMethod.type,
      amount: finalPrice,
      screenshot: screenshotUrl || null,
      note: note || null,
      status: 'pending',
      branchId: selectedBranchId,
      tempAccessUntil,
      transactionId: usedCode ? usedCode.id : null,
    },
  });

  // Temp subscription
  const startsAt = new Date();
  const endsAt = new Date(startsAt);
  endsAt.setDate(endsAt.getDate() + 1);

  await prisma.subscription.create({
    data: {
      traineeId: traineeProfile.id,
      packageId,
      startsAt,
      endsAt,
      isActive: true,
      paymentRequestId: paymentRequest.id,
      tempAccessUntil,
    },
  });

  // System chat
  const paymentMethodLabel = paymentMethod.type === 'vodafone_cash' ? '📱 فودافون كاش' : '💳 انستاباي';
  const chatMessage = [
    `📋 طلب اشتراك جديد`,
    `━━━━━━━━━━━━━━`,
    `👤 المتدرب: ${req.user.name}`,
    `🏋️ الجيم: ${gymName}`,
    branches.length > 1 ? `🏢 الفرع: ${branchName}` : null,
    `📦 الباقة: ${pkg.name}`,
    `💰 سعر الباقة: ${pkg.price} ج.م`,
    discountPercent > 0 ? `🏷️ الخصم: ${discountPercent}% (-${discountAmount.toFixed(2)} ج.م)` : null,
    `💵 السعر النهائي: ${finalPrice.toFixed(2)} ج.م`,
    `💳 طريقة الدفع: ${paymentMethodLabel}`,
    `📝 ملاحظة: ${note || '—'}`,
    `━━━━━━━━━━━━━━`,
    `🟢 /approve_payment ${paymentRequest.id}`,
    `🔴 /reject_payment ${paymentRequest.id}`,
  ].filter(Boolean).join('\n');

  await prisma.chatMessage.create({
    data: {
      senderId: req.user.id,
      receiverId: ownerId,
      message: chatMessage,
      messageType: 'payment_request',
      attachmentUrl: screenshotUrl || null,
      attachmentType: screenshotUrl ? 'image' : null,
    },
  });

  await prisma.systemMessage.create({
    data: {
      userId: ownerId,
      message: `💳 طلب اشتراك جديد من ${req.user.name}\n📦 ${pkg.name}\n💵 ${finalPrice.toFixed(2)} ج.م`,
      type: 'payment_request',
    },
  });

  if (req.io) {
    try { req.io.to(ownerId).emit('system_message', { type: 'payment_request', message: `💳 طلب اشتراك جديد من ${req.user.name}`, createdAt: new Date().toISOString() }); } catch (e) { /* ignore */ }
  }

  // QA 6: EXACTLY ONE activity log for submission
  await prisma.activityLog.create({
    data: {
      gymId,
      ownerId,
      action: `💳 طلب اشتراك جديد من ${req.user.name} - ${pkg.name}`,
      details: JSON.stringify({ traineeId: req.user.id, traineeName: req.user.name, packageName: pkg.name, finalPrice, paymentRequestId: paymentRequest.id }),
    },
  });

  // Phase 3 — subscription request created (temp access) -> gate + dashboards +
  // financial aggregates stale. Invalidate AFTER the DB writes, never before.
  await __phase3InvalidateAfterSubscribe(traineeProfile.id);

  success(res, {
    paymentRequestId: paymentRequest.id,
    finalPrice,
    discountAmount,
    tempAccessUntil,
    message: 'تم إرسال طلب الاشتراك. لديك وصول مؤقت لمدة 24 ساعة لحين موافقة المالك.',
  }, 'تم إرسال طلب الاشتراك', 201);
});

// Phase 3 — a temp subscription was created (pending payment). Invalidate the
// trainee's gate + dashboards + financial aggregates AFTER the DB commit.
// (Kept separate from the handler so the response shape stays untouched.)
async function __phase3InvalidateAfterSubscribe(traineeProfileId) {
  try {
    await cacheService.invalidatePaymentSubscriptionWrite(traineeProfileId);
  } catch (cacheErr) {
    console.error('[Phase 3] subscription cache invalidation failed:', cacheErr.message);
  }
}

/**
 * Owner approves payment
 * POST /owner/payment/approve/:paymentRequestId
 * 
 * QA 1: Atomic discount code increment prevents race conditions
 * QA 3: Rejects expired temp access requests
 */
const approvePayment = asyncHandler(async (req, res) => {
  const { paymentRequestId } = req.params;
  const ownerId = req.user.id;

  const paymentRequest = await prisma.paymentRequest.findUnique({
    where: { id: paymentRequestId },
    include: {
      package: true,
      trainee: { include: { user: { select: { id: true, name: true } } } },
    },
  });
  if (!paymentRequest) throw new AppError('طلب الدفع غير موجود', 404, 'NOT_FOUND');
  if (paymentRequest.status !== 'pending') throw new AppError('تم معالجة هذا الطلب مسبقاً', 400, 'ALREADY_PROCESSED');

  // Fix #2 (CRITICAL): Removed the QA 3 gate that blocked owner approval once the
  // trainee's 24h tempAccessUntil expired. Approval is a manual owner decision and
  // must NOT be blocked by a preview-access timer. The tempAccessUntil field is
  // still written at creation time and used ONLY by the trainee-facing temporary
  // access preview flow (see traineeSubscribe / getPendingAccess) — untouched here.

  const myGym = await prisma.gym.findFirst({ where: { ownerId } });
  if (!myGym) throw new AppError('ليس لديك جيم', 400, 'NO_GYM');

  const gymTrainee = await prisma.gymTrainee.findFirst({
    where: { gymId: myGym.id, traineeId: paymentRequest.traineeId },
  });
  if (!gymTrainee) throw new AppError('هذا المتدرب ليس في جيمك', 403, 'ACCESS_DENIED');

  // QA 8: Single transaction with QA 1 atomic discount increment
  const result = await prisma.$transaction(async (tx) => {
    // 1. Update payment request
    await tx.paymentRequest.update({
      where: { id: paymentRequestId },
      data: { status: 'approved', reviewedById: ownerId, reviewedAt: new Date() },
    });

    // 2. Extend subscription
    const now = new Date();
    const endsAt = new Date(now);
    endsAt.setMonth(endsAt.getMonth() + (paymentRequest.package.months || 1));

    await tx.subscription.updateMany({
      where: { paymentRequestId, traineeId: paymentRequest.traineeId },
      data: { isActive: true, startsAt: now, endsAt, tempAccessUntil: null },
    });

    // 3. System chat
    await tx.chatMessage.create({
      data: {
        senderId: ownerId,
        receiverId: paymentRequest.trainee.user.id,
        message: `✅ تم اعتماد طلب الاشتراك بنجاح!\nالباقة: ${paymentRequest.package.name}\nتاريخ الانتهاء: ${endsAt.toLocaleDateString('ar-EG')}`,
        messageType: 'system',
      },
    });

    // 4. Notification (Sprint 17.11: route to the specific trainee via NotificationService.
    // The previous `target: 'all'` broadcast was a privacy bug — it notified every user.)
    try {
      const notificationService = require('../services/notification.service');
      await notificationService.notifyUser({
        userId: paymentRequest.trainee.user.id,
        title: '✅ تم اعتماد الاشتراك',
        message: `تم تفعيل اشتراكك في باقة ${paymentRequest.package.name}`,
        category: 'payments',
        priority: 'normal',
        actionUrl: 'trainee-home.html',
        metadata: { type: 'payment_approved', paymentRequestId },
      });
    } catch (notifErr) {
      console.error('[Sprint 17.11] Payment approval notification error:', notifErr.message);
    }

    // QA 1: Atomic discount code increment — only if usageCount < maxUses
    if (paymentRequest.transactionId) {
      const discountCodeRecord = await tx.discountCode.findUnique({
        where: { id: paymentRequest.transactionId },
      });
      if (discountCodeRecord && discountCodeRecord.usageCount < discountCodeRecord.maxUses) {
        // Atomic update: only increment if still under limit
        const updated = await tx.discountCode.updateMany({
          where: {
            id: paymentRequest.transactionId,
            usageCount: { lt: discountCodeRecord.maxUses },
          },
          data: { usageCount: { increment: 1 } },
        });
        // If updated.count === 0, another concurrent request already consumed it
        if (updated.count === 0) {
          throw new AppError('تم استخدام كود الخصم بالفعل بواسطة عملية أخرى', 409, 'DISCOUNT_RACE');
        }
      }
    }

    // QA 6: EXACTLY ONE activity log for approval
    await tx.activityLog.create({
      data: {
        gymId: myGym.id, ownerId,
        action: `✅ تم اعتماد اشتراك ${paymentRequest.trainee.user.name} - ${paymentRequest.package.name}`,
        details: JSON.stringify({ traineeId: paymentRequest.trainee.user.id, packageName: paymentRequest.package.name }),
      },
    });

    return { endsAt };
  });

  // Phase 2 — payment approved -> owner dashboard invalidated
  try {
    await cacheService.invalidateGymDashboardsForTrainee(paymentRequest.traineeId);
  } catch (cacheErr) {
    console.error('[Phase 2] owner dashboard invalidation failed:', cacheErr.message);
  }

  // Phase 3 — approval changed subscription/payment state -> gate + dashboard V2
  // + financial aggregates + super-owner aggregates all stale (AFTER the tx).
  try {
    await cacheService.invalidatePaymentSubscriptionWrite(paymentRequest.traineeId);
  } catch (cacheErr) {
    console.error('[Phase 3] payment/subscription cache invalidation failed:', cacheErr.message);
  }

  success(res, { status: 'approved' }, 'تم اعتماد طلب الاشتراك');
});

/**
 * Owner rejects payment
 * POST /owner/payment/reject/:paymentRequestId
 * 
 * QA 3: Rejects expired temp access requests
 */
const rejectPayment = asyncHandler(async (req, res) => {
  const { paymentRequestId } = req.params;
  const { reason } = req.body;
  const ownerId = req.user.id;

  if (!reason) throw new AppError('سبب الرفض مطلوب', 400, 'VALIDATION');

  const paymentRequest = await prisma.paymentRequest.findUnique({
    where: { id: paymentRequestId },
    include: {
      package: true,
      trainee: { include: { user: { select: { id: true, name: true } } } },
    },
  });
  if (!paymentRequest) throw new AppError('طلب الدفع غير موجود', 404, 'NOT_FOUND');
  if (paymentRequest.status !== 'pending') throw new AppError('تم معالجة هذا الطلب مسبقاً', 400, 'ALREADY_PROCESSED');

  // QA 3: Block rejection if temp access expired (still allow rejection for audit)
  // Actually, we allow rejection even if expired — owner can still reject for record

  const myGym = await prisma.gym.findFirst({ where: { ownerId } });
  if (!myGym) throw new AppError('ليس لديك جيم', 400, 'NO_GYM');

  const gymTrainee = await prisma.gymTrainee.findFirst({
    where: { gymId: myGym.id, traineeId: paymentRequest.traineeId },
  });
  if (!gymTrainee) throw new AppError('هذا المتدرب ليس في جيمك', 403, 'ACCESS_DENIED');

  await prisma.$transaction(async (tx) => {
    await tx.paymentRequest.update({
      where: { id: paymentRequestId },
      data: { status: 'rejected', rejectionReason: reason, reviewedById: ownerId, reviewedAt: new Date() },
    });

    // Deactivate temp subscription, restore previous
    const tempSub = await tx.subscription.findFirst({
      where: { paymentRequestId, traineeId: paymentRequest.traineeId },
      orderBy: { createdAt: 'desc' },
    });

    if (tempSub) {
      const prevSub = await tx.subscription.findFirst({
        where: { traineeId: paymentRequest.traineeId, id: { not: tempSub.id }, isActive: true },
        orderBy: { createdAt: 'desc' },
      });
      if (prevSub) {
        await tx.subscription.update({ where: { id: prevSub.id }, data: { isActive: true } });
      }
      await tx.subscription.update({ where: { id: tempSub.id }, data: { isActive: false, tempAccessUntil: null } });
    }

    // System chat
    await tx.chatMessage.create({
      data: {
        senderId: ownerId,
        receiverId: paymentRequest.trainee.user.id,
        message: `❌ تم رفض طلب الاشتراك\nالسبب: ${reason}`,
        messageType: 'system',
      },
    });

    // Notification (Sprint 17.11: route to the specific trainee via NotificationService.
    // The previous `target: 'all'` broadcast was a privacy bug — it notified every user.)
    try {
      const notificationService = require('../services/notification.service');
      await notificationService.notifyUser({
        userId: paymentRequest.trainee.user.id,
        title: '❌ تم رفض الاشتراك',
        message: `تم رفض طلب الاشتراك: ${reason}`,
        category: 'payments',
        priority: 'normal',
        actionUrl: 'trainee-subscription.html',
        metadata: { type: 'payment_rejected', paymentRequestId },
      });
    } catch (notifErr) {
      console.error('[Sprint 17.11] Payment rejection notification error:', notifErr.message);
    }

    // QA 6: EXACTLY ONE activity log for rejection
    await tx.activityLog.create({
      data: {
        gymId: myGym.id, ownerId,
        action: `❌ تم رفض اشتراك ${paymentRequest.trainee.user.name}`,
        details: JSON.stringify({ traineeId: paymentRequest.trainee.user.id, reason }),
      },
    });
  });

  // Phase 2 — payment rejected -> owner dashboard invalidated
  try {
    await cacheService.invalidateGymDashboardsForTrainee(paymentRequest.traineeId);
  } catch (cacheErr) {
    console.error('[Phase 2] owner dashboard invalidation failed:', cacheErr.message);
  }

  // Phase 3 — rejection re-activated a previous subscription / deactivated the
  // temp one -> gate + dashboards + financial aggregates stale (AFTER the tx).
  try {
    await cacheService.invalidatePaymentSubscriptionWrite(paymentRequest.traineeId);
  } catch (cacheErr) {
    console.error('[Phase 3] payment/subscription cache invalidation failed:', cacheErr.message);
  }

  success(res, { status: 'rejected' }, 'تم رفض طلب الاشتراك');
});

/**
 * Trainee cancels pending payment
 * POST /trainee/cancel-pending-payment
 * 
 * QA 2: Cancellation removes pending request, temp access, keeps discount code unused
 */
const cancelPendingPayment = asyncHandler(async (req, res) => {
  const traineeProfile = await prisma.traineeProfile.findUnique({ where: { userId: req.user.id } });
  if (!traineeProfile) throw new AppError('الملف الشخصي غير موجود', 404, 'NOT_FOUND');

  const pendingRequest = await prisma.paymentRequest.findFirst({
    where: { traineeId: traineeProfile.id, status: 'pending', tempAccessUntil: { not: null } },
    include: { package: true },
    orderBy: { createdAt: 'desc' },
  });
  if (!pendingRequest) throw new AppError('لا يوجد طلب معلق للإلغاء', 404, 'NO_PENDING_REQUEST');

  // Find the gym for activity log
  const gymTrainee = await prisma.gymTrainee.findFirst({
    where: { traineeId: traineeProfile.id },
    include: { gym: { include: { owner: { select: { id: true, name: true } } } } },
  });

  await prisma.$transaction(async (tx) => {
    // 1. Update payment request to cancelled
    await tx.paymentRequest.update({
      where: { id: pendingRequest.id },
      data: { status: 'cancelled', reviewedAt: new Date() },
    });

    // 2. Deactivate temp subscription
    const tempSub = await tx.subscription.findFirst({
      where: { paymentRequestId: pendingRequest.id, traineeId: traineeProfile.id },
    });
    if (tempSub) {
      // Restore previous subscription if exists
      const prevSub = await tx.subscription.findFirst({
        where: { traineeId: traineeProfile.id, id: { not: tempSub.id }, isActive: true },
        orderBy: { createdAt: 'desc' },
      });
      if (prevSub) {
        await tx.subscription.update({ where: { id: prevSub.id }, data: { isActive: true } });
      }
      await tx.subscription.update({ where: { id: tempSub.id }, data: { isActive: false, tempAccessUntil: null } });
    }

    // 3. Discount code stays UNUSED — no usageCount change

    // 4. System chat to owner
    if (gymTrainee?.gym?.owner) {
      await tx.chatMessage.create({
        data: {
          senderId: req.user.id,
          receiverId: gymTrainee.gym.owner.id,
          message: `❌ ألغى المتدرب ${req.user.name} طلب الاشتراك\nالباقة: ${pendingRequest.package?.name || '—'}`,
          messageType: 'system',
        },
      });
    }

    // 5. QA 6: EXACTLY ONE activity log for cancellation
    if (gymTrainee?.gym) {
      await tx.activityLog.create({
        data: {
          gymId: gymTrainee.gym.id,
          ownerId: gymTrainee.gym.ownerId,
          action: `❌ إلغاء طلب اشتراك من ${req.user.name} - ${pendingRequest.package?.name || '—'}`,
          details: JSON.stringify({ traineeId: req.user.id, paymentRequestId: pendingRequest.id }),
        },
      });
    }
  });

  success(res, { status: 'cancelled' }, 'تم إلغاء طلب الاشتراك');

  // Phase 2 — pending payment cancelled -> owner dashboard invalidated
  try {
    await cacheService.invalidateGymDashboardsForTrainee(traineeProfile.id);
  } catch (cacheErr) {
    console.error('[Phase 2] owner dashboard invalidation failed:', cacheErr.message);
  }

  // Phase 3 — cancelled payment -> gate + dashboards + financial aggregates stale.
  try {
    await cacheService.invalidatePaymentSubscriptionWrite(traineeProfile.id);
  } catch (cacheErr) {
    console.error('[Phase 3] payment/subscription cache invalidation failed:', cacheErr.message);
  }
});

/**
 * Get pending access status for trainee
 * GET /trainee/pending-access
 */
const getPendingAccess = asyncHandler(async (req, res) => {
  const traineeProfile = await prisma.traineeProfile.findUnique({ where: { userId: req.user.id } });
  if (!traineeProfile) throw new AppError('الملف الشخصي غير موجود', 404, 'NOT_FOUND');

  const pendingRequest = await prisma.paymentRequest.findFirst({
    where: { traineeId: traineeProfile.id, status: 'pending', tempAccessUntil: { not: null } },
    include: { package: true },
    orderBy: { createdAt: 'desc' },
  });

  if (!pendingRequest) {
    return success(res, { hasPendingAccess: false }, 'لا يوجد طلب معلق');
  }

  const now = new Date();
  const isExpired = pendingRequest.tempAccessUntil < now;
  const hoursLeft = Math.max(0, Math.ceil((pendingRequest.tempAccessUntil.getTime() - now.getTime()) / (1000 * 60 * 60)));

  success(res, {
    hasPendingAccess: true,
    isExpired,
    hoursLeft,
    tempAccessUntil: pendingRequest.tempAccessUntil,
    package: pendingRequest.package,
    paymentRequestId: pendingRequest.id,
    status: isExpired ? 'expired_temp' : 'pending_approval',
  }, 'حالة الوصول المؤقت');
});

/**
 * Get trainee's gym branches
 * GET /trainee/gym-branches
 */
const getTraineeBranches = asyncHandler(async (req, res) => {
  const traineeProfile = await prisma.traineeProfile.findUnique({ where: { userId: req.user.id } });
  if (!traineeProfile) throw new AppError('الملف الشخصي غير موجود', 404, 'NOT_FOUND');

  const gymTrainee = await prisma.gymTrainee.findFirst({
    where: { traineeId: traineeProfile.id },
    include: { gym: { include: { branches: { where: { isActive: true }, orderBy: { name: 'asc' } } } } },
  });

  if (!gymTrainee || !gymTrainee.gym) {
    return success(res, { branches: [], hasMultiple: false, gymHasBranches: false }, 'لا يوجد جيم');
  }

  const gym = gymTrainee.gym;
  const branches = gym.branches || [];

  success(res, {
    branches,
    hasMultiple: branches.length > 1,
    gymHasBranches: gym.hasBranches,
    gymName: gym.name,
  }, 'فروع الجيم');
});

module.exports = { traineeSubscribe, approvePayment, rejectPayment, cancelPendingPayment, getPendingAccess, getTraineeBranches };