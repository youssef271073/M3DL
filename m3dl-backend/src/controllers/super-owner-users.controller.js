const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const authService = require('../auth/auth.service');
const logger = require('../utils/logger');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------------------------------------------------------------------------
// Storage lives in AppSettings (string key/value) so NO schema migration is
// needed - the repo's migration history is broken and production cannot take
// a new migration right now. Two key families:
//   user.gift:<userId>   -> first-open popup payload (row absent = nothing to show)
//   user.prices:<userId> -> { [packageId]: price } per-user catalog prices
// The store settings scan uses the 'store.' prefix only, so 'user.' keys are
// invisible to it.
// ---------------------------------------------------------------------------
const giftKey = (userId) => `user.gift:${userId}`;
const pricesKey = (userId) => `user.prices:${userId}`;

async function readJson(key) {
  try {
    const row = await prisma.appSettings.findUnique({ where: { key } });
    return row ? JSON.parse(row.value) : null;
  } catch (err) {
    logger.warn('[super-owner-users] readJson failed', { key, error: err.message });
    return null;
  }
}

async function writeJson(key, value) {
  const stringValue = JSON.stringify(value);
  await prisma.appSettings.upsert({
    where: { key },
    create: { key, value: stringValue },
    update: { value: stringValue },
  });
}

async function deleteKey(key) {
  await prisma.appSettings.deleteMany({ where: { key } });
}

/**
 * POST /super-owner/users
 *
 * Create any user account directly: email + password + two-part name.
 * For trainees the super owner can additionally GIFT a package:
 *   - durationDays: any length they want (defaults to package months x 30)
 *   - coachUserId : assign a coach (stored as an active CoachTrainee link)
 *   - price       : a personal catalog price for that package
 * The gift payload is written to user.gift:<id> and pops up the first time
 * the user opens their account; dismissing it deletes the row.
 */
const createUser = asyncHandler(async (req, res) => {
  const {
    email, password, firstName, lastName,
    role = 'trainee', packageId, durationDays, coachUserId, price,
  } = req.body || {};

  const normalizedEmail = String(email || '').trim().toLowerCase();
  const first = String(firstName || '').trim();
  const last = String(lastName || '').trim();
  const name = `${first} ${last}`.trim();

  if (!EMAIL_RE.test(normalizedEmail)) throw new AppError('البريد الإلكتروني غير صالح', 400, 'VALIDATION');
  if (!first || !last) throw new AppError('الاسم الأول واسم العائلة مطلوبان', 400, 'VALIDATION');
  if (!password || String(password).length < 8) {
    throw new AppError('كلمة المرور يجب أن تكون8 أحرف على الأقل', 400, 'VALIDATION');
  }
  if (!['trainee', 'coach', 'super_owner'].includes(role)) {
    throw new AppError('الدور غير صالح', 400, 'VALIDATION');
  }

  // Gift options only make sense for a trainee account
  const wantsGift = !!(packageId || coachUserId || price !== undefined && price !== null && price !== '');
  if (wantsGift && role !== 'trainee') {
    throw new AppError('الباقة والكوتش والسعر مخصصون للحسابات التدريبية فقط', 400, 'VALIDATION');
  }

  let pkg = null;
  let coachUser = null;
  if (packageId) {
    pkg = await prisma.subscriptionPackage.findUnique({ where: { id: String(packageId) } });
    if (!pkg || !pkg.isActive) throw new AppError('الباقة غير موجودة', 404, 'PACKAGE_NOT_FOUND');
  }
  if (coachUserId) {
    coachUser = await prisma.user.findUnique({
      where: { id: String(coachUserId) },
      include: { coachProfile: { select: { id: true, signupStatus: true } } },
    });
    if (!coachUser || coachUser.role !== 'coach' || !coachUser.coachProfile) {
      throw new AppError('الكابتن غير موجود', 404, 'COACH_NOT_FOUND');
    }
  }

  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) throw new AppError('هذا البريد مسجّل بالفعل', 409, 'EMAIL_EXISTS');

  // Explicit days win; otherwise package months x 30.
  const days = pkg
    ? (Number(durationDays) > 0 ? Math.round(Number(durationDays)) : (pkg.months || 1) * 30)
    : null;

  let supabaseUser;
  try {
    supabaseUser = await authService.adminCreateUser(
      normalizedEmail,
      String(password),
      { name, role, created_by: req.user.id },
      true // confirmed: the super owner already knows the password
    );
  } catch (err) {
    if (String(err && err.message).toLowerCase().includes('already')) {
      throw new AppError('هذا البريد مسجّل بالفعل', 409, 'EMAIL_EXISTS');
    }
    logger.error('[super-owner-users] supabase create failed', { error: err.message });
    throw new AppError('فشل إنشاء حساب الدخول', 500, 'AUTH_CREATE_FAILED');
  }

  let user;
  try {
    user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          supabaseId: supabaseUser.id,
          name,
          email: normalizedEmail,
          password: 'supabase-managed',
          role,
          isEmailVerified: true,
        },
      });

      if (role === 'trainee') {
        await tx.traineeProfile.create({ data: { userId: created.id } });
      } else if (role === 'coach') {
        await tx.coachProfile.create({ data: { userId: created.id, signupStatus: 'active' } });
      }

      if (pkg) {
        const profile = await tx.traineeProfile.findUnique({ where: { userId: created.id } });
        const startsAt = new Date();
        const endsAt = new Date(startsAt.getTime() + days * 24 * 60 * 60 * 1000);
        await tx.subscription.create({
          data: {
            traineeId: profile.id,
            packageId: pkg.id,
            startsAt,
            endsAt,
            isActive: true,
          },
        });

        if (coachUser && coachUser.coachProfile) {
          await tx.coachTrainee.create({
            data: {
              coachId: coachUser.coachProfile.id,
              traineeId: profile.id,
              status: 'active',
            },
          });
        }
      }

      return created;
    });
  } catch (err) {
    await authService.adminDeleteUser(supabaseUser.id).catch(() => {});
    if (err && err.code === 'P2002') {
      throw new AppError('هذا البريد مسجّل بالفعل', 409, 'CONFLICT');
    }
    logger.error('[super-owner-users] transaction failed', { error: err.message });
    throw new AppError('فشل إنشاء الحساب في قاعدة البيانات', 500, 'TRANSACTION_FAILED');
  }

  // First-open gift row (existence = popup pending) + personal price.
  if (pkg) {
    const gift = {
      createdByName: req.user.name,
      planName: pkg.nameAr || pkg.name,
      durationDays: days,
      createdAt: new Date().toISOString(),
    };
    if (coachUser) gift.coachName = coachUser.name;

    const priceValue = price === '' || price === undefined || price === null ? null : Number(price);
    if (priceValue != null && Number.isFinite(priceValue)) {
      gift.price = priceValue;
      await writeJson(pricesKey(user.id), { [pkg.id]: priceValue });
    }
    await writeJson(giftKey(user.id), gift);
  }

  logger.info('[super-owner-users] user created', {
    by: req.user.id, userId: user.id, role, packageId: pkg && pkg.id, days,
  });

  success(res, {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    giftPending: !!pkg,
    package: pkg ? { id: pkg.id, name: pkg.nameAr || pkg.name, durationDays: days } : null,
    coach: coachUser ? { id: coachUser.id, name: coachUser.name } : null,
  }, 'تم إنشاء الحساب بنجاح', 201);
});

