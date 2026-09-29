const prisma = require('../config/prisma');

/**
 * Resolves a valid actor identity for audit logging.
 * Priority:
 *   1. process.env.SYSTEM_USER_ID
 *   2. First user with role 'super_owner'
 *   3. First user with role 'owner'
 *   4. First user in the database (last resort)
 *
 * @param {string|null} preferredId - A preferred user ID (e.g. req.user.id)
 * @returns {Promise<string|null>} resolved user ID or null if DB is empty
 */
const resolveActorId = async (preferredId = null) => {
  if (preferredId) return preferredId;

  if (process.env.SYSTEM_USER_ID) return process.env.SYSTEM_USER_ID;

  const superOwner = await prisma.user.findFirst({ where: { role: 'super_owner' } });
  if (superOwner) return superOwner.id;

  const owner = await prisma.user.findFirst({ where: { role: 'owner' } });
  if (owner) return owner.id;

  const firstUser = await prisma.user.findFirst();
  return firstUser ? firstUser.id : null;
};

module.exports = { resolveActorId };
