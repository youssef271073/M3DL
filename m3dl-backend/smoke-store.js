const BASE = 'http://localhost:5000/api';

async function post(path, body, token) {
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}
async function get(path, token) {
  const res = await fetch(BASE + path, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return { status: res.status, body: await res.json() };
}

(async () => {
  // 1. login trainee
  const trainee = await post('/auth/login', { email: 'store.trainee.lina@m3dl.com', password: '123456' });
  console.log('TRAINEE LOGIN', trainee.status, trainee.body.success, trainee.body.data?.user?.email);
  const tt = trainee.body.data?.token;
  // 2. login super owner
  const superLogin = await post('/auth/login', { email: 'super.test@m3dl.com', password: '123456' });
  console.log('SUPER LOGIN', superLogin.status, superLogin.body.success, superLogin.body.data?.user?.email);
  const st = superLogin.body.data?.token;

  if (tt) {
    const cats = await get('/store/categories', tt);
    console.log('CATEGORIES', cats.status, Array.isArray(cats.body.data) ? cats.body.data.map(c => c.key).join(',') : cats.body);
    const prods = await get('/store/products', tt);
    console.log('PRODUCTS', prods.status, prods.body.message, prods.body.data && Array.isArray(prods.body.data) ? prods.body.data.length : prods.body);
    const cart = await get('/store/cart', tt);
    console.log('CART', cart.status, cart.body.success);
    const areas = await get('/store/delivery-areas', tt);
    console.log('DELIVERY AREAS (expected 404 or [] - new feature)', areas.status, areas.body.message || JSON.stringify(areas.body).slice(0, 120));
    const dmethods = await get('/store/payment-methods', tt);
    console.log('PAYMENT METHODS', dmethods.status, JSON.stringify(dmethods.body.data).slice(0, 200));
  }
  if (st) {
    const dash = await get('/store/super-owner/dashboard', st);
    console.log('SO DASHBOARD', dash.status, dash.body.success);
    const settings = await get('/store/super-owner/settings', st);
    console.log('SO SETTINGS', settings.status, JSON.stringify(settings.body.data).slice(0, 300));
    const areas = await get('/store/super-owner/delivery-areas', st);
    console.log('SO DELIVERY AREAS (expected 404 - new feature)', areas.status, areas.body.message || JSON.stringify(areas.body).slice(0, 120));
  }
})().catch((e) => console.error('FATAL', e.message));