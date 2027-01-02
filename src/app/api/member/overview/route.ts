import { NextResponse } from 'next/server';
import { requireMemberSession } from '@/utils/supabase/member';
import { createAdminClient } from '@/utils/supabase/admin';

interface MembershipJoin {
  id: string;
  start_date: string;
  end_date: string;
  status: string;
  plans: { name: string; price: number; duration_days: number } | Array<{ name: string; price: number; duration_days: number }> | null;
}

function unwrapPlan(plans: MembershipJoin['plans']) {
  if (!plans) return null;
  return Array.isArray(plans) ? plans[0] ?? null : plans;
}

export async function GET() {
  const auth = await requireMemberSession();
  if (!auth.ok) return auth.response;

  const { session, member, supabase } = auth;

  const [
    { data: memberships, error: msErr },
    { data: payments, error: payErr },
  ] = await Promise.all([
    supabase
      .from('memberships')
      .select('id, start_date, end_date, status, plans(name, price, duration_days)')
      .eq('gym_id', session.gymId!)
      .eq('member_id', member.id)
      .order('end_date', { ascending: false })
      .limit(1),
    supabase
      .from('payments')
      .select('id, amount, method, status, paid_at')
      .eq('gym_id', session.gymId!)
      .eq('member_id', member.id)
      .order('paid_at', { ascending: false })
      .limit(10),
  ]);

  if (msErr || payErr) {
    return NextResponse.json(
      { error: msErr?.message ?? payErr?.message ?? 'Could not load member overview.' },
      { status: 500 }
    );
  }

  const latestMs = ((memberships ?? []) as unknown as MembershipJoin[])[0] ?? null;
  const plan = latestMs ? unwrapPlan(latestMs.plans) : null;

  // Check if an unread renewal request notification for this member already exists for the owner
  let pendingRenewalRequest: { createdAt: string } | null = null;
  try {
    const admin = createAdminClient();
    const { data: notif } = await admin
      .from('notifications')
      .select('created_at')
      .eq('gym_id', session.gymId!)
      .eq('type', 'payment_due')
      .is('read_at', null)
      .ilike('body', `%[ref:${member.id}]%`)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (notif) {
      pendingRenewalRequest = { createdAt: notif.created_at };
    }
  } catch {
    // Non-fatal if admin env isn't configured in a minimal environment
  }

  return NextResponse.json({
    member: {
      id: member.id,
      name: member.name,
      email: member.email,
      phone: member.phone,
    },
    membership: latestMs
      ? {
          id: latestMs.id,
          planName: plan?.name ?? 'Membership Plan',
          planPrice: Number(plan?.price ?? 0),
          durationDays: Number(plan?.duration_days ?? 30),
          startDate: latestMs.start_date,
          endDate: latestMs.end_date,
          status: latestMs.status,
        }
      : null,
    recentPayments: (payments ?? []).map((p) => ({
      id: p.id,
      amount: Number(p.amount),
      method: p.method,
      status: p.status,
      paidAt: p.paid_at,
    })),
    pendingRenewalRequest,
  });
}
