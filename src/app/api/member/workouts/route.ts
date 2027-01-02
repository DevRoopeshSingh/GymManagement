import { NextResponse } from 'next/server';
import { requireMemberSession } from '@/utils/supabase/member';
import { getIstTodayDateString } from '@/utils/dates';

interface WorkoutPlanJoin {
  workout_plans:
    | { id: string; name: string; level: string; days_json: Array<{ day: string; exercises: string[] | string }> }
    | Array<{ id: string; name: string; level: string; days_json: Array<{ day: string; exercises: string[] | string }> }>
    | null;
}

export async function GET() {
  const auth = await requireMemberSession();
  if (!auth.ok) return auth.response;

  const { session, member, supabase } = auth;
  const istToday = getIstTodayDateString();

  const [
    { data: assignedRows, error: asErr },
    { data: logRows, error: logErr },
  ] = await Promise.all([
    supabase
      .from('assigned_workout_plans')
      .select('id, workout_plans(id, name, level, days_json)')
      .eq('gym_id', session.gymId!)
      .eq('member_id', member.id)
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(1),
    supabase
      .from('workout_logs')
      .select('id, date, exercises_json, notes, created_at')
      .eq('gym_id', session.gymId!)
      .eq('member_id', member.id)
      .eq('date', istToday)
      .order('created_at', { ascending: false })
      .limit(1),
  ]);

  if (asErr || logErr) {
    return NextResponse.json(
      { error: asErr?.message ?? logErr?.message ?? 'Could not load workout data.' },
      { status: 500 }
    );
  }

  const rawPlan = ((assignedRows ?? []) as unknown as WorkoutPlanJoin[])[0]?.workout_plans ?? null;
  const plan = Array.isArray(rawPlan) ? rawPlan[0] ?? null : rawPlan;
  const todayLog = (logRows ?? [])[0] ?? null;

  return NextResponse.json({
    date: istToday,
    assignedPlan: plan
      ? {
          id: plan.id,
          name: plan.name,
          level: plan.level,
          days: plan.days_json ?? [],
        }
      : null,
    todayLog,
  });
}

interface ExerciseEntry {
  name?: string;
  sets?: number | string;
  reps?: number | string;
  weight?: number | string;
}

export async function POST(request: Request) {
  const auth = await requireMemberSession();
  if (!auth.ok) return auth.response;

  const { session, member, supabase } = auth;
  const istToday = getIstTodayDateString();

  let body: { exercises?: ExerciseEntry[]; notes?: string };
  try {
    body = (await request.json()) as { exercises?: ExerciseEntry[]; notes?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  if (!Array.isArray(body.exercises) || body.exercises.length === 0) {
    return NextResponse.json(
      { error: 'Please include at least one exercise entry.' },
      { status: 400 }
    );
  }

  const sanitized = body.exercises.map((ex) => ({
    name: String(ex.name ?? '').trim(),
    sets: Number(ex.sets),
    reps: Number(ex.reps),
    weight: ex.weight === '' || ex.weight === undefined || ex.weight === null ? '' : String(ex.weight).trim(),
  }));

  if (
    sanitized.some(
      (ex) =>
        !ex.name ||
        !Number.isFinite(ex.sets) || ex.sets < 0 ||
        !Number.isFinite(ex.reps) || ex.reps < 0
    )
  ) {
    return NextResponse.json(
      { error: 'Each exercise needs a valid name, sets, and reps.' },
      { status: 400 }
    );
  }

  const { data: existing } = await supabase
    .from('workout_logs')
    .select('id')
    .eq('gym_id', session.gymId!)
    .eq('member_id', member.id)
    .eq('date', istToday)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const payload = {
    exercises_json: sanitized,
    notes: body.notes?.trim() || null,
  };

  if (existing) {
    const { data: updated, error } = await supabase
      .from('workout_logs')
      .update(payload)
      .eq('id', existing.id)
      .select('id, date, exercises_json, notes, created_at')
      .single();

    if (error || !updated) {
      return NextResponse.json(
        { error: error?.message ?? 'Could not update workout log.' },
        { status: 500 }
      );
    }
    return NextResponse.json({ log: updated });
  }

  const { data: inserted, error } = await supabase
    .from('workout_logs')
    .insert({
      gym_id: session.gymId!,
      member_id: member.id,
      member_user_id: session.userId,
      date: istToday,
      ...payload,
    })
    .select('id, date, exercises_json, notes, created_at')
    .single();

  if (error || !inserted) {
    return NextResponse.json(
      { error: error?.message ?? 'Could not save workout log.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ log: inserted }, { status: 201 });
}
