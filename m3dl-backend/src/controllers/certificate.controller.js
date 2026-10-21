const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { getCoachProfileForUser } = require('../utils/access');

const uploadCertificate = asyncHandler(async (req, res) => {
  const coachProfile = await getCoachProfileForUser(req.user.id);
  if (!coachProfile) throw new AppError('Coach profile not found', 404, 'NOT_FOUND');

  const { name, issuer, issueDate, expirationDate, description } = req.body;
  const imageUrl = req.file ? `/uploads/certificates/${req.file.filename}` : req.body.imageUrl;

  if (!name || !issuer || !issueDate || !imageUrl) {
    throw new AppError('Name, issuer, issue date, and image are required', 400, 'VALIDATION_ERROR');
  }

  const certificate = await prisma.coachCertificate.create({
    data: {
      coachId: coachProfile.id,
      name,
      issuer,
      issueDate: new Date(issueDate),
      expirationDate: expirationDate ? new Date(expirationDate) : null,
      description: description || null,
      imageUrl,
      status: 'pending',
    },
  });

  success(res, certificate, 'Certificate uploaded for review', 201);
});

const getMyCertificates = asyncHandler(async (req, res) => {
  const coachProfile = await getCoachProfileForUser(req.user.id);
  if (!coachProfile) throw new AppError('Coach profile not found', 404, 'NOT_FOUND');

  const certificates = await prisma.coachCertificate.findMany({
    where: { coachId: coachProfile.id },
    orderBy: { createdAt: 'desc' },
  });

  success(res, certificates, 'Certificates loaded');
});

const getCertificateById = asyncHandler(async (req, res) => {
  const certificate = await prisma.coachCertificate.findUnique({
    where: { id: req.params.id },
    include: {
      coach: {
        include: {
          user: { select: { id: true, name: true, email: true } },
          gymLinks: { include: { gym: { select: { id: true, name: true } } } },
        },
      },
      reviewedBy: { select: { id: true, name: true } },
    },
  });

  if (!certificate) throw new AppError('Certificate not found', 404, 'NOT_FOUND');

  const coachProfile = await getCoachProfileForUser(req.user.id).catch(() => null);
  const isCoach = coachProfile && certificate.coachId === coachProfile.id;
  const isSuperOwner = req.user.role === 'super_owner';

  if (!isCoach && !isSuperOwner) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }

  success(res, certificate, 'Certificate loaded');
});

const deleteCertificate = asyncHandler(async (req, res) => {
  const coachProfile = await getCoachProfileForUser(req.user.id);
  if (!coachProfile) throw new AppError('Coach profile not found', 404, 'NOT_FOUND');

  const certificate = await prisma.coachCertificate.findUnique({
    where: { id: req.params.id },
  });

  if (!certificate) throw new AppError('Certificate not found', 404, 'NOT_FOUND');
  if (certificate.coachId !== coachProfile.id) {
    throw new AppError('You can only delete your own certificates', 403, 'ACCESS_DENIED');
  }
  if (certificate.status === 'approved') {
    throw new AppError('Cannot delete an approved certificate', 400, 'INVALID_STATUS');
  }

  await prisma.coachCertificate.delete({ where: { id: req.params.id } });

  // If no more approved certificates, unverify coach
  const approvedCount = await prisma.coachCertificate.count({
    where: { coachId: coachProfile.id, status: 'approved' },
  });
  if (approvedCount === 0) {
    await prisma.coachProfile.update({
      where: { id: coachProfile.id },
      data: { verifiedCoach: false },
    });
  }

  success(res, null, 'Certificate deleted');
});

