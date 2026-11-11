const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');
const cacheService = require('../services/cache.service');
const { assertOwnerCanAccessCoach } = require('../middlewares/scopeGuard');
const authService = require('../auth/auth.service');

async function authorizeCoachMutation(req) {
  const profile = await prisma.coachProfile.findUnique({ where: { userId: req.params.coachId } });
  if (!profile) throw new AppError('Coach not found', 404, 'NOT_FOUND');
  // Self-service: a coach editing his OWN profile (coach-myacc.html) passes
  // here — but only for his own userId. Anything else stays manager-only.
  if (req.user.role === 'coach') {
    if (req.params.coachId !== req.user.id) {
      throw new AppError('Access denied', 403, 'FORBIDDEN');
    }
    return profile;
  }
  await assertOwnerCanAccessCoach(req.user.id, req.user.role, profile.id);
  return profile;
}

const getCoachProfile = asyncHandler(async (req, res) => {
  const { coachId } = req.params;

  const coach = await prisma.user.findUnique({
    where: { id: coachId, role: 'coach' },
    select: {
      id: true,
      name: true,
      email: true,
      gender: true,
      avatarUrl: true,
      phone: true,
      lastLoginAt: true,
      lastSeenAt: true,
      createdAt: true,
      coachProfile: {
        select: {
          id: true,
          specialization: true,
          biography: true,
          yearsOfExperience: true,
          verifiedCoach: true,
          featuredVolunteer: true,
          coachType: true,
          languages: true,
          employmentType: true,
          salary: true,
          maxTrainees: true,
          acceptingNewTrainees: true,
          websiteVisible: true,
          gymLinks: {
            select: {
              gym: { select: { id: true, name: true } },
              createdAt: true,
            },
          },
        },
      },
    },
  });

  if (!coach) throw new AppError('Coach not found', 404, 'NOT_FOUND');

  if (!coach.coachProfile) throw new AppError('Coach profile not found', 404, 'NOT_FOUND');
  const isSelf = req.user.id === coach.id;
  const isManager = ['owner', 'super_owner'].includes(req.user.role);
  if (isManager) await assertOwnerCanAccessCoach(req.user.id, req.user.role, coach.coachProfile.id);
  if (!isSelf && !isManager) {
    // Public profile is an explicit allowlist: never include salary, contact,
    // activity, assignments or other trainees' identities.
    const p = coach.coachProfile;
    return success(res, {
      id: coach.id, name: coach.name, avatarUrl: coach.avatarUrl,
      specialization: p.specialization, bio: p.biography,
      yearsOfExperience: p.yearsOfExperience, verifiedCoach: p.verifiedCoach,
      coachType: p.coachType, languages: p.languages,
      acceptingNewTrainees: p.acceptingNewTrainees,
    }, 'Coach profile loaded');
  }

  const isOwnerOrSuper = req.user.role === 'owner' || req.user.role === 'super_owner';
  const certWhere = isOwnerOrSuper ? {} : { status: 'approved' };
  const certificates = await prisma.coachCertificate.findMany({
    where: { coachId: coach.coachProfile?.id, ...certWhere },
    select: { id: true, name: true, issuer: true, imageUrl: true, issueDate: true, expirationDate: true, description: true, status: true, rejectReason: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });

  const reviews = await prisma.coachReview.findMany({
    where: { coachId },
    orderBy: { createdAt: 'desc' },
    include: { trainee: { select: { id: true, name: true, avatarUrl: true } } },
  });

  const aggregation = await prisma.coachReview.aggregate({
    where: { coachId },
    _avg: { rating: true },
    _count: true,
  });

  const coachProfileId = coach.coachProfile?.id;

  // Counts
  const [currentTraineesCount, pastTraineesCount, totalTraineesTrained, totalPlansCreated, activePlansCount] = await Promise.all([
    prisma.coachTrainee.count({ where: { coachId: coachProfileId, status: 'active' } }),
    prisma.coachTrainee.count({ where: { coachId: coachProfileId, status: { not: 'active' } } }),
    prisma.coachTrainee.count({ where: { coachId: coachProfileId } }),
    prisma.plan.count({ where: { createdById: coachId } }),
    prisma.assignedPlan.count({ where: { isActive: true, plan: { createdById: coachId } } }),
  ]);

  // Assignment history with gym owner
  const assignmentHistory = await prisma.gymCoach.findMany({
    where: { coachId: coachProfileId },
    include: { gym: { select: { id: true, name: true, owner: { select: { id: true, name: true } } } } },
    orderBy: { createdAt: 'desc' },
  });

  // Plans
  const plans = await prisma.plan.findMany({
    where: { createdById: coachId },
    orderBy: { updatedAt: 'desc' },
    select: { id: true, title: true, goal: true, level: true, updatedAt: true, _count: { select: { exercises: true, assignedPlans: true } } },
  });

  // Current trainees
  const currentTrainees = await prisma.coachTrainee.findMany({
    where: { coachId: coachProfileId, status: 'active' },
    include: { trainee: { include: { user: { select: { id: true, name: true, avatarUrl: true } } } } },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });

  // Stats
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfWeek = new Date(now.getTime() - 7 * 86400000);
  const traineeIds = currentTrainees.map(ct => ct.traineeId);

  const [workoutsThisMonth, workoutsThisWeek, totalWorkouts, adherenceGroup] = await Promise.all([
    prisma.workoutLog.count({ where: { traineeId: { in: traineeIds }, loggedAt: { gte: startOfMonth } } }),
    prisma.workoutLog.count({ where: { traineeId: { in: traineeIds }, loggedAt: { gte: startOfWeek } } }),
    prisma.workoutLog.count({ where: { traineeId: { in: traineeIds } } }),
    prisma.workoutLog.groupBy({
      by: ['traineeId'],
      where: { traineeId: { in: traineeIds }, loggedAt: { gte: new Date(now.getTime() - 30 * 86400000) } },
    }),
  ]);

  const averageCompliance = currentTraineesCount > 0 ? Math.round((adherenceGroup.length / Math.max(currentTraineesCount, 1)) * 100) : 0;

  // Last activity
  const lastActivity = await prisma.workoutLog.findFirst({
    where: { traineeId: { in: traineeIds } },
    orderBy: { loggedAt: 'desc' },
    select: { loggedAt: true },
  });

  success(res, {
    id: coach.id,
    name: coach.name,
    email: coach.email,
    gender: coach.gender,
    avatarUrl: coach.avatarUrl,
    phone: coach.phone,
    lastLoginAt: coach.lastLoginAt,
    lastSeenAt: coach.lastSeenAt,
    memberSince: coach.createdAt,
    specialization: coach.coachProfile?.specialization || '',
    bio: coach.coachProfile?.biography || '',
    yearsOfExperience: coach.coachProfile?.yearsOfExperience || null,
    verifiedCoach: coach.coachProfile?.verifiedCoach || false,
    featuredVolunteer: coach.coachProfile?.featuredVolunteer || false,
    coachType: coach.coachProfile?.coachType || 'gym_coach',
    languages: coach.coachProfile?.languages || '',
    employmentType: coach.coachProfile?.employmentType || 'full_time',
    salary: coach.coachProfile?.salary || null,
    maxTrainees: coach.coachProfile?.maxTrainees || 50,
    acceptingNewTrainees: coach.coachProfile?.acceptingNewTrainees || true,
    websiteVisible: coach.coachProfile?.websiteVisible || false,
    linkedGyms: coach.coachProfile?.gymLinks?.map(gl => ({ id: gl.gym.id, name: gl.gym.name })) || [],
    certificates,
    reviews,
    averageRating: aggregation._avg.rating || 0,
    reviewsCount: aggregation._count,
    currentTrainees: currentTraineesCount,
    pastTrainees: pastTraineesCount,
    totalTraineesTrained,
    totalPlansCreated,
    activePlansCount,
    averageCompliance,
    lastActivity: lastActivity?.loggedAt || null,
    assignmentHistory: assignmentHistory.map(ah => ({
      gymId: ah.gym.id,
      gymName: ah.gym.name,
      from: ah.createdAt,
      to: null,
      isCurrent: true,
    })),
    plans: plans.map(p => ({
      id: p.id,
      title: p.title,
      goal: p.goal || p.level || '--',
      exercisesCount: p._count.exercises,
      assignedCount: p._count.assignedPlans,
      lastUpdated: p.updatedAt,
    })),
    currentTraineeList: currentTrainees.map(ct => ({
      id: ct.trainee.user.id,
      name: ct.trainee.user.name,
      avatarUrl: ct.trainee.user.avatarUrl,
      linkedAt: ct.createdAt,
    })),
    stats: {
      totalWorkouts,
      workoutsThisMonth,
      workoutsThisWeek,
      currentTrainees: currentTraineesCount,
      pastTrainees: pastTraineesCount,
    },
  }, 'Coach profile loaded');
});

// Update coach profile (owner/super_owner only)
const updateCoachProfile = asyncHandler(async (req, res) => {
  await authorizeCoachMutation(req);
  if (req.body.websiteVisible !== undefined && req.user.role !== 'super_owner') {
    throw new AppError('Access denied', 403, 'FORBIDDEN');
  }
  // Self-service edit (coach-myacc): a coach may only touch his own identity
  // and presentation fields — never salary, employment type, visibility or
  // featured flags (those stay owner/super-owner decisions).
  if (req.user.role === 'coach') {
    const selfEditable = ['name', 'phone', 'specialization', 'biography', 'yearsOfExperience', 'languages', 'acceptingNewTrainees', 'maxTrainees'];
    const forbidden = Object.keys(req.body).filter((k) => !selfEditable.includes(k) && k !== 'email');
    if (forbidden.length) {
      throw new AppError('لا يمكن تعديل هذه الحقول من حساب المدرب', 403, 'FORBIDDEN');
    }
  }
  const { coachId } = req.params;
  const { name, email, phone, specialization, biography, yearsOfExperience, languages, employmentType, salary, maxTrainees, acceptingNewTrainees, featuredVolunteer, websiteVisible, coachType } = req.body;

  const coach = await prisma.user.findUnique({ where: { id: coachId, role: 'coach' } });
  if (!coach) throw new AppError('Coach not found', 404);

  if (email !== undefined && String(email).trim().toLowerCase() !== coach.email.toLowerCase()) {
    throw new AppError('Email changes require mailbox verification', 403, 'VERIFIED_EMAIL_CHANGE_REQUIRED');
  }

  // Update user fields
  const userData = {};
  if (name !== undefined) userData.name = name;
  if (phone !== undefined) userData.phone = phone;
  if (Object.keys(userData).length > 0) {
    await prisma.user.update({ where: { id: coachId }, data: userData });
  }

  // Update coach profile fields
  const profileData = {};
  if (specialization !== undefined) profileData.specialization = specialization;
  if (biography !== undefined) profileData.biography = biography;
  if (yearsOfExperience !== undefined) profileData.yearsOfExperience = Number(yearsOfExperience);
  if (languages !== undefined) profileData.languages = languages;
  if (employmentType !== undefined) profileData.employmentType = employmentType;
  if (salary !== undefined) profileData.salary = Number(salary);
  if (maxTrainees !== undefined) profileData.maxTrainees = Number(maxTrainees);
  if (acceptingNewTrainees !== undefined) profileData.acceptingNewTrainees = Boolean(acceptingNewTrainees);
  if (featuredVolunteer !== undefined) profileData.featuredVolunteer = Boolean(featuredVolunteer);
  if (websiteVisible !== undefined) profileData.websiteVisible = Boolean(websiteVisible);
  if (coachType !== undefined) profileData.coachType = coachType;

  if (Object.keys(profileData).length > 0) {
    await prisma.coachProfile.update({ where: { userId: coachId }, data: profileData });
  }

  // Phase 5 — name/email/visible profile fields surface in the public per-gym
  // coach lists (m3dl:public:global:gyms:*) and the volunteer-coaches catalog
  // (m3dl:coach:volunteers). Invalidate AFTER the DB commit; cache failures
  // never break the response.
  try {
    await cacheService.invalidatePublicCatalog('gyms');
    await cacheService.invalidateVolunteerCoaches();
  } catch (cacheErr) {
    console.error('[Phase 5] coach profile cache invalidation failed:', cacheErr.message);
  }

  success(res, { message: 'Profile updated' }, 'Coach profile updated');
});

// Reset coach password
const resetCoachPassword = asyncHandler(async (req, res) => {
  await authorizeCoachMutation(req);
  const { coachId } = req.params;
  const { code, newPassword } = req.body;

  const coach = await prisma.user.findUnique({ where: { id: coachId, role: 'coach' } });
  if (!coach) throw new AppError('Coach not found', 404);

  if (!coach.supabaseId) {
    throw new AppError('Coach has no Supabase account linked', 400, 'NO_SUPABASE_ID');
  }

  if (!await authService.getRecoveryUser(coach, coach.email)) {
    throw new AppError('Verified recovery mailbox required', 400, 'RECOVERY_IDENTITY_MISMATCH');
  }

  // Send to the coach's mailbox; the coach completes the public recovery flow.
  if (code || newPassword) {
    throw new AppError('الكوتش يغيّر كلمة السر بنفسه من صفحة نسيت كلمة السر', 403, 'SELF_SERVICE_RESET_REQUIRED');
  }
  if (!code) {
    const { issueCode } = require('../services/otp.service');
    const issued = await issueCode({
      email: coach.email,
      userId: coach.id,
      title: 'كود إعادة تعيين كلمة السر',
      purpose: 'password_reset',
    });

    if (issued.ok) {
      return success(
        res,
        { deliveredByEmail: true, expiresInMinutes: 10 },
        'بعتنا كود إعادة التعيين على إيميل الكوتش'
      );
    }

    throw new AppError(
      'مقدرناش نبعت الكود على الإيميل — جرب تاني بعد شوية',
      issued.retryable ? 429 : 503,
      issued.retryable ? 'OTP_ALREADY_SENT' : 'OTP_DELIVERY_FAILED'
    );
  }

});

// Toggle featured coach
const toggleFeatured = asyncHandler(async (req, res) => {
  await authorizeCoachMutation(req);
  const { coachId } = req.params;
  const { featured } = req.body;

  const coachProfile = await prisma.coachProfile.findUnique({ where: { userId: coachId } });
  if (!coachProfile) throw new AppError('Coach not found', 404);

  const updated = await prisma.coachProfile.update({
    where: { userId: coachId },
    data: { featuredVolunteer: featured === true || featured === 'true' },
  });

  // Phase 5 — featuredVolunteer is part of the cached volunteer-coaches catalog.
  try {
    await cacheService.invalidateVolunteerCoaches();
  } catch (cacheErr) {
    console.error('[Phase 5] volunteer coach list invalidation failed:', cacheErr.message);
  }

  success(res, { featuredVolunteer: updated.featuredVolunteer }, 'Featured status updated');
});

// Toggle website visibility (volunteer coaches only)
const toggleWebsiteVisibility = asyncHandler(async (req, res) => {
  const { coachId } = req.params;
  const { visible } = req.body;

  const coachProfile = await prisma.coachProfile.findUnique({ where: { userId: coachId } });
  if (!coachProfile) throw new AppError('Coach not found', 404);

  const updated = await prisma.coachProfile.update({
    where: { userId: coachId },
    data: { websiteVisible: visible === true || visible === 'true' },
  });

  // Phase 5 — websiteVisible is part of the cached volunteer-coaches catalog.
  try {
    await cacheService.invalidateVolunteerCoaches();
  } catch (cacheErr) {
    console.error('[Phase 5] volunteer coach list invalidation failed:', cacheErr.message);
  }

  success(res, { websiteVisible: updated.websiteVisible }, 'Website visibility updated');
});

// Global coach search
const searchCoaches = asyncHandler(async (req, res) => {
  const { q } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);

  const where = { role: 'coach' };
  if (q) {
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { email: { contains: q, mode: 'insensitive' } },
      { phone: { contains: q, mode: 'insensitive' } },
      { coachProfile: { specialization: { contains: q, mode: 'insensitive' } } },
    ];
  }

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, name: true, email: true, phone: true, lastLoginAt: true, createdAt: true,
        coachProfile: {
          select: {
            id: true, specialization: true, yearsOfExperience: true, verifiedCoach: true, featuredVolunteer: true, coachType: true,
            gymLinks: { select: { gym: { select: { id: true, name: true } } } },
            certificates: { select: { name: true, status: true } },
          },
        },
      },
    }),
    prisma.user.count({ where }),
  ]);

  success(res, users, 'Coaches search results', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

module.exports = { getCoachProfile, updateCoachProfile, resetCoachPassword, toggleFeatured, toggleWebsiteVisibility, searchCoaches };
