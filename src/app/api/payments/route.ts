import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { getSessionContext } from '@/utils/supabase/auth';
import { addDaysToDateString, getIstTodayDateString } from '@/utils/dates';

interface RecordPaymentBody {
  membershipId?: string;
  amount?: number | string;
  method?: string;
  renewDays?: number;
}

const ALLOWED_METHODS = new Set(['upi', 'cash', 'card', 'other']);

export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (session.role !== 'owner' || !session.gymId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: RecordPaymentBody;
  try {
    body = (await request.json()) as RecordPaymentBody;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const membershipId = body.membershipId?.trim() ?? '';
  const amount = Number(body.amount);
  const method = (body.method ?? 'upi').trim().toLowerCase();

  if (!membershipId || !/^[0-9a-f-]{36}$/i.test(membershipId)) {
    return NextResponse.json({ error: 'Valid membershipId is required.' }, { status: 400 });
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: 'Payment amount must be greater than zero.' }, { status: 400 });
  }
  if (!ALLOWED_METHODS.has(method)) {
    return NextResponse.json({ error: 'Invalid payment method.' }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: membership, error: msErr } = await supabase
    .from('memberships')
    .select('id, gym_id, member_id, end_date, status, plans(duration_days, price, name)')
    .eq('id', membershipId)
    .eq('gym_id', session.gymId)
    .maybeSingle();

  if (msErr || !membership) {
    return NextResponse.json(
      { error: 'Membership not found for your gym.' },
      { status: 404 }
    );
  }

  const rawPlan = membership.plans as
    | { duration_days: number; price: number; name: string }
    | Array<{ duration_days: number; price: number; name: string }>
    | null;
  const plan = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan;
  const durationDays =
    typeof body.renewDays === 'number' && Number.isFinite(body.renewDays) && body.renewDays > 0
      ? Math.floor(body.renewDays)
      : Number(plan?.duration_days ?? 30);

  const { data: payment, error: payErr } = await supabase
    .from('payments')
    .insert({
      gym_id: session.gymId,
      member_id: membership.member_id,
      membership_id: membership.id,
      amount,
      method,
      status: 'success',
      paid_at: new Date().toISOString(),
    })
    .select('id, membership_id, amount, method, status, paid_at')
    .single();

  if (payErr || !payment) {
    return NextResponse.json(
      { error: payErr?.message ?? 'Could not record payment.' },
      { status: 500 }
    );
  }

  // Extend membership from max(current end_date, IST today) by plan duration
  const istToday = getIstTodayDateString();
  const baseDate = membership.end_date >= istToday ? membership.end_date : istToday;
  const newEndDate = addDaysToDateString(baseDate, durationDays);

  const { error: updErr } = await supabase
    .from('memberships')
    .update({
      end_date: newEndDate,
      status: 'active',
    })
    .eq('id', membership.id)
    .eq('gym_id', session.gymId);

  if (updErr) {
    return NextResponse.json(
      {
        error: updErr.message,
        payment,
        warning: 'Payment recorded, but membership end date could not be extended.',
      },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      payment,
      newEndDate,
    },
    { status: 201 }
  );
}
