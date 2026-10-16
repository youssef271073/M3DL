const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');
const { notifyUsers } = require('../utils/systemInbox');

// ================= DISCOUNT CAMPAIGNS (Super Owner) =================

const createCampaign = asyncHandler(async (req, res) => {
  const { name, nameAr, discountPercent } = req.body;
  if (!name || !discountPercent) throw new AppError('اسم الحملة ونسبة الخصم مطلوبان', 400, 'VALIDATION');

  const campaign = await prisma.discountCampaign.create({
    data: { name: name.toUpperCase(), nameAr, discountPercent: Number(discountPercent) },
  });
  success(res, campaign, 'تم إنشاء الحملة', 201);
});

const getCampaigns = asyncHandler(async (req, res) => {
  const { page, limit, skip, take } = parsePagination(req.query);

  const [campaigns, total] = await Promise.all([
    prisma.discountCampaign.findMany({ orderBy: { createdAt: 'desc' }, skip, take }),
    prisma.discountCampaign.count(),
  ]);

  success(res, campaigns, 'تم تحميل الحملات', 200, {
    page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take),
  });
});

const updateCampaign = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, nameAr, discountPercent, isActive } = req.body;
  const campaign = await prisma.discountCampaign.update({
    where: { id },
    data: { name: name ? name.toUpperCase() : undefined, nameAr, discountPercent, isActive },
  });
  success(res, campaign, 'تم تحديث الحملة');
});

const deleteCampaign = asyncHandler(async (req, res) => {
  const { id } = req.params;
  await prisma.discountCampaign.delete({ where: { id } });
  success(res, null, 'تم حذف الحملة');
});

// ================= DISCOUNT CODES (Owner) =================

const generateCode = asyncHandler(async (req, res) => {
  const myGym = await prisma.gym.findFirst({
    where: { ownerId: req.user.id },
    orderBy: { createdAt: 'asc' },
  });
  if (!myGym) throw new AppError('ليس لديك جيم بعد', 400, 'NO_GYM');

  // Count available (unused, not disabled, not expired) codes
  const now = new Date();
  const availableCount = await prisma.discountCode.count({
    where: {
      gymId: myGym.id,
      isDisabled: false,
      usageCount: { lt: prisma.discountCode.fields.maxUses },
      OR: [
        { expiresAt: null },
        { expiresAt: { gt: now } },
      ],
    },
  });

  // Owner max codes limit
  const MAX_CODES = 10;
  if (availableCount >= MAX_CODES) {
    throw new AppError(`لديك بالفعل ${MAX_CODES} كودات غير مستخدمة. استخدمها أولاً أو اطلب المزيد.`, 400, 'CODES_LIMIT');
  }

  // Get campaign for code prefix
  const campaign = await prisma.discountCampaign.findFirst({
    where: { isActive: true },
    orderBy: { createdAt: 'desc' },
  });

  const prefix = campaign ? campaign.name : 'GYM';
  const randomNum = Math.floor(10000 + Math.random() * 90000);
  const code = `${prefix}${randomNum}`;

  // Set expiration 30 days from now
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 30);

  const discountCode = await prisma.discountCode.create({
    data: {
      gymId: myGym.id,
      campaignId: campaign?.id || null,
      code,
      maxUses: 1,
      expiresAt,
    },
  });

  success(res, discountCode, 'تم إنشاء كود الخصم', 201);
});

const getMyCodes = asyncHandler(async (req, res) => {
  let gymId;

  // Support super_owner viewing specific gym
  if (req.query.gymId) {
    gymId = req.query.gymId;
  } else {
    const myGym = await prisma.gym.findFirst({
      where: { ownerId: req.user.id },
      orderBy: { createdAt: 'asc' },
    });
    if (!myGym) throw new AppError('ليس لديك جيم بعد', 400, 'NO_GYM');
    gymId = myGym.id;
  }

  const now = new Date();
  const codes = await prisma.discountCode.findMany({
    where: { gymId },
    orderBy: { createdAt: 'desc' },
    include: { campaign: true },
  });

  // Classify codes
  const classified = codes.map(c => {
    const isExpired = c.expiresAt && c.expiresAt < now;
    const isFullyUsed = c.usageCount >= c.maxUses;
    let status = 'active';
    if (c.isDisabled) status = 'disabled';
    else if (isExpired) status = 'expired';
    else if (isFullyUsed) status = 'used';
    return { ...c, status };
  });

  const available = classified.filter(c => c.status === 'active').length;
  const used = classified.filter(c => c.status === 'used').length;
  const expired = classified.filter(c => c.status === 'expired').length;

  success(res, { codes: classified, available, used, expired, total: codes.length }, 'تم تحميل أكواد الخصم');
});

