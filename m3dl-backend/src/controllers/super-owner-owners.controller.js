const prisma = require('../config/prisma');
const crypto = require('crypto');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const authService = require('../auth/auth.service');
const cacheService = require('../services/cache.service');
const { notifyUsers, notifySuperOwners } = require('../utils/systemInbox');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^01[0-9]{9}$/;

/**
 * Shared validation for the super-owner "add / edit owner" forms.
 * Mirrors the checks the UI already performs so the API cannot be bypassed.
 */
function validateOwnerInput(body, { requirePassword = false } = {}) {
  const name = String(body.name || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const phone = String(body.phone || '').trim();
  const password = body.password ? String(body.password) : '';

  if (!name || !email) throw new AppError('الاسم والبريد الإلكتروني مطلوبان', 400, 'VALIDATION');
  if (!EMAIL_RE.test(email)) throw new AppError('البريد الإلكتروني غير صالح', 400, 'VALIDATION');
  if (phone && !PHONE_RE.test(phone)) {
    throw new AppError('رقم الهاتف يجب أن يبدأ بـ 01 ويتكون من 11 رقم', 400, 'VALIDATION');
  }
  if (requirePassword && !password) throw new AppError('كلمة المرور مطلوبة', 400, 'VALIDATION');
  if (password && password.length < 6) {
    throw new AppError('كلمة المرور يجب أن تكون 6 أحرف على الأقل', 400, 'VALIDATION');
  }

  return { name, email, phone, password };
}

async function assertEmailFree(email, userId = null) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing && existing.id !== userId) {
    throw new AppError('البريد الإلكتروني مستخدم بالفعل', 409, 'EMAIL_EXISTS');
  }
}

async function assertPhoneFree(phone, userId = null) {
  if (!phone) return;
  const existing = await prisma.user.findUnique({ where: { phone } });
  if (existing && existing.id !== userId) {
    throw new AppError('رقم الهاتف مستخدم بالفعل', 409, 'PHONE_EXISTS');
  }
}

async function uniqueGymCode(seed) {
  const prefix = String(seed || 'GYM').replace(/[^\w]/g, '').toUpperCase().slice(0, 4) || 'GYM';
  for (let attempt = 0; attempt < 12; attempt++) {
    const code = prefix + crypto.randomBytes(3).toString('hex').toUpperCase();
    const clash = await prisma.gym.findUnique({ where: { code } });
    if (!clash) return code;
  }
  return prefix + Date.now().toString(36).toUpperCase();
}

/**
 * GET /owners — super-owner owners directory.
 * Returns owner AND super_owner accounts with the gym/status/counter fields the
 * management page renders (the generic /owner/users payload lacks them).
 */
const listOwners = asyncHandler(async (req, res) => {
  const users = await prisma.user.findMany({
    where: { role: { in: ['owner', 'super_owner'] }, deletedAt: null },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      ownerApproved: true,
      createdAt: true,
      lastLoginAt: true,
      gyms: { select: { id: true, name: true, address: true, city: true } },
    },
  });

  const gymRows = users.flatMap((u) => u.gyms);
  const gymIds = gymRows.map((g) => g.id);

  // Prisma 6 groupBy cannot count relation fields (GymCountAggregateOutputType
  // only exposes scalar columns), so the coach/trainee links are counted from
  // the join rows directly. Revenue stays a groupBy on scalar columns.
  const [coachLinks, traineeLinks, revenue] = await Promise.all([
    gymIds.length
      ? prisma.gymCoach.findMany({ where: { gymId: { in: gymIds } }, select: { gymId: true } })
      : Promise.resolve([]),
    gymIds.length
      ? prisma.gymTrainee.findMany({ where: { gymId: { in: gymIds } }, select: { gymId: true } })
      : Promise.resolve([]),
    gymIds.length
      ? prisma.financialRecord.groupBy({
          by: ['gymId'],
          where: { gymId: { in: gymIds }, type: 'income' },
          _sum: { amount: true },
        })
      : Promise.resolve([]),
  ]);

  const countByGym = new Map();
  for (const link of coachLinks) {
    const cur = countByGym.get(link.gymId) || { trainees: 0, coaches: 0 };
    cur.coaches += 1;
    countByGym.set(link.gymId, cur);
  }
  for (const link of traineeLinks) {
    const cur = countByGym.get(link.gymId) || { trainees: 0, coaches: 0 };
    cur.trainees += 1;
    countByGym.set(link.gymId, cur);
  }
  const revenueByGym = new Map(revenue.map((r) => [r.gymId, r._sum.amount || 0]));

  const owners = users.map((u) => {
    const isSuperOwner = u.role === 'super_owner';
    const traineesCount = u.gyms.reduce((sum, g) => sum + (countByGym.get(g.id)?.trainees || 0), 0);
    const coachesCount = u.gyms.reduce((sum, g) => sum + (countByGym.get(g.id)?.coaches || 0), 0);
    const gymRevenue = u.gyms.reduce((sum, g) => sum + (revenueByGym.get(g.id) || 0), 0);
    const primaryGym = u.gyms[0] || null;

    return {
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      role: u.role,
      isSuperOwner,
      status: isSuperOwner || u.ownerApproved ? 'active' : 'inactive',
      ownerApproved: u.ownerApproved,
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt,
      gymId: primaryGym?.id || null,
      gymName: primaryGym?.name || null,
      gymAddress: primaryGym?.address || null,
      city: primaryGym?.city || null,
      traineesCount,
      coachesCount,
      revenue: gymRevenue,
    };
  });

  success(res, owners, 'Owners loaded');
});

