/**
 * Module6 - Logs & Errors, powered by the EXISTING GlitchTip project
 * (Sentry-compatible API) instead of building a log pipeline.
 *   GET /api/logs?query=&level=&limit=25
 *
 * Needs (optional - degrades to a clear "add token" state):
 *   GLITCHTIP_DSN   (same shape as Sentry DSN: https://<key>@<host>/<project>)
 *   GLITCHTIP_TOKEN (GlitchTip: Settings -> Auth Tokens, scope event:read)
 */
const session = require('./_lib/session');
const { ok, fail } = require('./_lib/respond');

function config() {
  const dsn = process.env.GLITCHTIP_DSN || process.env.SENTRY_DSN;
  const token = process.env.GLITCHTIP_TOKEN;
  if (!dsn || !token) return null;
  // DSN: https://<key>@<host>/<projectId>
  const m = String(dsn).match(/^https?:\/\/[^@]+@([^/]+)\/(\d+)$/);
  if (!m) return { invalid: true };
  return { base: `https://${m[1]}/api/0`, project: m[2], token };
}

async function gtFetch(cfg, path) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(cfg.base + path, {
      headers: { Authorization: `Bearer ${cfg.token}`, Accept: 'application/json' },
      signal: ctrl.signal,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error((body && body.detail) || `GlitchTip ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return body;
  } finally {
    clearTimeout(t);
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return fail(res, 405, 'Method not allowed', 'METHOD');
  const admin = await session.requireAdmin(req, res);
  if (!admin) return;

  const cfg = config();
  if (!cfg) {
    return ok(res, { configured: false, issues: [], hint: 'Set GLITCHTIP_DSN + GLITCHTIP_TOKEN in the Control environment' }, 'GlitchTip not configured');
  }
  if (cfg.invalid) {
    return ok(res, { configured: false, issues: [], hint: 'GLITCHTIP_DSN format invalid (expected https://key@host/project)' }, 'GlitchTip DSN invalid');
  }

  const qs = new URLSearchParams((req.url.split('?')[1] || ''));
  const query = qs.get('query') || '';
  const level = qs.get('level') || '';
  const limit = Math.min(50, Math.max(5, Number(qs.get('limit')) || 25));

  let q = query;
  if (level) q = (q ? q + ' ' : '') + `level:${level}`;

  try {
    const data = await gtFetch(
      cfg,
      `/issues/?query=${encodeURIComponent(q)}&statsPeriod=14d&limit=${limit}&sort=freq&status=unresolved`
    );
    const issues = (Array.isArray(data) ? data : []).map((i) => ({
      id: i.id,
      shortId: i.shortId,
      title: (i.title || i.culprit || 'Untitled').slice(0, 160),
      culprit: i.culprit || null,
      level: i.level || 'error',
      count: i.count,
      userCount: i.userCount,
      firstSeen: i.firstSeen,
      lastSeen: i.lastSeen,
      status: i.status,
      url: i.permalink || null,
    }));
    return ok(res, { configured: true, issues, project: cfg.project }, 'Issues loaded');
  } catch (e) {
    return ok(res, { configured: true, issues: [], error: String(e.message).slice(0, 200) }, 'GlitchTip API error');
  }
};
