/**
 * M3DL Store Module Constants (Sprint 19)
 *
 * The Store is owned and operated exclusively by M3DL. There is only one
 * seller (M3DL) — the Super Owner is the Store administrator.
 */

const STORE_CURRENCY = 'EGP';

// Official MVP categories. DB-backed (StoreCategory), seeded by migration.
const STORE_CATEGORY_KEYS = ['gym_wear', 'sports_wear', 'supplements', 'food_meals'];

// Existing M3DL payment types (PaymentMethod.type) — the Store reuses the same
// payment methods the rest of the platform actually supports.
const STORE_PAYMENT_METHODS = ['vodafone_cash', 'instapay'];

// Order lifecycle (business meanings, kept in sync with the manual payment
// review flow used by the rest of M3DL).
const STORE_ORDER_STATUS = {
  PENDING: 'pending',
  PAID: 'paid',
  PROCESSING: 'processing',
  OUT_FOR_DELIVERY: 'out_for_delivery',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  FAILED: 'failed',
};

const STORE_PAYMENT_STATUS = {
  PENDING: 'pending',
  SUBMITTED: 'submitted',
  PAID: 'paid',
  FAILED: 'failed',
  REFUNDED: 'refunded',
};

// Allowed order-status transitions (guarded server-side).
// Pending -> Out for Delivery is impossible; Paid/Processing -> Out for
// Delivery is possible; Out for Delivery -> Completed is possible; cancelled
// orders are terminal and can never become completed.
const STORE_ORDER_TRANSITIONS = {
  pending: ['paid', 'failed', 'cancelled'],
  paid: ['processing', 'cancelled'],
  processing: ['out_for_delivery', 'cancelled'],
  out_for_delivery: ['completed', 'cancelled'],
  completed: [], // terminal
  cancelled: [], // terminal
  failed: [], // terminal
};

// Stored payment-proof upload folder (storage service).
const STORE_PAYMENT_PROOF_FOLDER = 'store-payments';
const STORE_PRODUCT_IMAGE_FOLDER = 'store';

// Ask My Coach -> ChatMessage.messageType
const STORE_INQUIRY_MESSAGE_TYPE = 'STORE_PRODUCT_INQUIRY';

// AppSettings keys for Store configuration (Store Settings tab).
const STORE_SETTINGS_PREFIX = 'store.';
const STORE_SETTINGS_KEYS = {
  PAYMENT_VODAFONE_CASH: 'store.payment.vodafone_cash',
  PAYMENT_INSTAPAY: 'store.payment.instapay',
  LOW_STOCK_THRESHOLD: 'store.lowStockThreshold',
  CURRENCY: 'store.currency',
};

// ── Delivery / discount-code governance (Sprint 20) ──────────────────
const DELIVERY_AREA_NAME_MAX_LENGTH = 100;
const DISCOUNT_CODE_MAX_LENGTH = 32;
const DISCOUNT_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,31}$/; // uppercase, letters/digits/_- , 2–32
const DISCOUNT_PERCENT_MIN = 0.01; // > 0
const DISCOUNT_PERCENT_MAX = 100; // ≤ 100
const MIN_ORDER_AMOUNT_MAX = 1000000;

// Ledger source marker.
const STORE_LEDGER_SOURCE = 'STORE_PURCHASE';

// Audit action codes (AuditLog.action)
const STORE_AUDIT_ACTIONS = {
  PRODUCT_CREATED: 'STORE_PRODUCT_CREATED',
  PRODUCT_UPDATED: 'STORE_PRODUCT_UPDATED',
  PRODUCT_ACTIVATED: 'STORE_PRODUCT_ACTIVATED',
  PRODUCT_DEACTIVATED: 'STORE_PRODUCT_DEACTIVATED',
  PRODUCT_IMAGE_CHANGED: 'STORE_PRODUCT_IMAGE_CHANGED',
  PRODUCT_IMAGE_REMOVED: 'STORE_PRODUCT_IMAGE_REMOVED',
  PRODUCT_DELETED: 'STORE_PRODUCT_DELETED',
  PRODUCT_STOCK_ADJUSTED: 'STORE_PRODUCT_STOCK_ADJUSTED',
  ORDER_STATUS_CHANGED: 'STORE_ORDER_STATUS_CHANGED',
  ORDER_PAYMENT_APPROVED: 'STORE_ORDER_PAYMENT_APPROVED',
  ORDER_PAYMENT_REJECTED: 'STORE_ORDER_PAYMENT_REJECTED',
  ORDER_CANCELLED: 'STORE_ORDER_CANCELLED',
  CATEGORY_CREATED: 'STORE_CATEGORY_CREATED',
  CATEGORY_UPDATED: 'STORE_CATEGORY_UPDATED',
  CATEGORY_DELETED: 'STORE_CATEGORY_DELETED',
  SETTINGS_UPDATED: 'STORE_SETTINGS_UPDATED',
  // Delivery areas (Sprint 20)
  DELIVERY_AREA_CREATED: 'STORE_DELIVERY_AREA_CREATED',
  DELIVERY_AREA_UPDATED: 'STORE_DELIVERY_AREA_UPDATED',
  DELIVERY_AREA_ACTIVATED: 'STORE_DELIVERY_AREA_ACTIVATED',
  DELIVERY_AREA_DEACTIVATED: 'STORE_DELIVERY_AREA_DEACTIVATED',
  DELIVERY_AREA_DELETED: 'STORE_DELIVERY_AREA_DELETED',
  DELIVERY_FEE_CHANGED: 'STORE_DELIVERY_FEE_CHANGED',
  // Discount codes (Sprint 20)
  DISCOUNT_CODE_CREATED: 'STORE_DISCOUNT_CODE_CREATED',
  DISCOUNT_CODE_UPDATED: 'STORE_DISCOUNT_CODE_UPDATED',
  DISCOUNT_CODE_ACTIVATED: 'STORE_DISCOUNT_CODE_ACTIVATED',
  DISCOUNT_CODE_DEACTIVATED: 'STORE_DISCOUNT_CODE_DEACTIVATED',
  DISCOUNT_CODE_DELETED: 'STORE_DISCOUNT_CODE_DELETED',
};

module.exports = {
  STORE_CURRENCY,
  STORE_CATEGORY_KEYS,
  STORE_PAYMENT_METHODS,
  STORE_ORDER_STATUS,
  STORE_PAYMENT_STATUS,
  STORE_ORDER_TRANSITIONS,
  STORE_PAYMENT_PROOF_FOLDER,
  STORE_PRODUCT_IMAGE_FOLDER,
  STORE_INQUIRY_MESSAGE_TYPE,
  STORE_SETTINGS_KEYS,
  STORE_SETTINGS_PREFIX,
  STORE_LEDGER_SOURCE,
  STORE_AUDIT_ACTIONS,
  DELIVERY_AREA_NAME_MAX_LENGTH,
  DISCOUNT_CODE_MAX_LENGTH,
  DISCOUNT_CODE_PATTERN,
  DISCOUNT_PERCENT_MIN,
  DISCOUNT_PERCENT_MAX,
  MIN_ORDER_AMOUNT_MAX,
};
