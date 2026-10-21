const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');
const authService = require('../auth/auth.service');
const cacheService = require('../services/cache.service');
const crypto = require('crypto');
const { notifySuperOwners, notifyUsers } = require('../utils/systemInbox');

/**
 * Owner creates a coach account and links to their gym
 * POST /owner/actions/create-coach
 *
 * Flow:
 *   1. Validate input
 *   2. Create Supabase Auth user (admin, email_confirm: true)
 *   3. In Prisma transaction: create User + CoachProfile + gym link + certificates + welcome chat
 *   4. If Prisma fails → delete Supabase user (rollback)
 *   5. Return success
 */
const createCoach = asyncHandler(async (req, res) => {
  const { name, email, password, phone, gender, birthDate, nationalId, coachType, specialization, yearsOfExperience, biography, languages, employmentType, salary, workingDays, workingHours, acceptingNewTrainees, maxTrainees, certificates } = req.body;
  if (!name || !email) {
    throw new AppError('الاسم والبريد الإلكتروني مطلوبان', 400, 'VALIDATION');
  }
  // The password is OPTIONAL on purpose: the coach activates his own account
  // with the invite code and picks his own password, so the gym owner never
  // knows (or sets) it. A random throw-away password is only needed to
  // satisfy Supabase Auth at creation time.
  if (password && String(password).length < 6) {
    throw new AppError('كلمة المرور يجب أن تكون 6 أحرف على الأقل', 400, 'VALIDATION');
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new AppError('البريد الإلكتروني مستخدم بالفعل', 409, 'EMAIL_EXISTS');
  }

  const myGym = await prisma.gym.findFirst({
    where: { ownerId: req.user.id },
    orderBy: { createdAt: 'asc' },
  });
  if (!myGym) {
    throw new AppError('ليس لديك جيم بعد', 400, 'NO_GYM');
  }

  // Step 1: Create Supabase Auth user (email pre-confirmed, no bcrypt)
  let supabaseUser;
  try {
    // Random placeholder password - the coach replaces it himself when he
    // activates the account with the invite code.
    const initialPassword = password
      ? String(password)
      : `M3dl!${crypto.randomBytes(8).toString('hex')}`;
    supabaseUser = await authService.adminCreateUser(
      normalizedEmail,
      initialPassword,
      { name, role: 'coach', created_by: req.user.id },
      true // email_confirm: true — owner vouches for them
    );
  } catch (err) {
    throw new AppError('فشل إنشاء حساب المستخدم', 500, 'AUTH_CREATE_FAILED');
  }

  const supabaseId = supabaseUser.id;

  // Build coach profile data
  const coachProfileData = {};
  if (coachType) coachProfileData.coachType = coachType;
  if (specialization) coachProfileData.specialization = specialization;
  if (yearsOfExperience !== undefined) coachProfileData.yearsOfExperience = Number(yearsOfExperience);
  if (biography) coachProfileData.biography = biography;
  if (languages) coachProfileData.languages = languages;
  if (employmentType) coachProfileData.employmentType = employmentType;
  if (salary !== undefined) coachProfileData.salary = Number(salary);
  if (workingDays) coachProfileData.workingDays = workingDays;
  if (workingHours) coachProfileData.workingHours = workingHours;
  if (nationalId) coachProfileData.nationalId = nationalId;
  if (birthDate) coachProfileData.birthDate = new Date(birthDate);
  if (gender) coachProfileData.gender = gender;
  if (acceptingNewTrainees !== undefined) coachProfileData.acceptingNewTrainees = Boolean(acceptingNewTrainees);
  if (maxTrainees !== undefined) coachProfileData.maxTrainees = Number(maxTrainees);

  // Owner-uploaded certificates are auto-approved
  const hasCertificates = certificates && Array.isArray(certificates) && certificates.length > 0;
  if (hasCertificates) {
    coachProfileData.verifiedCoach = true;
  }

  // Invite code: the account is created but NOT usable yet (pending_invite).
  // The owner shares this code with the coach, who claims it from the login
  // page (gym + code + his own password) — no extra data, no approval wait.
  const inviteCode =
    'M3DL' +
    crypto.randomBytes(3).toString('hex').toUpperCase() +
    String(Date.now()).slice(-3);
  coachProfileData.inviteCode = inviteCode;
  coachProfileData.invitedById = req.user.id;
  coachProfileData.signupStatus = 'pending_invite';
  coachProfileData.requestedAt = new Date();

  // Step 2: Create Prisma User + relations in atomic transaction
  let result;
  try {
    result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          supabaseId,
          name: String(name).trim(),
          email: normalizedEmail,
          phone: phone || undefined,
          // Prisma requires the column; Supabase Auth owns the real secret.
          password: 'supabase-managed',
          role: 'coach',
          coachProfile: { create: coachProfileData },
        },
        include: { coachProfile: true },
      });

      // Link coach to gym
      await tx.gymCoach.create({
        data: {
          gymId: myGym.id,
          coachId: user.coachProfile.id,
        },
      });

      // Create certificates if provided (auto-approved since owner uploads them)
      if (hasCertificates) {
        for (const cert of certificates) {
          await tx.coachCertificate.create({
            data: {
              coachId: user.coachProfile.id,
              name: cert.name || 'Certificate',
              issuer: cert.issuer || 'Owner',
              issueDate: cert.issueDate ? new Date(cert.issueDate) : new Date(),
              expirationDate: cert.expirationDate ? new Date(cert.expirationDate) : null,
              description: cert.description || null,
              imageUrl: cert.imageUrl || '',
              status: 'approved',
              reviewedById: req.user.id,
              reviewedAt: new Date(),
            },
          });
        }
      }

      // Create automatic welcome conversation
      const welcomeMessage = 'مرحبًا بك في فريق العمل.\nتم إنشاء حسابك بواسطة مالك الجيم.\nيمكنك استخدام البريد الإلكتروني الذي تم تسجيله للدخول إلى التطبيق.\nإذا احتجت أي معلومات إضافية تواصل مع مالك الجيم من خلال هذه المحادثة.';
      await tx.chatMessage.create({
        data: {
          senderId: req.user.id,
          receiverId: user.id,
          message: welcomeMessage,
          messageType: 'system',
          isRead: false,
          isDelivered: false,
        },
      });

      return user;
    });
  } catch (err) {
    // Rollback: Supabase user was created but Prisma transaction failed
    await authService.adminDeleteUser(supabaseId).catch(() => {});
    throw new AppError('فشل إنشاء الحساب. تم التراجع عن العملية.', 500, 'TRANSACTION_FAILED');
  }

  // Phase 3 — new coach → super-owner dashboard V2 (global coach count) stale.
  try {
    await cacheService.invalidateSuperDashboardV2();
  } catch (cacheErr) {
    console.error('[Phase 3] super dashboard invalidation failed:', cacheErr.message);
  }

  // Phase 5 — a new gym coach changes the owner's legacy dashboard coach counts
  // (m3dl:gym:{...}:dashboard) and shows up in the public per-gym coach list
  // (m3dl:public:global:gyms:{gymId}:coaches). After the DB commit; never throws.
  try {
    await cacheService.invalidateGymDashboard(myGym.id);
    await cacheService.invalidatePublicCatalog('gyms');
  } catch (cacheErr) {
    console.error('[Phase 5] coach-creation cache invalidation failed:', cacheErr.message);
  }

  // معضل (super owner) gets the full coach data card — including the invite
  // code the owner will share with the coach.
  const coachCard =
    '👤 **معضل**\nكوتش جديد من جيم ' + myGym.name + ':\n' +
    '• الاسم: ' + result.name + '\n• البريد: ' + result.email +
    (result.phone ? '\n• الهاتف: ' + result.phone : '') +
    (coachProfileData.specialization ? '\n• التخصص: ' + coachProfileData.specialization : '') +
    (coachProfileData.yearsOfExperience !== undefined ? '\n• الخبرة: ' + coachProfileData.yearsOfExperience + ' سنة' : '') +
    '\n• كود الدعوة: ' + inviteCode + '\n• الحالة: بانتظار الكوتش يفعّل حسابه بالكود';
  notifySuperOwners(req.io, req.user.id, coachCard, 'coach_created', {
    coachUserId: result.id,
    coachProfileId: result.coachProfile.id,
    name: result.name,
    email: result.email,
    phone: result.phone || null,
    gymId: myGym.id,
    gymName: myGym.name,
    inviteCode,
    specialization: coachProfileData.specialization || null,
    yearsOfExperience: coachProfileData.yearsOfExperience ?? null,
  }, undefined, '👤').catch(() => {});

  success(res, {
    id: result.id,
    supabaseId: result.supabaseId,
    name: result.name,
    email: result.email,
    role: result.role,
    coachProfile: result.coachProfile,
    inviteCode,
    signupStatus: 'pending_invite',
    verifiedCoach: hasCertificates || false,
    certificatesCount: certificates?.length || 0,
  }, 'تم إنشاء حساب الكوتش — ابعت كود الدعوة للكوتش يفعّل حسابه', 201);
});

