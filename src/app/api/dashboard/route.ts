import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { getSessionContext } from '@/utils/supabase/auth';
import {
  addDaysToDateString,
  diffDaysBetweenDateStrings,
  getIstCurrentMonthBoundsIso,
  getIstTodayDateString,
} from '@/utils/dates';

interface RenewalJoinRow {
  id: string;
  member_id: string;
  plan_id: string;
  start_date: string;
  end_date: string;
  status: string;
  gym_members: { id: string; name: string; phone: string | null } | Array<{ id: string; name: string; phone: string | null }> | null;
  plans: { id: string; name: string; price: number; duration_days: number } | Array<{ id: string; name: string; price: number; duration_days: number }> | null;
}

function unwrapSingle<T>(value: T | T[] | null): T | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

export async function GET() {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (session.role !== 'owner' || !session.gymId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const supabase = await createClient();
  const istToday = getIstTodayDateString();
  const istWeekEnd = addDaysToDateString(istToday, 7);
  const { startIso, endIso } = getIstCurrentMonthBoundsIso();

  const [
    { count: totalMembers, error: totalErr },
    { count: activeMembers, error: activeErr },
    { data: expiringRows, error: expiringErr },
    { data: monthPayments, error: paymentsErr },
  ] = await Promise.all([
    supabase
      .from('gym_members')
      .select('id', { count: 'exact', head: true })
      .eq('gym_id', session.gymId),
    supabase
      .from('gym_members')
      .select('id', { count: 'exact', head: true })
      .eq('gym_id', session.gymId)
      .eq('status', 'active'),
    supabase
      .from('memberships')
      .select(
        'id, member_id, plan_id, start_date, end_date, status, gym_members(id, name, phone), plans(id, name, price, duration_days)'
      )
      .eq('gym_id', session.gymId)
      .eq('status', 'active')
      .lte('end_date', istWeekEnd)
      .order('end_date', { ascending: true }),
    supabase
      .from('payments')
      .select('amount')
      .eq('gym_id', session.gymId)
      .eq('status', 'success')
      .gte('paid_at', startIso)
      .lt('paid_at', endIso),
  ]);

  if (totalErr || activeErr || expiringErr || paymentsErr) {
    const errMsg =
      totalErr?.message ??
      activeErr?.message ??
      expiringErr?.message ??
      paymentsErr?.message ??
      'Failed to load dashboard metrics.';
    return NextResponse.json({ error: errMsg }, { status: 500 });
  }

  const revenueThisMonth = (monthPayments ?? []).reduce(
    (sum, p) => sum + (Number(p.amount) || 0),
    0
  );

  const renewals = ((expiringRows ?? []) as unknown as RenewalJoinRow[]).map((row) => {
    const member = unwrapSingle(row.gym_members);
    const plan = unwrapSingle(row.plans);
    const daysLeft = diffDaysBetweenDateStrings(istToday, row.end_date);

    let expiryLabel: string;
    let urgency: 'critical' | 'warning';
    if (daysLeft < 0) {
      expiryLabel = `${Math.abs(daysLeft)}d overdue`;
      urgency = 'critical';
    } else if (daysLeft === 0) {
      expiryLabel = 'Today';
      urgency = 'critical';
    } else if (daysLeft === 1) {
      expiryLabel = 'Tomorrow';
      urgency = 'critical';
    } else {
      expiryLabel = `In ${daysLeft} days`;
      urgency = 'warning';
    }

    return {
      membershipId: row.id,
      memberId: row.member_id,
      memberName: member?.name ?? 'Unknown Member',
      memberPhone: member?.phone ?? null,
      planId: row.plan_id,
      planName: plan?.name ?? 'Membership Plan',
      planPrice: Number(plan?.price ?? 0),
      durationDays: Number(plan?.duration_days ?? 30),
      endDate: row.end_date,
      daysLeft,
      expiryLabel,
      urgency,
    };
  });

  return NextResponse.json({
    kpis: {
      totalMembers: totalMembers ?? 0,
      activeMembers: activeMembers ?? 0,
      expiringThisWeek: renewals.length,
      revenueThisMonth,
    },
    renewals,
  });
}
