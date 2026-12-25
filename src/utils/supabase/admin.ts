import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { getSupabaseAdminEnv } from './env';

/**
 * Server-only Supabase client using SUPABASE_SECRET_KEY (bypasses RLS).
 * Use ONLY inside server route handlers / actions after strict server-side checks.
 * Never import this file from any client component.
 */
export function createAdminClient() {
  if (typeof window !== 'undefined') {
    throw new Error('createAdminClient() cannot be used in browser code.');
  }

  const { url, secretKey } = getSupabaseAdminEnv();

  return createSupabaseClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