/**
 * POST /owners — super owner creates an owner account (+ its first gym).
 * The password is the one the super owner typed, so the new owner can log in
 * immediately: the Supabase user is created confirmed/e-mail-verified.
 */
const createOwner = asyncHandler(async (req, res) => {
  const { name, email, phone, password } = validateOwnerInput(req.body, { requirePassword: true });

  const gymName = String(req.body.gymName || '').trim();
  const gymAddress = String(req.body.gymAddress || '').trim();
  const city = String(req.body.city || '').trim();
  if (!gymName || !gymAddress) {
    throw new AppError('اسم الجيم وعنوانه مطلوبان', 400, 'VALIDATION');
  }

  await assertEmailFree(email);
  await assertPhoneFree(phone);

  let supabaseUser;
  try {
    supabaseUser = await authService.adminCreateUser(
      email,
      password,
      { name, role: 'owner', created_by: req.user.id },
      true // confirmed: the super owner already knows the password
    );
  } catch (err) {
    if (String(err && err.message).toLowerCase().includes('already')) {
      throw new AppError('البريد الإلكتروني مستخدم بالفعل', 409, 'EMAIL_EXISTS');
    }
    throw new AppError('فشل إنشاء حساب المستخدم', 500, 'AUTH_CREATE_FAILED');
  }

  const gymCode = await uniqueGymCode(gymName);
  let result;
  try {
    result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          supabaseId: supabaseUser.id,
          name,
          email,
          phone: phone || undefined,
          password: 'supabase-managed',
          role: 'owner',
          isEmailVerified: true,
          ownerApproved: true,
          ownerApprovedAt: new Date(),
          acceptedTerms: true,
          acceptedTermsAt: new Date(),
          acceptedTermsVersion: '1.0',
        },
      });
      const gym = await tx.gym.create({
        data: {
          name: gymName,
          address: gymAddress,
          city: city || undefined,
          phone: phone || undefined,
          code: gymCode,
          ownerId: user.id,
          isActive: true,
        },
      });
      return { user, gym };
    });
  } catch (err) {
    await authService.adminDeleteUser(supabaseUser.id).catch(() => {});
    if (err && err.code === 'P2002') {
      const field = (err.meta && err.meta.target) || [];
      throw new AppError(
        String(field).includes('phone') ? 'رقم الهاتف مستخدم بالفعل' : 'البريد الإلكتروني مستخدم بالفعل',
        409,
        'CONFLICT'
      );
    }
    throw new AppError('فشل إنشاء الحساب. تم التراجع عن العملية.', 500, 'TRANSACTION_FAILED');
  }

  try {
    await cacheService.invalidateSuperDashboardV2();
    await cacheService.invalidatePublicCatalog('gyms');
  } catch (cacheErr) {
    console.error('[super-owner-owners] cache invalidation failed:', cacheErr.message);
  }

  notifySuperOwners(
    req.io,
    req.user.id,
    '👤 **معضل**\nمالك جديد:\n• الاسم: ' + result.user.name + '\n• البريد: ' + result.user.email +
      (result.user.phone ? '\n• الهاتف: ' + result.user.phone : '') +
      '\n• الجيم: ' + result.gym.name + '\n• كود الجيم: ' + result.gym.code,
    'owner_created',
    { ownerId: result.user.id, gymId: result.gym.id, name: result.user.name, email: result.user.email },
    undefined,
    '👤'
  ).catch(() => {});

  success(res, {
    id: result.user.id,
    name: result.user.name,
    email: result.user.email,
    phone: result.user.phone,
    role: result.user.role,
    status: 'active',
    gym: { id: result.gym.id, name: result.gym.name, code: result.gym.code, address: result.gym.address, city: result.gym.city },
  }, 'تم إضافة المالك بنجاح', 201);
});

