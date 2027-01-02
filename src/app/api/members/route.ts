import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { getSessionContext } from '@/utils/supabase/auth';
import {
  addDaysToDateString,
  getIstTodayDateString,
  isValidIsoDate,
} from '@/utils/dates';

interface MembershipRow {
  id: string;
  member_id: string;
  status: string;
  start_date: string;
  end_date: string;
  plans: { id: string; name: string; price: number } | Array<{ id: string; name: string; price: number }> | null;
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
  const [
    { data: members, error: membersErr },
    { data: memberships, error: msErr },
    { data: plans, error: plansErr },
  ] = await Promise.all([
    supabase
      .from('gym_members')
      .select('id, name, phone, email, status, joined_at, user_id')
      .eq('gym_id', session.gymId)
      .order('created_at', { ascending: false }),
    supabase
      .from('memberships')
      .select('id, member_id, status, start_date, end_date, plans(id, name, price)')
      .eq('gym_id', session.gymId)
      .order('end_date', { ascending: false }),
    supabase
      .from('plans')
      .select('id, name, duration_days, price')
      .eq('gym_id', session.gymId)
      .order('price', { ascending: true }),
  ]);

  if (membersErr || msErr || plansErr) {
    return NextResponse.json(
      {
        error:
          membersErr?.message ??
          msErr?.message ??
          plansErr?.message ??
          'Could not load members.',
      },
      { status: 500 }
    );
  }

  const latestByMember = new Map<string, MembershipRow>();
  for (const ms of (memberships ?? []) as unknown as MembershipRow[]) {
    const existing = latestByMember.get(ms.member_id);
    if (!existing) {
      latestByMember.set(ms.member_id, ms);
    } else if (existing.status !== 'active' && ms.status === 'active') {
      latestByMember.set(ms.member_id, ms);
    }
  }

  const enriched = (members ?? []).map((m) => {
    const ms = latestByMember.get(m.id);
    const plan = ms ? unwrapSingle(ms.plans) : null;
    return {
      id: m.id,
      name: m.name,
      phone: m.phone ?? '—',
      email: m.email,
      status: ms?.status ?? m.status,
      memberStatus: m.status,
      joinedAt: m.joined_at,
      planName: plan?.name ?? 'No Plan',
      endDate: ms?.end_date ?? null,
    };
  });

  return NextResponse.json({
    members: enriched,
    plans: plans ?? [],
  });
}

interface CreateMemberBody {
  name?: string;
  phone?: string;
  email?: string;
  dob?: string;
  gender?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  fitnessGoals?: string;
  planId?: string;
  startDate?: string;
}

export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (session.role !== 'owner' || !session.gymId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: CreateMemberBody;
  try {
    body = (await request.json()) as CreateMemberBody;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const name = body.name?.trim() ?? '';
  const phone = body.phone?.trim() ?? '';
  const email = body.email?.trim().toLowerCase() || null;
  const dob = body.dob?.trim() || null;
  const rawGender = body.gender?.trim().toLowerCase() || null;
  const gender =
    rawGender === 'male' || rawGender === 'female' || rawGender === 'other'
      ? rawGender
      : null;
  const emergencyContactName = body.emergencyContactName?.trim() || null;
  const emergencyContactPhone = body.emergencyContactPhone?.trim() || null;
  const fitnessGoals = body.fitnessGoals?.trim() || null;
  const planId = body.planId?.trim() ?? '';
  const startDate = body.startDate?.trim() || getIstTodayDateString();

  if (!name) {
    return NextResponse.json({ error: 'Full name is required.' }, { status: 400 });
  }
  if (!phone) {
    return NextResponse.json({ error: 'Phone number is required.' }, { status: 400 });
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
  }
  if (dob && !isValidIsoDate(dob)) {
    return NextResponse.json({ error: 'Please enter a valid date of birth.' }, { status: 400 });
  }
  if (!isValidIsoDate(startDate)) {
    return NextResponse.json({ error: 'Please enter a valid start date.' }, { status: 400 });
  }
  if (!planId) {
    return NextResponse.json({ error: 'Please select a membership plan.' }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: plan, error: planErr } = await supabase
    .from('plans')
    .select('id, name, duration_days, price')
    .eq('id', planId)
    .eq('gym_id', session.gymId)
    .maybeSingle();

  if (planErr || !plan) {
    return NextResponse.json(
      { error: 'Selected plan was not found for your gym.' },
      { status: 404 }
    );
  }

  const { data: member, error: memberErr } = await supabase
    .from('gym_members')
    .insert({
      gym_id: session.gymId,
      user_id: null,
      name,
      phone,
      email,
      dob,
      gender,
      emergency_contact_name: emergencyContactName,
      emergency_contact_phone: emergencyContactPhone,
      fitness_goals: fitnessGoals,
      status: 'active',
      joined_at: startDate,
    })
    .select('id, name, phone, email, status, joined_at')
    .single();

  if (memberErr || !member) {
    return NextResponse.json(
      { error: memberErr?.message ?? 'Could not create member.' },
      { status: 500 }
    );
  }

  const endDate = addDaysToDateString(startDate, Number(plan.duration_days));
  const { data: membership, error: msErr } = await supabase
    .from('memberships')
    .insert({
      gym_id: session.gymId,
      member_id: member.id,
      plan_id: plan.id,
      start_date: startDate,
      end_date: endDate,
      status: 'active',
    })
    .select('id, start_date, end_date, status')
    .single();

  if (msErr || !membership) {
    await supabase.from('gym_members').delete().eq('id', member.id);
    return NextResponse.json(
      { error: msErr?.message ?? 'Could not assign membership plan.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ member, membership }, { status: 201 });
}
