const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const authService = require('../auth/auth.service');
const {
  pushSystemMessage,
  notifySuperOwners,
  getGymOwnerIds,
} = require('../utils/systemInbox');

/**
 * Coach signup requests (create-account-coach.html self-signups).
 *
 * - flow=partner  → signupStatus 'pending_gym'  → the gym owner approves
 * - flow=volunteer → signupStatus 'pending_super' → معضل (super owner) approves
 * - Lazy 7-day escalation: a 'pending_gym' request older than 7 days is
 *   escalated once (escalatedAt) → معضل takes over, the gym owner is told.
 * - Approve → 'active' + GymCoach link + email confirmed → coach can log in.
 * - Reject  → 'rejected' + reason → login tells the coach why.
 * Cards live in the معضل system-inbox (type 'coach_signup_request').
 */

const PENDING = ['pending_gym', 'pending_super'];

async function escalatePending(req) {
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const due = await prisma.coachProfile.findMany({
    where: { signupStatus: 'pending_gym', escalatedAt: null, requestedAt: { lt: cutoff } },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
  if (!due.length) return;

  for (const p of due) {
    await prisma.coachProfile.update({ where: { id: p.id }, data: { escalatedAt: new Date() } });
    const ownerIds = await getGymOwnerIds([p.pendingGymId]);
    const gym = p.pendingGymId
      ? await prisma.gym.findUnique({ where: { id: p.pendingGymId }, select: { name: true } })
      : null;
    const gymName = (gym && gym.name) || '';
    const cardPayload = {
      coachProfileId: p.id,
      coachUserId: p.userId,
      name: p.user.name,
      email: p.user.email,
      flow: p.coachType === 'volunteer' ? 'volunteer' : 'partner',
      experience: p.yearsOfExperience ?? null,
      specialization: p.specialization || null,
      gymId: p.pendingGymId,
      gymName,
      requestedAt: (p.requestedAt || new Date()).toISOString(),
      escalated: true,
    };
    await notifySuperOwners(
      req.io,
      p.userId,
      '⏰ **معضل**\nطلب انضمام الكوتش ' + p.user.name + ' (جيم ' + gymName + ') مرّ عليه أسبوع ولم يُراجع — اتحوّلك تلقائياً. راجع البيانات ووافق أو ارفض.',
      'coach_signup_request',
      cardPayload,
      undefined,
      '⏰'
    );
    if (ownerIds.length) {
      await pushSystemMessage(
        req.io,
        ownerIds[0],
        p.userId,
        '⏳ **معضل**\nطلب انضمام الكوتش ' + p.user.name + ' لجيم ' + gymName + ' اتحوّل لمعضل بعد مرور أسبوع بدون مراجعة.',
        'coach_signup_status',
        { coachProfileId: p.id, status: 'escalated' },
        '⏳'
      );
    }
  }
}

function buildRow(p, gymName) {
  return {
    id: p.id,
    coachUserId: p.userId,
    name: p.user.name,
    email: p.user.email,
    phone: p.user.phone || null,
    flow: p.coachType === 'volunteer' ? 'volunteer' : 'partner',
    experience: p.yearsOfExperience ?? null,
    specialization: p.specialization || null,
    biography: p.biography || null,
    socialLinks: p.socialLinks || null,
    gymId: p.pendingGymId,
    gymName: gymName || null,
    status: p.signupStatus,
    requestedAt: p.requestedAt,
    escalatedAt: p.escalatedAt,
  };
}

const listRequests = asyncHandler(async (req, res) => {
  await escalatePending(req);

  const isSuper = req.user.role === 'super_owner';
  let where;
  if (isSuper) {
    where = { signupStatus: { in: PENDING } };
  } else {
    const myGyms = await prisma.gym.findMany({ where: { ownerId: req.user.id }, select: { id: true } });
    where = {
      AND: [
        { signupStatus: 'pending_gym' },
        { escalatedAt: null },
        { pendingGymId: { in: myGyms.map((g) => g.id) } },
      ],
    };
  }

  const profiles = await prisma.coachProfile.findMany({
    where,
    include: { user: { select: { id: true, name: true, email: true, phone: true, createdAt: true } } },
    orderBy: { requestedAt: 'asc' },
  });

  const gymIds = [...new Set(profiles.map((p) => p.pendingGymId).filter(Boolean))];
  const gyms = gymIds.length
    ? await prisma.gym.findMany({ where: { id: { in: gymIds } }, select: { id: true, name: true } })
    : [];
  const gymName = (id) => {
    const g = gyms.find((x) => x.id === id);
    return g ? g.name : null;
  };

  success(res, profiles.map((p) => buildRow(p, gymName(p.pendingGymId))), 'Signup requests loaded');
});

/** Owner-of-the-gym (pending_gym, not escalated) or معضل may decide. */
async function assertCanDecide(actor, profile) {
  if (actor.role === 'super_owner') return;
  if (actor.role !== 'owner') throw new AppError('غير مسموح', 403, 'FORBIDDEN');
  if (profile.signupStatus === 'pending_super') {
    throw new AppError('هذا الطلب لمعضل', 403, 'FORBIDDEN');
  }
  if (profile.escalatedAt) {
    throw new AppError('الطلب اتحوّل لمعضل بعد مرور أسبوع', 403, 'ESCALATED');
  }
  const gym = profile.pendingGymId
    ? await prisma.gym.findUnique({ where: { id: profile.pendingGymId }, select: { ownerId: true } })
    : null;
  if (!gym || gym.ownerId !== actor.id) throw new AppError('غير مسموح', 403, 'FORBIDDEN');
}

const approveRequest = asyncHandler(async (req, res) => {
  const profile = await prisma.coachProfile.findUnique({
    where: { id: req.params.id },
    include: { user: true, gymLinks: { select: { gymId: true } } },
  });
  if (!profile || !PENDING.includes(profile.signupStatus)) {
    throw new AppError('طلب غير موجود أو تمت مراجعته بالفعل', 404, 'NOT_FOUND');
  }
  await assertCanDecide(req.user, profile);

  const gym = profile.pendingGymId
    ? await prisma.gym.findUnique({ where: { id: profile.pendingGymId }, select: { id: true, name: true } })
    : null;

  await prisma.coachProfile.update({
    where: { id: profile.id },
    data: { signupStatus: 'active', escalatedAt: null, rejectionReason: null, requestedAt: null },
  });

  // Link to the gym if not already linked, then confirm the email so the
  // coach can log in right away.
  if (gym && !profile.gymLinks.some((l) => l.gymId === gym.id)) {
    await prisma.gymCoach.create({ data: { gymId: gym.id, coachId: profile.id } });
  }
  try {
    await authService.adminUpdateUser(profile.user.supabaseId, { email_confirm: true });
    await prisma.user.update({ where: { id: profile.userId }, data: { isEmailVerified: true } });
  } catch (err) {
    // Supabase hiccup shouldn't block approval — login still works once the
    // coach verifies, and the status gate is now open.
  }

  await pushSystemMessage(
    req.io,
    profile.userId,
    req.user.id,
    '✅ **معضل**\nاتقبل طلب انضمامك' + (gym ? ' في جيم ' + gym.name : '') + ' — حسابك نشط، سجل دخول وابدأ. 🎉',
    'coach_signup_status',
    { coachProfileId: profile.id, status: 'approved', gymName: gym ? gym.name : null },
    '✅'
  );
  await notifySuperOwners(
    req.io,
    req.user.id,
    '✅ قُبل الكوتش ' + profile.user.name + (gym ? ' في جيم ' + gym.name : '') + ' — بواسطة ' + (req.user.name || 'مالك الجيم') + '.',
    'coach_signup_status',
    { coachProfileId: profile.id, status: 'approved' },
    req.user.id,
    '✅'
  );

  success(res, { id: profile.id, status: 'active' }, 'Coach approved — account activated');
});

const rejectRequest = asyncHandler(async (req, res) => {
  const { reason } = req.body || {};
  const profile = await prisma.coachProfile.findUnique({
    where: { id: req.params.id },
    include: { user: true },
  });
  if (!profile || !PENDING.includes(profile.signupStatus)) {
    throw new AppError('طلب غير موجود أو تمت مراجعته بالفعل', 404, 'NOT_FOUND');
  }
  await assertCanDecide(req.user, profile);

  const reviewNote = reason ? String(reason).slice(0, 300) : null;
  await prisma.coachProfile.update({
    where: { id: profile.id },
    data: { signupStatus: 'rejected', rejectionReason: reviewNote, escalatedAt: null },
  });

  await pushSystemMessage(
    req.io,
    profile.userId,
    req.user.id,
    '❌ **معضل**\nللأسف اترفض طلب انضمامك' + (reviewNote ? ' — السبب: ' + reviewNote : '') +
      '. تقدر تتواصل مع الدعم لأي استفسار.',
    'coach_signup_status',
    { coachProfileId: profile.id, status: 'rejected', reason: reviewNote },
    '❌'
  );
  await notifySuperOwners(
    req.io,
    req.user.id,
    '❌ اترفض طلب انضمام الكوتش ' + profile.user.name + (reviewNote ? ' — ' + reviewNote : '') + '.',
    'coach_signup_status',
    { coachProfileId: profile.id, status: 'rejected' },
    req.user.id,
    '❌'
  );

  success(res, { id: profile.id, status: 'rejected' }, 'Signup request rejected');
});

module.exports = { listRequests, approveRequest, rejectRequest };
