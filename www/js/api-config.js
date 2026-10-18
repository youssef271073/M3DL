/**
 * Global API configuration for معضل frontend.
 * Load via <script src="js/api-config.js"></script> before page scripts.
 */
const IS_PROD = typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1';
// Production API base — same-origin by default (Vercel: /api/* routes to the
// serverless backend via vercel.json). Override via window.__M3DL_API_BASE__
// (inject an inline <script> before this file) when the API lives on its own
// domain, e.g. window.__M3DL_API_BASE__ = 'https://api.m3dl.app'.
const PROD_API = (typeof window !== 'undefined' && window.__M3DL_API_BASE__) || '';
const API_BASE = IS_PROD ? PROD_API + '/api' : "http://localhost:5000/api";
const SOCKET_BASE = IS_PROD
  ? (PROD_API || (typeof window !== 'undefined' ? window.location.origin : ''))
  : "http://localhost:5000";

if (typeof window !== "undefined") {
  window.API_BASE = API_BASE;
  window.SOCKET_BASE = SOCKET_BASE;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { API_BASE, SOCKET_BASE };
}
