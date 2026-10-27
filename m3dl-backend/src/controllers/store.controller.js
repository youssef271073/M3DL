/**
 * M3DL Store Controller (Sprint 19)
 *
 * Thin HTTP layer over store.service. All rules/validation live in the service.
 * Role authorization is enforced by route middleware (allowRoles).
 */
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const storeService = require('../services/store.service');

const q = (req, key, fallback) => {
  const v = req.query[key];
  return v === undefined || v === null || v === '' ? fallback : v;
};

const boolParam = (v) => v === 'true' || v === true || v === '1' || v === 1;

module.exports = {
  // ========================= TRAINEE =========================

  getCategories: asyncHandler(async (req, res) => {
    const data = await storeService.listStoreCategories();
    success(res, data, 'Categories loaded');
  }),

  listProducts: asyncHandler(async (req, res) => {
    const data = await storeService.listStoreProducts({
      q: q(req, 'q'),
      category: q(req, 'category'),
      onlyDiscounted: boolParam(q(req, 'discounted')),
      inStock: boolParam(q(req, 'inStock')),
      page: q(req, 'page', 1),
      limit: q(req, 'limit', 100),
    });
    success(res, data.products, 'Products loaded', 200, {
      page: Number(req.query.page || 1),
      limit: Number(data.pagination.limit),
      total: data.pagination.total,
      hasMore: data.pagination.hasMore,
    });
  }),

  getProduct: asyncHandler(async (req, res) => {
    const data = await storeService.getStoreProductDetails(req.params.id);
    success(res, data, 'Product loaded');
  }),

  getCart: asyncHandler(async (req, res) => {
    const data = await storeService.getCart(req.user.id);
    success(res, data, 'Cart loaded');
  }),

  addToCart: asyncHandler(async (req, res) => {
    const data = await storeService.addToCart(req.user.id, req.body.productId, req.body.quantity);
    success(res, data, 'Added to cart');
  }),

  updateCartItem: asyncHandler(async (req, res) => {
    const data = await storeService.updateCartItem(req.user.id, req.params.itemId, req.body.quantity);
    success(res, data, 'Cart updated');
  }),

  removeCartItem: asyncHandler(async (req, res) => {
    const data = await storeService.removeCartItem(req.user.id, req.params.itemId);
    success(res, data, 'Item removed');
  }),

  clearCart: asyncHandler(async (req, res) => {
    const data = await storeService.clearCart(req.user.id);
    success(res, data, 'Cart cleared');
  }),

  checkout: asyncHandler(async (req, res) => {
    const { order, duplicated } = await storeService.createOrderFromCart(req.user.id, {
      idempotencyKey: req.body.idempotencyKey,
      note: req.body.note,
      deliveryAreaId: req.body.deliveryAreaId,
      deliveryCity: req.body.deliveryCity,
      deliveryAddress: req.body.deliveryAddress,
      deliveryPhone: req.body.deliveryPhone,
      deliveryNotes: req.body.deliveryNotes,
      couponCode: req.body.couponCode,
    });
    success(res, { order, duplicated }, duplicated ? 'Order already placed' : 'Order created', duplicated ? 200 : 201);
  }),

  getMyOrders: asyncHandler(async (req, res) => {
    const data = await storeService.listTraineeOrders(req.user.id, {
      page: q(req, 'page', 1),
      limit: q(req, 'limit', 20),
    });
    success(res, data.orders, 'Orders loaded', 200, {
      page: Number(req.query.page || 1),
      limit: Number(data.pagination.limit),
      total: data.pagination.total,
      hasMore: data.pagination.hasMore,
    });
  }),

  getOrder: asyncHandler(async (req, res) => {
    const data = await storeService.getOrderForTrainee(req.params.id, req.user.id);
    success(res, data, 'Order loaded');
  }),

  submitPayment: asyncHandler(async (req, res) => {
    const data = await storeService.submitOrderPayment(req.user.id, req.params.id, {
      paymentMethod: req.body.paymentMethod,
      transactionId: req.body.transactionId,
      note: req.body.note,
    });
    success(res, data, 'Payment details submitted');
  }),

  uploadProof: asyncHandler(async (req, res) => {
    const data = await storeService.uploadPaymentProof(req.user.id, req.params.id, req.file, req.io);
    success(res, data, 'Payment proof uploaded');
  }),

  cancelOrder: asyncHandler(async (req, res) => {
    const data = await storeService.cancelPendingOrder(req.user.id, req.params.id);
    success(res, data, 'Order cancelled');
  }),

  askMyCoach: asyncHandler(async (req, res) => {
    const data = await storeService.askMyCoach(req.user.id, req.params.id, req.body.reason, req.io);
    success(res, data, 'Inquiry sent to your coach');
  }),

  getPaymentMethods: asyncHandler(async (req, res) => {
    const data = await storeService.getStorePaymentMethods();
    success(res, data, 'Payment methods loaded');
  }),

  // ========================= SUPER OWNER =========================

  getDashboard: asyncHandler(async (req, res) => {
    const data = await storeService.getSuperOwnerDashboard();
    success(res, data, 'Store dashboard loaded');
  }),

  listAdminProducts: asyncHandler(async (req, res) => {
    const data = await storeService.adminListProducts({
      q: q(req, 'q'),
      category: q(req, 'category'),
      status: q(req, 'status'),
      sort: q(req, 'sort'),
      page: q(req, 'page', 1),
      limit: q(req, 'limit', 50),
    });
    success(res, data.products, 'Products loaded', 200, {
      page: Number(req.query.page || 1),
      limit: Number(data.pagination.limit),
      total: data.pagination.total,
      hasMore: data.pagination.hasMore,
    });
  }),

  getAdminProduct: asyncHandler(async (req, res) => {
    const data = await storeService.adminGetProduct(req.params.id);
    success(res, data, 'Product loaded');
  }),

  createProduct: asyncHandler(async (req, res) => {
    const data = await storeService.adminCreateProduct(req.user.id, req.body);
    success(res, data, 'Product created', 201);
  }),

  updateProduct: asyncHandler(async (req, res) => {
    const data = await storeService.adminUpdateProduct(req.user.id, req.params.id, req.body);
    success(res, data, 'Product updated');
  }),

  uploadProductImage: asyncHandler(async (req, res) => {
    const data = await storeService.adminSetProductImage(req.user.id, req.params.id, req.file);
    success(res, data, 'Product image uploaded');
  }),

  removeProductImage: asyncHandler(async (req, res) => {
    const data = await storeService.adminRemoveProductImage(req.user.id, req.params.id);
    success(res, data, 'Product image removed');
  }),

  setProductActive: asyncHandler(async (req, res) => {
    const isActive = req.body.isActive === undefined ? true : boolParam(req.body.isActive);
    const data = await storeService.adminSetProductActive(req.user.id, req.params.id, isActive);
    success(res, data, isActive ? 'Product activated' : 'Product deactivated');
  }),

  activateProduct: asyncHandler(async (req, res) => {
    const data = await storeService.adminSetProductActive(req.user.id, req.params.id, true);
    success(res, data, 'Product activated');
  }),

  deactivateProduct: asyncHandler(async (req, res) => {
    const data = await storeService.adminSetProductActive(req.user.id, req.params.id, false);
    success(res, data, 'Product deactivated');
  }),

  deleteProduct: asyncHandler(async (req, res) => {
    const data = await storeService.adminDeleteProduct(req.user.id, req.params.id);
    success(res, data, data.deleted ? 'Product deleted' : 'Product deactivated (has order history)');
  }),

  listAdminCategories: asyncHandler(async (req, res) => {
    const data = await storeService.adminListCategories();
    success(res, data, 'Categories loaded');
  }),

  createCategory: asyncHandler(async (req, res) => {
    const data = await storeService.adminCreateCategory(req.user.id, req.body);
    success(res, data, 'Category created', 201);
  }),

  updateCategory: asyncHandler(async (req, res) => {
    const data = await storeService.adminUpdateCategory(req.user.id, req.params.id, req.body);
    success(res, data, 'Category updated');
  }),

  deleteCategory: asyncHandler(async (req, res) => {
    const data = await storeService.adminDeleteCategory(req.user.id, req.params.id);
    success(res, data, 'Category deleted');
  }),

  listAdminOrders: asyncHandler(async (req, res) => {
    const data = await storeService.adminListOrders({
      q: q(req, 'q'),
      status: q(req, 'status'),
      paymentStatus: q(req, 'paymentStatus'),
      page: q(req, 'page', 1),
      limit: q(req, 'limit', 50),
    });
    success(res, data.orders, 'Orders loaded', 200, {
      page: Number(req.query.page || 1),
      limit: Number(data.pagination.limit),
      total: data.pagination.total,
      hasMore: data.pagination.hasMore,
    });
  }),

  getAdminOrder: asyncHandler(async (req, res) => {
    const data = await storeService.adminGetOrder(req.params.id);
    success(res, data, 'Order loaded');
  }),

  approveOrderPayment: asyncHandler(async (req, res) => {
    const data = await storeService.adminApprovePayment(req.user.id, req.params.id, req.io);
    success(res, data, 'Payment approved');
  }),

  rejectOrderPayment: asyncHandler(async (req, res) => {
    const data = await storeService.adminRejectPayment(req.user.id, req.params.id, req.body.note, req.io);
    success(res, data, 'Payment rejected');
  }),

  updateOrderStatus: asyncHandler(async (req, res) => {
    const data = await storeService.adminUpdateOrderStatus(req.user.id, req.params.id, req.body.status, req.io);
    success(res, data, 'Order status updated');
  }),

  listInventory: asyncHandler(async (req, res) => {
    const data = await storeService.inventoryList({
      q: q(req, 'q'),
      category: q(req, 'category'),
      status: q(req, 'status'),
      page: q(req, 'page', 1),
      limit: q(req, 'limit', 50),
    });
    success(res, data.items, 'Inventory loaded', 200, {
      page: Number(req.query.page || 1),
      limit: Number(data.pagination.limit),
      total: data.pagination.total,
      hasMore: data.pagination.hasMore,
    });
  }),

  adjustInventory: asyncHandler(async (req, res) => {
    const data = await storeService.inventoryAdjust(
      req.user.id,
      req.params.productId,
      req.body.change,
      req.body.reason,
    );
    success(res, data, 'Stock adjusted');
  }),

  getSettings: asyncHandler(async (req, res) => {
    const data = await storeService.getStoreSettings();
    success(res, data, 'Store settings loaded');
  }),

  getStoreReports: asyncHandler(async (req, res) => {
    const data = await storeService.getStoreReports();
    success(res, data, 'Store reports loaded');
  }),

  updateSettings: asyncHandler(async (req, res) => {
    const { vodafoneCash, instapay, lowStockThreshold, currency } = req.body;
    const updates = {};
    if (vodafoneCash !== undefined) updates['store.payment.vodafone_cash'] = vodafoneCash;
    if (instapay !== undefined) updates['store.payment.instapay'] = instapay;
    if (lowStockThreshold !== undefined) updates['store.lowStockThreshold'] = lowStockThreshold;
    if (currency !== undefined) updates['store.currency'] = currency;
    const data = await storeService.updateStoreSettings(req.user.id, updates);
    success(res, data, 'Store settings updated');
  }),

  // ========================= DELIVERY AREAS =========================

  // Trainee: list active delivery areas for checkout dropdown
  getDeliveryAreas: asyncHandler(async (req, res) => {
    const data = await storeService.listActiveDeliveryAreas();
    success(res, data, 'Delivery areas loaded');
  }),

  // Super Owner: list all delivery areas (with pagination, search, status filter)
  listAdminDeliveryAreas: asyncHandler(async (req, res) => {
    const data = await storeService.adminListDeliveryAreas({
      q: q(req, 'q'),
      status: q(req, 'status'),
      page: q(req, 'page', 1),
      limit: q(req, 'limit', 50),
    });
    success(res, data.areas, 'Delivery areas loaded', 200, {
      page: Number(req.query.page || 1),
      limit: Number(data.pagination.limit),
      total: data.pagination.total,
      hasMore: data.pagination.hasMore,
    });
  }),

  // Super Owner: create delivery area
  createDeliveryArea: asyncHandler(async (req, res) => {
    const data = await storeService.adminCreateDeliveryArea(req.user.id, req.body);
    success(res, data, 'Delivery area created', 201);
  }),

  // Super Owner: update delivery area
  updateDeliveryArea: asyncHandler(async (req, res) => {
    const data = await storeService.adminUpdateDeliveryArea(req.user.id, req.params.id, req.body);
    success(res, data, 'Delivery area updated');
  }),

  // Super Owner: activate/deactivate delivery area
  setDeliveryAreaActive: asyncHandler(async (req, res) => {
    const isActive = req.body.isActive === undefined ? true : boolParam(req.body.isActive);
    const data = await storeService.adminSetDeliveryAreaActive(req.user.id, req.params.id, isActive);
    success(res, data, isActive ? 'Delivery area activated' : 'Delivery area deactivated');
  }),

  // Super Owner: delete delivery area (or deactivate if has orders)
  deleteDeliveryArea: asyncHandler(async (req, res) => {
    const data = await storeService.adminDeleteDeliveryArea(req.user.id, req.params.id);
    success(res, data, data.deleted ? 'Delivery area deleted' : 'Delivery area deactivated (has order history)');
  }),

  // ========================= DISCOUNT CODES (COUPONS) =========================

  // Trainee: apply/validate coupon during checkout
  applyCoupon: asyncHandler(async (req, res) => {
    const { code, cartTotal } = req.body;
    if (!code || !String(code).trim()) {
      return success(res, { valid: false, message: 'كود الخصم مطلوب' }, 'Coupon validation');
    }
    if (cartTotal === undefined || cartTotal === null || Number(cartTotal) <= 0) {
      return success(res, { valid: false, message: 'مبلغ السلة مطلوب للتحقق من الكود' }, 'Coupon validation');
    }
    const subtotal = Number(cartTotal);
    const coupon = await storeService.previewCouponValidation(code, req.user.id, subtotal);
    if (!coupon || coupon.valid === false) {
      return success(
        res,
        { valid: false, message: (coupon && coupon.message) || 'كود الخصم غير صالح' },
        'Coupon validation',
      );
    }
    success(res, {
      valid: true,
      discount: coupon.discountAmount,
      code: coupon.code,
      discountPercent: coupon.discountPercent,
      message: `تم تطبيق الكوبون - خصم ${coupon.discountPercent}%`,
    }, 'Coupon applied');
  }),

  // Trainee: active store offers (visibility — super-owner codes were invisible)
  activeDiscountCodes: asyncHandler(async (req, res) => {
    const codes = await storeService.listRedeemableDiscountCodes();
    success(res, codes, 'Active offers loaded');
  }),

  // Super Owner: list all discount codes
  listAdminDiscountCodes: asyncHandler(async (req, res) => {
    const data = await storeService.adminListDiscountCodes({
      q: q(req, 'q'),
      status: q(req, 'status'),
      page: q(req, 'page', 1),
      limit: q(req, 'limit', 50),
    });
    success(res, data.codes, 'Discount codes loaded', 200, {
      page: Number(req.query.page || 1),
      limit: Number(data.pagination.limit),
      total: data.pagination.total,
      hasMore: data.pagination.hasMore,
    });
  }),

  // Super Owner: create discount code
  createDiscountCode: asyncHandler(async (req, res) => {
    const data = await storeService.adminCreateDiscountCode(req.user.id, req.body);
    success(res, data, 'Discount code created', 201);
  }),

  // Super Owner: update discount code
  updateDiscountCode: asyncHandler(async (req, res) => {
    const data = await storeService.adminUpdateDiscountCode(req.user.id, req.params.id, req.body);
    success(res, data, 'Discount code updated');
  }),

  // Super Owner: activate/deactivate discount code
  setDiscountCodeActive: asyncHandler(async (req, res) => {
    const isActive = req.body.isActive === undefined ? true : boolParam(req.body.isActive);
    const data = await storeService.adminSetDiscountCodeActive(req.user.id, req.params.id, isActive);
    success(res, data, isActive ? 'Discount code activated' : 'Discount code deactivated');
  }),

  // Super Owner: delete discount code (soft delete - deactivates if used in orders)
  deleteDiscountCode: asyncHandler(async (req, res) => {
    const data = await storeService.adminDeleteDiscountCode(req.user.id, req.params.id);
    success(res, data, data.deleted ? 'Discount code deleted' : 'Discount code deactivated (used in orders)');
  }),
};