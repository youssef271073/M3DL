/**
 * M3DL Phase 2 — Frontend request deduplication.
 *
 * Dedupes in-flight identical requests so the Network tab shows a single call
 * even when several dashboard init routines request the same endpoint during
 * one page load (e.g. /payments/analytics on owner pages, /trainee/plan/current
 * and /trainee/subscription on trainee pages).
 *
 * Loaded as a plain classic <script> BEFORE dashboard-bindings.js.
 * Exposes window.APICache.dedupedFetch (raw fetch) and window.APICache.dedupedApiFetch
 * (routes through window.M3DLAPI.fetch so auth headers + API_BASE are preserved).
 */
(function (global) {
  'use strict';

  const pending = new Map();

  /**
   * Deduped raw fetch — exactly the contract from the Phase 2 spec:
   * same in-flight URL returns the same Promise.
   */
  function dedupedFetch(url, options) {
    if (pending.has(url)) return pending.get(url);
    const promise = fetch(url, options).finally(() => pending.delete(url));
    pending.set(url, promise);
    return promise;
  }

  /**
   * Deduped M3DL API fetch. Keyed by path + normalized options so different
   * query strings / bodies never collide.
   */
  function dedupedApiFetch(path, options) {
    const key = `${path}|${JSON.stringify(options || {})}`;
    if (pending.has(key)) return pending.get(key);
    const promise = global.M3DLAPI.fetch(path, options).finally(() => pending.delete(key));
    pending.set(key, promise);
    return promise;
  }

  global.APICache = {
    dedupedFetch,
    dedupedApiFetch,
    pending,
  };
})(window);