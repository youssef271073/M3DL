/**
 * Module4 (System Control) - master switches.
 *   GET   /api/system-maintenance                    -> current state
 *   PUT   /api/system-maintenance                    -> change state
 *     { type: 'maintenance'|'killswitch', enabled, message?, confirm? }
 * Destructive direction (ENABLE) requires typed confirmation:
 *     maintenance -> "MAINTENANCE"    killswitch -> "STOP M3DL"
 * State (AppSettings, read by the core backend middleware):
 *     system.maintenance = 'on'|'off'
 *     system.maintenance.message = free text
 *     system.killswitch  = 'on'|'off'
 */
const db = require('./_lib/db');
const session = require('./_lib/session');
const audit = require('./_lib/audit');
const { ok, fail, readBody } = require('./_lib/respond');

const CONFIRM = { maintenance: 'MAINTENANCE', killswitch: 'STOP M3DL' };

module.exports = async function handler(req, res) {
  if (req.method === 'GET') {
    const admin = await session.requireAdmin(req, res);
    if (!admin) return;
    const [m, msg, k] = await Promise.all([
      db.getSetting('system.maintenance'),
      db.getSetting('system.maintenance.message'),
      db.getSetting('system.killswitch'),
    ]);
    return ok(res, {
      maintenance: { enabled: m === 'on', message: msg || '' },
      killswitch: { enabled: k === 'on' },
    }, 'Switch state loaded');
  }

  if (req.method === 'PUT' || req.method === 'PATCH') {
    const admin = await session.requireAdmin(req, res);
    if (!admin) return;
    const body = await readBody(req);
    if (!body) return fail(res, 400, 'Invalid JSON body', 'VALIDATION');
    const type = body.type;
    if (type !== 'maintenance' && type !== 'killswitch') {
      return fail(res, 400, 'type must be maintenance|killswitch', 'VALIDATION');
    }
    if (typeof body.enabled !== 'boolean') return fail(res, 400, 'enabled must be boolean', 'VALIDATION');

    // multi-step guard: enabling requires the typed phrase
    if (body.enabled) {
      const phrase = CONFIRM[type];
      if (String(body.confirm || '').trim() !== phrase) {
        await audit.append({
          adminId: admin.sub, adminEmail: admin.email,
          action: `system.${type}.confirm_failed`, payload: {}, outcome: 'denied',
        });
        return fail(res, 400, `Confirmation phrase required: "${phrase}"`, 'CONFIRM_REQUIRED');
      }
    }

    if (type === 'maintenance') {
      await db.setSetting('system.maintenance', body.enabled ? 'on' : 'off');
      if (body.enabled && typeof body.message === 'string' && body.message.trim()) {
        await db.setSetting('system.maintenance.message', body.message.trim().slice(0, 300));
      }
      if (!body.enabled) await db.delSetting('system.maintenance.message');
    } else {
      await db.setSetting('system.killswitch', body.enabled ? 'on' : 'off');
    }

    await audit.append({
      adminId: admin.sub,
      adminEmail: admin.email,
      action: `system.${type}.${body.enabled ? 'on' : 'off'}`,
      payload: { message: type === 'maintenance' && body.enabled ? String(body.message || '').slice(0, 300) : undefined },
      outcome: 'ok',
    });

    return ok(res, { type, enabled: body.enabled }, `${type} ${body.enabled ? 'ENABLED' : 'disabled'} (core picks it up within30 seconds)`);
  }

  return fail(res, 405, 'Method not allowed', 'METHOD');
};