/**
 * Owner creates a trainee account and links to their gym
 * POST /owner/actions/create-trainee
 *
 * Flow:
 *   1. Validate input
 *   2. Create Supabase Auth user (admin, email_confirm: true)
 *   3. In Prisma transaction: create User + TraineeProfile + TraineeSettings + gym link
 *   4. If Prisma fails → delete Supabase user (rollback)
 *   5. Return success
 */
const createTrainee = asyncHandler(async (req, res) => {
  const { name, email, password, age, heightCm, weightKg, goal, phone } = req.body;
  if (!name || !email || !password) {
    throw new AppError('الاسم والبريد الإلكتروني وكلمة السر مطلوبة', 400, 'VALIDATION');
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new AppError('البريد الإلكتروني مستخدم بالفعل', 409, 'EMAIL_EXISTS');
  }

  // Get owner's gym
  const myGym = await prisma.gym.findFirst({
    where: { ownerId: req.user.id },
    orderBy: { createdAt: 'asc' },
  });
  if (!myGym) {
    throw new AppError('ليس لديك جيم بعد', 400, 'NO_GYM');
  }

  // Step 1: Create Supabase Auth user (email pre-confirmed, no bcrypt)
  let supabaseUser;
  try {
    supabaseUser = await authService.adminCreateUser(
      normalizedEmail,
      String(password),
      { name, role: 'trainee', created_by: req.user.id },
      true // email_confirm: true — owner vouches for them
    );
  } catch (err) {
    throw new AppError('فشل إنشاء حساب المستخدم', 500, 'AUTH_CREATE_FAILED');
  }

  const supabaseId = supabaseUser.id;

  // Step 2: Create Prisma User + relations in atomic transaction
  let result;
  try {
    result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          supabaseId,
          name: String(name).trim(),
          email: normalizedEmail,
          phone: phone || undefined,
          // Prisma requires the column; Supabase Auth owns the real secret.
          password: 'supabase-managed',
          role: 'trainee',
        },
      });

      // Create TraineeProfile
      const profile = await tx.traineeProfile.create({
        data: {
          userId: user.id,
          age: age ? Number(age) : undefined,
          heightCm: heightCm ? Number(heightCm) : undefined,
          weightKg: weightKg ? Number(weightKg) : undefined,
          goal: goal || undefined,
        },
      });

      // Create TraineeSettings
      await tx.traineeSettings.create({
        data: { traineeId: profile.id },
      });

      // Link trainee to gym
      await tx.gymTrainee.create({
        data: {
          gymId: myGym.id,
          traineeId: profile.id,
        },
      });

      return { ...user, traineeProfile: profile };
    });
  } catch (err) {
    // Rollback: Supabase user was created but Prisma transaction failed
    await authService.adminDeleteUser(supabaseId).catch(() => {});
    throw new AppError('فشل إنشاء الحساب. تم التراجع عن العملية.', 500, 'TRANSACTION_FAILED');
  }

  // Phase 2 — new trainee joined the gym -> gym leaderboard membership changed
  try {
    await cacheService.invalidateLeaderboard('gym', myGym.id);
  } catch (cacheErr) {
    console.error('[Phase 2] leaderboard invalidation failed:', cacheErr.message);
  }

  // Phase 3 — new trainee → owner dashboard V2 (newMembersThisMonth / gymTrainee)
  // + super-owner dashboard V2 (global trainee count) are stale.
  try {
    await cacheService.invalidateDashboardV2ForGym(myGym.id);
    await cacheService.invalidateSuperDashboardV2();
  } catch (cacheErr) {
    console.error('[Phase 3] dashboard invalidation failed:', cacheErr.message);
  }

  success(res, {
    id: result.id,
    supabaseId: result.supabaseId,
    name: result.name,
    email: result.email,
    role: result.role,
    age: result.traineeProfile?.age,
    heightCm: result.traineeProfile?.heightCm,
    weightKg: result.traineeProfile?.weightKg,
    goal: result.traineeProfile?.goal,
  }, 'تم إضافة المتدرب بنجاح', 201);
});

