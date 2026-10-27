/**
 * M3DL Store Service (Sprint 19)
 *
 * The Store is a centralized M3DL commerce system owned/exclusively operated
 * by M3DL. The only seller is M3DL; the Super Owner is the Store administrator.
 * Trainees are the only customers.
 *
 * Every server-side rule lives here:
 *   - Prices / discounts / totals are always recomputed from the DB.
 *   - Stock is consumed with an ATOMIC `updateMany ... stockQuantity >= qty`
 *     guard inside a transaction (oversell-proof under concurrency).
 *   - Order items preserve price/name snapshots — historical orders never
 *     change when the Super Owner later edits a product.
 *   - Payments reuse the existing manual payment review flow (Vodafone Cash /
 *     InstaPay) + idempotency, and every paid order is recorded in the Store
 *     financial ledger (per-order, idempotent).
 */
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const storage = require('../services/storage.service');
const cacheService = require('../services/cache.service');
const notificationService = require('../services/notification.service');
const {
  getOrCreateDirectChatForPair,
  assertCoachTraineeShareGym,
} = require('../utils/ownerChatAccess');
const { parsePagination } = require('../utils/pagination');
const {
  STORE_CURRENCY,
  STORE_PAYMENT_METHODS,
  STORE_ORDER_STATUS,
  STORE_PAYMENT_STATUS,
  STORE_ORDER_TRANSITIONS,
  STORE_PAYMENT_PROOF_FOLDER,
  STORE_PRODUCT_IMAGE_FOLDER,
  STORE_INQUIRY_MESSAGE_TYPE,
  STORE_SETTINGS_KEYS,
  STORE_LEDGER_SOURCE,
  STORE_AUDIT_ACTIONS,
  DELIVERY_AREA_NAME_MAX_LENGTH,
  DISCOUNT_CODE_MAX_LENGTH,
  DISCOUNT_CODE_PATTERN,
  DISCOUNT_PERCENT_MIN,
  DISCOUNT_PERCENT_MAX,
  MIN_ORDER_AMOUNT_MAX,
} = require('../constants/store');

const STORE_CATALOG_DOMAIN = 'store-products';
const STORE_CATALOG_TTL = 5 * 60; // 5 min, public-ish active catalog (never per-user)

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

function getFinalPrice(product) {
  if (product.hasDiscount && product.discountedPrice != null) {
    return Number(product.discountedPrice);
  }
  return Number(product.priceBeforeDiscount);
}

async function audit(userId, action, entityId) {
  try {
    await prisma.auditLog.create({ data: { userId, action, entityId } });
  } catch (err) {
    // Audit never breaks the business flow.
    // eslint-disable-next-line no-console
    console.log(`[Store] audit log failed (${action}):`, err.message);
  }
}

function invalidateStoreCatalog() {
  return cacheService.invalidatePublicCatalog(STORE_CATALOG_DOMAIN).catch(() => {});
}

function serializeProduct(p, opts = {}) {
  const finalPrice = getFinalPrice(p);
  const out = {
    id: p.id,
    name: p.name,
    description: p.description,
    categoryId: p.categoryId,
    category: p.category
      ? { id: p.category.id, key: p.category.key, name: p.category.name, nameAr: p.category.nameAr }
      : null,
    imageUrl: p.imageUrl,
    priceBeforeDiscount: round2(p.priceBeforeDiscount),
    hasDiscount: p.hasDiscount,
    discountedPrice: p.discountedPrice != null ? round2(p.discountedPrice) : null,
    finalPrice: round2(finalPrice),
    discountPercent:
      p.hasDiscount && p.discountedPrice != null && p.priceBeforeDiscount > 0
        ? Math.round((1 - Number(p.discountedPrice) / Number(p.priceBeforeDiscount)) * 100)
        : null,
    stockQuantity: p.stockQuantity,
    isAvailable: Boolean(p.isActive && !p.deletedAt && p.stockQuantity > 0),
    // Vendor info — when set, the store card renders as a premium golden card.
    manufacturer: p.manufacturer || null,
    supplier: p.supplier || null,
  };
  if (opts.admin) {
    out.isActive = Boolean(p.isActive);
    out.deletedAt = p.deletedAt || null;
    out.salesCount = p.salesCount || 0;
    out.lowStockThreshold = p.lowStockThreshold;
    out.isLowStock = p.stockQuantity > 0 && p.stockQuantity <= p.lowStockThreshold;
    out.isOutOfStock = p.stockQuantity <= 0;
    out.createdAt = p.createdAt;
    out.updatedAt = p.updatedAt;
  }
  return out;
}

function serializeOrderItem(item) {
  return {
    id: item.id,
    productId: item.productId,
    productName: item.productName,
    productImage: item.productImage,
    categoryName: item.categoryName,
    originalPrice: round2(item.originalPriceSnapshot),
    finalPrice: round2(item.finalPriceSnapshot),
    quantity: item.quantity,
    lineTotal: round2(item.lineTotal),
  };
}

const orderDetailsInclude = {
  items: true,
  ledger: true,
  trainee: { include: { user: { select: { id: true, name: true, email: true } } } },
};

function serializeOrder(order, opts = {}) {
  const out = {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    paymentStatus: order.paymentStatus,
    totalAmount: round2(order.totalAmount),
    currency: order.currency || STORE_CURRENCY,
    paymentMethod: order.paymentMethod,
    paymentReference: order.paymentReference,
    paymentProofUrl: order.paymentProofUrl,
    note: order.note,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    paidAt: order.paidAt || null,
    cancelledAt: order.cancelledAt || null,
    completedAt: order.completedAt || null,
    // Delivery snapshot (Sprint 20) — frozen at order time
    delivery: {
      deliveryAreaId: order.deliveryAreaId || null,
      areaName: order.deliveryAreaName || null,
      deliveryFee: round2(order.deliveryFee || 0),
      city: order.deliveryCity || null,
      address: order.deliveryAddress || null,
      phone: order.deliveryPhone || null,
      notes: order.deliveryNotes || null,
    },
    // Coupon snapshot (Sprint 20) — frozen at order time
    coupon: order.couponCode
      ? {
          code: order.couponCode,
          couponDiscountCodeId: order.couponDiscountCodeId || null,
          discountPercent: order.couponDiscountPercent != null ? Number(order.couponDiscountPercent) : null,
          discountAmount: round2(order.couponDiscountAmount || 0),
        }
      : null,
    items: (order.items || []).map(serializeOrderItem),
  };
  if (opts.withLedger && order.ledger) {
    out.ledger = {
      id: order.ledger.id,
      status: order.ledger.status,
      amount: round2(order.ledger.amount),
      currency: order.ledger.currency,
      source: order.ledger.source,
      paymentReference: order.ledger.paymentReference,
      createdAt: order.ledger.createdAt,
      actorUserId: order.ledger.actorUserId,
    };
  }
  if (opts.withTrainee) {
    out.trainee = order.trainee
      ? {
          id: order.trainee.userId,
          name: order.trainee.user?.name || '—',
          email: order.trainee.user?.email || null,
        }
      : null;
  }
  return out;
}

