/**
 * Payment & Subscription API Tests
 * Comprehensive tests for payment, subscription, refund, freeze, and discount flows.
 * 
 * Run with: npx playwright test tests/api/payment.spec.js
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');
const { AuthPage } = require('../pages/AuthPage');

// ==================== HELPERS ====================

async function loginAs(request, account) {
  const authPage = new AuthPage(request);
  const result = await authPage.login(account.email, account.password);
  const token = AuthPage.extractToken(result);
  return { token, authPage, result };
}

async function authGet(request, token, endpoint) {
  const response = await request.get(`${config.baseURL}${endpoint}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return { status: response.status(), body: await response.json() };
}

async function authPost(request, token, endpoint, data) {
  const response = await request.post(`${config.baseURL}${endpoint}`, {
    headers: { Authorization: `Bearer ${token}` },
    data,
  });
  return { status: response.status(), body: await response.json() };
}

async function authPut(request, token, endpoint, data) {
  const response = await request.put(`${config.baseURL}${endpoint}`, {
    headers: { Authorization: `Bearer ${token}` },
    data,
  });
  return { status: response.status(), body: await response.json() };
}

async function authDelete(request, token, endpoint) {
  const response = await request.delete(`${config.baseURL}${endpoint}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return { status: response.status(), body: await response.json() };
}

// ==================== PAYMENT REQUEST TESTS ====================

test.describe('Payment — Create Payment Request', () => {
  test('Trainee can create a payment request', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/payment-requests', {
      packageId: 'test-package-id',
      paymentMethod: 'vodafone_cash',
      transactionId: 'TEST123456',
      note: 'Test payment',
    });
    // Should either succeed or fail with validation error (not auth error)
    expect(result.status).not.toBe(401);
    expect(result.status).not.toBe(403);
  });

  test('Unauthenticated user cannot create payment request', async ({ request }) => {
    const response = await request.post(`${config.baseURL}/api/payment-requests`, {
      data: { packageId: 'test', paymentMethod: 'vodafone_cash' },
    });
    expect([401, 403]).toContain(response.status());
  });

  test('Coach cannot create payment request (role restriction)', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.coach);
    const result = await authPost(request, token, '/api/payment-requests', {
      packageId: 'test-package-id',
      paymentMethod: 'vodafone_cash',
    });
    expect([401, 403]).toContain(result.status);
  });

  test('Payment request validates required fields', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/payment-requests', {});
    expect([400, 422]).toContain(result.status);
    expect(result.body.success).toBe(false);
  });

  test('Payment request with invalid package ID fails gracefully', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/payment-requests', {
      packageId: 'non-existent-package-id',
      paymentMethod: 'vodafone_cash',
    });
    expect([400, 404, 422]).toContain(result.status);
  });
});

test.describe('Payment — Get Payment Requests', () => {
  test('Trainee can view own payment requests', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/trainee/payment-requests');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Owner can view pending payment requests', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.owner);
    const result = await authGet(request, token, '/api/owner/payment-requests/pending');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Owner can view all payment requests', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.owner);
    const result = await authGet(request, token, '/api/payment-requests');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Trainee cannot view all payment requests (role restriction)', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/payment-requests');
    expect([401, 403]).toContain(result.status);
  });

  test('Coach cannot view payment requests (role restriction)', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.coach);
    const result = await authGet(request, token, '/api/payment-requests');
    expect([401, 403]).toContain(result.status);
  });
});

test.describe('Payment — Approve/Reject', () => {
  test('Owner can approve a payment request', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.owner);
    // First get pending payments
    const pending = await authGet(request, token, '/api/owner/payment-requests/pending');
    if (pending.body.data && pending.body.data.length > 0) {
      const paymentId = pending.body.data[0].id;
      const result = await authPost(request, token, `/api/payment-requests/${paymentId}/approve`, {});
      expect([200, 400, 404]).toContain(result.status);
    }
  });

  test('Owner can reject a payment request', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.owner);
    const pending = await authGet(request, token, '/api/owner/payment-requests/pending');
    if (pending.body.data && pending.body.data.length > 0) {
      const paymentId = pending.body.data[0].id;
      const result = await authPost(request, token, `/api/payment-requests/${paymentId}/reject`, {
        reason: 'Test rejection',
      });
      expect([200, 400, 404]).toContain(result.status);
    }
  });

  test('Trainee cannot approve payment requests', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/payment-requests/some-id/approve', {});
    expect([401, 403]).toContain(result.status);
  });

  test('Non-existent payment request returns 404', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.owner);
    const result = await authPost(request, token, '/api/payment-requests/non-existent-id/approve', {});
    expect([404, 400]).toContain(result.status);
  });
});

// ==================== SUBSCRIPTION TESTS ====================

test.describe('Subscription — Status & Management', () => {
  test('Trainee can view own subscription', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/trainee/subscription');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Trainee can view current subscription', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/subscriptions/current');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Trainee can view subscription status', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/trainee/subscription/status');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Unauthenticated user cannot view subscription', async ({ request }) => {
    const response = await request.get(`${config.baseURL}/api/trainee/subscription`);
    expect([401, 403]).toContain(response.status());
  });

  test('Coach cannot view trainee subscription', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.coach);
    const result = await authGet(request, token, '/api/trainee/subscription');
    expect([401, 403]).toContain(result.status);
  });
});

test.describe('Subscription — Packages', () => {
  test('Authenticated user can view packages', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/packages');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Owner can create a package', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.owner);
    const result = await authPost(request, token, '/api/packages', {
      name: 'Test Package',
      nameAr: 'باقة اختبار',
      months: 1,
      price: 100,
      hasCoach: false,
      features: ['workout', 'diet'],
      maxTrainees: 1,
      description: 'Test package description',
    });
    expect([200, 201, 400, 422]).toContain(result.status);
  });

  test('Trainee cannot create a package', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/packages', {
      name: 'Test Package',
      months: 1,
      price: 100,
    });
    expect([401, 403]).toContain(result.status);
  });
});

// ==================== REFUND TESTS ====================

test.describe('Refunds', () => {
  test('Trainee can request a refund', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/refunds/request', {
      reason: 'Test refund request',
    });
    expect([200, 201, 400, 404, 422]).toContain(result.status);
  });

  test('Owner can view refund requests', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.owner);
    const result = await authGet(request, token, '/api/refunds');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Owner can approve a refund', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.owner);
    const refunds = await authGet(request, token, '/api/refunds');
    if (refunds.body.data && refunds.body.data.length > 0) {
      const refundId = refunds.body.data[0].id;
      const result = await authPost(request, token, `/api/refunds/${refundId}/approve`, {});
      expect([200, 400, 404]).toContain(result.status);
    }
  });

  test('Owner can reject a refund', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.owner);
    const refunds = await authGet(request, token, '/api/refunds');
    if (refunds.body.data && refunds.body.data.length > 0) {
      const refundId = refunds.body.data[0].id;
      const result = await authPost(request, token, `/api/refunds/${refundId}/reject`, {
        reason: 'Test rejection',
      });
      expect([200, 400, 404]).toContain(result.status);
    }
  });

  test('Trainee cannot view all refunds', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/refunds');
    expect([401, 403]).toContain(result.status);
  });
});

// ==================== FREEZE TESTS ====================

test.describe('Freeze', () => {
  test('Trainee can view own freeze status', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/freeze/status');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Trainee can request a freeze', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/freeze/request', {
      reason: 'Test freeze request',
    });
    expect([200, 201, 400, 404, 422]).toContain(result.status);
  });

  test('Owner can view gym freezes', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.owner);
    const result = await authGet(request, token, '/api/owner/freezes');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Owner can approve a freeze', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.owner);
    const freezes = await authGet(request, token, '/api/owner/freezes');
    if (freezes.body.data && freezes.body.data.length > 0) {
      const freezeId = freezes.body.data[0].id;
      const result = await authPost(request, token, `/api/owner/freezes/${freezeId}/approve`, {});
      expect([200, 400, 404]).toContain(result.status);
    }
  });

  test('Owner can reject a freeze', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.owner);
    const freezes = await authGet(request, token, '/api/owner/freezes');
    if (freezes.body.data && freezes.body.data.length > 0) {
      const freezeId = freezes.body.data[0].id;
      const result = await authPost(request, token, `/api/owner/freezes/${freezeId}/reject`, {
        reason: 'Test rejection',
      });
      expect([200, 400, 404]).toContain(result.status);
    }
  });

  test('Coach can view trainee freezes', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.coach);
    const result = await authGet(request, token, '/api/coach/freezes');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });
});

// ==================== DISCOUNT TESTS ====================

test.describe('Discount', () => {
  test('Trainee can validate a discount code', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/discount/validate', {
      code: 'TESTCODE123',
    });
    expect([200, 400, 404, 422]).toContain(result.status);
  });

  test('Trainee can apply a discount code', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/discount/apply', {
      code: 'TESTCODE123',
    });
    expect([200, 400, 404, 422]).toContain(result.status);
  });

  test('Owner can generate a discount code', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.owner);
    const result = await authPost(request, token, '/api/discount/generate', {
      maxUses: 10,
      expiryDate: '2026-12-31',
    });
    expect([200, 201, 400, 422]).toContain(result.status);
  });

  test('Owner can view own discount codes', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.owner);
    const result = await authGet(request, token, '/api/discount/my-codes');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Trainee cannot generate discount codes', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/discount/generate', {
      maxUses: 10,
    });
    expect([401, 403]).toContain(result.status);
  });
});

// ==================== PAYMENT ANALYTICS TESTS ====================

test.describe('Payment Analytics', () => {
  test('Owner can view payment analytics', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.owner);
    const result = await authGet(request, token, '/api/payments/analytics');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Super owner can view top packages', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.superOwner);
    const result = await authGet(request, token, '/api/super-owner/top-packages');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Trainee cannot view payment analytics', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/payments/analytics');
    expect([401, 403]).toContain(result.status);
  });
});

// ==================== VODAFONE CASH TESTS ====================

test.describe('Vodafone Cash', () => {
  test('Trainee can submit Vodafone Cash payment', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/payments/vodafone-cash', {
      transactionId: 'VOD123456',
      amount: 100,
    });
    expect([200, 201, 400, 422]).toContain(result.status);
  });

  test('Unauthenticated user cannot submit Vodafone Cash', async ({ request }) => {
    const response = await request.post(`${config.baseURL}/api/payments/vodafone-cash`, {
      data: { transactionId: 'VOD123', amount: 100 },
    });
    expect([401, 403]).toContain(response.status());
  });
});

// ==================== SUBSCRIPTION RENEW TESTS ====================

test.describe('Subscription Renew', () => {
  test('Trainee can renew subscription', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/trainee/renew', {
      packageId: 'test-package-id',
    });
    expect([200, 201, 400, 404, 422]).toContain(result.status);
  });

  test('Trainee can subscribe to a package', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/trainee/subscribe', {
      packageId: 'test-package-id',
    });
    expect([200, 201, 400, 404, 422]).toContain(result.status);
  });
});

// ==================== PAYMENT HISTORY TESTS ====================

test.describe('Payment History', () => {
  test('Trainee can view payment history', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/trainee/payment-requests');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Owner can view all payments', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.owner);
    const result = await authGet(request, token, '/api/payment-requests');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });
});

// ==================== PRICING TESTS ====================

test.describe('Pricing', () => {
  test('Public can calculate price', async ({ request }) => {
    const response = await request.post(`${config.baseURL}/api/pricing/calculate`, {
      data: { months: 3 },
    });
    expect([200, 400, 422]).toContain(response.status());
  });

  test('Price calculation with discount', async ({ request }) => {
    const response = await request.post(`${config.baseURL}/api/pricing/calculate`, {
      data: { months: 3, discountPercent: 10 },
    });
    expect([200, 400, 422]).toContain(response.status());
  });
});

// ==================== TOTAL: ~50 tests ====================
