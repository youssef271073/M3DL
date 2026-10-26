/**
 * Single source of truth for allowed browser origins.
 * Covers the marketing site, the hosted frontend and the Capacitor WebViews
 * (Android/iOS) so API + Socket.IO keep working inside the mobile app.
 * Extra origins can be added per environment without code changes.
 */
const extra = String(process.env.CORS_EXTRA_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const ALLOWED = new Set([
  process.env.CLIENT_URL,
  'https://m3dl.vercel.app',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  // Capacitor WebView origins
  'https://localhost',
  'capacitor://localhost',
  'http://localhost',
  ...extra,
].filter(Boolean));

/** Origin allowed if it is ours, or absent (server-to-server / same-origin). */
function isAllowedOrigin(origin) {
  if (!origin) return true;
  return ALLOWED.has(origin);
}

module.exports = { isAllowedOrigin, ALLOWED };
