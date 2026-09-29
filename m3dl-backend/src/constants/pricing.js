const DISCOUNT_CODES = {
  M3DL80: { percent: 20, label: 'M3DL80' },
  M3DL50: { percent: 50, label: 'M3DL50' },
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
