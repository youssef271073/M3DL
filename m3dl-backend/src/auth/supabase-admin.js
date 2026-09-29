const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceRoleKey) {
  console.error('');
  console.error('╔══════════════════════════════════════════════════════════╗');
  console.error('║   ❌ MISSING SUPABASE ENVIRONMENT VARIABLES              ║');
  console.error('╠══════════════════════════════════════════════════════════╣');
  if (!supabaseUrl) console.error('║   🔴 SUPABASE_URL is not set                    ║');
  if (!supabaseServiceRoleKey) console.error('║   🔴 SUPABASE_SERVICE_ROLE_KEY is not set         ║');
  console.error('╚══════════════════════════════════════════════════════════╝');
  console.error('');
}

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

module.exports = supabaseAdmin;