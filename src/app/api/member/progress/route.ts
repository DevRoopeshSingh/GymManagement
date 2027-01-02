import { NextResponse } from 'next/server';
import { requireMemberSession } from '@/utils/supabase/member';
import { getIstTodayDateString, isValidIsoDate } from '@/utils/dates';

export async function GET() {
  const auth = await requireMemberSession();
  if (!auth.ok) return auth.response;

  const { session, member, supabase } = auth;

  const { data: history, error } = await supabase
    .from('member_progress')
    .select('id, date, weight_kg, notes, created_at')
    .eq('gym_id', session.gymId!)
    .eq('member_id', member.id)
    .order('date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    history: (history ?? []).map((row) => ({
      id: row.id,
      date: row.date,
      weightKg: Number(row.weight_kg ?? 0),
      notes: row.notes ?? null,
      createdAt: row.created_at,
    })),
  });
}

export async function POST(request: Request) {
  const auth = await requireMemberSession();
  if (!auth.ok) return auth.response;

  const { session, member, supabase } = auth;

  let body: { weightKg?: number | string; notes?: string; date?: string };
  try {
    body = (await request.json()) as { weightKg?: number | string; notes?: string; date?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const weightKg = Number(body.weightKg);
  const notes = body.notes?.trim() || null;
  const date = body.date?.trim() || getIstTodayDateString();

  if (!Number.isFinite(weightKg) || weightKg <= 0 || weightKg > 500) {
    return NextResponse.json(
      { error: 'Please enter a valid weight in kg (greater than 0 and under 500).' },
      { status: 400 }
    );
  }
  if (!isValidIsoDate(date)) {
    return NextResponse.json({ error: 'Please enter a valid date.' }, { status: 400 });
  }

  const { data: inserted, error } = await supabase
    .from('member_progress')
    .insert({
      gym_id: session.gymId!,
      member_id: member.id,
      member_user_id: session.userId,
      date,
      weight_kg: weightKg,
      notes,
    })
    .select('id, date, weight_kg, notes, created_at')
    .single();

  if (error || !inserted) {
    return NextResponse.json(
      { error: error?.message ?? 'Could not save progress log.' },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      entry: {
        id: inserted.id,
        date: inserted.date,
        weightKg: Number(inserted.weight_kg ?? 0),
        notes: inserted.notes ?? null,
        createdAt: inserted.created_at,
      },
    },
    { status: 201 }
  );
}
