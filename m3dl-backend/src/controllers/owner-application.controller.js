const prisma = require('../config/prisma');

const cacheService = require('../services/cache.service');

/** Phase 4 — owner-application counts changed (submit/approve/reject). */
async function invalidateApplicationCounters() {
  try {
    await cacheService.invalidateApplicationStats();
  } catch (cacheErr) {
    console.error('[Phase 4] application stats invalidation failed:', cacheErr.message);
  }
}

// ================= PUBLIC: Submit owner application =================
exports.submitApplication = async (req, res, next) => {
  try {
    const { ownerName, gymName, email, phone, country, city, numberOfBranches, gymSize, expectedMembers, additionalNotes } = req.body;

    if (!ownerName || !gymName || !email || !phone || !country || !city) {
      return res.status(400).json({ success: false, error: { message: 'All required fields must be filled' } });
    }

    const application = await prisma.ownerApplication.create({
      data: {
        ownerName,
        gymName,
        email,
        phone,
        country,
        city,
        numberOfBranches: numberOfBranches || 1,
        gymSize: gymSize || null,
        expectedMembers: expectedMembers ? parseInt(expectedMembers) : null,
        additionalNotes: additionalNotes || null,
        status: 'pending',
        createdUserId: req.user?.id || null
      }
    });

    // Notify all super owners
    const superOwners = await prisma.user.findMany({ where: { role: 'super_owner' } });
    const notifications = superOwners.map(so => ({
      userId: so.id,
      message: `📋 طلب مالك جديد: ${ownerName} - ${gymName}`,
      type: 'owner_application',
      isRead: false
    }));

    if (notifications.length > 0) {
      await prisma.systemMessage.createMany({ data: notifications });
    }

    // Phase 4 — a new application changed the pending/approved/rejected counts.
    await invalidateApplicationCounters();

    res.status(201).json({ success: true, data: application });
  } catch (err) {
    next(err);
  }
};

// ================= SUPER OWNER: Get all applications =================
exports.getApplications = async (req, res, next) => {
  try {
    const { status } = req.query;
    const where = {};
    if (status) where.status = status;

    const applications = await prisma.ownerApplication.findMany({
      where,
      orderBy: { createdAt: 'desc' }
    });

    res.json({ success: true, data: applications });
  } catch (err) {
    next(err);
  }
};

// ================= SUPER OWNER: Get single application =================
exports.getApplicationById = async (req, res, next) => {
  try {
    const application = await prisma.ownerApplication.findUnique({
      where: { id: req.params.id }
    });

    if (!application) {
      return res.status(404).json({ success: false, error: { message: 'Application not found' } });
    }

    res.json({ success: true, data: application });
  } catch (err) {
    next(err);
  }
};

