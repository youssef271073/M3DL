/**
 * Pagination helpers (Fix #9).
 *
 * parsePagination(query):
 *  - default limit: 50
 *  - max limit: 200 (anything above is clamped to 200)
 *  - invalid / non-positive limit falls back to 50
 *  - page defaults to 1 (never below 1)
 * Returns { page, limit, skip, take }.
 */

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

function parsePagination(query = {}) {
  const rawPage = Number(query.page);
  const rawLimit = Number(query.limit);

  let limit = DEFAULT_LIMIT;
  if (Number.isFinite(rawLimit) && rawLimit > 0) {
    limit = Math.min(Math.floor(rawLimit), MAX_LIMIT);
  }

  let page = 1;
  if (Number.isFinite(rawPage) && rawPage > 0) {
    page = Math.floor(rawPage);
  }

  const skip = (page - 1) * limit;

  return { page, limit, skip, take: limit };
}

function buildPaginationMeta(total, page, limit) {
  const totalPages = Math.ceil(total / limit);

  return {
    total,
    page,
    limit,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
}

// Backward-compatible alias for callers already using getPagination.
function getPagination(query = {}) {
  const { page, limit, skip, take } = parsePagination(query);
  return { page, limit, skip, take };
}

module.exports = {
  parsePagination,
  getPagination,
  buildPaginationMeta,
  DEFAULT_LIMIT,
  MAX_LIMIT,
};