const requestMoreCodes = asyncHandler(async (req, res) => {
  const myGym = await prisma.gym.findFirst({
    where: { ownerId: req.user.id },
    orderBy: { createdAt: 'asc' },
  });
  if (!myGym) throw new AppError('ليس لديك جيم بعد', 400, 'NO_GYM');

  // QA 3: Check for duplicate pending requests
  const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
  const recentRequest = await prisma.chatMessage.findFirst({
    where: {
      senderId: req.user.id,
      messageType: 'system',
      message: { contains: 'طلب المزيد من أكواد الخصم' },
      createdAt: { gte: fiveMinutesAgo },
    },
  });
  if (recentRequest) {
    throw new AppError('لديك طلب معلق بالفعل. يرجى الانتظار.', 400, 'PENDING_REQUEST_EXISTS');
  }

  // Send system message to Super Owner only (no notification, no activity log - just the request)
  const superOwners = await prisma.user.findMany({ where: { role: 'super_owner' } });
  for (const so of superOwners) {
    await prisma.chatMessage.create({
      data: {
        senderId: req.user.id,
        receiverId: so.id,
        message: `طلب المزيد من أكواد الخصم من المالك ${req.user.name} (${req.user.email}) للجيم ${myGym.name}`,
        messageType: 'system',
      },
    });
  }

  success(res, { message: 'تم إرسال الطلب إلى المشرف' }, 'تم إرسال طلب المزيد من الأكواد');
});

