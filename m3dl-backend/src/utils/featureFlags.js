/**
 * Feature flag helper — caches AppSettings to reduce DB queries.
 */
const prisma = require('../config/prisma');

const cache = new Map();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

/**
 * Get a setting value by key.
 * @param {string} key - Setting key (e.g. 'allowVolunteerSuggestions')
 * @param {string} defaultValue - Fallback if not found
 * @returns {Promise<string>}
 */
async function getSetting(key, defaultValue = 'true') {
  const cached = cache.get(key);
  if (cached && Date.now() < cached.expiry) {
    return cached.value;
  }

  try {
    const setting = await prisma.appSettings.findUnique({ where: { key } });
    const value = setting ? setting.value : defaultValue;

    cache.set(key, { value, expiry: Date.now() + CACHE_TTL });
    return value;
  } catch {
    return defaultValue;
  }
}

function clearCache() {
  cache.clear();
}

module.exports = { getSetting, clearCache };