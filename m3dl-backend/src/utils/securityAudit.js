/**
 * Security audit logger (Task 2 / Task 5).
 *
 * Writes structured security events (e.g. super_owner cross-gym access) to a
 * dedicated logs/security-audit.log file, in addition to the application logger.
 * Used by scopeGuard.js when a super_owner bypasses gym scoping.
 *
 * The audit log is append-only, JSON-lines, with a timestamp per entry.
 */
const fs = require('fs');
const path = require('path');
const logger = require('./logger');

let auditStream = null;
function getStream() {
  if (auditStream) return auditStream;
  const dir = path.join(__dirname, '..', '..', 'logs');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  auditStream = fs.createWriteStream(path.join(dir, 'security-audit.log'), { flags: 'a' });
  return auditStream;
}

/**
 * Append an audit entry.
 * @param {object} entry { event, userId, role, targetResource, targetId, action, timestamp }
 */
function auditLog(entry) {
  const line = JSON.stringify({
    timestamp: new Date().toISOString(),
    ...entry,
  }) + '\n';
  try {
    getStream().write(line);
  } catch (e) { /* never throw from audit path */ }
  try {
    logger.info('security-audit', { ...entry, source: 'security-audit.log' });
  } catch (e) { /* noop */ }
}

module.exports = { auditLog };