const increaseAvailableCodes = asyncHandler(async (req, res) => {
  const { gymId, count, rejectReason } = req.body;
  if (!gymId || count === undefined) throw new AppError('معرف الجيم والعدد مطلوبان', 400, 'VALIDATION');

  const gym = await prisma.gym.findUnique({
    where: { id: gymId },
    include: { owner: { select: { id: true, name: true, email: true } } },
  });
  if (!gym) throw new AppError('الجيم غير موجود', 404, 'NOT_FOUND');

  if (rejectReason) {
    // Rejection: send system chat + notification + activity log
    await prisma.$transaction(async (tx) => {
      await tx.chatMessage.create({
        data: {
          senderId: req.user.id,
          receiverId: gym.owner.id,
          message: `❌ تم رفض طلبك للحصول على أكواد خصم إضافية\nالسبب: ${rejectReason}\nيمكنك المحاولة مرة أخرى لاحقاً.`,
          messageType: 'system',
        },
      });

      // Sprint 17.11: route to the specific gym owner via NotificationService.
      // The previous `target: 'all'` broadcast was a privacy bug — it notified every user.
      try {
        const notificationService = require('../services/notification.service');
        await notificationService.notifyUser({
          userId: gym.owner.id,
          title: '❌ تم رفض طلب أكواد الخصم',
          message: `تم رفض طلبك للحصول على أكواد خصم إضافية.\nالسبب: ${rejectReason}`,
          category: 'system',
          priority: 'normal',
          actionUrl: 'owner-discounts.html',
          metadata: { type: 'discount_codes_rejected', gymId },
        });
      } catch (notifErr) {
        console.error('[Sprint 17.11] Discount rejection notification error:', notifErr.message);
      }

      await tx.activityLog.create({
        data: {
          gymId,
          ownerId: gym.owner.id,
          action: `❌ رفض طلب أكواد خصم إضافية للمالك ${gym.owner.name}`,
          details: JSON.stringify({ reason: rejectReason, superOwnerId: req.user.id }),
        },
      });
    });

    return success(res, { approved: false }, 'تم رفض الطلب');
  }

  // QA 4: ALL inside ONE transaction - code creation + system events
  const result = await prisma.$transaction(async (tx) => {
    // Create codes
    const created = [];
    for (let i = 0; i < count; i++) {
      const code = `EXTRA-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const dc = await tx.discountCode.create({
        data: { gymId, code, maxUses: 1 },
      });
      created.push(dc);
    }

    // System chat
    await tx.chatMessage.create({
      data: {
        senderId: req.user.id,
        receiverId: gym.owner.id,
        message: `✅ تمت الموافقة على طلبك.\nتمت إضافة +${count} أكواد خصم إلى حسابك.\nيمكنك الآن إنشاء أكواد خصم جديدة.`,
        messageType: 'system',
      },
    });

    // Notification (Sprint 17.11: route to the specific gym owner via NotificationService.
    // The previous `target: 'all'` broadcast was a privacy bug — it notified every user.)
    try {
      const notificationService = require('../services/notification.service');
      await notificationService.notifyUser({
        userId: gym.owner.id,
        title: '✅ تمت الموافقة على طلب أكواد الخصم',
        message: `تمت إضافة +${count} أكواد خصم إلى حسابك.`,
        category: 'system',
        priority: 'normal',
        actionUrl: 'owner-discounts.html',
        metadata: { type: 'discount_codes_approved', gymId, count },
      });
    } catch (notifErr) {
      console.error('[Sprint 17.11] Discount approval notification error:', notifErr.message);
    }

    // Activity log
    await tx.activityLog.create({
      data: {
        gymId,
        ownerId: gym.owner.id,
        action: `✅ تمت الموافقة على طلب أكواد خصم إضافية للمالك ${gym.owner.name} (+${count})`,
        details: JSON.stringify({ count, superOwnerId: req.user.id }),
      },
    });

    return { created: created.length };
  });

  success(res, result, `تم إضافة ${count} أكواد خصم`, 201);
});

const validateDiscountCode = asyncHandler(async (req, res) => {
  const { code } = req.body;
  if (!code) throw new AppError('كود الخصم مطلوب', 400, 'VALIDATION');

  const discountCode = await prisma.discountCode.findUnique({
    where: { code: code.toUpperCase() },
    include: { campaign: true },
  });
  if (!discountCode) {
    return success(res, { isValid: false, reason: 'INVALID', message: '✕ كود الخصم غير صالح' }, 'تحقق الكود');
  }

  // Check if disabled
  if (discountCode.isDisabled) {
    return success(res, { isValid: false, reason: 'DISABLED', message: '✕ كود الخصم معطل' }, 'تحقق الكود');
  }

  // Check expiration
  const now = new Date();
  if (discountCode.expiresAt && discountCode.expiresAt < now) {
    return success(res, { isValid: false, reason: 'EXPIRED', message: '✕ كود الخصم منتهي الصلاحية' }, 'تحقق الكود');
  }

  // Check usage limit
  if (discountCode.usageCount >= discountCode.maxUses) {
    return success(res, { isValid: false, reason: 'LIMIT_REACHED', message: '✕ تم الوصول للحد الأقصى لاستخدام هذا الكود' }, 'تحقق الكود');
  }

  // Valid
  const discountPercent = discountCode.campaign?.discountPercent || 0;
  return success(res, {
    isValid: true,
    code: discountCode.code,
    campaignName: discountCode.campaign?.name || null,
    discountPercent,
    message: `✓ كود خصم صالح - خصم ${discountPercent}%`,
  }, 'تحقق الكود');
});

const applyDiscountCode = asyncHandler(async (req, res) => {
  const { code, packageId } = req.body;
  if (!code) throw new AppError('كود الخصم مطلوب', 400, 'VALIDATION');

  const discountCode = await prisma.discountCode.findUnique({
    where: { code: code.toUpperCase() },
    include: { campaign: true },
  });
  if (!discountCode) throw new AppError('كود الخصم غير صالح', 404, 'INVALID_CODE');
  if (discountCode.isDisabled) throw new AppError('كود الخصم معطل', 400, 'CODE_DISABLED');
  const now = new Date();
  if (discountCode.expiresAt && discountCode.expiresAt < now) throw new AppError('كود الخصم منتهي الصلاحية', 400, 'CODE_EXPIRED');
  if (discountCode.usageCount >= discountCode.maxUses) throw new AppError('تم الوصول للحد الأقصى لاستخدام هذا الكود', 400, 'LIMIT_REACHED');

  // Get the package to calculate discount
  const pkg = packageId ? await prisma.subscriptionPackage.findUnique({ where: { id: packageId } }) : null;
  if (!pkg) throw new AppError('الباقة غير موجودة', 404, 'PACKAGE_NOT_FOUND');

  // Find campaign for discount percentage
  let discountPercent = 0;
  if (discountCode.campaignId) {
    const campaign = await prisma.discountCampaign.findUnique({ where: { id: discountCode.campaignId } });
    if (campaign) discountPercent = campaign.discountPercent;
  }

  const originalPrice = pkg.price;
  const discountAmount = originalPrice * (discountPercent / 100);
  const finalPrice = originalPrice - discountAmount;

  success(res, {
    code: discountCode.code,
    campaignName: discountCode.campaign?.name || null,
    discountPercent,
    originalPrice,
    discountAmount,
    finalPrice,
    isValid: true,
  }, 'تم تطبيق الخصم');
});

/**
 * POST /discount/offer-broadcast (super_owner — معضل)
 * Publish a platform offer to every trainee as a معضل card in their read-only
 * system channel (conversation preview + realtime). Optionally attach an active
 * store coupon so the card carries a redeemable code.
 */
const offerBroadcast = asyncHandler(async (req, res) => {
  const { title, body, code } = req.body || {};
  const cleanTitle = typeof title === 'string' ? title.trim().slice(0, 120) : '';
  const cleanBody = typeof body === 'string' ? body.trim().slice(0, 600) : '';
  if (!cleanTitle || !cleanBody) {
    throw new AppError('العنوان والمحتوى مطلوبان', 400, 'VALIDATION');
  }

  let offerCode = null;
  if (code && String(code).trim()) {
    offerCode = await prisma.storeDiscountCode.findUnique({
      where: { code: String(code).trim().toUpperCase() },
    });
    const now = new Date();
    if (
      !offerCode ||
      !offerCode.isActive ||
      (offerCode.startsAt && offerCode.startsAt > now) ||
      (offerCode.expiresAt && offerCode.expiresAt < now) ||
      (offerCode.maxUses != null && offerCode.usageCount >= offerCode.maxUses)
    ) {
      throw new AppError('كود الخصم غير صالح أو منتهي', 400, 'INVALID_CODE');
    }
  }

  const trainees = await prisma.traineeProfile.findMany({ select: { userId: true } });
  const ids = [...new Set(trainees.map((t) => t.userId).filter(Boolean))].slice(0, 2000);
  if (!ids.length) {
    return success(res, { count: 0, code: offerCode ? offerCode.code : null }, 'تم نشر العرض', 201);
  }

  const codeLine = offerCode
    ? '\n\n🎟️ كود الخصم: **' + offerCode.code + '** — خصم ' + offerCode.discountPercent + '%' +
      (offerCode.minOrderAmount > 0 ? ' (الحد الأدنى للطلب ' + offerCode.minOrderAmount + ' ج.م)' : '')
    : '';

  const count = await notifyUsers(
    req.io,
    ids,
    req.user.id,
    '🏷️ **معضل — عرض خاص**\n**' + cleanTitle + '**\n' + cleanBody + codeLine,
    'offer',
    {
      title: cleanTitle,
      body: cleanBody,
      code: offerCode ? offerCode.code : null,
      discountPercent: offerCode ? offerCode.discountPercent : null,
      minOrderAmount: offerCode ? offerCode.minOrderAmount : null,
      actionUrl: '/trainee-store.html',
    },
    '🏷️',
  );

  success(res, { count, code: offerCode ? offerCode.code : null }, 'تم نشر العرض لجميع المتدربين', 201);
});

module.exports = {
  createCampaign, getCampaigns, updateCampaign, deleteCampaign,
  generateCode, getMyCodes, requestMoreCodes, increaseAvailableCodes,
  validateDiscountCode, applyDiscountCode, offerBroadcast,
};
