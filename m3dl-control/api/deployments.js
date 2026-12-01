/**
 * Module5 - Deployments (of the CORE m3dl Vercel project) + rollback.
 *   GET  /api/deployments                 -> recent production deployments
 *   POST /api/deployments/rollback        { deploymentId, confirm:'ROLLBACK' }
 *
 * Needs (optional - the module degrades to a clear "add token" state):
 *   VERCEL_TOKEN        (Account Settings -> Tokens, scope read+deploy)
 *   VERCEL_PROJECT_ID   (defaults to the core m3dl project)
 *   VERCEL_TEAM_ID      (team account)
 * Rollback = clone the chosen previous deployment as a new production
 * deployment (Vercel REST) - audited, phrase-gated, and errors are surfaced.
 */
const session = require('./_lib/session');
const audit = require('./_lib/audit');
const { ok, fail, readBody } = require('./_lib/respond');

const API = 'https://api.vercel.com';
const DEFAULT_PROJECT = 'prj_5pyABwQGHbs9B6Hn97N19pWTVPT4'; // core m3dl project
const DEFAULT_TEAM = 'team_kOpwveq0ZTv1Y9hKI284Mpp0';

function vercelConfig() {
  const token = process.env.VERCEL_TOKEN;
  if (!token) return null;
  return {
    token,
    projectId: process.env.VERCEL_PROJECT_ID || DEFAULT_PROJECT,
    teamId: process.env.VERCEL_TEAM_ID || DEFAULT_TEAM,
  };
}

async function vercelFetch(cfg, path, opts) {
  const o = opts || {};
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(API + path, {
      method: o.method || 'GET',
      headers: Object.assign(
        { Authorization: `Bearer ${cfg.token}` },
        o.body ? { 'Content-Type': 'application/json' } : {}
      ),
      body: o.body ? JSON.stringify(o.body) : undefined,
      signal: ctrl.signal,
    });
    const text = await res.text();
    let body = {};
    try { body = JSON.parse(text); } catch (e) { body = { raw: text.slice(0, 200) }; }
    if (!res.ok) {
      const err = new Error((body && body.error && body.error.message) || (body && body.message) || `Vercel API ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return body;
  } finally {
    clearTimeout(t);
  }
}

module.exports = async function handler(req, res) {
  if (req.method === 'GET') {
    const admin = await session.requireAdmin(req, res);
    if (!admin) return;
    const cfg = vercelConfig();
    if (!cfg) {
      return ok(res, { configured: false, deployments: [], hint: 'VERCEL_TOKEN missing in the Control environment' }, 'Vercel token not configured');
    }
    try {
      const data = await vercelFetch(
        cfg,
        `/v6/deployments?projectId=${cfg.projectId}&teamId=${cfg.teamId}&limit=20&target=production&order=DESC`
      );
      const list = (data.deployments || []).map((d) => ({
        id: d.uid || d.id,
        url: d.url,
        state: d.state || d.readyState || 'UNKNOWN',
        branch: (d.meta && (d.meta.githubCommitRef || d.meta.branch)) || null,
        message: (d.meta && (d.meta.githubCommitMessage || d.meta.action)) || null,
        creator: (d.creator && (d.creator.username || d.creator.email)) || null,
        createdAt: d.createdAt,
        target: d.target || null,
      }));
      return ok(res, { configured: true, deployments: list, project: cfg.projectId }, 'Deployments loaded');
    } catch (e) {
      return ok(res, { configured: true, deployments: [], error: String(e.message).slice(0, 200) }, 'Vercel API error');
    }
  }

  if (req.method === 'POST') {
    const admin = await session.requireAdmin(req, res);
    if (!admin) return;
    const body = await readBody(req);
    const deploymentId = body && String(body.deploymentId || '');
    if (!deploymentId) return fail(res, 400, 'deploymentId is required', 'VALIDATION');
    if (String(body.confirm || '') !== 'ROLLBACK') {
      await audit.append({ adminId: admin.sub, adminEmail: admin.email, action: 'deployment.rollback.confirm_failed', payload: { deploymentId }, outcome: 'denied' });
      return fail(res, 400, 'Confirmation phrase required: "ROLLBACK"', 'CONFIRM_REQUIRED');
    }
    const cfg = vercelConfig();
    if (!cfg) return fail(res, 503, 'VERCEL_TOKEN not configured', 'NOT_CONFIGURED');

    try {
      // project name is required when cloning a deployment
      const project = await vercelFetch(cfg, `/v9/projects/${cfg.projectId}?teamId=${cfg.teamId}`);
      if (!project || !project.name) throw new Error('project name unavailable');
      await vercelFetch(cfg, `/v13/deployments?teamId=${cfg.teamId}&forceNew=1&skipAutoDetection=1`, {
        method: 'POST',
        body: {
          name: project.name,
          deploymentId,
          target: 'production',
          meta: { githubCommitMessage: 'rollback from M3DL Command Center' },
        },
      });
      await audit.append({
        adminId: admin.sub, adminEmail: admin.email,
        action: 'deployment.rollback.started', payload: { deploymentId, project: project.name }, outcome: 'ok',
      });
      return ok(res, { started: true, deploymentId }, 'بدأ إعادة النشر — سيكتمل خلال دقيقة أو دقيقتين');
    } catch (e) {
      await audit.append({
        adminId: admin.sub, adminEmail: admin.email,
        action: 'deployment.rollback.failed', payload: { deploymentId, error: String(e.message).slice(0, 160) }, outcome: 'error',
      });
      return fail(res, 502, 'Vercel API: ' + String(e.message).slice(0, 180), 'VERCEL_ERROR');
    }
  }

  return fail(res, 405, 'Method not allowed', 'METHOD');
};
