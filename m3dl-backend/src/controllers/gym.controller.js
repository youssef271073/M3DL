const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');
const { normalizeString } = require('../utils/helpers');
const cacheService = require('../services/cache.service');

const checkGymAccess = (gym, user) => {
  if (!gym) {
    throw new AppError('Gym not found', 404, 'NOT_FOUND');
  }

  if (user.role !== 'super_owner' && gym.ownerId !== user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }

  if (!gym.isActive && user.role !== 'super_owner') {
    throw new AppError('Gym is inactive', 400, 'INACTIVE_GYM');
  }
};

// ================= CREATE GYM =================

const createGym = asyncHandler(async (req, res) => {
  const { name, code, address, phone } = req.body;

  if (!name || !String(name).trim()) {
    throw new AppError('Gym name is required', 400, 'VALIDATION_ERROR');
  }

  // The super-owner "add gym" form doesn't carry a code — generate a unique
  // one so the second gym doesn't collide on the empty unique column.
  const crypto = require('crypto');
  let finalCode = normalizeString(code);
  if (!finalCode) {
    const prefix = (normalizeString(name).replace(/[^\w]/g, '').toUpperCase().slice(0, 4)) || 'GYM';
    for (let attempt = 0; attempt < 12; attempt++) {
      const candidate = prefix + crypto.randomBytes(3).toString('hex').toUpperCase();
      const clash = await prisma.gym.findUnique({ where: { code: candidate } });
      if (!clash) { finalCode = candidate; break; }
    }
    if (!finalCode) finalCode = prefix + Date.now().toString(36).toUpperCase();
  } else {
    const existing = await prisma.gym.findUnique({
      where: { code: finalCode },
    });

    if (existing) {
      throw new AppError('Gym code already exists', 409, 'CODE_EXISTS');
    }
  }

  const gym = await prisma.gym.create({
    data: {
      name: normalizeString(name),
      code: finalCode,
      address: normalizeString(address),
      phone: normalizeString(phone),
      ownerId: req.user.id,
      isActive: true,
    },
  });

  // Phase 3 — a new gym changes the super-owner dashboard V2 (totalGyms,
  // gymGrowth). Invalidate AFTER the DB commit (single global key).
  try {
    await cacheService.invalidateSuperDashboardV2();
  } catch (cacheErr) {
    console.error('[Phase 3] super dashboard invalidation failed:', cacheErr.message);
  }
  // Phase 4 — the public active-gym catalog + by-code lookups are stale.
  try {
    await cacheService.invalidatePublicCatalog('gyms');
  } catch (cacheErr) {
    console.error('[Phase 4] public gym catalog invalidation failed:', cacheErr.message);
  }

  success(res, gym, 'Gym created', 201);
});

const getActiveGyms = asyncHandler(async (req, res) => {
  const { page, limit, skip, take } = parsePagination(req.query);
  const where = { isActive: true };

  // Phase 4 — PUBLIC active-gym catalog (no auth at the route). The payload is a
  // small public-safe projection (no member data, no PII in the key). Admin gym
  // writes invalidate the whole gym catalog domain AFTER the DB commit.
  const payload = await cacheService.getOrSet(
    cacheService.keys.publicCatalog('gyms', `${page}:${limit}`),
    async () => {
      const [gyms, total] = await Promise.all([
        prisma.gym.findMany({
          where,
          select: {
            id: true,
            name: true,
            code: true,
            address: true,
            phone: true,
            isActive: true,
          },
          orderBy: { name: 'asc' },
          skip,
          take,
        }),
        prisma.gym.count({ where }),
      ]);
      return { items: gyms, total };
    },
    cacheService.GYM_CATALOG_TTL
  );

  success(res, payload.items, 'Gyms loaded', 200, { page, limit, total: payload.total, hasMore: page * take < payload.total, pages: Math.ceil(payload.total / take) });
});

const getCoachesByGym = asyncHandler(async (req, res) => {
  const { gymId } = req.query;
  const { page, limit, skip, take } = parsePagination(req.query);

  if (!gymId) {
    throw new AppError('gymId is required', 400, 'VALIDATION_ERROR');
  }

  // Phase 4 — PUBLIC per-gym coach list (no auth at the route; the key holds
  // only the public gym id). Coach link/unlink invalidates the whole gym
  // catalog domain AFTER the DB commit.
  const coaches = await cacheService.getOrSet(
    cacheService.keys.publicCatalog('gyms', `${String(gymId)}:coaches`),
    async () => {
      const where = { gymId: String(gymId) };
      const [links, total] = await Promise.all([
        prisma.gymCoach.findMany({
          where,
          skip,
          take,
          include: {
            coach: {
              include: { user: { select: { id: true, name: true, email: true } } },
            },
          },
        }),
        prisma.gymCoach.count({ where }),
      ]);

      const mapped = links.map((link) => ({
        id: link.coach.id,
        userId: link.coach.userId,
        name: link.coach.user.name,
        email: link.coach.user.email,
      }));
      return { items: mapped, total };
    },
    cacheService.PUBLIC_COACH_LIST_TTL
  );

  success(res, coaches.items, 'Coaches loaded', 200, { page, limit, total: coaches.total, hasMore: page * take < coaches.total, pages: Math.ceil(coaches.total / take) });
});

