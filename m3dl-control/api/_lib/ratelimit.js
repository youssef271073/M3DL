/**
 * Login brute-force protection (AppSettings-backed, per email):
 *  -5 failures inside15 minutes -> locked for30 minutes
 *  - successful login clears the counter
 * Cheap + durable across serverless instances (no in-memory state).
 */
const db = require('./db');

const WINDOW_MS = 15 * 60 * 1000;
const LOCK_MS = 30 * 60 * 1000;
const MAX_FAILS = 5;

function key(email) {
  return `control:rl:${String(email).toLowerCase()}`;
}

async function check(email) {
  const raw = await db.getSetting(key(email));
  if (!raw) return { locked: false };
  try {
    const s = JSON.parse(raw);
    if (s.lockedUntil && Date.now() < s.lockedUntil) {
      return { locked: true, until: new Date(s.lockedUntil).toISOString() };
    }
    return { locked: false, stale: s };
  } catch (e) {
    return { locked: false };
  }
}

async function recordFailure(email) {
  const raw = await db.getSetting(key(email));
  let s = { fails: 0, windowStart: Date.now(), lockedUntil: null };
  if (raw) {
    try {
      s = JSON.parse(raw);
    } catch (e) { /* reset */ }
  }
  if (Date.now() - (s.windowStart || 0) > WINDOW_MS) {
    s = { fails: 0, windowStart: Date.now(), lockedUntil: null };
  }
  s.fails = (s.fails || 0) + 1;
  if (s.fails >= MAX_FAILS) {
    s.lockedUntil = Date.now() + LOCK_MS;
    s.fails = 0;
    s.windowStart = Date.now();
  }
  await db.setSetting(key(email), JSON.stringify(s));
  return { fails: s.fails, locked: !!s.lockedUntil };
}

async function clear(email) {
  await db.delSetting(key(email));
}

module.exports = { check, recordFailure, clear, MAX_FAILS, WINDOW_MS, LOCK_MS };
