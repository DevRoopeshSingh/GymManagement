import { NextResponse } from 'next/server';
import { requireMemberSession } from '@/utils/supabase/member';
import { createAdminClient } from '@/utils/supabase/admin';

interface MembershipJoin {
  id: string;
  plans: { name: string; price: number } | Array<{ name: string; price: number }> | null;
}

export async function POST() {
  const auth = await requireMemberSession();
  if (!auth.ok) return auth.response;

  const { session, member, supabase } = auth;

  const { data: ms, error: msErr } = await supabase
    .from('memberships')
    .select('id, plans(name, price)')
    .eq('gym_id', session.gymId!)
    .eq('member_id', member.id)
    .order('end_date', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (msErr) {
    return NextResponse.json({ error: msErr.message }, { status: 500 });
  }
  if (!ms) {
    return NextResponse.json(
      { error: 'No active membership found to renew.' },
      { status: 404 }
    );
  }

  const rawPlan = (ms as unknown as MembershipJoin).plans;
  const plan = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan;
  const planName = plan?.name ?? 'Membership Plan';
  const planPrice = Number(plan?.price ?? 0);

  // Members cannot INSERT into notifications via RLS — verify identity strictly above,
  // then record the owner-targeted renewal request notification via server-only admin client.
  const admin = createAdminClient();

  const { data: existing } = await admin
    .from('notifications')
    .select('id, created_at')
    .eq('gym_id', session.gymId!)
    .eq('type', 'payment_due')
    .is('read_at', null)
    .ilike('body', `%[ref:${member.id}]%`)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existing) {
    return NextResponse.json({
      status: 'pending',
      deduped: true,
      createdAt: existing.created_at,
    });
  }

  const { data: gym, error: gymErr } = await admin
    .from('gym_profiles')
    .select('owner_user_id')
    .eq('gym_id', session.gymId!)
    .single();

  if (gymErr || !gym?.owner_user_id) {
    return NextResponse.json(
      { error: 'Could not locate gym owner to send renewal request.' },
      { status: 500 }
    );
  }

  const { data: inserted, error: insErr } = await admin
    .from('notifications')
    .insert({
      user_id: gym.owner_user_id,
      gym_id: session.gymId!,
      type: 'payment_due',
      title: 'Renewal Request',
      body: `${member.name} requested renewal for ${planName} (₹${planPrice.toLocaleString('en-IN')}). [ref:${member.id}]`,
    })
    .select('id, created_at')
    .single();

  if (insErr || !inserted) {
    return NextResponse.json(
      { error: insErr?.message ?? 'Could not submit renewal request.' },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      status: 'pending',
      deduped: false,
      createdAt: inserted.created_at,
    },
    { status: 201 }
  );
}