/**
 * POST /super-owners — super owner creates another super owner.
 */
const createSuperOwner = asyncHandler(async (req, res) => {
  const { name, email, phone, password } = validateOwnerInput(req.body, { requirePassword: true });

  await assertEmailFree(email);
  await assertPhoneFree(phone);

  let supabaseUser;
  try {
    supabaseUser = await authService.adminCreateUser(
      email,
      password,
      { name, role: 'super_owner', created_by: req.user.id },
      true
    );
  } catch (err) {
    if (String(err && err.message).toLowerCase().includes('already')) {
      throw new AppError('البريد الإلكتروني مستخدم بالفعل', 409, 'EMAIL_EXISTS');
    }
    throw new AppError('فشل إنشاء حساب المستخدم', 500, 'AUTH_CREATE_FAILED');
  }

  let user;
  try {
    user = await prisma.user.create({
      data: {
        supabaseId: supabaseUser.id,
        name,
        email,
        phone: phone || undefined,
        password: 'supabase-managed',
        role: 'super_owner',
        isEmailVerified: true,
        ownerApproved: true,
        ownerApprovedAt: new Date(),
        acceptedTerms: true,
        acceptedTermsAt: new Date(),
        acceptedTermsVersion: '1.0',
      },
    });
  } catch (err) {
    await authService.adminDeleteUser(supabaseUser.id).catch(() => {});
    if (err && err.code === 'P2002') {
      const field = (err.meta && err.meta.target) || [];
      throw new AppError(
        String(field).includes('phone') ? 'رقم الهاتف مستخدم بالفعل' : 'البريد الإلكتروني مستخدم بالفعل',
        409,
        'CONFLICT'
      );
    }
    throw new AppError('فشل إنشاء الحساب. تم التراجع عن العملية.', 500, 'TRANSACTION_FAILED');
  }

  try {
    await cacheService.invalidateSuperDashboardV2();
  } catch (cacheErr) {
    console.error('[super-owner-owners] cache invalidation failed:', cacheErr.message);
  }

  notifySuperOwners(
    req.io,
    req.user.id,
    '⭐ **معضل**\nSuper Owner جديد:\n• الاسم: ' + user.name + '\n• البريد: ' + user.email +
      (user.phone ? '\n• الهاتف: ' + user.phone : ''),
    'super_owner_created',
    { userId: user.id, name: user.name, email: user.email },
    undefined,
    '⭐'
  ).catch(() => {});

  success(res, {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isSuperOwner: true,
    status: 'active',
  }, 'تم إضافة Super Owner بنجاح', 201);
});

/**
 * PATCH /owners/:id — edit owner identity + primary gym details.
 */
