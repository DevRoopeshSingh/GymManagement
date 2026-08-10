const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error("Missing credentials");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function testConnection() {
  console.log(`Connecting to: ${supabaseUrl}`);
  // We can test connection by trying to fetch from a table, even if it doesn't exist it will return a postgrest error rather than a connection error
  const { data, error } = await supabase.from('gym_profiles').select('*').limit(1);
  
  if (error) {
    if (error.code === '42P01') {
      console.log('✅ Connection successful! (Table gym_profiles does not exist yet, which means we reached the database but the schema is not applied).');
    } else {
      console.log('❌ Connection error or other issue:', error.message);
    }
  } else {
    console.log('✅ Connection successful! Data:', data);
  }
}

testConnection();