async function generateOrderNumber() {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const now = new Date();
    const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
      now.getDate(),
    ).padStart(2, '0')}`;
    const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
    const candidate = `STORE-${ymd}-${rand}`;
    const exists = await prisma.storeOrder.findUnique({ where: { orderNumber: candidate } });
    if (!exists) return candidate;
  }
  throw new AppError('Could not generate a unique order number', 500, 'ORDER_NUMBER_GENERATION');
}

// ---------------------------------------------------------------------------
// Store Settings (reused AppSettings key-value model)
// ---------------------------------------------------------------------------

async function getStrictSettingsMap() {
  const rows = await prisma.appSettings.findMany({ where: { key: { startsWith: 'store.' } } });
  const map = {};
  rows.forEach((r) => { map[r.key] = r.value; });
  return map;
}

function safeJson(v) {
  if (v == null) return null;
  try { return JSON.parse(v); } catch { return null; }
}

async function getStoreSettings() {
  const map = await getStrictSettingsMap();
  const vodafone = safeJson(map[STORE_SETTINGS_KEYS.PAYMENT_VODAFONE_CASH]);
  const instapay = safeJson(map[STORE_SETTINGS_KEYS.PAYMENT_INSTAPAY]);
  let lowStockThreshold = 5;
  if (map[STORE_SETTINGS_KEYS.LOW_STOCK_THRESHOLD]) {
    const n = parseInt(map[STORE_SETTINGS_KEYS.LOW_STOCK_THRESHOLD], 10);
    if (Number.isFinite(n) && n > 0 && n <= 1000) lowStockThreshold = n;
  }
  const paymentMethods = [
    { type: 'vodafone_cash', label: 'Vodafone Cash', ...(vodafone || {}) },
    { type: 'instapay', label: 'InstaPay', ...(instapay || {}) },
  ].filter((m) => m.enabled !== false && m.account);
  return {
    currency: map[STORE_SETTINGS_KEYS.CURRENCY] || STORE_CURRENCY,
    paymentMethods,
    lowStockThreshold,
  };
}

/** Public payment methods (visible to trainees during checkout). */
async function getStorePaymentMethods() {
  const { paymentMethods } = await getStoreSettings();
  return paymentMethods;
}

async function updateStoreSettings(superOwnerUserId, updates) {
  const allowed = [
    STORE_SETTINGS_KEYS.PAYMENT_VODAFONE_CASH,
    STORE_SETTINGS_KEYS.PAYMENT_INSTAPAY,
    STORE_SETTINGS_KEYS.LOW_STOCK_THRESHOLD,
    STORE_SETTINGS_KEYS.CURRENCY,
  ];
  for (const [key, value] of Object.entries(updates || {})) {
    if (!allowed.includes(key)) continue;
    const raw = typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value);
    await prisma.appSettings.upsert({
      where: { key },
      update: { value: raw },
      create: { key, value: raw },
    });
  }
  await audit(superOwnerUserId, STORE_AUDIT_ACTIONS.SETTINGS_UPDATED, 'store-settings');
  return getStoreSettings();
}

// ---------------------------------------------------------------------------
// Delivery areas (Sprint 20) — governorate delivery config controlled ONLY by
// the Super Owner (Store Settings -> Delivery Areas). Fees always come from the
// DB — never hardcoded and never trusted from the frontend.
// ---------------------------------------------------------------------------

const STORE_DELIVERY_AREAS_DOMAIN = 'store-delivery-areas';
const STORE_DELIVERY_AREAS_TTL = 5 * 60;

function normalizeAreaKey(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '') // strip diacritics
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function serializeDeliveryArea(a) {
  return {
    id: a.id,
    name: a.name,
    nameKey: a.nameKey,
    deliveryFee: round2(a.deliveryFee),
    currency: a.currency || STORE_CURRENCY,
    isActive: Boolean(a.isActive),
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
  };
}

async function invalidateDeliveryAreasCache() {
  return cacheService.invalidatePublicCatalog(STORE_DELIVERY_AREAS_DOMAIN).catch(() => {});
}

/** Trainee-facing list: ACTIVE areas only, used by the Checkout dropdown. */
async function listActiveDeliveryAreas() {
  const cacheKey = cacheService.keys.storeDeliveryAreas();
  const cached = await cacheService.get(cacheKey).catch(() => null);
  if (Array.isArray(cached)) return cached;
  const rows = await prisma.storeDeliveryArea.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
  });
  const out = rows.map(serializeDeliveryArea);
  await cacheService.set(cacheKey, out, STORE_DELIVERY_AREAS_TTL).catch(() => {});
  return out;
}

/** Authoritative active-area lookup — validation wrapper used by preview/checkout. */
async function getDeliveryAreaForCheckout(areaId) {
  if (!areaId || !String(areaId).trim()) {
    throw new AppError('Please choose your governorate (delivery area)', 400, 'DELIVERY_REQUIRED');
  }
  const area = await prisma.storeDeliveryArea.findFirst({
    where: { id: String(areaId).trim(), isActive: true },
  });
  if (!area) throw new AppError('Selected governorate is unavailable', 400, 'INVALID_DELIVERY_AREA');
  return area;
}

function validateDeliveryAreaInput(input) {
  const name = String(input.name || '').trim();
  if (name.length < 2 || name.length > DELIVERY_AREA_NAME_MAX_LENGTH) {
    throw new AppError('Governorate name is required (2–100 characters)', 400, 'VALIDATION_ERROR');
  }
  const nameKey = normalizeAreaKey(name);
  if (!nameKey) throw new AppError('Governorate name must contain latin letters', 400, 'VALIDATION_ERROR');
  const fee = Number(input.deliveryFee);
  if (!Number.isFinite(fee) || fee < 0 || fee > 1000000) {
    throw new AppError('Delivery fee must be a non-negative number', 400, 'VALIDATION_ERROR');
  }
  const currency = String(input.currency || STORE_CURRENCY).trim().toUpperCase().slice(0, 10) || STORE_CURRENCY;
  return { name, nameKey, deliveryFee: Math.round(fee * 100) / 100, currency };
}

async function adminListDeliveryAreas({ q, status, page = 1, limit = 100 } = {}) {
  const { skip, take } = parsePagination({ page, limit });
  const where = {};
  if (q) {
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { nameKey: { contains: q, mode: 'insensitive' } },
    ];
  }
  if (status === 'active') where.isActive = true;
  if (status === 'inactive') where.isActive = false;
  const [rows, total] = await Promise.all([
    prisma.storeDeliveryArea.findMany({ where, orderBy: { name: 'asc' }, skip, take }),
    prisma.storeDeliveryArea.count({ where }),
  ]);
  return {
    areas: rows.map(serializeDeliveryArea),
    pagination: { page, limit, total, hasMore: page * take < total },
  };
}

async function adminCreateDeliveryArea(userId, input) {
  const data = validateDeliveryAreaInput(input);
  const existing = await prisma.storeDeliveryArea.findUnique({ where: { nameKey: data.nameKey } });
  if (existing) throw new AppError('A governorate with this name already exists', 409, 'VALIDATION_ERROR');
  const area = await prisma.storeDeliveryArea.create({
    data: { ...data, isActive: input.isActive === false ? false : true, createdById: userId },
  });
  await audit(userId, STORE_AUDIT_ACTIONS.DELIVERY_AREA_CREATED, area.id);
  await invalidateDeliveryAreasCache();
  return serializeDeliveryArea(area);
}

async function adminUpdateDeliveryArea(userId, areaId, updates) {
  const existing = await prisma.storeDeliveryArea.findUnique({ where: { id: areaId } });
  if (!existing) throw new AppError('Delivery area not found', 404, 'NOT_FOUND');
  const merged = {
    name: updates.name !== undefined ? updates.name : existing.name,
    deliveryFee: updates.deliveryFee !== undefined ? updates.deliveryFee : existing.deliveryFee,
    currency: updates.currency !== undefined ? updates.currency : existing.currency,
    isActive: updates.isActive !== undefined ? updates.isActive : existing.isActive,
  };
  const validated = validateDeliveryAreaInput(merged);
  if (validated.nameKey !== existing.nameKey) {
    const dup = await prisma.storeDeliveryArea.findUnique({ where: { nameKey: validated.nameKey } });
    if (dup) throw new AppError('A governorate with this name already exists', 409, 'VALIDATION_ERROR');
  }
  const updated = await prisma.storeDeliveryArea.update({
    where: { id: areaId },
    data: { ...validated, isActive: merged.isActive === false ? false : true },
  });
  await audit(userId, STORE_AUDIT_ACTIONS.DELIVERY_AREA_UPDATED, areaId);
  if (Math.abs(Number(updated.deliveryFee) - Number(existing.deliveryFee)) > 0.001) {
    await audit(userId, STORE_AUDIT_ACTIONS.DELIVERY_FEE_CHANGED, areaId);
  }
  await invalidateDeliveryAreasCache();
  return serializeDeliveryArea(updated);
}

async function adminSetDeliveryAreaActive(userId, areaId, isActive) {
  const area = await prisma.storeDeliveryArea.findUnique({ where: { id: areaId } });
  if (!area) throw new AppError('Delivery area not found', 404, 'NOT_FOUND');
  const updated = await prisma.storeDeliveryArea.update({
    where: { id: areaId },
    data: { isActive: !!isActive },
  });
  await audit(
    userId,
    isActive ? STORE_AUDIT_ACTIONS.DELIVERY_AREA_ACTIVATED : STORE_AUDIT_ACTIONS.DELIVERY_AREA_DEACTIVATED,
    areaId,
  );
  await invalidateDeliveryAreasCache();
  return serializeDeliveryArea(updated);
}

/** Delete where safe; otherwise deactivate (historical orders snapshot it). */
async function adminDeleteDeliveryArea(userId, areaId) {
  const area = await prisma.storeDeliveryArea.findUnique({ where: { id: areaId } });
  if (!area) throw new AppError('Delivery area not found', 404, 'NOT_FOUND');
  const references = await prisma.storeOrder.count({ where: { deliveryAreaId: areaId } });
  if (references > 0) {
    const updated = await prisma.storeDeliveryArea.update({
      where: { id: areaId },
      data: { isActive: false },
    });
    await audit(userId, STORE_AUDIT_ACTIONS.DELIVERY_AREA_DEACTIVATED, areaId);
    await invalidateDeliveryAreasCache();
    return { deleted: false, area: serializeDeliveryArea(updated) };
  }
  await prisma.storeDeliveryArea.delete({ where: { id: areaId } });
  await audit(userId, STORE_AUDIT_ACTIONS.DELIVERY_AREA_DELETED, areaId);
  await invalidateDeliveryAreasCache();
  return { deleted: true, area: null };
}

// ---------------------------------------------------------------------------
// Discount codes (Sprint 20) — Super Owner-controlled percentage coupons.
// Validation is ALWAYS server-side; discount amounts are NEVER accepted from
// the frontend. Usage is atomic (row lock inside the order transaction).
// ---------------------------------------------------------------------------

const STORE_DISCOUNT_CODES_DOMAIN = 'store-discount-codes';

function serializeDiscountCode(c, opts = {}) {
  const now = new Date();
  const out = {
    id: c.id,
    code: c.code,
    discountPercent: Number(c.discountPercent),
    startsAt: c.startsAt || null,
    expiresAt: c.expiresAt || null,
    maxUses: c.maxUses || null,
    maxUsesPerUser: c.maxUsesPerUser || null,
    minOrderAmount: round2(c.minOrderAmount || 0),
    usageCount: c._count && c._count.usages !== undefined ? c._count.usages : c.usageCount || 0,
    isActive: Boolean(c.isActive),
    isExpired: Boolean(c.expiresAt && c.expiresAt < now),
    notYetStarted: Boolean(c.startsAt && c.startsAt > now),
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
  if (opts.withMeta && c._count) {
    out.usagesCount = c._count.usages;
    out.ordersCount = c._count.orders;
  }
  return out;
}

function validateDiscountCodeInput(input) {
  const code = String(input.code || '').trim().toUpperCase();
  if (!DISCOUNT_CODE_PATTERN.test(code) || code.length > DISCOUNT_CODE_MAX_LENGTH) {
    throw new AppError('Code must be 2–32 characters: uppercase letters, digits, underscore or dash', 400, 'VALIDATION_ERROR');
  }
  const percent = Number(input.discountPercent);
  if (!Number.isFinite(percent) || percent < DISCOUNT_PERCENT_MIN || percent > DISCOUNT_PERCENT_MAX) {
    throw new AppError('Discount percentage must be greater than 0 and at most 100', 400, 'VALIDATION_ERROR');
  }
  const parseDate = (v) => (v === undefined || v === null || v === '' ? null : new Date(v));
  let startsAt = parseDate(input.startsAt);
  let expiresAt = parseDate(input.expiresAt);
  if (startsAt && Number.isNaN(startsAt.getTime())) startsAt = null;
  if (expiresAt && Number.isNaN(expiresAt.getTime())) expiresAt = null;
  if (expiresAt && startsAt && expiresAt <= startsAt) {
    throw new AppError('Expiry date must be after the start date', 400, 'VALIDATION_ERROR');
  }
  const parseOptionalInt = (v, max, label) => {
    if (v === undefined || v === null || v === '') return null;
    const n = Math.floor(Number(v));
    if (!Number.isFinite(n) || n < 1 || n > max) {
      throw new AppError(`${label} must be a positive integer`, 400, 'VALIDATION_ERROR');
    }
    return n;
  };
  const maxUses = parseOptionalInt(input.maxUses, 1000000, 'Maximum uses');
  const maxUsesPerUser = parseOptionalInt(input.maxUsesPerUser, 10000, 'Maximum uses per user');
  const minOrderAmount = Number(input.minOrderAmount || 0);
  if (!Number.isFinite(minOrderAmount) || minOrderAmount < 0 || minOrderAmount > MIN_ORDER_AMOUNT_MAX) {
    throw new AppError('Minimum order amount must be a non-negative number', 400, 'VALIDATION_ERROR');
  }
  return {
    code,
    discountPercent: Math.round(percent * 100) / 100,
    startsAt,
    expiresAt,
    maxUses,
    maxUsesPerUser,
    minOrderAmount: Math.round(minOrderAmount * 100) / 100,
  };
}

async function adminListDiscountCodes({ q, status, page = 1, limit = 100 } = {}) {
  const { skip, take } = parsePagination({ page, limit });
  const where = {};
  if (q) where.code = { contains: q.toUpperCase(), mode: 'insensitive' };
  if (status === 'active') where.isActive = true;
  if (status === 'inactive') where.isActive = false;
  if (status === 'expired') {
    where.isActive = true;
    where.expiresAt = { lt: new Date() };
  }
  const [rows, total] = await Promise.all([
    prisma.storeDiscountCode.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
      include: { _count: { select: { usages: true, orders: true } } },
    }),
    prisma.storeDiscountCode.count({ where }),
  ]);
  return {
    codes: rows.map((c) => serializeDiscountCode(c, { withMeta: true })),
    pagination: { page, limit, total, hasMore: page * take < total },
  };
}

async function adminGetDiscountCode(codeId) {
  const row = await prisma.storeDiscountCode.findUnique({
    where: { id: codeId },
    include: { _count: { select: { usages: true, orders: true } } },
  });
  if (!row) throw new AppError('Discount code not found', 404, 'NOT_FOUND');
  return serializeDiscountCode(row, { withMeta: true });
}

async function adminCreateDiscountCode(userId, input) {
  const data = validateDiscountCodeInput(input);
  const existing = await prisma.storeDiscountCode.findUnique({ where: { code: data.code } });
  if (existing) throw new AppError('This code already exists', 409, 'DUPLICATE_CODE');
  const row = await prisma.storeDiscountCode.create({
    data: {
      ...data,
      isActive: input.isActive === false ? false : true,
      createdById: userId,
    },
  });
  await audit(userId, STORE_AUDIT_ACTIONS.DISCOUNT_CODE_CREATED, row.id);
  await cacheService.invalidatePublicCatalog(STORE_DISCOUNT_CODES_DOMAIN).catch(() => {});
  return serializeDiscountCode(row);
}

async function adminUpdateDiscountCode(userId, codeId, updates) {
  const existing = await prisma.storeDiscountCode.findUnique({ where: { id: codeId } });
  if (!existing) throw new AppError('Discount code not found', 404, 'NOT_FOUND');
  const merged = {
    code: updates.code !== undefined ? updates.code : existing.code,
    discountPercent: updates.discountPercent !== undefined ? updates.discountPercent : existing.discountPercent,
    startsAt: updates.startsAt !== undefined ? updates.startsAt : existing.startsAt,
    expiresAt: updates.expiresAt !== undefined ? updates.expiresAt : existing.expiresAt,
    maxUses: updates.maxUses !== undefined ? updates.maxUses : existing.maxUses,
    maxUsesPerUser: updates.maxUsesPerUser !== undefined ? updates.maxUsesPerUser : existing.maxUsesPerUser,
    minOrderAmount: updates.minOrderAmount !== undefined ? updates.minOrderAmount : existing.minOrderAmount,
  };
  const data = validateDiscountCodeInput(merged);
  if (data.code !== existing.code) {
    const dup = await prisma.storeDiscountCode.findUnique({ where: { code: data.code } });
    if (dup) throw new AppError('This code already exists', 409, 'DUPLICATE_CODE');
  }
  const row = await prisma.storeDiscountCode.update({
    where: { id: codeId },
    data: { ...data, isActive: updates.isActive === false ? false : true },
  });
  await audit(userId, STORE_AUDIT_ACTIONS.DISCOUNT_CODE_UPDATED, codeId);
  await cacheService.invalidatePublicCatalog(STORE_DISCOUNT_CODES_DOMAIN).catch(() => {});
  return serializeDiscountCode(row);
}

async function adminSetDiscountCodeActive(userId, codeId, isActive) {
  const existing = await prisma.storeDiscountCode.findUnique({ where: { id: codeId } });
  if (!existing) throw new AppError('Discount code not found', 404, 'NOT_FOUND');
  const row = await prisma.storeDiscountCode.update({
    where: { id: codeId },
    data: { isActive: !!isActive },
  });
  await audit(
    userId,
    isActive ? STORE_AUDIT_ACTIONS.DISCOUNT_CODE_ACTIVATED : STORE_AUDIT_ACTIONS.DISCOUNT_CODE_DEACTIVATED,
    codeId,
  );
  await cacheService.invalidatePublicCatalog(STORE_DISCOUNT_CODES_DOMAIN).catch(() => {});
  return serializeDiscountCode(row);
}

/**
 * Delete a code where safe. If ANY order (historical) used the code, DEACTIVATE
 * it instead (order snapshots keep the code, amount, and percentage intact).
 */
async function adminDeleteDiscountCode(userId, codeId) {
  const existing = await prisma.storeDiscountCode.findUnique({ where: { id: codeId } });
  if (!existing) throw new AppError('Discount code not found', 404, 'NOT_FOUND');
  const usedInOrders = await prisma.storeOrder.count({ where: { couponDiscountCodeId: codeId } });
  if (usedInOrders > 0) {
    const row = await prisma.storeDiscountCode.update({
      where: { id: codeId },
      data: { isActive: false },
    });
    await audit(userId, STORE_AUDIT_ACTIONS.DISCOUNT_CODE_DEACTIVATED, codeId);
    await cacheService.invalidatePublicCatalog(STORE_DISCOUNT_CODES_DOMAIN).catch(() => {});
    return { deleted: false, code: serializeDiscountCode(row) };
  }
  await prisma.storeDiscountCode.delete({ where: { id: codeId } }); // usages cascade
  await audit(userId, STORE_AUDIT_ACTIONS.DISCOUNT_CODE_DELETED, codeId);
  await cacheService.invalidatePublicCatalog(STORE_DISCOUNT_CODES_DOMAIN).catch(() => {});
  return { deleted: true, code: null };
}

async function listStoreCategories() {
  return prisma.storeCategory.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' },
  });
}

async function listStoreProducts({ q, category, onlyDiscounted, inStock, page = 1, limit = 100 }) {
  const { skip, take } = parsePagination({ page, limit });
  const where = { isActive: true, deletedAt: null };
  if (q) where.name = { contains: q, mode: 'insensitive' };
  if (category) where.categoryId = category;
  if (onlyDiscounted) { where.hasDiscount = true; where.discountedPrice = { not: null }; }
  if (inStock) where.stockQuantity = { gt: 0 };

  const [rows, total] = await Promise.all([
    prisma.storeProduct.findMany({
      where,
      include: { category: true },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.storeProduct.count({ where }),
  ]);
  // In-stock products first, then out-of-stock (kept query-side, no fake data).
  const sorted = [...rows].sort(
    (a, b) => (b.stockQuantity > 0 ? 1 : 0) - (a.stockQuantity > 0 ? 1 : 0),
  );
  return {
    products: sorted.map((p) => serializeProduct(p)),
    pagination: { page, limit, total, hasMore: page * take < total },
  };
}

async function getStoreProductDetails(productId) {
  const product = await prisma.storeProduct.findFirst({
    where: { id: productId, isActive: true, deletedAt: null },
    include: { category: true },
  });
  if (!product) throw new AppError('Product not found', 404, 'NOT_FOUND');
  return serializeProduct(product);
}

// ---------------------------------------------------------------------------
// Cart (prices are NEVER stored in the cart — always recomputed at checkout)
// ---------------------------------------------------------------------------

async function getOrCreateCartRow(traineeProfileId) {
  return prisma.storeCart.upsert({
    where: { traineeId: traineeProfileId },
    update: {},
    create: { traineeId: traineeProfileId },
    include: {
      items: {
        include: { product: { include: { category: true } } },
        orderBy: { createdAt: 'asc' },
      },
    },
  });
}

async function getCart(traineeUserId) {
  const traineeProfile = await prisma.traineeProfile.findUnique({
    where: { userId: traineeUserId },
  });
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');
  const cart = await getOrCreateCartRow(traineeProfile.id);
  const items = (cart.items || [])
    .filter((i) => i.product && !i.product.deletedAt)
    .map((i) => ({
      id: i.id,
      product: serializeProduct(i.product),
      quantity: i.quantity,
      lineTotal: round2(getFinalPrice(i.product) * i.quantity),
      updatedAt: i.updatedAt,
    }));
  const total = round2(items.reduce((s, i) => s + i.lineTotal, 0));
  return { id: cart.id, items, total, currency: STORE_CURRENCY };
}

function clampQuantity(v) {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n) || n < 1) return null;
  return Math.min(n, 99);
}

async function addToCart(traineeUserId, productId, quantity) {
  const qty = clampQuantity(quantity);
  if (qty == null) throw new AppError('Quantity must be a positive integer', 400, 'VALIDATION_ERROR');
  const traineeProfile = await prisma.traineeProfile.findUnique({
    where: { userId: traineeUserId },
  });
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');
  const product = await prisma.storeProduct.findFirst({
    where: { id: productId, isActive: true, deletedAt: null },
  });
  if (!product) throw new AppError('Product not found', 404, 'NOT_FOUND');

  const cart = await getOrCreateCartRow(traineeProfile.id);
  const existing = cart.items.find((i) => i.productId === productId);
  if (existing) {
    await prisma.storeCartItem.update({
      where: { id: existing.id },
      data: { quantity: Math.min(existing.quantity + qty, 99) },
    });
  } else {
    await prisma.storeCartItem.create({
      data: { cartId: cart.id, productId, quantity: qty },
    });
  }
  return getCart(traineeUserId);
}

async function updateCartItem(traineeUserId, itemId, quantity) {
  const qty = clampQuantity(quantity);
  if (qty == null) throw new AppError('Quantity must be a positive integer', 400, 'VALIDATION_ERROR');
  const traineeProfile = await prisma.traineeProfile.findUnique({
    where: { userId: traineeUserId },
  });
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');
  const item = await prisma.storeCartItem.findFirst({
    where: { id: itemId, cart: { traineeId: traineeProfile.id } },
  });
  if (!item) throw new AppError('Cart item not found', 404, 'NOT_FOUND');
  await prisma.storeCartItem.update({ where: { id: itemId }, data: { quantity: qty } });
  return getCart(traineeUserId);
}

async function removeCartItem(traineeUserId, itemId) {
  const traineeProfile = await prisma.traineeProfile.findUnique({
    where: { userId: traineeUserId },
  });
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');
  const item = await prisma.storeCartItem.findFirst({
    where: { id: itemId, cart: { traineeId: traineeProfile.id } },
  });
  if (!item) throw new AppError('Cart item not found', 404, 'NOT_FOUND');
  await prisma.storeCartItem.delete({ where: { id: itemId } });
  return getCart(traineeUserId);
}

async function clearCart(traineeUserId) {
  const traineeProfile = await prisma.traineeProfile.findUnique({
    where: { userId: traineeUserId },
  });
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');
  await prisma.storeCartItem.deleteMany({ where: { cart: { traineeId: traineeProfile.id } } });
  return getCart(traineeUserId);
}

// ---------------------------------------------------------------------------
// Coupon validation + atomic usage (Sprint 20)
// ---------------------------------------------------------------------------

/**
 * Validate a coupon DURING checkout and return its snapshot + computed amount.
 * MUST run inside the order transaction: the code row is locked (SELECT ...
 * FOR UPDATE) so two concurrent checkouts can never both consume the final use
 * (global cap) and per-user caps are enforced against committed usage rows.
 */
async function validateAndLockCoupon(tx, rawCode, userId, subtotal) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) return null;
  // Prisma 6: $queryRaw is a tagged-template function — a plain string throws
  // PrismaClientValidationError. Use $queryRawUnsafe with a bound parameter
  // (no string concatenation → no SQL injection) while keeping the row lock.
  const locked = await tx.$queryRawUnsafe(
    'SELECT "id" FROM "StoreDiscountCode" WHERE "code" = $1 FOR UPDATE',
    code,
  );
  if (!locked || locked.length === 0) {
    throw new AppError('Invalid discount code', 404, 'INVALID_COUPON');
  }
  const discount = await tx.storeDiscountCode.findUnique({ where: { id: locked[0].id } });
  if (!discount) throw new AppError('Invalid discount code', 404, 'INVALID_COUPON');
  if (!discount.isActive) throw new AppError('This discount code is no longer active', 400, 'COUPON_INACTIVE');
  const now = new Date();
  if (discount.startsAt && discount.startsAt > now) {
    throw new AppError('This discount code is not active yet', 400, 'COUPON_NOT_STARTED');
  }
  if (discount.expiresAt && discount.expiresAt < now) {
    throw new AppError('This discount code has expired', 400, 'COUPON_EXPIRED');
  }
  if (discount.maxUses != null && discount.usageCount >= discount.maxUses) {
    throw new AppError('This discount code has reached its usage limit', 400, 'COUPON_EXHAUSTED');
  }
  if (discount.maxUsesPerUser != null && discount.maxUsesPerUser > 0) {
    const used = await tx.storeCouponUsage.count({ where: { discountCodeId: discount.id, userId } });
    if (used >= discount.maxUsesPerUser) {
      throw new AppError('You have already used this discount code the maximum number of times', 400, 'COUPON_USER_LIMIT');
    }
  }
  if (discount.minOrderAmount > 0 && subtotal < discount.minOrderAmount) {
    throw new AppError(
      `Minimum order amount for this code is ${round2(discount.minOrderAmount)} ${STORE_CURRENCY}`,
      400,
      'COUPON_MIN_ORDER',
    );
  }
  // Percentage discount against the ELIGIBLE subtotal (after product discounts).
  const discountAmount = round2(Math.min(subtotal * Number(discount.discountPercent) / 100, subtotal));
  return {
    id: discount.id,
    code: discount.code,
    discountPercent: Number(discount.discountPercent),
    discountAmount,
  };
}

/** Atomically record a successful coupon application (same tx as the order). */
async function consumeCouponUsage(tx, discountId, userId, orderId) {
  await tx.storeCouponUsage.create({ data: { discountCodeId: discountId, userId, orderId } });
  await tx.storeDiscountCode.update({
    where: { id: discountId },
    data: { usageCount: { increment: 1 } },
  });
}

/** Release a coupon application (cancel / fail / refund) — guarded, idempotent. */
async function releaseCouponUsage(tx, orderId) {
  const usage = await tx.storeCouponUsage.findUnique({ where: { orderId } });
  if (!usage) return;
  await tx.storeCouponUsage.delete({ where: { id: usage.id } });
  await tx.storeDiscountCode.updateMany({
    where: { id: usage.discountCodeId, usageCount: { gt: 0 } },
    data: { usageCount: { decrement: 1 } },
  });
}

// ---------------------------------------------------------------------------
// Checkout — server-side recomputation + ATOMIC stock consumption
// ---------------------------------------------------------------------------

/**
 * Read-only coupon validation for the Checkout PREVIEW / apply-coupon (no lock).
 *
 * NEVER throws for business-rule failures — it returns `{ valid: false, message }`
 * so callers can honor the documented `HTTP 200 + { valid: false }` contract of
 * `POST /store/checkout/apply-coupon` (the controller's `if (!result.valid)`
 * branch used to be unreachable because this function threw first).
 * The checkout TRANSACTION keeps hard-failing via validateAndLockCoupon().
 */
async function previewCouponValidation(rawCode, userId, subtotal) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) return { valid: false, message: 'كود الخصم مطلوب' };
  const discount = await prisma.storeDiscountCode.findUnique({ where: { code } });
  if (!discount) return { valid: false, message: 'كود الخصم غير صالح' };
  if (!discount.isActive) return { valid: false, message: 'كود الخصم غير مفعّل حالياً' };
  const now = new Date();
  if (discount.startsAt && discount.startsAt > now) {
    return { valid: false, message: 'كود الخصم لم يبدأ بعد' };
  }
  if (discount.expiresAt && discount.expiresAt < now) {
    return { valid: false, message: 'كود الخصم منتهي الصلاحية' };
  }
  if (discount.maxUses != null && discount.usageCount >= discount.maxUses) {
    return { valid: false, message: 'كود الخصم وصل للحد الأقصى من الاستخدام' };
  }
  if (discount.maxUsesPerUser != null && discount.maxUsesPerUser > 0) {
    const used = await prisma.storeCouponUsage.count({ where: { discountCodeId: discount.id, userId } });
    if (used >= discount.maxUsesPerUser) {
      return { valid: false, message: 'لقد استخدمت هذا الكود بالفعل بالحد المسموح' };
    }
  }
  if (discount.minOrderAmount > 0 && subtotal < discount.minOrderAmount) {
    return {
      valid: false,
      message: `الحد الأدنى للطلب لهذا الكود هو ${round2(discount.minOrderAmount)} ${STORE_CURRENCY}`,
    };
  }
  const discountAmount = round2(Math.min(subtotal * Number(discount.discountPercent) / 100, subtotal));
  return {
    valid: true,
    id: discount.id,
    code: discount.code,
    discountPercent: Number(discount.discountPercent),
    discountAmount,
  };
}

/**
 * Server-authoritative checkout PREVIEW — used by the frontend to show the
 * Delivery fee + Coupon discount + Final total BEFORE placing the order.
 * The final order is ALWAYS recomputed again inside the checkout transaction.
 */
async function previewCheckout(traineeUserId, { couponCode, deliveryAreaId } = {}) {
  const traineeProfile = await prisma.traineeProfile.findUnique({ where: { userId: traineeUserId } });
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');
  const cart = await prisma.storeCart.findUnique({
    where: { traineeId: traineeProfile.id },
    include: { items: { include: { product: { include: { category: true } } } } },
  });
  const lines = (cart?.items || []).filter((i) => i.product && !i.product.deletedAt);
  if (lines.length === 0) throw new AppError('Cart is empty', 400, 'EMPTY_CART');

  const subtotal = round2(lines.reduce((s, i) => s + getFinalPrice(i.product) * i.quantity, 0));
  const productDiscount = round2(
    lines.reduce(
      (s, i) => s + Math.max(0, Number(i.product.priceBeforeDiscount) - getFinalPrice(i.product)) * i.quantity,
      0,
    ),
  );
  const deliveryArea = await getDeliveryAreaForCheckout(deliveryAreaId);
  const deliveryFee = round2(deliveryArea.deliveryFee);
  // Whitespace-only codes behave as "no coupon" (matches the trim in previewCouponValidation).
  const couponPreview = couponCode && String(couponCode).trim()
    ? await previewCouponValidation(couponCode, traineeUserId, subtotal)
    : null;
  if (couponPreview && couponPreview.valid === false) {
    // Preview keeps the historical behaviour of surfacing invalid coupons as an error.
    throw new AppError(couponPreview.message, 400, 'INVALID_COUPON');
  }
  const coupon = couponPreview;
  const couponDiscountAmount = coupon ? coupon.discountAmount : 0;
  const total = round2(subtotal - couponDiscountAmount + deliveryFee);
  if (total < 0) throw new AppError('Total cannot be negative', 400, 'INVALID_TOTAL');

  return {
    currency: STORE_CURRENCY,
    itemsCount: lines.reduce((s, i) => s + i.quantity, 0),
    subtotal,
    productDiscount,
    coupon: coupon
      ? { code: coupon.code, discountPercent: coupon.discountPercent, discountAmount: coupon.discountAmount }
      : null,
    couponDiscountAmount,
    delivery: { deliveryAreaId: deliveryArea.id, areaName: deliveryArea.name, deliveryFee },
    total,
  };
}

async function createOrderFromCart(
  traineeUserId,
  { idempotencyKey, note, deliveryAreaId, deliveryCity, deliveryAddress, deliveryPhone, deliveryNotes, couponCode } = {},
) {
  const traineeProfile = await prisma.traineeProfile.findUnique({
    where: { userId: traineeUserId },
  });
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');

  // Duplicate-order prevention (same idempotency pattern as PaymentRequest).
  if (idempotencyKey && String(idempotencyKey).trim()) {
    const dup = await prisma.storeOrder.findUnique({
      where: { idempotencyKey: String(idempotencyKey).trim() },
    });
    if (dup) {
      if (dup.traineeId !== traineeProfile.id) {
        throw new AppError('Invalid idempotency key', 400, 'VALIDATION_ERROR');
      }
      return { order: await getOrderForTrainee(dup.id, traineeUserId), duplicated: true };
    }
  }

  // ── Delivery validation (REQUIRED — governorate drives the delivery fee) ──
  const deliveryArea = await getDeliveryAreaForCheckout(deliveryAreaId);
  const addr = String(deliveryAddress || '').trim();
  if (!addr || addr.length < 10 || addr.length > 500) {
    throw new AppError('Full delivery address is required (10–500 characters)', 400, 'DELIVERY_ADDRESS_REQUIRED');
  }
  const phone = String(deliveryPhone || '').trim();
  if (!/^[0-9+\-\s()]{7,20}$/.test(phone)) {
    throw new AppError('A valid delivery phone number is required', 400, 'DELIVERY_PHONE_INVALID');
  }

  const cart = await prisma.storeCart.findUnique({
    where: { traineeId: traineeProfile.id },
    include: {
      items: { include: { product: { include: { category: true } } } },
    },
  });
  const lines = (cart?.items || []).filter((i) => i.product);
  if (lines.length === 0) throw new AppError('Cart is empty', 400, 'EMPTY_CART');

  const orderNumber = await generateOrderNumber();

  const created = await prisma.$transaction(async (tx) => {
    // ── Coupon validation + lock (inside the tx for race safety) ──
    const subtotal = round2(lines.reduce((s, i) => s + getFinalPrice(i.product) * i.quantity, 0));
    const coupon = await validateAndLockCoupon(tx, couponCode, traineeUserId, subtotal);

    const consumed = []; // { product, previousStock, newStock }
    for (const item of lines) {
      const p = item.product;
      if (!p.isActive || p.deletedAt) {
        throw new AppError(`"${p.name}" is no longer available`, 409, 'PRODUCT_UNAVAILABLE');
      }
      // ATOMIC reservation — the WHERE guard makes overselling impossible even
      // when two trainees check out the last unit concurrently.
      const decremented = await tx.storeProduct.updateMany({
        where: { id: p.id, stockQuantity: { gte: item.quantity }, isActive: true, deletedAt: null },
        data: { stockQuantity: { decrement: item.quantity } },
      });
      if (decremented.count !== 1) {
        throw new AppError(`Insufficient stock for "${p.name}"`, 409, 'INSUFFICIENT_STOCK');
      }
      const fresh = await tx.storeProduct.findUnique({
        where: { id: p.id },
        select: { stockQuantity: true },
      });
      consumed.push({ product: p, previousStock: fresh.stockQuantity + item.quantity, newStock: fresh.stockQuantity });
    }

    const orderItems = consumed.map(({ product: p }) => ({
      productId: p.id,
      productName: p.name,
      productImage: p.imageUrl,
      categoryName: p.category ? p.category.name : null,
      originalPriceSnapshot: p.priceBeforeDiscount,
      finalPriceSnapshot: getFinalPrice(p),
      quantity: lines.find((l) => l.productId === p.id).quantity,
      lineTotal: round2(getFinalPrice(p) * lines.find((l) => l.productId === p.id).quantity),
    }));

    const deliveryFee = round2(deliveryArea.deliveryFee);
    const couponDiscountAmount = coupon ? coupon.discountAmount : 0;
    const total = round2(subtotal - couponDiscountAmount + deliveryFee);
    if (total < 0) throw new AppError('Total cannot be negative', 400, 'INVALID_TOTAL');

    const order = await tx.storeOrder.create({
      data: {
        orderNumber,
        traineeId: traineeProfile.id,
        status: STORE_ORDER_STATUS.PENDING,
        paymentStatus: STORE_PAYMENT_STATUS.PENDING,
        totalAmount: total,
        currency: STORE_CURRENCY,
        idempotencyKey: String(idempotencyKey || '').trim() || null,
        note: note ? String(note).trim().slice(0, 500) : null,
        // ── Delivery snapshot ──
        deliveryAreaId: deliveryArea.id,
        deliveryAreaName: deliveryArea.name,
        deliveryFee,
        deliveryCity: String(deliveryCity || '').trim().slice(0, 100) || null,
        deliveryAddress: addr.slice(0, 500),
        deliveryPhone: phone.slice(0, 20),
        deliveryNotes: String(deliveryNotes || '').trim().slice(0, 500) || null,
        // ── Coupon snapshot ──
        couponDiscountCodeId: coupon ? coupon.id : null,
        couponCode: coupon ? coupon.code : null,
        couponDiscountPercent: coupon ? coupon.discountPercent : null,
        couponDiscountAmount,
        items: { create: orderItems },
      },
    });

    // Consume the coupon usage (atomic — same tx as the order).
    if (coupon) {
      await consumeCouponUsage(tx, coupon.id, traineeUserId, order.id);
    }

    // Auditable stock-consumption trail (tied to the created order).
    for (let i = 0; i < consumed.length; i += 1) {
      const c = consumed[i];
      const qty = lines.find((l) => l.productId === c.product.id).quantity;
      await tx.storeInventoryAdjustment.create({
        data: {
          productId: c.product.id,
          changeAmount: -qty,
          previousStock: c.previousStock,
          newStock: c.newStock,
          reason: `Order ${orderNumber} created`,
          type: 'order_created',
          orderId: order.id,
          adjustedById: traineeUserId,
        },
      });
    }

    // Clear the cart only after the order is durably created.
    await tx.storeCartItem.deleteMany({ where: { cartId: cart.id } });
    return order;
  });

  // Cache: checkout does not change the public catalog (stock is intentionally
  // not reflected in the cached catalog), so no invalidation is required here.

  return { order: await getOrderForTrainee(created.id, traineeUserId), duplicated: false };
}

async function getOrderForTrainee(orderId, traineeUserId) {
  const order = await prisma.storeOrder.findFirst({
    where: { id: orderId, trainee: { userId: traineeUserId } },
    include: orderDetailsInclude,
  });
  if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');
  return serializeOrder(order, { withLedger: true });
}

async function listTraineeOrders(traineeUserId, { page = 1, limit = 20 } = {}) {
  const { skip, take } = parsePagination({ page, limit });
  const traineeProfile = await prisma.traineeProfile.findUnique({
    where: { userId: traineeUserId },
  });
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');
  const [rows, total] = await Promise.all([
    prisma.storeOrder.findMany({
      where: { traineeId: traineeProfile.id },
      include: orderDetailsInclude,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.storeOrder.count({ where: { traineeId: traineeProfile.id } }),
  ]);
  return {
    orders: rows.map((o) => serializeOrder(o, { withLedger: true })),
    pagination: { page, limit, total, hasMore: page * take < total },
  };
}

/**
 * Trainee submits their manual payment details (existing M3DL payment methods:
 * vodafone_cash / instapay). Duplicate submissions are safe (idempotent).
 */
async function submitOrderPayment(traineeUserId, orderId, { paymentMethod, transactionId, note } = {}) {
  if (!STORE_PAYMENT_METHODS.includes(paymentMethod)) {
    throw new AppError('Invalid payment method', 400, 'VALIDATION_ERROR');
  }
  const txnId = String(transactionId || '').trim();
  if (!txnId) throw new AppError('Transaction ID is required', 400, 'VALIDATION_ERROR');

  const order = await prisma.storeOrder.findFirst({
    where: { id: orderId, trainee: { userId: traineeUserId } },
  });
  if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');
  if (order.status !== STORE_ORDER_STATUS.PENDING || order.paymentStatus === STORE_PAYMENT_STATUS.PAID) {
    throw new AppError('Order is not awaiting payment', 400, 'INVALID_ORDER_STATE');
  }

  const updated = await prisma.storeOrder.update({
    where: { id: order.id },
    data: {
      paymentMethod,
      paymentReference: txnId.slice(0, 200),
      paymentStatus: STORE_PAYMENT_STATUS.SUBMITTED,
      note: note ? String(note).trim().slice(0, 500) : order.note,
    },
  });
  return serializeOrder(updated);
}

/** Upload payment-proof screenshot (existing storage service), marks submitted. */
async function uploadPaymentProof(traineeUserId, orderId, file, io) {
  const order = await prisma.storeOrder.findFirst({
    where: { id: orderId, trainee: { userId: traineeUserId } },
  });
  if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');
  if (order.status !== STORE_ORDER_STATUS.PENDING || order.paymentStatus === STORE_PAYMENT_STATUS.PAID) {
    throw new AppError('Order is not awaiting payment', 400, 'INVALID_ORDER_STATE');
  }
  if (!file) throw new AppError('Payment proof image is required', 400, 'VALIDATION_ERROR');

  const { url } = await storage.upload(file.buffer, file.mimetype, STORE_PAYMENT_PROOF_FOLDER);
  const updated = await prisma.storeOrder.update({
    where: { id: order.id },
    data: { paymentProofUrl: url, paymentStatus: STORE_PAYMENT_STATUS.SUBMITTED },
  });
  return serializeOrder(updated);
}

/** Trainee cancels a still-pending order — releases the reserved stock. */
async function cancelPendingOrder(traineeUserId, orderId) {
  const order = await prisma.storeOrder.findFirst({
    where: { id: orderId, trainee: { userId: traineeUserId } },
    include: { items: true },
  });
  if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');
  if (order.status !== STORE_ORDER_STATUS.PENDING) {
    throw new AppError('Only pending orders can be cancelled', 400, 'INVALID_ORDER_STATE');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.storeOrder.update({
      where: { id: order.id },
      data: {
        status: STORE_ORDER_STATUS.CANCELLED,
        paymentStatus: STORE_PAYMENT_STATUS.FAILED,
        cancelledAt: new Date(),
      },
    });
    // Release the reserved stock + audit trail.
    for (const item of order.items) {
      if (!item.productId) continue;
      const prod = await tx.storeProduct.findUnique({ where: { id: item.productId } });
      if (!prod) continue;
      await tx.storeProduct.update({
        where: { id: item.productId },
        data: { stockQuantity: { increment: item.quantity } },
      });
      await tx.storeInventoryAdjustment.create({
        data: {
          productId: item.productId,
          changeAmount: item.quantity,
          previousStock: prod.stockQuantity,
          newStock: prod.stockQuantity + item.quantity,
          reason: `Order ${order.orderNumber} cancelled by trainee`,
          type: 'order_cancelled',
          orderId: order.id,
          adjustedById: traineeUserId,
        },
      });
    }
    // Ledger has NOT settled -> record the failed outcome (idempotent).
    await tx.storeLedgerEntry.upsert({
      where: { orderId: order.id },
      create: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        traineeUserId: traineeUserId,
        amount: order.totalAmount,
        currency: order.currency,
        source: STORE_LEDGER_SOURCE,
        status: 'failed',
        paymentReference: order.paymentReference,
        actorUserId: traineeUserId,
      },
      update: { status: 'failed', actorUserId: traineeUserId },
    });
    return u;
  });
  return serializeOrder(updated);
}

// ---------------------------------------------------------------------------
// Ask My Coach — advisory only. Uses the EXISTING Coach <-> Trainee conversation.
// ---------------------------------------------------------------------------

async function askMyCoach(traineeUserId, productId, reasonInput, io) {
  const reason = String(reasonInput || '').trim();
  if (reason.length < 10) {
    throw new AppError('Please provide a meaningful reason (at least 10 characters)', 400, 'VALIDATION_ERROR');
  }
  if (reason.length > 1000) {
    throw new AppError('Reason is too long', 400, 'VALIDATION_ERROR');
  }

  const product = await prisma.storeProduct.findFirst({
    where: { id: productId, isActive: true, deletedAt: null },
    include: { category: true },
  });
  if (!product) throw new AppError('Product not found', 404, 'NOT_FOUND');

  const traineeProfile = await prisma.traineeProfile.findUnique({
    where: { userId: traineeUserId },
    include: { user: { select: { id: true, name: true } } },
  });
  if (!traineeProfile) throw new AppError('Trainee profile not found', 404, 'NOT_FOUND');

  // Resolve the trainee's CURRENT assigned coach at the moment the inquiry
  // is sent (assignment changes automatically take effect).
  const relation = await prisma.coachTrainee.findFirst({
    where: { traineeId: traineeProfile.id, status: 'active' },
    include: { coach: { include: { user: { select: { id: true, name: true } } } } },
  });
  if (!relation || !relation.coach?.user) {
    throw new AppError('Ask My Coach is unavailable — you have no assigned coach', 400, 'NO_COACH');
  }
  const coachUserId = relation.coach.user.id;

  // Existing business rule: coach & trainee must share the same gym.
  await assertCoachTraineeShareGym(relation.coachId, traineeProfile.id);

  // Reuse the (existing) DIRECT_CHAT conversation — never create a second chat
  // system and never a new conversation when one already exists.
  const conversation = await getOrCreateDirectChatForPair(coachUserId, traineeUserId);

  const messageText = [
    '[Store Product Inquiry]',
    'Trainee: ' + traineeProfile.user.name,
    'Product: ' + product.name,
    'Reason:',
    reason,
    '',
    'The trainee is considering purchasing this product from the M3DL Store and would like your advice.',
  ].join('\n');

  const chatMessage = await prisma.$transaction(async (tx) => {
    const msg = await tx.chatMessage.create({
      data: {
        conversationId: conversation.id,
        senderId: traineeUserId,
        receiverId: coachUserId,
        message: messageText,
        messageType: STORE_INQUIRY_MESSAGE_TYPE,
        isRead: false,
      },
      include: {
        sender: { select: { id: true, name: true, role: true } },
        receiver: { select: { id: true, name: true, role: true } },
      },
    });
    await tx.conversation.update({
      where: { id: conversation.id },
      data: { lastMessageAt: msg.createdAt },
    });
    return msg;
  });

  // Existing chat notification pipeline (respects preferences, active-
  // conversation suppression, unread grouping) + realtime delivery.
  try {
    await notificationService.handleNewChatMessage(chatMessage, conversation, io);
  } catch (notifErr) {
    // A notification failure must never break the inquiry delivery.
    // eslint-disable-next-line no-console
    console.warn('[Store] Ask My Coach chat notification failed:', notifErr.message);
  }
  if (io && typeof io.to === 'function') {
    io.to(traineeUserId).emit('new_message', chatMessage);
    io.to(coachUserId).emit('new_message', chatMessage);
  }

  // Confirmation notification to the trainee (Store category).
  try {
    await notificationService.notifyUser({
      userId: traineeUserId,
      title: 'Ask My Coach',
      message: `تم إرسال استفسار المنتج "${product.name}" إلى مدربك.`,
      category: 'store',
      priority: 'normal',
      actionUrl: '/trainee-chat.html',
      metadata: {
        type: STORE_INQUIRY_MESSAGE_TYPE,
        productId: product.id,
        conversationId: conversation.id,
      },
      io,
    });
  } catch (notifErr) {
    // eslint-disable-next-line no-console
    console.warn('[Store] Ask My Coach confirmation notification failed:', notifErr.message);
  }

  return {
    productId: product.id,
    productName: product.name,
    coach: { id: coachUserId, name: relation.coach.user.name },
    conversationId: conversation.id,
    reason,
    sentAt: chatMessage.createdAt,
  };
}

// ---------------------------------------------------------------------------
// Super Owner — Product Management
// ---------------------------------------------------------------------------

function validateProductInput(input) {
  const name = String(input.name || '').trim();
  if (name.length < 2 || name.length > 200) {
    throw new AppError('Product name is required (2–200 characters)', 400, 'VALIDATION_ERROR');
  }
  if (!input.categoryId) throw new AppError('Category is required', 400, 'VALIDATION_ERROR');

  const original = Number(input.priceBeforeDiscount);
  if (!Number.isFinite(original) || original <= 0) {
    throw new AppError('Price before discount must be a positive number', 400, 'VALIDATION_ERROR');
  }

  const hasDiscount = input.hasDiscount === true || input.hasDiscount === 'true' || input.hasDiscount === 1;
  let discounted = null;
  if (hasDiscount) {
    discounted = Number(input.discountedPrice);
    if (!Number.isFinite(discounted) || discounted <= 0) {
      throw new AppError('Discounted price is required and must be positive', 400, 'VALIDATION_ERROR');
    }
    // Spec rule: discounted price MUST be strictly lower than the original.
    if (discounted >= original) {
      throw new AppError('Discounted price must be lower than the price before discount', 400, 'INVALID_DISCOUNT');
    }
  }

  const stock = Math.floor(Number(input.stockQuantity));
  if (!Number.isFinite(stock) || stock < 0) {
    throw new AppError('Stock quantity must be a non-negative integer', 400, 'VALIDATION_ERROR');
  }

  let lowThreshold = Math.floor(Number(input.lowStockThreshold));
  if (!Number.isFinite(lowThreshold) || lowThreshold < 0 || lowThreshold > 1000) lowThreshold = 5;

  // Vendor info (super-owner managed): optional, drives the premium golden card.
  const cleanVendor = (v) => {
    const s = String(v == null ? '' : v).trim();
    return s ? s.slice(0, 120) : null;
  };

  return {
    name,
    categoryId: input.categoryId,
    priceBeforeDiscount: Math.round(original * 100) / 100,
    hasDiscount,
    discountedPrice: discounted != null ? Math.round(discounted * 100) / 100 : null,
    stockQuantity: stock,
    lowStockThreshold: lowThreshold,
    manufacturer: cleanVendor(input.manufacturer),
    supplier: cleanVendor(input.supplier),
  };
}

async function adminListProducts({ q, category, status, sort, page = 1, limit = 50 } = {}) {
  const { skip, take } = parsePagination({ page, limit });
  const where = {};
  if (q) where.name = { contains: q, mode: 'insensitive' };
  if (category) where.categoryId = category;
  if (status === 'active') where.isActive = true;
  if (status === 'inactive') where.isActive = false;
  if (status === 'deleted') where.deletedAt = { not: null };
  if (status === 'out_of_stock') { where.stockQuantity = 0; where.deletedAt = null; }

  let orderBy = { createdAt: 'desc' };
  if (sort === 'price_asc') orderBy = { priceBeforeDiscount: 'asc' };
  if (sort === 'price_desc') orderBy = { priceBeforeDiscount: 'desc' };
  if (sort === 'stock_asc') orderBy = { stockQuantity: 'asc' };
  if (sort === 'sales_desc') orderBy = { salesCount: 'desc' };
  if (sort === 'name_asc') orderBy = { name: 'asc' };

  const [rows, total] = await Promise.all([
    prisma.storeProduct.findMany({ where, include: { category: true }, orderBy, skip, take }),
    prisma.storeProduct.count({ where }),
  ]);
  return {
    products: rows.map((p) => serializeProduct(p, { admin: true })),
    pagination: { page, limit, total, hasMore: page * take < total },
  };
}

async function adminGetProduct(productId) {
  const product = await prisma.storeProduct.findFirst({
    where: { id: productId },
    include: {
      category: true,
      orderItems: {
        include: { order: { select: { createdAt: true } } },
        orderBy: { order: { createdAt: 'desc' } },
        take: 5,
      },
    },
  });
  if (!product) throw new AppError('Product not found', 404, 'NOT_FOUND');
  const out = serializeProduct(product, { admin: true });
  out.recentSales = product.orderItems.map((i) => ({
    orderId: i.orderId,
    quantity: i.quantity,
    finalPrice: round2(i.finalPriceSnapshot),
    createdAt: i.order?.createdAt || null,
  }));
  return out;
}

async function adminCreateProduct(userId, input) {
  const data = validateProductInput(input);
  const category = await prisma.storeCategory.findFirst({
    where: { id: data.categoryId, isActive: true },
  });
  if (!category) throw new AppError('Category not found', 404, 'NOT_FOUND');

  const product = await prisma.storeProduct.create({
    data: {
      ...data,
      description: input.description ? String(input.description).trim().slice(0, 5000) : null,
      createdById: userId,
    },
    include: { category: true },
  });
  await audit(userId, STORE_AUDIT_ACTIONS.PRODUCT_CREATED, product.id);
  await invalidateStoreCatalog();
  return serializeProduct(product, { admin: true });
}

async function adminUpdateProduct(userId, productId, input) {
  const existing = await prisma.storeProduct.findFirst({ where: { id: productId } });
  if (!existing) throw new AppError('Product not found', 404, 'NOT_FOUND');
  const allowedFields = ['name', 'description', 'categoryId', 'priceBeforeDiscount', 'hasDiscount', 'discountedPrice', 'stockQuantity', 'lowStockThreshold', 'manufacturer', 'supplier'];
  const merged = {};
  for (const key of allowedFields) {
    if (input[key] !== undefined) merged[key] = input[key];
  }
  const data = validateProductInput({ ...existing, ...merged });
  if (merged.description !== undefined) {
    data.description = String(merged.description).trim().slice(0, 5000) || null;
  }

  const product = await prisma.storeProduct.update({
    where: { id: productId },
    data,
    include: { category: true },
  });
  await audit(userId, STORE_AUDIT_ACTIONS.PRODUCT_UPDATED, product.id);
  await invalidateStoreCatalog();
  return serializeProduct(product, { admin: true });
}

/** Upload product image via the shared storage service. */
async function adminSetProductImage(userId, productId, file) {
  const product = await prisma.storeProduct.findFirst({ where: { id: productId } });
  if (!product) throw new AppError('Product not found', 404, 'NOT_FOUND');
  if (!file) throw new AppError('Image file is required', 400, 'VALIDATION_ERROR');

  const { url } = await storage.upload(file.buffer, file.mimetype, STORE_PRODUCT_IMAGE_FOLDER);
  const updated = await prisma.storeProduct.update({
    where: { id: productId },
    data: { imageUrl: url },
  });
  await audit(userId, STORE_AUDIT_ACTIONS.PRODUCT_IMAGE_CHANGED, product.id);
  await invalidateStoreCatalog();
  return serializeProduct(updated, { admin: true });
}

/** Remove the product image reference (file cleanup where safe). */
async function adminRemoveProductImage(userId, productId) {
  const product = await prisma.storeProduct.findFirst({ where: { id: productId } });
  if (!product) throw new AppError('Product not found', 404, 'NOT_FOUND');
  if (product.imageUrl) {
    await storage.delete(product.imageUrl).catch(() => {});
  }
  const updated = await prisma.storeProduct.update({
    where: { id: productId },
    data: { imageUrl: null },
  });
  await audit(userId, STORE_AUDIT_ACTIONS.PRODUCT_IMAGE_REMOVED, product.id);
  await invalidateStoreCatalog();
  return serializeProduct(updated, { admin: true });
}

async function adminSetProductActive(userId, productId, isActive) {
  const product = await prisma.storeProduct.findFirst({ where: { id: productId } });
  if (!product) throw new AppError('Product not found', 404, 'NOT_FOUND');
  const updated = await prisma.storeProduct.update({
    where: { id: productId },
    data: { isActive: !!isActive },
    include: { category: true },
  });
  await audit(
    userId,
    isActive ? STORE_AUDIT_ACTIONS.PRODUCT_ACTIVATED : STORE_AUDIT_ACTIONS.PRODUCT_DEACTIVATED,
    product.id,
  );
  await invalidateStoreCatalog();
  return serializeProduct(updated, { admin: true });
}

/**
 * Delete a product where safe. If any historical (non-cancelled) order
 * references the product, SOFT-delete it (deactivated + deletedAt) so order
 * history stays intact. Otherwise hard-delete.
 */
async function adminDeleteProduct(userId, productId) {
  const product = await prisma.storeProduct.findFirst({ where: { id: productId } });
  if (!product) throw new AppError('Product not found', 404, 'NOT_FOUND');

  const orderReferences = await prisma.storeOrderItem.count({
    where: { productId, order: { status: { not: 'cancelled' } } },
  });

  if (orderReferences > 0) {
    const updated = await prisma.storeProduct.update({
      where: { id: productId },
      data: { deletedAt: new Date(), isActive: false, stockQuantity: 0 },
    });
    await audit(userId, STORE_AUDIT_ACTIONS.PRODUCT_DELETED, product.id);
    await invalidateStoreCatalog();
    return { deleted: false, product: serializeProduct(updated, { admin: true }) };
  }

  await prisma.$transaction([
    prisma.storeCartItem.deleteMany({ where: { productId } }),
    prisma.storeOrderItem.deleteMany({ where: { productId, order: { status: 'cancelled' } } }),
    prisma.storeInventoryAdjustment.deleteMany({ where: { productId } }),
    prisma.storeProduct.delete({ where: { id: productId } }),
  ]);
  await audit(userId, STORE_AUDIT_ACTIONS.PRODUCT_DELETED, productId);
  await invalidateStoreCatalog();
  return { deleted: true, product: null };
}

// ---------------------------------------------------------------------------
// Super Owner — Categories (initial official categories are seeded; CRUD is
// restricted to the Store administrator — M3DL).
// ---------------------------------------------------------------------------

async function adminListCategories() {
  return prisma.storeCategory.findMany({
    orderBy: { sortOrder: 'asc' },
    include: { _count: { select: { products: { where: { deletedAt: null } } } } },
  });
}

async function adminCreateCategory(userId, { key, name, nameAr, sortOrder, isActive }) {
  const trimmedKey = String(key || '').trim().toLowerCase().replace(/\s+/g, '_');
  if (!/^[a-z0-9_]{2,50}$/.test(trimmedKey)) {
    throw new AppError('Category key must be 2–50 lowercase letters, numbers or underscore', 400, 'VALIDATION_ERROR');
  }
  const trimmedName = String(name || '').trim();
  if (trimmedName.length < 2) throw new AppError('Category name is required', 400, 'VALIDATION_ERROR');

  const existing = await prisma.storeCategory.findUnique({ where: { key: trimmedKey } });
  if (existing) throw new AppError('Category key already exists', 409, 'VALIDATION_ERROR');

  const category = await prisma.storeCategory.create({
    data: {
      key: trimmedKey,
      name: trimmedName,
      nameAr: nameAr ? String(nameAr).trim() : null,
      sortOrder: Math.floor(Number(sortOrder) || 0),
      isActive: isActive === false ? false : true,
    },
  });
  await audit(userId, STORE_AUDIT_ACTIONS.CATEGORY_CREATED, category.id);
  await invalidateStoreCatalog();
  return category;
}

async function adminUpdateCategory(userId, categoryId, updates) {
  const existing = await prisma.storeCategory.findUnique({ where: { id: categoryId } });
  if (!existing) throw new AppError('Category not found', 404, 'NOT_FOUND');
  const data = {};
  if (updates.name !== undefined) {
    const name = String(updates.name).trim();
    if (name.length < 2) throw new AppError('Category name is required', 400, 'VALIDATION_ERROR');
    data.name = name;
  }
  if (updates.nameAr !== undefined) data.nameAr = updates.nameAr ? String(updates.nameAr).trim() : null;
  if (updates.sortOrder !== undefined) data.sortOrder = Math.floor(Number(updates.sortOrder) || 0);
  if (updates.isActive !== undefined) data.isActive = !!updates.isActive;

  const category = await prisma.storeCategory.update({ where: { id: categoryId }, data });
  await audit(userId, STORE_AUDIT_ACTIONS.CATEGORY_UPDATED, category.id);
  await invalidateStoreCatalog();
  return category;
}

/** Deactivate/soft-remove a category; refuse when it still has products. */
async function adminDeleteCategory(userId, categoryId) {
  const category = await prisma.storeCategory.findUnique({
    where: { id: categoryId },
    include: { _count: { select: { products: { where: { deletedAt: null } } } } },
  });
  if (!category) throw new AppError('Category not found', 404, 'NOT_FOUND');
  if (category._count.products > 0) {
    throw new AppError('Cannot delete a category that still has products', 400, 'CATEGORY_IN_USE');
  }
  await prisma.storeCategory.delete({ where: { id: categoryId } });
  await audit(userId, STORE_AUDIT_ACTIONS.CATEGORY_DELETED, categoryId);
  await invalidateStoreCatalog();
  return { deleted: true };
}

// ---------------------------------------------------------------------------
// Super Owner — Orders
// ---------------------------------------------------------------------------

async function adminListOrders({ q, status, paymentStatus, page = 1, limit = 50 } = {}) {
  const { skip, take } = parsePagination({ page, limit });
  const where = {};
  if (status) where.status = status;
  if (paymentStatus) where.paymentStatus = paymentStatus;
  if (q) {
    where.OR = [
      { orderNumber: { contains: q, mode: 'insensitive' } },
      { trainee: { user: { name: { contains: q, mode: 'insensitive' } } } },
      { paymentReference: { contains: q, mode: 'insensitive' } },
    ];
  }
  const [rows, total] = await Promise.all([
    prisma.storeOrder.findMany({
      where,
      include: orderDetailsInclude,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.storeOrder.count({ where }),
  ]);
  return {
    orders: rows.map((o) => serializeOrder(o, { withLedger: true, withTrainee: true })),
    pagination: { page, limit, total, hasMore: page * take < total },
  };
}

async function adminGetOrder(orderId) {
  const order = await prisma.storeOrder.findUnique({
    where: { id: orderId },
    include: orderDetailsInclude,
  });
  if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');
  return serializeOrder(order, { withLedger: true, withTrainee: true });
}

/** Approve a pending order payment -> paid + settled Store ledger entry. */
async function adminApprovePayment(superOwnerUserId, orderId, io) {
  const order = await prisma.storeOrder.findUnique({
    where: { id: orderId },
    include: { items: true, trainee: { include: { user: { select: { id: true, name: true } } } } },
  });
  if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');
  if (order.status !== STORE_ORDER_STATUS.PENDING) {
    throw new AppError('Only pending orders can be approved', 400, 'INVALID_ORDER_STATE');
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.storeOrder.update({
      where: { id: order.id },
      data: {
        status: STORE_ORDER_STATUS.PAID,
        paymentStatus: STORE_PAYMENT_STATUS.PAID,
        paidAt: now,
        reviewedById: superOwnerUserId,
        reviewedAt: now,
      },
    });
    // Exactly ONE settled ledger entry per order (idempotent upsert).
    await tx.storeLedgerEntry.upsert({
      where: { orderId: order.id },
      create: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        traineeUserId: order.trainee.userId,
        amount: order.totalAmount,
        currency: order.currency,
        source: STORE_LEDGER_SOURCE,
        status: 'settled',
        paymentReference: order.paymentReference,
        actorUserId: superOwnerUserId,
      },
      update: {
        status: 'settled',
        amount: order.totalAmount,
        paymentReference: order.paymentReference,
        actorUserId: superOwnerUserId,
      },
    });
    for (const item of order.items) {
      if (item.productId) {
        await tx.storeProduct.update({
          where: { id: item.productId },
          data: { salesCount: { increment: item.quantity } },
        });
      }
    }
  });

  await audit(superOwnerUserId, STORE_AUDIT_ACTIONS.ORDER_PAYMENT_APPROVED, order.id);
  try {
    await notificationService.notifyUser({
      userId: order.trainee.userId,
      title: 'تم تأكيد دفع طلبك',
      message: `طلب ${order.orderNumber} تم تأكيد دفعه — ${order.totalAmount} ${order.currency}`,
      category: 'payments',
      priority: 'normal',
      actionUrl: '/trainee-store-orders.html',
      metadata: { orderId: order.id, type: 'STORE_ORDER_PAID' },
      io,
    });
  } catch (notifErr) {
    // eslint-disable-next-line no-console
    console.warn('[Store] approved-payment notification failed:', notifErr.message);
  }
  return adminGetOrder(order.id);
}

/** Reject a pending order payment -> failed + stock release + ledger record. */
async function adminRejectPayment(superOwnerUserId, orderId, note, io) {
  const order = await prisma.storeOrder.findUnique({
    where: { id: orderId },
    include: { items: true, trainee: { include: { user: { select: { id: true, name: true } } } } },
  });
  if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');
  if (order.status !== STORE_ORDER_STATUS.PENDING) {
    throw new AppError('Only pending orders can be rejected', 400, 'INVALID_ORDER_STATE');
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.storeOrder.update({
      where: { id: order.id },
      data: {
        status: STORE_ORDER_STATUS.FAILED,
        paymentStatus: STORE_PAYMENT_STATUS.FAILED,
        cancelledAt: now,
        reviewedById: superOwnerUserId,
        reviewedAt: now,
        note: note ? String(note).trim().slice(0, 500) : order.note,
      },
    });
    // Release reserved stock (atomic) with an auditable adjustment.
    for (const item of order.items) {
      if (!item.productId) continue;
      const prod = await tx.storeProduct.findUnique({ where: { id: item.productId } });
      if (!prod) continue;
      await tx.storeProduct.update({
        where: { id: item.productId },
        data: { stockQuantity: { increment: item.quantity } },
      });
      await tx.storeInventoryAdjustment.create({
        data: {
          productId: item.productId,
          changeAmount: item.quantity,
          previousStock: prod.stockQuantity,
          newStock: prod.stockQuantity + item.quantity,
          reason: `Order ${order.orderNumber} payment rejected`,
          type: 'order_failed',
          orderId: order.id,
          adjustedById: superOwnerUserId,
        },
      });
    }
    // Ledger reflects the failed outcome (idempotent — never a settled entry).
    await tx.storeLedgerEntry.upsert({
      where: { orderId: order.id },
      create: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        traineeUserId: order.trainee.userId,
        amount: order.totalAmount,
        currency: order.currency,
        source: STORE_LEDGER_SOURCE,
        status: 'failed',
        paymentReference: order.paymentReference,
        actorUserId: superOwnerUserId,
      },
      update: { status: 'failed', actorUserId: superOwnerUserId },
    });
  });

  await audit(superOwnerUserId, STORE_AUDIT_ACTIONS.ORDER_PAYMENT_REJECTED, order.id);
  try {
    await notificationService.notifyUser({
      userId: order.trainee.userId,
      title: 'تعذر تأكيد دفع طلبك',
      message: `طلب ${order.orderNumber} لم يتم تأكيد دفعه. يمكنك إعادة المحاولة أو التواصل مع الدعم.`,
      category: 'payments',
      priority: 'high',
      actionUrl: '/trainee-store-orders.html',
      metadata: { orderId: order.id, type: 'STORE_ORDER_PAYMENT_FAILED' },
      io,
    });
  } catch (notifErr) {
    // eslint-disable-next-line no-console
    console.warn('[Store] rejected-payment notification failed:', notifErr.message);
  }
  return adminGetOrder(order.id);
}

/** Validate + apply order status transitions (paid -> processing -> completed ...). */
async function adminUpdateOrderStatus(superOwnerUserId, orderId, status, io) {
  const allowed = Object.values(STORE_ORDER_STATUS);
  if (!allowed.includes(status)) throw new AppError('Invalid order status', 400, 'VALIDATION_ERROR');

  const order = await prisma.storeOrder.findUnique({
    where: { id: orderId },
    include: { items: true, trainee: { include: { user: { select: { id: true, name: true } } } } },
  });
  if (!order) throw new AppError('Order not found', 404, 'NOT_FOUND');

  const transitions = STORE_ORDER_TRANSITIONS[order.status] || [];
  if (!transitions.includes(status)) {
    throw new AppError(`Cannot move order from "${order.status}" to "${status}"`, 400, 'INVALID_TRANSITION');
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.storeOrder.update({
      where: { id: order.id },
      data: {
        status,
        reviewedById: superOwnerUserId,
        reviewedAt: now,
        completedAt: status === STORE_ORDER_STATUS.COMPLETED ? now : order.completedAt,
      },
    });

    // Cancelling a PAID/PROCESSING order returns stock + marks the ledger
    // entry refunded (money flow is traceable in the Store ledger).
    if (status === STORE_ORDER_STATUS.CANCELLED && ['paid', 'processing'].includes(order.status)) {
      for (const item of order.items) {
        if (!item.productId) continue;
        const prod = await tx.storeProduct.findUnique({ where: { id: item.productId } });
        if (!prod) continue;
        await tx.storeProduct.update({
          where: { id: item.productId },
          data: { stockQuantity: { increment: item.quantity }, salesCount: { decrement: item.quantity } },
        });
        await tx.storeInventoryAdjustment.create({
          data: {
            productId: item.productId,
            changeAmount: item.quantity,
            previousStock: prod.stockQuantity,
            newStock: prod.stockQuantity + item.quantity,
            reason: `Order ${order.orderNumber} cancelled after payment`,
            type: 'order_refund',
            orderId: order.id,
            adjustedById: superOwnerUserId,
          },
        });
      }
      await tx.storeLedgerEntry.upsert({
        where: { orderId: order.id },
        create: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          traineeUserId: order.trainee.userId,
          amount: order.totalAmount,
          currency: order.currency,
          source: STORE_LEDGER_SOURCE,
          status: 'refunded',
          paymentReference: order.paymentReference,
          actorUserId: superOwnerUserId,
        },
        update: { status: 'refunded', actorUserId: superOwnerUserId },
      });
    }
  });

  await audit(superOwnerUserId, STORE_AUDIT_ACTIONS.ORDER_STATUS_CHANGED, order.id);
  try {
    await notificationService.notifyUser({
      userId: order.trainee.userId,
      title: 'تحديث حالة الطلب',
      message: `طلب ${order.orderNumber} — الحالة الآن: ${status}`,
      category: 'store',
      priority: 'normal',
      actionUrl: '/trainee-store-orders.html',
      metadata: { orderId: order.id, type: 'STORE_ORDER_STATUS_CHANGED', status },
      io,
    });
  } catch (notifErr) {
    // eslint-disable-next-line no-console
    console.warn('[Store] status-change notification failed:', notifErr.message);
  }
  return adminGetOrder(order.id);
}

// ---------------------------------------------------------------------------
// Super Owner — Inventory
// ---------------------------------------------------------------------------

async function inventoryList({ q, category, status, page = 1, limit = 50 } = {}) {
  const { skip, take } = parsePagination({ page, limit });
  const where = { deletedAt: null };
  if (q) where.name = { contains: q, mode: 'insensitive' };
  if (category) where.categoryId = category;
  if (status === 'out') where.stockQuantity = 0;

  const rows = await prisma.storeProduct.findMany({
    where,
    include: { category: true },
    orderBy: { stockQuantity: 'asc' },
    skip,
    take,
  });
  const total = await prisma.storeProduct.count({ where });

  let items = rows.map((p) => {
    const s = serializeProduct(p, { admin: true });
    return {
      id: s.id,
      name: s.name,
      category: s.category,
      stockQuantity: s.stockQuantity,
      isActive: s.isActive,
      salesCount: s.salesCount,
      lowStockThreshold: s.lowStockThreshold,
      isLowStock: s.isLowStock,
      isOutOfStock: s.isOutOfStock,
      imageUrl: s.imageUrl,
    };
  });
  if (status === 'low') items = items.filter((i) => i.isLowStock && !i.isOutOfStock);
  if (status === 'in_stock') items = items.filter((i) => i.stockQuantity > 0 && i.isActive);
  if (status === 'active') items = items.filter((i) => i.isActive);

  return { items, pagination: { page, limit, total, hasMore: page * take < total } };
}

/** Manual stock adjustment (auditable — never a silent change). */
async function inventoryAdjust(superOwnerUserId, productId, change, reason) {
  const changeAmount = Math.floor(Number(change));
  if (!Number.isFinite(changeAmount) || changeAmount === 0 || Math.abs(changeAmount) > 100000) {
    throw new AppError('Change must be a non-zero integer', 400, 'VALIDATION_ERROR');
  }
  const reasonText = String(reason || '').trim().slice(0, 500) || 'Manual stock adjustment';

  const product = await prisma.storeProduct.findFirst({
    where: { id: productId, deletedAt: null },
  });
  if (!product) throw new AppError('Product not found', 404, 'NOT_FOUND');

  const updated = await prisma.$transaction(async (tx) => {
    if (changeAmount < 0) {
      const dec = await tx.storeProduct.updateMany({
        where: { id: productId, stockQuantity: { gte: -changeAmount } },
        data: { stockQuantity: { decrement: -changeAmount } },
      });
      if (dec.count !== 1) {
        throw new AppError(`Not enough stock to remove ${Math.abs(changeAmount)} units`, 400, 'INSUFFICIENT_STOCK');
      }
    } else {
      await tx.storeProduct.update({
        where: { id: productId },
        data: { stockQuantity: { increment: changeAmount } },
      });
    }
    const fresh = await tx.storeProduct.findUnique({
      where: { id: productId },
      select: { stockQuantity: true },
    });
    await tx.storeInventoryAdjustment.create({
      data: {
        productId,
        changeAmount,
        previousStock: product.stockQuantity,
        newStock: fresh.stockQuantity,
        reason: reasonText,
        type: 'manual',
        adjustedById: superOwnerUserId,
      },
    });
    return fresh;
  });

  await audit(superOwnerUserId, STORE_AUDIT_ACTIONS.PRODUCT_STOCK_ADJUSTED, productId);
  await invalidateStoreCatalog();
  return { productId, previousStock: product.stockQuantity, newStock: updated.stockQuantity, changeAmount };
}

// ---------------------------------------------------------------------------
// Super Owner — Dashboard (real database aggregates, never placeholder data)
// ---------------------------------------------------------------------------

async function getSuperOwnerDashboard() {
  const activeWhere = { deletedAt: null };
  const [
    totalProducts,
    activeProducts,
    inactiveProducts,
    deletedProducts,
    outOfStock,
    totalOrders,
    pendingOrders,
    processingOrders,
    completedOrders,
    cancelledOrders,
    failedOrders,
    revenueAgg,
    salesAgg,
    recentOrders,
    lowStockCandidates,
  ] = await Promise.all([
    prisma.storeProduct.count({ where: activeWhere }),
    prisma.storeProduct.count({ where: { ...activeWhere, isActive: true } }),
    prisma.storeProduct.count({ where: { ...activeWhere, isActive: false } }),
    prisma.storeProduct.count({ where: { deletedAt: { not: null } } }),
    prisma.storeProduct.count({ where: { ...activeWhere, stockQuantity: { lte: 0 } } }),
    prisma.storeOrder.count(),
    prisma.storeOrder.count({ where: { status: 'pending' } }),
    prisma.storeOrder.count({ where: { status: 'processing' } }),
    prisma.storeOrder.count({ where: { status: 'completed' } }),
    prisma.storeOrder.count({ where: { status: 'cancelled' } }),
    prisma.storeOrder.count({ where: { status: 'failed' } }),
    prisma.storeLedgerEntry.aggregate({ where: { status: 'settled' }, _sum: { amount: true } }),
    prisma.storeOrderItem.aggregate({
      where: { order: { status: { in: ['paid', 'processing', 'completed'] } } },
      _sum: { quantity: true },
    }),
    prisma.storeOrder.findMany({
      take: 8,
      orderBy: { createdAt: 'desc' },
      include: {
        items: true,
        trainee: { include: { user: { select: { id: true, name: true } } } },
      },
    }),
    prisma.storeProduct.findMany({
      where: { deletedAt: null, stockQuantity: { gt: 0 } },
      orderBy: { stockQuantity: 'asc' },
      take: 10,
    }),
  ]);

  const lowStock = lowStockCandidates
    .filter((p) => p.stockQuantity <= p.lowStockThreshold)
    .map((p) => ({
      id: p.id,
      name: p.name,
      stockQuantity: p.stockQuantity,
      lowStockThreshold: p.lowStockThreshold,
      imageUrl: p.imageUrl,
    }));

  const recent = recentOrders.map((o) => ({
    id: o.id,
    orderNumber: o.orderNumber,
    status: o.status,
    paymentStatus: o.paymentStatus,
    totalAmount: round2(o.totalAmount),
    currency: o.currency,
    traineeName: o.trainee?.user?.name || '—',
    itemsCount: (o.items || []).reduce((s, i) => s + i.quantity, 0),
    createdAt: o.createdAt,
  }));

  return {
    summary: {
      totalProducts,
      activeProducts,
      inactiveProducts,
      deletedProducts,
      outOfStock,
      totalOrders,
      pendingOrders,
      processingOrders,
      completedOrders,
      cancelledOrders,
      failedOrders,
    },
    revenue: {
      storeRevenue: round2(revenueAgg._sum.amount || 0),
      currency: STORE_CURRENCY,
    },
    sales: {
      unitsSold: salesAgg._sum.quantity || 0,
    },
    recentOrders: recent,
    lowStockProducts: lowStock,
  };
}

/**
 * Store financial reports — super owner only.
 * Aggregates settled orders (paid / processing / completed) and breaks down
 * revenue + units by StoreCategory, plus top products per category.
 */
async function getStoreReports() {
  const settledStatuses = ['paid', 'processing', 'completed'];

  // All settled orders with their items + product + category.
  const orders = await prisma.storeOrder.findMany({
    where: { status: { in: settledStatuses } },
    include: {
      items: {
        include: {
          product: {
            include: { category: true },
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  const totalOrders = orders.length;
  const totalRevenue = round2(
    orders.reduce((s, o) => s + Number(o.totalAmount || 0), 0)
  );
  const totalUnits = orders.reduce(
    (s, o) => s + (o.items || []).reduce((i, it) => i + Number(it.quantity || 0), 0),
    0
  );

  // Per-category aggregation.
  const catMap = new Map();
  const productMap = new Map(); // productId -> { categoryKey, name, qty, revenue }

  for (const order of orders) {
    for (const item of order.items || []) {
      const prod = item.product;
      if (!prod) continue;
      const cat = prod.category;
      const catKey = cat ? cat.key : 'uncategorized';
      const catNameAr = cat ? (cat.nameAr || cat.name) : 'غير مصنف';
      const catName = cat ? cat.name : 'غير مصنف';
      const qty = Number(item.quantity || 0);
      const lineRevenue = round2(Number(item.finalPriceSnapshot || 0) * qty);

      // Category totals
      if (!catMap.has(catKey)) {
        catMap.set(catKey, {
          key: catKey,
          name: catName,
          nameAr: catNameAr,
          revenue: 0,
          units: 0,
          products: [],
        });
      }
      const c = catMap.get(catKey);
      c.revenue = round2(c.revenue + lineRevenue);
      c.units += qty;

      // Product totals
      if (!productMap.has(prod.id)) {
        productMap.set(prod.id, {
          id: prod.id,
          name: prod.name,
          categoryKey: catKey,
          categoryName: catName,
          categoryNameAr: catNameAr,
          qty: 0,
          revenue: 0,
          imageUrl: prod.imageUrl || null,
        });
        catMap.get(catKey).products.push(productMap.get(prod.id));
      }
      const p = productMap.get(prod.id);
      p.qty += qty;
      p.revenue = round2(p.revenue + lineRevenue);
    }
  }

  // Sort categories by revenue desc.
  const categories = Array.from(catMap.values()).sort((a, b) => b.revenue - a.revenue);

  // Top products per category (top 5 by qty).
  const topPerCategory = categories.map((c) => ({
    category: c,
    topProducts: c.products
      .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
      .slice(0, 5),
  }));

  // Overall top products across all categories.
  const allTopProducts = Array.from(productMap.values())
    .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
    .slice(0, 10);

  return {
    summary: {
      totalOrders,
      totalRevenue,
      totalUnits,
      currency: STORE_CURRENCY,
    },
    categories,
    topPerCategory,
    allTopProducts,
  };
}

/**
 * Trainee-facing list of coupons currently redeemable at checkout — closes the
 * offers/discount visibility gap (super owner creates codes, nobody could see
 * them). Windowed + under-cap only; lean shape safe to render in the store.
 */
async function listRedeemableDiscountCodes() {
  const now = new Date();
  const rows = await prisma.storeDiscountCode.findMany({
    where: {
      isActive: true,
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      ],
    },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });
  return rows
    .filter((c) => c.maxUses == null || c.usageCount < c.maxUses)
    .map((c) => ({
      code: c.code,
      discountPercent: c.discountPercent,
      minOrderAmount: c.minOrderAmount,
      expiresAt: c.expiresAt,
      maxUsesLeft: c.maxUses == null ? null : Math.max(0, c.maxUses - c.usageCount),
    }));
}

module.exports = {
  // public catalog
  listStoreCategories,
  listStoreProducts,
  getStoreProductDetails,
  // cart
  getCart,
  addToCart,
  updateCartItem,
  removeCartItem,
  clearCart,
  // purchase
  createOrderFromCart,
  getOrderForTrainee,
  listTraineeOrders,
  submitOrderPayment,
  uploadPaymentProof,
  cancelPendingOrder,
  // ask my coach
  askMyCoach,
  // super owner
  adminListProducts,
  adminGetProduct,
  adminCreateProduct,
  adminUpdateProduct,
  adminSetProductImage,
  adminRemoveProductImage,
  adminSetProductActive,
  adminDeleteProduct,
  adminListCategories,
  adminCreateCategory,
  adminUpdateCategory,
  adminDeleteCategory,
  adminListOrders,
  adminGetOrder,
  adminApprovePayment,
  adminRejectPayment,
  adminUpdateOrderStatus,
  inventoryList,
  inventoryAdjust,
  getSuperOwnerDashboard,
  getStoreReports,
  getStoreSettings,
  updateStoreSettings,
  getStorePaymentMethods,
  // delivery areas
  listActiveDeliveryAreas,
  getDeliveryAreaForCheckout,
  adminListDeliveryAreas,
  adminCreateDeliveryArea,
  adminUpdateDeliveryArea,
  adminSetDeliveryAreaActive,
  adminDeleteDeliveryArea,
  // discount codes (coupons)
  adminListDiscountCodes,
  adminGetDiscountCode,
  adminCreateDiscountCode,
  adminUpdateDiscountCode,
  adminSetDiscountCodeActive,
  adminDeleteDiscountCode,
  previewCouponValidation,
  listRedeemableDiscountCodes,
  // internal
  getFinalPrice,
  round2,
  serializeProduct,
  serializeOrder,
  STORE_CATALOG_DOMAIN,
};







