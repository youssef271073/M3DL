function success(res, data = null, message = 'Success', statusCode = 200, meta = null) {
  const response = {
    success: true,
    message,
    data,
  };
  if (meta) response.meta = meta;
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