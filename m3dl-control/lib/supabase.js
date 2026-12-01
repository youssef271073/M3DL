// Supabase Auth client (same auth project as the core app).
// Env: SUPABASE_URL, SUPABASE_ANON_KEY (sign-in only - never the service key).
const { createClient } = require('@supabase/supabase-js');

let client = null;
function supabase() {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    const err = new Error('SUPABASE_URL / SUPABASE_ANON_KEY not configured');
    err.code = 'NO_SUPABASE';
    throw err;
  }
  client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

module.exports = { supabase };
