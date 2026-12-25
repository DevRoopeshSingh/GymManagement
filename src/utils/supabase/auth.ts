import { createClient } from './server';
import { hasSupabaseEnv } from './env';
import type { UserRole } from '@/utils/invites';

export interface SessionContext {
  userId: string;
  email: string | null;
  name: string;
  role: UserRole;
  gymId: string | null;
}

/**
 * Resolves the authenticated user's profile and active gym strictly from
 * public database tables (never from user_metadata).
 */
export async function getSessionContext(): Promise<SessionContext | null> {
  if (!hasSupabaseEnv()) {
    return null;
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return null;
    }

    const { data: profile, error: profileError } = await supabase
      .from('users')
      .select('id, role, name, email')
      .eq('id', user.id)
      .single();

    if (profileError || !profile) {
      return null;
    }

    const role = profile.role as UserRole;
    let gymId: string | null = null;

    if (role === 'owner') {
      const { data: gym } = await supabase
        .from('gym_profiles')
        .select('gym_id')
        .eq('owner_user_id', user.id)
        .limit(1)
        .maybeSingle();
      gymId = gym?.gym_id ?? null;
    } else if (role === 'trainer') {
      const { data: staff } = await supabase
        .from('gym_staff')
        .select('gym_id')
        .eq('user_id', user.id)
        .eq('role', 'trainer')
        .eq('status', 'active')
        .limit(1)
        .maybeSingle();
      gymId = staff?.gym_id ?? null;
    } else if (role === 'member') {
      const { data: member } = await supabase
        .from('gym_members')
        .select('gym_id')
        .eq('user_id', user.id)
        .eq('status', 'active')
        .limit(1)
        .maybeSingle();
      gymId = member?.gym_id ?? null;
    }

    return {
      userId: profile.id,
      email: profile.email ?? user.email ?? null,
      name: profile.name,
      role,
      gymId,
    };
  } catch {
    return null;
  }
}