/**
 * Owner records a financial transaction
 * POST /owner/actions/finance-record
 */
const createFinanceRecord = asyncHandler(async (req, res) => {
  const { type, category, amount, description, reference } = req.body;
  if (!type || !amount || amount <= 0) {
    throw new AppError('نوع الحركة والمبلغ مطلوبان', 400, 'VALIDATION');
  }
  if (!['income', 'expense'].includes(type)) {
    throw new AppError('نوع الحركة يجب أن يكون income أو expense', 400, 'VALIDATION');
  }

  // Get owner's gym
  const myGym = await prisma.gym.findFirst({
    where: { ownerId: req.user.id },
    orderBy: { createdAt: 'asc' },
  });
  if (!myGym) {
    throw new AppError('ليس لديك جيم بعد', 400, 'NO_GYM');
  }

  const record = await prisma.financialRecord.create({
    data: {
      gymId: myGym.id,
      type,
      category: category || 'other',
      amount: Number(amount),
      description: description || null,
      reference: reference || null,
      recordedById: req.user.id,
      recordedAt: new Date(),
    },
  });

  // Phase 3 — a financial-record write invalidates (AFTER commit):
  //   - the owner's Dashboard V2 (revenue/expense KPIs + trend charts),
  //   - the gym-scoped + global financial aggregates (analytics totals),
  //   - the super-owner Dashboard V2 (platform revenue).
  try {
    await cacheService.invalidateDashboardV2ForGym(myGym.id);
    await cacheService.invalidateFinancialForGym(myGym.id);
    await cacheService.invalidateSuperDashboardV2();
  } catch (cacheErr) {
    console.error('[Phase 3] financial cache invalidation failed:', cacheErr.message);
  }

  success(res, record, 'تم تسجيل الحركة المالية بنجاح', 201);
});

