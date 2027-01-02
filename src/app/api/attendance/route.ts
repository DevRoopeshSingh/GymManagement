import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { getSessionContext } from '@/utils/supabase/auth';
import { getIstTodayDateString } from '@/utils/dates';

const UUID_REGEX = /^[0-9a-f-]{36}$/i;

interface MembershipJoin {
  member_id: string;
  status: string;
  end_date: string;
  plans: { name: string } | Array<{ name: string }> | null;
}

function unwrapPlanName(plans: MembershipJoin['plans']): string | null {
  if (!plans) return null;
  const p = Array.isArray(plans) ? plans[0] : plans;
  return p?.name ?? null;
}

export async function GET() {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if ((session.role !== 'owner' && session.role !== 'trainer') || !session.gymId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const supabase = await createClient();
  const istToday = getIstTodayDateString();

  // RLS automatically scopes trainers to assigned members only
  const [
    { data: members, error: membersErr },
    { data: attendanceRows, error: attErr },
  ] = await Promise.all([
    supabase
      .from('gym_members')
      .select('id, name, phone, status')
      .eq('gym_id', session.gymId)
      .eq('status', 'active')
      .order('name', { ascending: true }),
    supabase
      .from('attendance')
      .select('id, member_id, check_in_at, attendance_date')
      .eq('gym_id', session.gymId)
      .eq('attendance_date', istToday)
      .order('check_in_at', { ascending: true }),
  ]);

  if (membersErr || attErr) {
    return NextResponse.json(
      { error: membersErr?.message ?? attErr?.message ?? 'Could not load attendance.' },
      { status: 500 }
    );
  }

  // Only owners have RLS read access to memberships/plans
  const planByMember = new Map<string, string>();
  if (session.role === 'owner') {
    const { data: memberships } = await supabase
      .from('memberships')
      .select('member_id, status, end_date, plans(name)')
      .eq('gym_id', session.gymId)
      .order('end_date', { ascending: false });

    for (const ms of (memberships ?? []) as unknown as MembershipJoin[]) {
      const existing = planByMember.get(ms.member_id);
      const name = unwrapPlanName(ms.plans);
      if (!name) continue;
      if (!existing || ms.status === 'active') {
        if (!existing) planByMember.set(ms.member_id, name);
      }
    }
  }

  const attendanceByMember = new Map<string, { id: string; checkInAt: string }>();
  for (const row of attendanceRows ?? []) {
    if (!attendanceByMember.has(row.member_id)) {
      attendanceByMember.set(row.member_id, {
        id: row.id,
        checkInAt: row.check_in_at,
      });
    }
  }

  const result = (members ?? []).map((m) => {
    const att = attendanceByMember.get(m.id);
    return {
      id: m.id,
      name: m.name,
      phone: m.phone ?? '',
      planName: planByMember.get(m.id) ?? (session.role === 'trainer' ? 'Assigned Member' : 'No Plan'),
      isPresent: Boolean(att),
      checkInAt: att?.checkInAt ?? null,
    };
  });

  return NextResponse.json({
    date: istToday,
    canMark: session.role === 'owner',
    members: result,
  });
}

interface ToggleAttendanceBody {
  memberId?: string;
  present?: boolean;
}

export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  // Matches RLS: only gym owners may INSERT/DELETE attendance rows
  if (session.role !== 'owner' || !session.gymId) {
    return NextResponse.json(
      { error: 'Only gym owners can mark attendance.' },
      { status: 403 }
    );
  }

  let body: ToggleAttendanceBody;
  try {
    body = (await request.json()) as ToggleAttendanceBody;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const memberId = body.memberId?.trim() ?? '';
  if (!memberId || !UUID_REGEX.test(memberId)) {
    return NextResponse.json({ error: 'Valid memberId is required.' }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: member, error: memErr } = await supabase
    .from('gym_members')
    .select('id, gym_id')
    .eq('id', memberId)
    .eq('gym_id', session.gymId)
    .maybeSingle();

  if (memErr || !member) {
    return NextResponse.json({ error: 'Member not found in your gym.' }, { status: 404 });
  }

  const istToday = getIstTodayDateString();
  const { data: existing, error: exErr } = await supabase
    .from('attendance')
    .select('id, check_in_at')
    .eq('gym_id', session.gymId)
    .eq('member_id', memberId)
    .eq('attendance_date', istToday)
    .order('check_in_at', { ascending: true });

  if (exErr) {
    return NextResponse.json({ error: exErr.message }, { status: 500 });
  }

  const alreadyPresent = (existing ?? []).length > 0;
  const targetPresent = typeof body.present === 'boolean' ? body.present : !alreadyPresent;

  if (targetPresent) {
    // Idempotent: never insert duplicate attendance rows for the same member on the same IST date
    if (alreadyPresent) {
      return NextResponse.json({
        memberId,
        date: istToday,
        isPresent: true,
        checkInAt: existing![0].check_in_at,
        deduped: true,
      });
    }

    const { data: inserted, error: insErr } = await supabase
      .from('attendance')
      .insert({
        gym_id: session.gymId,
        member_id: memberId,
        check_in_at: new Date().toISOString(),
      })
      .select('id, check_in_at')
      .single();

    if (insErr || !inserted) {
      return NextResponse.json(
        { error: insErr?.message ?? 'Could not mark attendance.' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        memberId,
        date: istToday,
        isPresent: true,
        checkInAt: inserted.check_in_at,
        deduped: false,
      },
      { status: 201 }
    );
  }

  // Unmark: remove all attendance rows for this member on today's IST date
  if (alreadyPresent) {
    const { error: delErr } = await supabase
      .from('attendance')
      .delete()
      .eq('gym_id', session.gymId)
      .eq('member_id', memberId)
      .eq('attendance_date', istToday);

    if (delErr) {
      return NextResponse.json({ error: delErr.message }, { status: 500 });
    }
  }

  return NextResponse.json({
    memberId,
    date: istToday,
    isPresent: false,
    checkInAt: null,
  });
}
