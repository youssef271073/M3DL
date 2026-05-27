/**
 * Global API configuration for GymBro frontend.
 * Load via <script src="js/api-config.js"></script> before page scripts.
 */
const API_BASE = "http://localhost:5000/api";
const SOCKET_BASE = "http://localhost:5000";

if (typeof window !== "undefined") {
  window.API_BASE = API_BASE;
  window.SOCKET_BASE = SOCKET_BASE;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { API_BASE, SOCKET_BASE };
}
