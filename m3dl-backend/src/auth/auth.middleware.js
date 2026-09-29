const prisma = require('../config/prisma');
const authService = require('./auth.service');
const { extractBearerToken } = require('./auth.helpers');

/**
 * Authentication middleware.
 * Verifies Supabase JWT, loads Prisma User, attaches FULL Prisma User to req.user.
 *
 * Flow:
 *   Bearer Token
 *   → authService.verifySession(token)
 *   → Extract supabaseId
 *   → Prisma findUnique by supabaseId
 *   → req.user = full Prisma User (controllers use safeUser() when returning responses)
 */
async function authMiddleware(req, res, next) {
  try {
    // 1. Extract Bearer token
    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({
        success: false,
        code: 'NO_TOKEN',
        message: 'No token provided',
      });
    }

    // 2. Verify with Supabase (uses auth.getUser — NOT manual JWT decode)
    const supabaseUser = await authService.verifySession(token);

    // 3. Extract supabaseId
    const supabaseId = supabaseUser.id;

    // 4. Load Prisma User by supabaseId (single query)
    const prismaUser = await prisma.user.findUnique({
      where: { supabaseId },
    });

    if (!prismaUser) {
      return res.status(401).json({
        success: false,
        code: 'USER_NOT_FOUND',
        message: 'User not found',
      });
    }

    // 5. Attach the FULL Prisma User + Supabase user to request
    //    Controllers use safeUser() for responses and supabaseUser for session info
    req.user = prismaUser;
    req.supabaseUser = supabaseUser;
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      code: 'INVALID_TOKEN',
      message: err.message || 'Invalid or expired token',
    });
  }
}

/**
 * Blocks 'owner' users whose ownerApproved is false.
 * Super_owners, coaches, and trainees pass through.
 */
function requireApprovedOwner(req, res, next) {
  if (req.user && req.user.role === 'owner' && !req.user.ownerApproved) {
    return res.status(403).json({
      success: false,
      message: 'Owner account pending approval. Please contact super admin.',
      code: 'OWNER_NOT_APPROVED',
    });
  }
  next();
}

function allowRoles(...roles) {
  return function (req, res, next) {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied',
      });
    }
    next();
  };
}

module.exports = { authMiddleware, requireApprovedOwner, allowRoles };