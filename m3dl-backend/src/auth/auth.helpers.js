/**
 * Extract Bearer token from the Authorization header.
 * @param {object} req - Express request object
 * @returns {string|null} The access token, or null if not found
 */
function extractBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return null;

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
    return null;
  }

  return parts[1];
}

module.exports = { extractBearerToken };