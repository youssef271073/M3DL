// List Supabase Auth users (emails + creation date only, never passwords).
require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;

if (!url || !key) {
  console.log('MISSING CONFIG — url:', !!url, 'key:', !!key);
  process.exit(0);
}

const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

(async () => {
  let page = 1;
  const all = [];
  for (;;) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 });
    if (error) { console.log('ERR', error.message); break; }
    all.push(...data.users);
    if (data.users.length < 100) break;
    page += 1;
    if (page > 20) break;
  }
  console.log('supabase auth users:', all.length);
  all
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
    .forEach((u) => {
      const when = String(u.created_at).slice(0, 10);
      const test = /m3dl\.test\.fix|test/i.test(u.email || '') ? ' [TEST]' : '';
      console.log(' -', u.email, '|', when, '| confirmed:', !!u.email_confirmed_at, test);
    });
})();
