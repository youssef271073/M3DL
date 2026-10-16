const prisma = require('../config/prisma');

/**
 * Capture a frozen snapshot of a trainee's profile at the moment the
 * coach↔trainee relation ends. The coach's "سابه" (ex-players) view reads
 * this snapshot instead of live data, so history never shifts under him.
 *
 * Safe to call with a transaction handle (`tx`) — returns null when the
 * profile no longer exists (never throws, never blocks the relation end).
 */
async function buildTraineeSnapshot(traineeProfileId, tx) {
  const db = tx || prisma;

  try {
    const trainee = await db.traineeProfile.findUnique({
      where: { id: traineeProfileId },
      include: { user: { select: { name: true, avatarUrl: true, gender: true } } },
    });

    if (!trainee) return null;

    return {
      name: trainee.user?.name || null,
      avatarUrl: trainee.user?.avatarUrl || null,
      gender: trainee.user?.gender || null,
      age: trainee.age ?? null,
      heightCm: trainee.heightCm ?? null,
      weightKg: trainee.weightKg ?? null,
      goal: trainee.goal || null,
      experience: trainee.experience || null,
      capturedAt: new Date().toISOString(),
    };
  } catch (err) {
    console.error('[traineeSnapshot] capture failed:', err.message);
    return null;
  }
}

module.exports = { buildTraineeSnapshot };
