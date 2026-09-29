/**
 * Database client (FIX 3) — the spec-requested config module.
 *
 * IMPORTANT: this file MUST re-export the singleton from config/prisma.js.
 * Creating a second `new PrismaClient()` would open a second connection pool
 * (another 30 connections) and defeat the pooling fix.
 *
 * Pool gauges live in /services/pool-monitor.service (see /api/health and
 * /api/metrics for BONUS FIX 4 reporting).
 */
const prisma = require('./prisma');

module.exports = prisma;