import { createClient } from '@supabase/supabase-js';

// These will be empty/undefined if environment variables are not set.
// For the MVP UI development without a real backend, we'll gracefully handle it.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://mock.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'mock-key';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export const isMockSupabase = supabaseUrl === 'https://mock.supabase.co';
