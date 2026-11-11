// Test super-owner package pricing endpoints against the local backend.
const BASE = 'http://localhost:5000/api';

async function req(path, opts = {}, token) {
  const res = await fetch(BASE + path, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(opts.headers || {}),
    },
  });
  let body = null;
  try { body = await res.json(); } catch (e) { /* ignore */ }
  return { status: res.status, body };
}

(async () => {
  // 1. login as super owner
  const login = await req('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'm3dl.test.fix.super@gmail.com', password: 'TestPass123!' }),
  });
  if (login.status !== 200) {
    console.log('LOGIN FAILED', login.status, JSON.stringify(login.body));
    process.exit(1);
  }
  const token = login.body.data.accessToken || login.body.data.token;
  console.log('LOGIN ok, role=', login.body.data.user.role);

  // 2. list all packages (super owner view)
  const list = await req('/packages?all=1', {}, token);
  const pkgs = list.body.data || [];
  console.log('PACKAGES all=', list.status, 'count=', pkgs.length);

  // 3. create a test package
  const created = await req('/packages', {
    method: 'POST',
    body: JSON.stringify({ name: 'E2E Price Test', nameAr: 'باقة اختبار', price: 123, months: 1 }),
  }, token);
  console.log('CREATE', created.status, created.body.message);
  const id = created.body.data && created.body.data.id;

  // 4. update its price (the new endpoint)
  if (id) {
    const updated = await req('/packages/' + id, {
      method: 'PUT',
      body: JSON.stringify({ price: 456 }),
    }, token);
    console.log('UPDATE price', updated.status, 'newPrice=', updated.body.data && updated.body.data.price, updated.body.message);

    // 5. deactivate (soft delete)
    const del = await req('/packages/' + id, { method: 'DELETE' }, token);
    console.log('DEACTIVATE', del.status, 'isActive=', del.body.data && del.body.data.isActive, del.body.message);

    // cleanup: hard-remove the test row so the catalog stays clean
    const { PrismaClient } = require('@prisma/client');
    const p = new PrismaClient();
    await p.subscriptionPackage.delete({ where: { id } }).catch(() => {});
    await p.$disconnect();
    console.log('CLEANUP done');
  }

  // 6. permission check: trainee token must be rejected on PUT /packages
  const tLogin = await req('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'm3dl.test.fix.trainee@gmail.com', password: 'TestPass123!' }),
  });
  if (tLogin.status === 200) {
    const tTok = tLogin.body.data.accessToken || tLogin.body.data.token;
    const denied = await req('/packages/pkg-a', { method: 'PUT', body: JSON.stringify({ price: 1 }) }, tTok);
    console.log('TRAINEE PUT (must be 403/401):', denied.status);
  } else {
    console.log('trainee login skipped:', tLogin.status);
  }

  // 7. campaigns (offers) — list for super owner
  const camps = await req('/discount/campaigns', {}, token);
  console.log('CAMPAIGNS list', camps.status, 'count=', (camps.body.data || []).length);

  process.exit(0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
