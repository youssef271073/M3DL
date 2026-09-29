const { success } = require('./response');

/**
 * Standard envelope plus top-level fields for legacy frontend readers.
 */
function successWithClientFields(res, fields, message = 'Success', statusCode = 200) {
  const data = fields && typeof fields === 'object' ? { ...fields } : fields;
  return res.status(statusCode).json({
    success: true,
    message,
    data,
    ...(data && typeof data === 'object' && !Array.isArray(data) ? data : {}),
  });
}

module.exports = { successWithClientFields, success };
