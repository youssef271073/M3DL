/**
 * M3DL Store Module Routes (Sprint 19)
 *
 * The Store is owned and operated exclusively by M3DL.
 *   - Trainees  -> browse/cart/checkout/orders/Ask My Coach
 *   - Super Owner -> full Store administration (products/categories/orders/
 *     inventory/settings/analytics)
 * Role authorization is enforced here (allowRoles) AND re-validated server-side
 * in the service layer. Prices, discounts, stock and totals are never trusted
 * from the frontend.
 */
const express = require('express');
const router = express.Router();
const { authMiddleware, allowRoles } = require('../middlewares/auth');
const { uploadStoreImage, uploadStorePaymentProof } = require('../middlewares/upload');
const storeController = require('../controllers/store.controller');

// ========================= TRAINEE STORE =========================
// Coach / Owner / Super Owner catalog view (read-only active products) — used when
// a coach adds a Store Meal to a trainee's diet plan.
// NOTE: must be registered BEFORE '/products/:id' or Express matches it as an
// :id="catalog" request, which then fails allowRoles('trainee') with a 403.
router.get('/products/catalog', authMiddleware, allowRoles('coach', 'owner', 'super_owner'), storeController.listProducts);
router.get('/categories', authMiddleware, allowRoles('trainee'), storeController.getCategories);
router.get('/products', authMiddleware, allowRoles('trainee'), storeController.listProducts);
router.get('/products/:id', authMiddleware, allowRoles('trainee'), storeController.getProduct);
router.get('/payment-methods', authMiddleware, allowRoles('trainee'), storeController.getPaymentMethods);

// Delivery Areas (Trainee - for checkout)
router.get('/delivery-areas', authMiddleware, allowRoles('trainee'), storeController.getDeliveryAreas);

// Cart
router.get('/cart', authMiddleware, allowRoles('trainee'), storeController.getCart);
router.post('/cart/items', authMiddleware, allowRoles('trainee'), storeController.addToCart);
router.put('/cart/items/:itemId', authMiddleware, allowRoles('trainee'), storeController.updateCartItem);
router.delete('/cart/items/:itemId', authMiddleware, allowRoles('trainee'), storeController.removeCartItem);
router.delete('/cart', authMiddleware, allowRoles('trainee'), storeController.clearCart);

// Purchase flow
router.post('/checkout', authMiddleware, allowRoles('trainee'), storeController.checkout);
router.post('/checkout/apply-coupon', authMiddleware, allowRoles('trainee'), storeController.applyCoupon);
// Trainee: visible active offers (codes the super owner published)
router.get('/discount-codes/active', authMiddleware, allowRoles('trainee'), storeController.activeDiscountCodes);
router.post('/orders/:id/payment', authMiddleware, allowRoles('trainee'), storeController.submitPayment);
router.post('/orders/:id/proof', authMiddleware, allowRoles('trainee'), uploadStorePaymentProof, storeController.uploadProof);
router.post('/orders/:id/cancel', authMiddleware, allowRoles('trainee'), storeController.cancelOrder);

// Order history (ownership validated server-side)
router.get('/orders', authMiddleware, allowRoles('trainee'), storeController.getMyOrders);
router.get('/orders/:id', authMiddleware, allowRoles('trainee'), storeController.getOrder);

// Ask My Coach — advisory only, reuses the existing Coach <-> Trainee chat
router.post('/products/:id/ask-coach', authMiddleware, allowRoles('trainee'), storeController.askMyCoach);

// ========================= SUPER OWNER STORE ADMIN =========================
// Mounted under /api/store -> /api/store/super-owner/... (Store management area)
router.get('/super-owner/dashboard', authMiddleware, allowRoles('super_owner'), storeController.getDashboard);