// ================= GET GYMS =================

const getMyGyms = asyncHandler(async (req, res) => {
  const where = {};
  
  if (req.user.role === 'owner') {
    where.ownerId = req.user.id;
  } else if (req.user.role === 'super_owner') {
    // super_owner sees all gyms — no filter
  } else if (req.user.role === 'coach') {
    // SECURITY HIGH-2: coach only sees gyms they are linked to
    const coachProfile = await prisma.coachProfile.findUnique({ where: { userId: req.user.id } });
    if (!coachProfile) {
      return success(res, [], 'No gyms found');
    }
    const gymLinks = await prisma.gymCoach.findMany({
      where: { coachId: coachProfile.id },
      select: { gymId: true },
    });
    where.id = { in: gymLinks.map(l => l.gymId) };
  } else if (req.user.role === 'trainee') {
    // SECURITY HIGH-2: trainee only sees gyms they are linked to
    const traineeProfile = await prisma.traineeProfile.findUnique({ where: { userId: req.user.id } });
    if (!traineeProfile) {
      return success(res, [], 'No gyms found');
    }
    const gymLinks = await prisma.gymTrainee.findMany({
      where: { traineeId: traineeProfile.id },
      select: { gymId: true },
    });
    where.id = { in: gymLinks.map(l => l.gymId) };
  }
  
  const { page, limit, skip, take } = parsePagination(req.query);

  const [gyms, total] = await Promise.all([
    prisma.gym.findMany({
      where,
      include: {
        owner: { select: { id: true, name: true, email: true } },
        _count: {
          select: { coaches: true, trainees: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.gym.count({ where }),
  ]);
  
  success(res, gyms, 'Gyms loaded', 200, { page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take) });
});

const getGymByCode = asyncHandler(async (req, res) => {
  const { code } = req.params;

  // Phase 4 — PUBLIC lookup (no auth at the route). A miss executes the DB
  // query; a 404 is NOT cached (the factory throws, error propagates fresh).
  const gym = await cacheService.getOrSet(
    cacheService.keys.publicCatalog('gyms', `code:${normalizeString(code)}`),
    async () => {
      const found = await prisma.gym.findFirst({
        where: { code: normalizeString(code), isActive: true },
        include: {
          owner: { select: { id: true, name: true } },
          coaches: {
            include: {
              coach: {
                include: { user: { select: { id: true, name: true, email: true } } },
              },
            },
          },
          _count: {
            select: { coaches: true, trainees: true },
          },
        },
      });

      if (!found) {
        throw new AppError('Gym not found', 404, 'NOT_FOUND');
      }
      return found;
    },
    cacheService.GYM_CATALOG_TTL
  );

  success(res, gym, 'Gym loaded');
});

// ================= UPDATE GYM =================

const updateGym = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const body = req.body;
  
  const gym = await prisma.gym.findUnique({
    where: { id },
  });
  
  checkGymAccess(gym, req.user);
  
  const updated = await prisma.gym.update({
    where: { id },
    data: {
      name: body.name !== undefined ? normalizeString(body.name) : gym.name,
      address: body.address !== undefined ? normalizeString(body.address) : gym.address,
      phone: body.phone !== undefined ? normalizeString(body.phone) : gym.phone,
      isActive: body.isActive !== undefined ? body.isActive : gym.isActive,
    },
  });

  // Phase 4 — gym metadata/isActive changed -> public gym catalog + filters stale.
  try {
    await cacheService.invalidatePublicCatalog('gyms');
  } catch (cacheErr) {
    console.error('[Phase 4] public gym catalog invalidation failed:', cacheErr.message);
  }

  success(res, updated, 'Gym updated');
});

// ================= COACH GYM LINK =================

const linkCoachToGym = asyncHandler(async (req, res) => {
  const { gymId, coachId } = req.body;
  
  const gym = await prisma.gym.findUnique({
    where: { id: gymId },
  });
  
  checkGymAccess(gym, req.user);
  
  const coach = await prisma.coachProfile.findUnique({
    where: { id: coachId },
    include: { user: true },
  });
  
  if (!coach) {
    throw new AppError('Coach not found', 404, 'NOT_FOUND');
  }
  
  // Check if coach is already linked
  const existing = await prisma.gymCoach.findUnique({
    where: {
      gymId_coachId: { gymId, coachId },
    },
  });
  
  if (existing) {
    throw new AppError('Coach already linked to this gym', 409, 'ALREADY_LINKED');
  }
  
  const link = await prisma.gymCoach.create({
    data: {
      gymId,
      coachId,
    },
    include: {
      coach: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
    },
  });

  // Phase 2 — coach added to gym -> owner dashboard invalidated
  await cacheService.invalidateGymDashboard(gymId);
  // Phase 4 — coach membership changed -> public gym catalog + volunteer list stale.
  try {
    await cacheService.invalidatePublicCatalog('gyms');
    await cacheService.invalidateVolunteerCoaches();
  } catch (cacheErr) {
    console.error('[Phase 4] gym catalog invalidation failed:', cacheErr.message);
  }

  success(res, link, 'Coach linked to gym', 201);
});

const unlinkCoachFromGym = asyncHandler(async (req, res) => {
  const { gymId, coachId } = req.body;
  
  const gym = await prisma.gym.findUnique({
    where: { id: gymId },
  });
  
  checkGymAccess(gym, req.user);
  
  await prisma.gymCoach.delete({
    where: {
      gymId_coachId: { gymId, coachId },
    },
  });
  
  // Phase 2 — coach removed from gym -> owner dashboard invalidated
  await cacheService.invalidateGymDashboard(gymId);
  // Phase 4 — coach membership changed -> public gym catalog + volunteer list stale.
  try {
    await cacheService.invalidatePublicCatalog('gyms');
    await cacheService.invalidateVolunteerCoaches();
  } catch (cacheErr) {
    console.error('[Phase 4] gym catalog invalidation failed:', cacheErr.message);
  }

  success(res, null, 'Coach unlinked from gym');
});

// ================= TRAINEE GYM LINK =================

const linkTraineeToGym = asyncHandler(async (req, res) => {
  const { gymId, traineeId } = req.body;
  
  const gym = await prisma.gym.findUnique({
    where: { id: gymId },
  });
  
  checkGymAccess(gym, req.user);
  
  const trainee = await prisma.traineeProfile.findUnique({
    where: { id: traineeId },
    include: { user: true },
  });
  
  if (!trainee) {
    throw new AppError('Trainee not found', 404, 'NOT_FOUND');
  }
  
  const existing = await prisma.gymTrainee.findUnique({
    where: {
      gymId_traineeId: { gymId, traineeId },
    },
  });
  
  if (existing) {
    throw new AppError('Trainee already linked to this gym', 409, 'ALREADY_LINKED');
  }
  
  const link = await prisma.gymTrainee.create({
    data: {
      gymId,
      traineeId,
    },
    include: {
      trainee: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
    },
  });
  
  // Phase 2 — trainee added to gym -> owner dashboard + gym leaderboard invalidated
  await cacheService.invalidateGymDashboard(gymId);
  await cacheService.invalidateLeaderboard('gym', gymId);

  // Phase 3 — activeMembers / membershipGrowth KPIs of the owner dashboard V2
  // changed for this gym (AFTER the DB commit; never breaks the request).
  try {
    await cacheService.invalidateDashboardV2ForGym(gymId);
  } catch (cacheErr) {
    console.error('[Phase 3] dashboard V2 invalidation failed:', cacheErr.message);
  }

  success(res, link, 'Trainee linked to gym', 201);
});

// ================= GET GYM DETAILS (OWNER) =================

const getGymDetails = asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  const gym = await prisma.gym.findUnique({
    where: { id },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      coaches: {
        include: {
          coach: {
            include: {
              user: { select: { id: true, name: true, email: true } },
              coachRelations: {
                where: { status: 'active' },
                include: {
                  trainee: {
                    include: { user: { select: { id: true, name: true, email: true } } },
                  },
                },
              },
            },
          },
        },
      },
      trainees: {
        include: {
          trainee: {
            include: { user: { select: { id: true, name: true, email: true } } },
          },
        },
      },
    },
  });
  
  checkGymAccess(gym, req.user);
  
  success(res, gym, 'Gym details loaded');
});

// ================= GET VOLUNTEER COACHES =================

const getVolunteerCoaches = asyncHandler(async (req, res) => {
  // Phase 4 — global auth'd list (owner/super_owner route only; response is the
  // SAME for every authorized caller, so a single global key is safe). Coach
  // gym link/unlink invalidates it AFTER the DB commit.
  const coaches = await cacheService.getOrSet(
    cacheService.keys.volunteerCoaches(),
    async () => prisma.coachProfile.findMany({
      where: {
        gymLinks: { none: {} },
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        _count: {
          select: { coachRelations: true },
        },
      },
    }),
    cacheService.PUBLIC_COACH_LIST_TTL
  );

  success(res, coaches, 'Volunteer coaches loaded');
});

module.exports = {
  createGym,
  getActiveGyms,
  getCoachesByGym,
  getMyGyms,
  getGymByCode,
  updateGym,
  linkCoachToGym,
  unlinkCoachFromGym,
  linkTraineeToGym,
  getGymDetails,
  getVolunteerCoaches,
};