/**
 * PUT /super-owner/users/:id/prices
 * Replace the per-user catalog prices ({ [packageId]: price }); null/empty
 * clears them so the user sees the normal catalog again.
 */
const updateUserPrices = asyncHandler(async (req, res) => {
  const userId = String(req.params.id);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true },
  });
  if (!user) throw new AppError('المستخدم غير موجود', 404, 'USER_NOT_FOUND');

  const raw = req.body && req.body.customPrices;
  if (raw != null && (typeof raw !== 'object' || Array.isArray(raw))) {
    throw new AppError('الأسعار غير صالحة', 400, 'VALIDATION');
  }

  const cleaned = {};
  if (raw) {
    for (const [packageId, value] of Object.entries(raw)) {
      const num = Number(value);
      if (!packageId || !Number.isFinite(num) || num < 0) {
        throw new AppError('سعر غير صالح', 400, 'VALIDATION');
      }
      cleaned[String(packageId)] = num;
    }
  }

  if (Object.keys(cleaned).length === 0) {
    await deleteKey(pricesKey(user.id));
  } else {
    await writeJson(pricesKey(user.id), cleaned);
  }

  logger.info('[super-owner-users] prices updated', { by: req.user.id, userId, count: Object.keys(cleaned).length });
  success(res, { userId: user.id, customPrices: cleaned }, 'تم تحديث الأسعار', 200);
});

/**
 * GET /super-owner/users/:id/prices - read one user's personal prices
 * (used to prefill the price editor).
 */
const getUserPrices = asyncHandler(async (req, res) => {
  const userId = String(req.params.id);
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true } });
  if (!user) throw new AppError('المستخدم غير موجود', 404, 'USER_NOT_FOUND');
  const prices = await readJson(pricesKey(user.id));
  success(res, { userId: user.id, customPrices: prices || {} }, 'تم', 200);
});

/**
 * GET /super-owner/coaches - coach dropdown for gifting/assignment.
 */
const listCoaches = asyncHandler(async (req, res) => {
  const coaches = await prisma.user.findMany({
    where: {
      role: 'coach',
      deletedAt: null,
      coachProfile: { is: { signupStatus: 'active' } },
    },
    select: { id: true, name: true, email: true },
    orderBy: { name: 'asc' },
    take: 500,
  });
  success(res, coaches, 'Coaches loaded', 200);
});

module.exports = { createUser, updateUserPrices, getUserPrices, listCoaches, giftKey, pricesKey, readJson };
