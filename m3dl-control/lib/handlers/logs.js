/**
 * Module6 - Logs & Errors, powered by the EXISTING GlitchTip project
 * (Sentry-compatible API) instead of building a log pipeline.
 *   GET /api/logs?query=&level=&limit=25
 *
 * Needs (optional - degrades to a clear "add token" state):
 *   GLITCHTIP_DSN   (same shape as Sentry DSN: https://<key>@<host>/<project>)
 *   GLITCHTIP_TOKEN (GlitchTip: Settings -> Auth Tokens, scope event:read)
 */
const session = require('../session');
const { ok, fail } = require('../respond');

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
      // GlitchTip 7 (FastAPI) returns detail as string OR as a validation
      // array like [{type,loc,msg,...}] - flatten both into a readable message.
      let detail = body && body.detail;
      if (Array.isArray(detail)) {
        detail = detail.map((d) => (d && (d.msg || d.message)) || JSON.stringify(d)).join('; ');
      }
      const err = new Error(detail || `GlitchTip ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return body;
  } finally {
    clearTimeout(t);
  }
}

// GlitchTip 7 has no GET /issues/ - issues live under the ORGANIZATION.
// The DSN only carries the project id, so resolve its org slug once via
// GET /projects/ (cheap, cached per warm instance).
let orgSlugCache = null;
async function resolveOrgSlug(cfg) {
  if (orgSlugCache) return orgSlugCache;
  const projects = await gtFetch(cfg, '/projects/');
  const mine = (Array.isArray(projects) ? projects : []).find(
    (p) => String(p.id) === String(cfg.project)
  );
  const slug = mine && mine.organization && mine.organization.slug;
  if (!slug) throw new Error('GlitchTip project not found for this token');
  orgSlugCache = slug;
  return slug;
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
    const org = await resolveOrgSlug(cfg);
    // Verified against GlitchTip 7: /organizations/{org}/issues/ with
    // sort=count (NOT "freq" - that's the old Sentry spelling,400 here).
    const data = await gtFetch(
      cfg,
      `/organizations/${encodeURIComponent(org)}/issues/?query=${encodeURIComponent(q)}&statsPeriod=14d&limit=${limit}&sort=count&status=unresolved`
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