const getPendingCertificates = asyncHandler(async (req, res) => {
  if (req.user.role !== 'super_owner') {
    throw new AppError('Only super owners can review certificates', 403, 'ACCESS_DENIED');
  }

  const { page, limit, status } = req.query;
  const skip = ((parseInt(page) || 1) - 1) * (parseInt(limit) || 50);
  const take = parseInt(limit) || 50;
  const where = status ? { status } : {};

  const [certificates, total] = await Promise.all([
    prisma.coachCertificate.findMany({
      where,
      skip,
      take,
      include: {
        coach: {
          include: {
            user: { select: { id: true, name: true, email: true } },
            gymLinks: { include: { gym: { select: { id: true, name: true } } } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.coachCertificate.count({ where }),
  ]);

  success(res, certificates, 'Certificates loaded', 200, {
    page: parseInt(page) || 1,
    limit: take,
    total,
    pages: Math.ceil(total / take),
  });
});

const approveCertificate = asyncHandler(async (req, res) => {
  const certificate = await prisma.coachCertificate.findUnique({
    where: { id: req.params.id },
    include: { coach: { include: { user: { select: { id: true, name: true } } } } },
  });

  if (!certificate) throw new AppError('Certificate not found', 404, 'NOT_FOUND');
  if (certificate.status !== 'pending') {
    throw new AppError('Certificate already processed', 400, 'ALREADY_PROCESSED');
  }

  // The super owner reviews every certificate; a gym owner may only review
  // the certificates of the coaches in HIS OWN gym.
  if (req.user.role !== 'super_owner') {
    if (req.user.role !== 'owner') {
      throw new AppError('Only super owners can approve certificates', 403, 'ACCESS_DENIED');
    }
    const coachLink = await prisma.gymCoach.findFirst({
      where: { coachId: certificate.coachId, gym: { ownerId: req.user.id } },
      select: { gymId: true },
    });
    if (!coachLink) {
      throw new AppError('تقدر تعتمد شهادات الكوتشز في جيمك بس', 403, 'ACCESS_DENIED');
    }
  }

  // Single transaction: certificate status + verifiedCoach + activity log
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.coachCertificate.update({
      where: { id: req.params.id },
      data: { status: 'approved', reviewedById: req.user.id, reviewedAt: new Date() },
    });

    await tx.coachProfile.update({
      where: { id: certificate.coachId },
      data: { verifiedCoach: true },
    });

    await tx.activityLog.create({
      data: {
        userId: req.user.id,
        action: `✅ تم اعتماد شهادة ${certificate.name} للمدرب ${certificate.coach?.user?.name || '—'}`,
        entityId: req.params.id,
      },
    });

    return updated;
  });

  success(res, result, 'Certificate approved');
});

const rejectCertificate = asyncHandler(async (req, res) => {
  const { rejectReason } = req.body;
  if (!rejectReason) {
    throw new AppError('Rejection reason is required', 400, 'VALIDATION_ERROR');
  }

  const certificate = await prisma.coachCertificate.findUnique({
    where: { id: req.params.id },
    include: { coach: { include: { user: { select: { id: true, name: true } } } } },
  });

  if (!certificate) throw new AppError('Certificate not found', 404, 'NOT_FOUND');
  if (certificate.status !== 'pending') {
    throw new AppError('Certificate already processed', 400, 'ALREADY_PROCESSED');
  }

  // Same rule as approving: a gym owner may only reject certificates of the
  // coaches in his own gym.
  if (req.user.role !== 'super_owner') {
    if (req.user.role !== 'owner') {
      throw new AppError('Only super owners can reject certificates', 403, 'ACCESS_DENIED');
    }
    const coachLink = await prisma.gymCoach.findFirst({
      where: { coachId: certificate.coachId, gym: { ownerId: req.user.id } },
      select: { gymId: true },
    });
    if (!coachLink) {
      throw new AppError('تقدر ترفض شهادات الكوتشز في جيمك بس', 403, 'ACCESS_DENIED');
    }
  }

  // Single transaction: certificate status + verifiedCoach + activity log
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.coachCertificate.update({
      where: { id: req.params.id },
      data: { status: 'rejected', reviewedById: req.user.id, reviewedAt: new Date(), rejectReason },
    });

    // Check if coach still has any approved certificates
    const approvedCount = await tx.coachCertificate.count({
      where: { coachId: certificate.coachId, status: 'approved' },
    });
    if (approvedCount === 0) {
      await tx.coachProfile.update({
        where: { id: certificate.coachId },
        data: { verifiedCoach: false },
      });
    }

    await tx.activityLog.create({
      data: {
        userId: req.user.id,
        action: `❌ تم رفض شهادة ${certificate.name} للمدرب ${certificate.coach?.user?.name || '—'}`,
        entityId: req.params.id,
      },
    });

    return updated;
  });

  success(res, result, 'Certificate rejected');
});

module.exports = {
  uploadCertificate,
  getMyCertificates,
  getCertificateById,
  deleteCertificate,
  getPendingCertificates,
  approveCertificate,
  rejectCertificate,
};