const updateOwner = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const user = await prisma.user.findUnique({ where: { id }, include: { gyms: true } });
  if (!user || !['owner', 'super_owner'].includes(user.role)) {
    throw new AppError('المالك غير موجود', 404, 'NOT_FOUND');
  }
  if (user.role === 'super_owner') {
    throw new AppError('لا يمكن تعديل حساب Super Owner من هنا', 403, 'FORBIDDEN');
  }

  const { name, email, phone } = validateOwnerInput({ ...req.body, email: req.body.email || user.email });
  await assertEmailFree(email, user.id);
  await assertPhoneFree(phone || undefined, user.id);

  const gymName = req.body.gymName !== undefined ? String(req.body.gymName).trim() : null;
  const gymAddress = req.body.gymAddress !== undefined ? String(req.body.gymAddress).trim() : null;
  const city = req.body.city !== undefined ? String(req.body.city).trim() : null;
  const newPassword = req.body.password ? String(req.body.password) : '';

  if (newPassword && newPassword.length < 6) {
    throw new AppError('كلمة المرور يجب أن تكون 6 أحرف على الأقل', 400, 'VALIDATION');
  }

  const emailChanged = email !== user.email;
  if (emailChanged && user.supabaseId) {
    try {
      await authService.adminUpdateUser(user.supabaseId, { email });
    } catch (err) {
      throw new AppError('تعذر تحديث البريد الإلكتروني', 409, 'EMAIL_UPDATE_FAILED');
    }
  }
  if (newPassword && user.supabaseId) {
    try {
      await authService.adminUpdateUser(user.supabaseId, { password: newPassword });
    } catch (err) {
      throw new AppError('تعذر تحديث كلمة المرور', 500, 'PASSWORD_UPDATE_FAILED');
    }
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { name, email, phone: phone || null },
  });

  let gym = user.gyms[0] || null;
  const gymTouched = gymName !== null || gymAddress !== null || city !== null;
  if (gymTouched) {
    if (gym) {
      gym = await prisma.gym.update({
        where: { id: gym.id },
        data: {
          name: gymName !== null && gymName ? gymName : undefined,
          address: gymAddress !== null && gymAddress ? gymAddress : undefined,
          city: city !== null ? (city || null) : undefined,
          phone: phone || undefined,
        },
      });
    } else {
      gym = await prisma.gym.create({
        data: {
          name: gymName || updated.name + ' Gym',
          address: gymAddress || undefined,
          city: city || undefined,
          phone: phone || undefined,
          code: await uniqueGymCode(gymName || updated.name),
          ownerId: updated.id,
          isActive: true,
        },
      });
      try {
        await cacheService.invalidatePublicCatalog('gyms');
      } catch (cacheErr) {
        console.error('[super-owner-owners] catalog invalidation failed:', cacheErr.message);
      }
    }
  }

  success(res, {
    id: updated.id,
    name: updated.name,
    email: updated.email,
    phone: updated.phone,
    role: updated.role,
    gym: gym ? { id: gym.id, name: gym.name, address: gym.address, city: gym.city } : null,
  }, 'تم تحديث بيانات المالك');
});

/**
 * PATCH /owners/:id/status — suspend / reactivate an owner account.
 * Suspension = ownerApproved false, which makes every owner-scoped route answer
 * 403 OWNER_NOT_APPROVED while the account (and its data) stays intact.
 */
const updateOwnerStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const status = String(req.body.status || '').toLowerCase();
  if (!['active', 'inactive'].includes(status)) {
    throw new AppError('الحالة يجب أن تكون active أو inactive', 400, 'VALIDATION');
  }

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new AppError('المالك غير موجود', 404, 'NOT_FOUND');
  if (user.role !== 'owner') throw new AppError('لا يمكن تغيير حالة Super Owner', 403, 'FORBIDDEN');

  const updated = await prisma.user.update({
    where: { id },
    data: {
      ownerApproved: status === 'active',
      ownerApprovedAt: status === 'active' ? new Date() : user.ownerApprovedAt,
    },
  });

  try {
    await cacheService.invalidateSuperDashboardV2();
  } catch (cacheErr) {
    console.error('[super-owner-owners] cache invalidation failed:', cacheErr.message);
  }

  success(res, { id: updated.id, status: updated.ownerApproved ? 'active' : 'inactive' },
    updated.ownerApproved ? 'تم تفعيل المالك' : 'تم إيقاف المالك');
});

/**
 * POST /owners/:id/message — direct message from معضل to an owner's inbox.
 */
const messageOwner = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const message = String(req.body.message || '').trim();
  if (!message) throw new AppError('نص الرسالة مطلوب', 400, 'VALIDATION');
  if (message.length > 4000) throw new AppError('الرسالة طويلة جداً', 400, 'VALIDATION');

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || !['owner', 'super_owner'].includes(user.role)) {
    throw new AppError('المالك غير موجود', 404, 'NOT_FOUND');
  }

  await notifyUsers(req.io, [user.id], req.user.id, message, 'system', undefined, '✉️');

  success(res, { id: user.id }, 'تم إرسال الرسالة');
});

module.exports = {
  listOwners,
  createOwner,
  createSuperOwner,
  updateOwner,
  updateOwnerStatus,
  messageOwner,
};
