/**
 * Owner Financial API methods — M3DL www
 * Migrated from m3dl-website/js/api.js (Sprint 17.6.1)
 *
 * Extends window.M3DLAPI with financial endpoints.
 * Must be loaded AFTER js/m3dl-api.js.
 *
 * Provides:
 *   window.M3DLAPI.getOwnerFinancialDashboard(params)
 *   window.M3DLAPI.getOwnerFinancialTransactions(params)
 *   window.M3DLAPI.getOwnerFinancialTransaction(id)
 *   window.M3DLAPI.getSuperOwnerFinancialDashboard(params)
 *   window.M3DLAPI.getSuperOwnerFinancialTransactions(params)
 *   window.M3DLAPI.getSuperOwnerFinancialTransaction(id)
 *   window.M3DLAPI.getSuperOwnerFinancialAnalytics()
 */
(function () {
  function buildQs(params) {
    const qs = new URLSearchParams(params).toString();
    return qs ? '?' + qs : '';
  }

  const financialMethods = {

    // ============ OWNER FINANCIAL ============

    getOwnerFinancialDashboard(params = {}) {
      return window.M3DLAPI.fetch('/owner/financial/dashboard' + buildQs(params));
    },

    getOwnerFinancialTransactions(params = {}) {
      return window.M3DLAPI.fetch('/owner/financial/transactions' + buildQs(params));
    },

    getOwnerFinancialTransaction(id) {
      return window.M3DLAPI.fetch('/owner/financial/transactions/' + id);
    },

    // ============ SUPER OWNER FINANCIAL ============

    getSuperOwnerFinancialDashboard(params = {}) {
      return window.M3DLAPI.fetch('/super-owner/financial/dashboard' + buildQs(params));
    },

    getSuperOwnerFinancialTransactions(params = {}) {
      return window.M3DLAPI.fetch('/super-owner/financial/transactions' + buildQs(params));
    },

    getSuperOwnerFinancialTransaction(id) {
      return window.M3DLAPI.fetch('/super-owner/financial/transactions/' + id);
    },

    getSuperOwnerFinancialAnalytics() {
      return window.M3DLAPI.fetch('/super-owner/financial/analytics');
    },
  };

  // Merge into existing M3DLAPI object
  if (window.M3DLAPI) {
    Object.assign(window.M3DLAPI, financialMethods);
  } else {
    // Fallback: wait for m3dl-api.js to load
    window.addEventListener('DOMContentLoaded', function () {
      if (window.M3DLAPI) {
        Object.assign(window.M3DLAPI, financialMethods);
      }
    });
  }
})();
