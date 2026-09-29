/**
 * Authentication Middleware — re-exports from src/auth/auth.middleware.js
 *
 * This file exists for backward compatibility.
 * All existing routes that require('./middlewares/auth') continue to work.
 * New code should import directly from src/auth/auth.middleware.js.
 *
 * PERFORMANCE (FIX 1): the expensive supabase.auth.getUser(token) RPC on every
 * request is eliminated by a local JWT verification cache (SHA-256 keyed,
 * 300s TTL). The cache lives in src/auth/auth.service.js — see `verifySession`
 * and `invalidateSession` / `invalidateAllUserSessions`. Auth flow itself is
 * unchanged.
 */
const {
  authMiddleware,
  requireApprovedOwner,
  allowRoles,
} = require('../auth/auth.middleware');

module.exports = { authMiddleware, requireApprovedOwner, allowRoles };
