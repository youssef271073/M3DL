/**
 * GET /api/overview-health — Module1 (Overview): live status + latency of the
 * M3DL services, with a rolling history (last40 checks) for sparklines.
 * Measured from THIS runtime (independent of the core backend being up).
 */
const db = require('./_lib/db');
const session = require('./_lib/session');
const audit = require('./_lib/audit');
const { ok, fail } = require('./_lib/respond');

const HISTORY_KEY = 'control:health:history';
const TIMEOUT_MS = 8000; // serverless cold starts can exceed5s
const KEEP = 40;

async function ping(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    return { name, status: 'up', ms: Date.now() - t0 };
  } catch (e) {
    return { name, status: 'down', ms: Date.now() - t0, error: String((e && e.message) || e).slice(0, 120) };
  }
}

async function timedFetch(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { method: 'GET', signal: ctrl.signal, redirect: 'manual' });
    if (!res.ok && res.status >= 500) throw new Error(`HTTP ${res.status}`);
    return res;
  } finally {
    clearTimeout(t);
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return fail(res, 405, 'Method not allowed', 'METHOD');
  const admin = await session.requireAdmin(req, res);
  if (!admin) return;

  const webBase = process.env.APP_WEB_URL || 'https://m3dl.vercel.app';
  const supaUrl = process.env.SUPABASE_URL || '';

  const services = await Promise.all([
    ping('Web', async () => { await timedFetch(webBase + '/'); }),
    ping('API', async () => { await timedFetch(webBase + '/api/push/vapid-public-key'); }),
    ping('Database', async () => { await db.query('SELECT 1'); }),
    ping('Auth', async () => {
      if (!supaUrl) throw new Error('SUPABASE_URL missing');
      const r = await timedFetch(supaUrl + '/auth/v1/health');
      if (r.status >= 500) throw new Error('unhealthy');
    }),
    ping('Storage', async () => {
      if (!supaUrl) throw new Error('SUPABASE_URL missing');
      const r = await timedFetch(supaUrl + '/storage/v1/version');
      if (r.status >= 500) throw new Error('unhealthy');
    }),
  ]);

  const checkedAt = new Date().toISOString();
  const entry = { t: checkedAt, services };

  // rolling history (best-effort: health must never500 because of history)
  let history = [];
  try {
    const raw = await db.getSetting(HISTORY_KEY);
    if (raw) history = JSON.parse(raw) || [];
  } catch (e) { history = []; }
  history.push(entry);
  if (history.length > KEEP) history = history.slice(history.length - KEEP);
  try {
    await db.setSetting(HISTORY_KEY, JSON.stringify(history));
  } catch (e) { /* non-fatal */ }

  const overall = services.every((s) => s.status === 'up') ? 'operational'
    : services.some((s) => s.status === 'up') ? 'degraded' : 'outage';

  return ok(res, { overall, checkedAt, services, history: history.slice(-20) }, 'Health checked');
};
