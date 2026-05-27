const DISCOUNT_CODES = {
  GYMBRO80: { percent: 20, label: 'GYMBRO80' },
  GYMBRO50: { percent: 50, label: 'GYMBRO50' },
  WELCOME10: { percent: 10, label: 'WELCOME10' },
};

const FALLBACK_MONTHLY = {
  solo: 50,
  coach: 250,
};

function getDiscountForCode(code) {
  if (!code) return null;
  const normalized = String(code).trim().toUpperCase();
  return DISCOUNT_CODES[normalized] || null;
}

module.exports = {
  DISCOUNT_CODES,
  FALLBACK_MONTHLY,
  getDiscountForCode,
};