// ================= SUPER OWNER: Approve application =================
exports.approveApplication = async (req, res, next) => {
  try {
    const { username } = req.body;
    const application = await prisma.ownerApplication.findUnique({ where: { id: req.params.id } });

    if (!application) {
      return res.status(404).json({ success: false, error: { message: 'Application not found' } });
    }
    if (application.status !== 'pending') {
      return res.status(400).json({ success: false, error: { message: 'Application already processed' } });
    }

    const authService = require('../auth/auth.service');
    let user;
    if (application.createdUserId) {
      user = await prisma.user.findUnique({ where: { id: application.createdUserId } });
      if (!user || user.role !== 'owner' || user.email.toLowerCase() !== application.email.toLowerCase()) {
        return res.status(409).json({ success: false, error: { message: 'Application identity mismatch' } });
      }
      user = await prisma.user.update({ where: { id: user.id }, data: { ownerApproved: true, ownerApprovedAt: new Date() } });
    } else {
      const existing = await prisma.user.findUnique({ where: { email: application.email } });
      if (existing) return res.status(409).json({ success: false, error: { message: 'Account already exists; use its linked application' } });
      // Approval never grants mailbox ownership or discloses an initial password.
      const initialPassword = require('crypto').randomBytes(32).toString('hex');
      const supabaseUser = await authService.adminCreateUser(application.email, initialPassword,
        { name: application.ownerName, role: 'owner' }, false);
      user = await prisma.user.create({
      data: {
        supabaseId: supabaseUser.id,
        password: 'supabase-managed',
        name: application.ownerName,
        email: application.email,
        phone: application.phone,
        role: 'owner',
        ownerApproved: true,
        ownerApprovedAt: new Date()
      }
      });
    }

    // Create gym with all application data
    const gymCode = application.gymName.substring(0, 4).toUpperCase() + Math.random().toString(36).substring(2, 6).toUpperCase();
    
    const gym = await prisma.gym.findFirst({ where: { ownerId: user.id } }) || await prisma.gym.create({
      data: {
        name: application.gymName,
        code: gymCode,
        phone: application.phone,
        ownerId: user.id,
        isActive: true,
        hasBranches: application.numberOfBranches > 1
      }
    });

    // Create branches if more than 1
    if (application.numberOfBranches > 1) {
      const branches = [];
      for (let i = 1; i <= application.numberOfBranches; i++) {
        branches.push({
          gymId: gym.id,
          name: `فرع ${i}`,
          address: application.city,
          phone: application.phone,
          isActive: true
        });
      }
      await prisma.branch.createMany({ data: branches });
    }

    // Mark application as approved
    await prisma.ownerApplication.update({
      where: { id: req.params.id },
      data: { status: 'approved', createdUserId: user.id }
    });

    // Phase 4 — counts changed; an approved application ALSO created a gym +
    // owner, so the public gym catalog and super-owner aggregates are stale
    // (all AFTER their DB commits).
    await invalidateApplicationCounters();
    try {
      await cacheService.invalidatePublicCatalog('gyms');
      await cacheService.invalidateSuperDashboardV2();
    } catch (cacheErr) {
      console.error('[Phase 4] gym catalog/super dashboard invalidation failed:', cacheErr.message);
    }

    // Notify super owner
    await prisma.systemMessage.create({
      data: {
        userId: req.user.id,
        message: `✅ تم إنشاء حساب المالك ${application.ownerName} - ${application.gymName}`,
        type: 'owner_application',
        isRead: false
      }
    });

    res.json({
      success: true,
      data: {
        user: { id: user.id, name: user.name, email: user.email, role: user.role },
        gym: { id: gym.id, name: gym.name, code: gym.code },
        username,
        requiresEmailVerification: true,
        passwordSetup: 'self_service'
      }
    });
  } catch (err) {
    next(err);
  }
};

// ================= SUPER OWNER: Reject application =================
exports.rejectApplication = async (req, res, next) => {
  try {
    const { rejectionNote } = req.body;
    const application = await prisma.ownerApplication.findUnique({ where: { id: req.params.id } });

    if (!application) {
      return res.status(404).json({ success: false, error: { message: 'Application not found' } });
    }
    if (application.status !== 'pending') {
      return res.status(400).json({ success: false, error: { message: 'Application already processed' } });
    }

    await prisma.ownerApplication.update({
      where: { id: req.params.id },
      data: {
        status: 'rejected',
        rejectionNote: rejectionNote || null
      }
    });

    // Phase 4 — status changed -> counts stale (AFTER commit).
    await invalidateApplicationCounters();

    res.json({ success: true, data: { message: 'Application rejected' } });
  } catch (err) {
    next(err);
  }
};

// ================= SUPER OWNER: Get application stats =================
exports.getApplicationStats = async (req, res, next) => {
  try {
    // Phase 4 — deterministic global aggregate; submit/approve/reject invalidate
    // it AFTER each DB commit. No application rows are cached.
    const payload = await cacheService.getOrSet(
      cacheService.keys.applicationStats(),
      async () => {
        const [pending, approved, rejected] = await Promise.all([
          prisma.ownerApplication.count({ where: { status: 'pending' } }),
          prisma.ownerApplication.count({ where: { status: 'approved' } }),
          prisma.ownerApplication.count({ where: { status: 'rejected' } })
        ]);
        return { pending, approved, rejected, total: pending + approved + rejected };
      },
      cacheService.APPLICATION_STATS_TTL
    );

    res.json({ success: true, data: payload });
  } catch (err) {
    next(err);
  }
};
