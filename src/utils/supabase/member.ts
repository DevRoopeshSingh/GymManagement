import { NextResponse } from 'next/server';
import { createClient } from './server';
import { getSessionContext, type SessionContext } from './auth';

export interface OwnMemberRecord {
  id: string;
  gym_id: string;
  user_id: string;
  name: string;
  phone: string | null;
  email: string | null;
  daily_water_goal_ml: number;
  status: string;
}

export type MemberAuthResult =
  | {
      ok: true;
      session: SessionContext;
      member: OwnMemberRecord;
      supabase: Awaited<ReturnType<typeof createClient>>;
    }
  | {
      ok: false;
      response: NextResponse;
    };

/**
 * Authenticates a member-role user strictly from public tables and loads their
 * own gym_members row. Blocks unauthenticated (401), owners/trainers (403),
 * and users without a linked gym_members record (404).
 */
export async function requireMemberSession(): Promise<MemberAuthResult> {
  const session = await getSessionContext();
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    };
  }
  if (session.role !== 'member' || !session.gymId) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Only gym members can access this resource.' },
        { status: 403 }
      ),
    };
  }

  const supabase = await createClient();
  const { data: member, error } = await supabase
    .from('gym_members')
    .select('id, gym_id, user_id, name, phone, email, daily_water_goal_ml, status')
    .eq('gym_id', session.gymId)
    .eq('user_id', session.userId)
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      response: NextResponse.json({ error: error.message }, { status: 500 }),
    };
  }
  if (!member) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Member profile not linked to your login.' },
        { status: 404 }
      ),
    };
  }

  return { ok: true, session, member: member as OwnMemberRecord, supabase };
}
