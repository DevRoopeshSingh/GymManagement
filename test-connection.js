const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabasePublishableKey) {
  console.error(
    'Missing credentials. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local.'
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabasePublishableKey);

async function testConnection() {
  console.log(`Connecting to: ${supabaseUrl}`);
  const { data, error } = await supabase.from('gym_profiles').select('gym_id').limit(1);

  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') {
      console.log('Connection successful (tables not migrated yet — run: npm run db:migrate).');
    } else if (error.code === '42501') {
      console.log('Connection successful (RLS correctly blocks logged-out access to gym_profiles).');
    } else {
      console.error('Connection or query error:', error.code, error.message);
      process.exit(1);
    }
  } else {
    console.log('Connection successful. Returned rows for anon:', data.length);
  }
}

testConnection();
