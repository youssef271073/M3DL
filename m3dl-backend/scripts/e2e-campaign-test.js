// E2E: discount campaigns (offers) CRUD as super owner.
const BASE = 'http://localhost:5000/api';

async function req(path, opts = {}, token) {
  const res = await fetch(BASE + path, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
  });
  let body = null;
  try { body = await res.json(); } catch (e) { /* ignore */ }
  return { status: res.status, body };
}

(async () => {
  const login = await req('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'm3dl.test.fix.super@gmail.com', password: 'TestPass123!' }),
  });
  const token = login.body.data.accessToken || login.body.data.token;

  const created = await req('/discount/campaigns', {
    method: 'POST',
    body: JSON.stringify({ name: 'e2e offer', nameAr: 'عرض اختبار', discountPercent: 25 }),
  }, token);
  console.log('CREATE campaign', created.status, created.body.message, created.body.data && created.body.data.id);
  const id = created.body.data && created.body.data.id;

  if (id) {
    const upd = await req('/discount/campaigns/' + id, {
      method: 'PUT',
      body: JSON.stringify({ discountPercent: 30, isActive: false }),
    }, token);
    console.log('UPDATE campaign', upd.status, 'pct=', upd.body.data && upd.body.data.discountPercent, 'active=', upd.body.data && upd.body.data.isActive);

    const list = await req('/discount/campaigns', {}, token);
    console.log('LIST', list.status, 'count=', (list.body.data || []).length);

    const del = await req('/discount/campaigns/' + id, { method: 'DELETE' }, token);
    console.log('DELETE campaign', del.status, del.body.message);
  }

  // broadcast offer (no code)
  const bc = await req('/discount/offer-broadcast', {
    method: 'POST',
    body: JSON.stringify({ title: 'عرض تجريبي', body: 'تفاصيل العرض التجريبي' }),
  }, token);
  console.log('BROADCAST', bc.status, 'count=', bc.body.data && bc.body.data.count, bc.body.message);

  process.exit(0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
