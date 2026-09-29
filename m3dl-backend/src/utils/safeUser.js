/**
 * Sanitize a Prisma User object for API responses.
 * Strips sensitive fields (password, tokenVersion, etc.)
 * @param {object|null} user - Prisma User object
 * @returns {object|null} Sanitized user
 */
function safeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    supabaseId: user.supabaseId,
    name: user.name,
    email: user.email,
    role: user.role,
    gender: user.gender,
    avatarUrl: user.avatarUrl,
    ownerApproved: user.ownerApproved,
    createdAt: user.createdAt,
  };
}

module.exports = { safeUser };