/**
 * Owner gets financial records
 * GET /owner/actions/finance-records
 */
const getFinanceRecords = asyncHandler(async (req, res) => {
  const myGym = await prisma.gym.findFirst({
    where: { ownerId: req.user.id },
    orderBy: { createdAt: 'asc' },
  });
  if (!myGym) {
    throw new AppError('ليس لديك جيم بعد', 400, 'NO_GYM');
  }

  const { type, offset } = req.query;
  const { page, limit, take } = parsePagination(req.query);
  const where = { gymId: myGym.id };
  if (type && ['income', 'expense'].includes(type)) {
    where.type = type;
  }

  // offset (if provided) wins for backward-compat; otherwise page-driven skip.
  const rawOffset = Number(offset);
  const skip = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : (page - 1) * take;

  const records = await prisma.financialRecord.findMany({
    where,
    orderBy: { recordedAt: 'desc' },
    take,
    skip,
  });

  const totalCount = await prisma.financialRecord.count({ where });

  // Calculate totals
  const incomeResult = await prisma.financialRecord.aggregate({
    where: { gymId: myGym.id, type: 'income' },
    _sum: { amount: true },
  });
  const expenseResult = await prisma.financialRecord.aggregate({
    where: { gymId: myGym.id, type: 'expense' },
    _sum: { amount: true },
  });

  success(res, {
    records,
    totalCount,
    totalIncome: incomeResult._sum.amount || 0,
    totalExpense: expenseResult._sum.amount || 0,
    netBalance: (incomeResult._sum.amount || 0) - (expenseResult._sum.amount || 0),
  }, 'تم تحميل السجلات المالية');
});

/**
 * Owner updates coach status (suspend/reactivate)
 * PUT /owner/actions/coach-status
 */
const updateCoachStatus = asyncHandler(async (req, res) => {
  const { coachId, status } = req.body;
  if (!coachId || !status) {
    throw new AppError('coachId and status are required', 400, 'VALIDATION');
  }

  const myGym = await prisma.gym.findFirst({
    where: { ownerId: req.user.id },
    orderBy: { createdAt: 'asc' },
  });
  if (!myGym) {
    throw new AppError('ليس لديك جيم بعد', 400, 'NO_GYM');
  }

  // Verify coach is linked to owner's gym
  const coachProfile = await prisma.coachProfile.findUnique({
    where: { userId: coachId },
  });
  if (!coachProfile) {
    throw new AppError('Coach not found', 404, 'NOT_FOUND');
  }

  const link = await prisma.gymCoach.findFirst({
    where: { gymId: myGym.id, coachId: coachProfile.id },
  });
  if (!link) {
    throw new AppError('Coach not linked to your gym', 403, 'FORBIDDEN');
  }

  // Update coach type to reflect status
  const newCoachType = status === 'suspended' ? 'suspended' : 'gym_coach';
  await prisma.coachProfile.update({
    where: { userId: coachId },
    data: { coachType: newCoachType },
  });

  success(res, { coachId, status: newCoachType }, 'Coach status updated');
});

module.exports = { createCoach, createTrainee, createFinanceRecord, getFinanceRecords, updateCoachStatus };