// Products
router.get('/super-owner/products', authMiddleware, allowRoles('super_owner'), storeController.listAdminProducts);
router.get('/super-owner/products/:id', authMiddleware, allowRoles('super_owner'), storeController.getAdminProduct);
router.post('/super-owner/products', authMiddleware, allowRoles('super_owner'), storeController.createProduct);
router.put('/super-owner/products/:id', authMiddleware, allowRoles('super_owner'), storeController.updateProduct);
router.post('/super-owner/products/:id/image', authMiddleware, allowRoles('super_owner'), uploadStoreImage, storeController.uploadProductImage);
router.delete('/super-owner/products/:id/image', authMiddleware, allowRoles('super_owner'), storeController.removeProductImage);
router.post('/super-owner/products/:id/activate', authMiddleware, allowRoles('super_owner'), storeController.activateProduct);
router.post('/super-owner/products/:id/deactivate', authMiddleware, allowRoles('super_owner'), storeController.deactivateProduct);
router.delete('/super-owner/products/:id', authMiddleware, allowRoles('super_owner'), storeController.deleteProduct);

// Categories
router.get('/super-owner/categories', authMiddleware, allowRoles('super_owner'), storeController.listAdminCategories);
router.post('/super-owner/categories', authMiddleware, allowRoles('super_owner'), storeController.createCategory);
router.put('/super-owner/categories/:id', authMiddleware, allowRoles('super_owner'), storeController.updateCategory);
router.delete('/super-owner/categories/:id', authMiddleware, allowRoles('super_owner'), storeController.deleteCategory);

// Orders
router.get('/super-owner/orders', authMiddleware, allowRoles('super_owner'), storeController.listAdminOrders);
router.get('/super-owner/orders/:id', authMiddleware, allowRoles('super_owner'), storeController.getAdminOrder);
router.post('/super-owner/orders/:id/approve', authMiddleware, allowRoles('super_owner'), storeController.approveOrderPayment);
router.post('/super-owner/orders/:id/reject', authMiddleware, allowRoles('super_owner'), storeController.rejectOrderPayment);
router.post('/super-owner/orders/:id/status', authMiddleware, allowRoles('super_owner'), storeController.updateOrderStatus);

// Inventory
router.get('/super-owner/inventory', authMiddleware, allowRoles('super_owner'), storeController.listInventory);
router.post('/super-owner/inventory/:productId/adjust', authMiddleware, allowRoles('super_owner'), storeController.adjustInventory);

// Settings
router.get('/super-owner/settings', authMiddleware, allowRoles('super_owner'), storeController.getSettings);
router.put('/super-owner/settings', authMiddleware, allowRoles('super_owner'), storeController.updateSettings);

// Financial reports (super owner only)
router.get('/super-owner/reports', authMiddleware, allowRoles('super_owner'), storeController.getStoreReports);

// Delivery Areas (Super Owner Admin)
router.get('/super-owner/delivery-areas', authMiddleware, allowRoles('super_owner'), storeController.listAdminDeliveryAreas);
router.post('/super-owner/delivery-areas', authMiddleware, allowRoles('super_owner'), storeController.createDeliveryArea);
router.put('/super-owner/delivery-areas/:id', authMiddleware, allowRoles('super_owner'), storeController.updateDeliveryArea);
router.post('/super-owner/delivery-areas/:id/active', authMiddleware, allowRoles('super_owner'), storeController.setDeliveryAreaActive);
router.delete('/super-owner/delivery-areas/:id', authMiddleware, allowRoles('super_owner'), storeController.deleteDeliveryArea);

// Discount Codes / Coupons (Super Owner Admin)
router.get('/super-owner/discount-codes', authMiddleware, allowRoles('super_owner'), storeController.listAdminDiscountCodes);
router.post('/super-owner/discount-codes', authMiddleware, allowRoles('super_owner'), storeController.createDiscountCode);
router.put('/super-owner/discount-codes/:id', authMiddleware, allowRoles('super_owner'), storeController.updateDiscountCode);
router.post('/super-owner/discount-codes/:id/active', authMiddleware, allowRoles('super_owner'), storeController.setDiscountCodeActive);
router.delete('/super-owner/discount-codes/:id', authMiddleware, allowRoles('super_owner'), storeController.deleteDiscountCode);

module.exports = router;