function isEmail(value) {
  if (!value) return false;

  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim());
}

function isPositiveNumber(value) {
  const number = Number(value);

  return !Number.isNaN(number) && number > 0;
}

function isNonNegativeNumber(value) {
  const number = Number(value);

  return !Number.isNaN(number) && number >= 0;
}

function isRequired(value) {
  return value !== undefined && value !== null && String(value).trim() !== "";
}

function isOneOf(value, allowedValues = []) {
  return allowedValues.includes(value);
}

function validateRequiredFields(body, fields = []) {
  const missing = fields.filter((field) => !isRequired(body[field]));

  return {
    ok: missing.length === 0,
    missing
  };
}

module.exports = {
  isEmail,
  isPositiveNumber,
  isNonNegativeNumber,
  isRequired,
  isOneOf,
  validateRequiredFields
};