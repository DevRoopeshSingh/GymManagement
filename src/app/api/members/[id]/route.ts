import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { getSessionContext } from '@/utils/supabase/auth';

interface MembershipJoin {
  id: string;
  plan_id: string;
  start_date: string;
  end_date: string;
  status: string;
  plans: { id: string; name: string; price: number; duration_days: number } | Array<{ id: string; name: string; price: number; duration_days: number }> | null;
}

function unwrapSingle<T>(value: T | T[] | null): T | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (session.role !== 'owner' || !session.gymId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'Invalid member id.' }, { status: 400 });
  }

  const supabase = await createClient();
  const [
    { data: member, error: memErr },
    { data: memberships, error: msErr },
    { data: payments, error: payErr },
  ] = await Promise.all([
    supabase
      .from('gym_members')
      .select(
        'id, name, phone, email, dob, gender, fitness_goals, emergency_contact_name, emergency_contact_phone, status, joined_at'
      )
      .eq('gym_id', session.gymId)
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('memberships')
      .select('id, plan_id, start_date, end_date, status, plans(id, name, price, duration_days)')
      .eq('gym_id', session.gymId)
      .eq('member_id', id)
      .order('end_date', { ascending: false })
      .limit(1),
    supabase
      .from('payments')
      .select('id, amount, method, status, paid_at')
      .eq('gym_id', session.gymId)
      .eq('member_id', id)
      .order('paid_at', { ascending: false }),
  ]);

  if (memErr || msErr || payErr) {
    return NextResponse.json(
      { error: memErr?.message ?? msErr?.message ?? payErr?.message ?? 'Could not load member.' },
      { status: 500 }
    );
  }
  if (!member) {
    return NextResponse.json({ error: 'Member not found.' }, { status: 404 });
  }

  const latestMs = ((memberships ?? []) as unknown as MembershipJoin[])[0] ?? null;
  const plan = latestMs ? unwrapSingle(latestMs.plans) : null;

  return NextResponse.json({
    member: {
      ...member,
      membership: latestMs
        ? {
            id: latestMs.id,
            planId: latestMs.plan_id,
            planName: plan?.name ?? 'Membership Plan',
            planPrice: Number(plan?.price ?? 0),
            durationDays: Number(plan?.duration_days ?? 30),
            startDate: latestMs.start_date,
            endDate: latestMs.end_date,
            status: latestMs.status,
          }
        : null,
      payments: (payments ?? []).map((p) => ({
        id: p.id,
        amount: Number(p.amount),
        method: p.method,
        status: p.status,
        paidAt: p.paid_at,
      })),
    },
  });
}
