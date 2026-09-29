function success(res, data = null, message = 'Success', statusCode = 200, meta = null) {
  const response = {
    success: true,
    message,
    data,
  };
  if (meta) response.meta = meta;

  // Fix #9 — normalized pagination block for every paginated list endpoint.
  // Whenever list metadata carries page/limit, we also emit a dedicated
  // `pagination: { page, limit, total, hasMore }` object (idempotent with the
  // legacy `meta` object, so existing clients and tests keep working).
  if (meta && meta.page !== undefined && meta.limit !== undefined) {
    const page = Number(meta.page) || 1;
    const limit = Number(meta.limit) || 0;
    const total = meta.total !== undefined ? Number(meta.total) : null;
    const hasMore = total !== null ? page * limit < total : Boolean(meta.hasMore);
    response.pagination = { page, limit, total, hasMore };
  }

  return res.status(statusCode).json(response);
}

function error(res, message = 'Error', statusCode = 400, code = null) {
  return res.status(statusCode).json({
    success: false,
    message,
    code,
    data: null,
  });
}

module.exports = { success, error };