import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { getSessionContext } from '@/utils/supabase/auth';

const ALLOWED_LEVELS = new Set(['beginner', 'intermediate', 'advanced']);

export interface WorkoutDayInput {
  day?: string;
  exercises?: string[] | string;
}

export function normalizeWorkoutDays(raw: unknown): Array<{ day: string; exercises: string[] }> {
  if (!Array.isArray(raw)) return [];
  const days: Array<{ day: string; exercises: string[] }> = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as WorkoutDayInput;
    const day = typeof obj.day === 'string' ? obj.day.trim() : '';
    const exercises = Array.isArray(obj.exercises)
      ? obj.exercises.map((e) => String(e).trim()).filter(Boolean)
      : typeof obj.exercises === 'string'
        ? obj.exercises
            .split(',')
            .map((e) => e.trim())
            .filter(Boolean)
        : [];
    if (day && exercises.length > 0) {
      days.push({ day, exercises });
    }
  }
  return days;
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
  const [
    { data: plans, error: plansErr },
    { data: members, error: memErr },
  ] = await Promise.all([
    supabase
      .from('workout_plans')
      .select('id, gym_id, name, level, days_json, created_by, created_at')
      .eq('gym_id', session.gymId)
      .order('created_at', { ascending: false }),
    // RLS automatically scopes trainers to their assigned members only
    supabase
      .from('gym_members')
      .select('id, name, phone')
      .eq('gym_id', session.gymId)
      .eq('status', 'active')
      .order('name', { ascending: true }),
  ]);

  if (plansErr || memErr) {
    return NextResponse.json(
      { error: plansErr?.message ?? memErr?.message ?? 'Could not load workout plans.' },
      { status: 500 }
    );
  }

  const enriched = (plans ?? []).map((p) => ({
    ...p,
    canDelete: session.role === 'owner' || p.created_by === session.userId,
  }));

  return NextResponse.json({
    plans: enriched,
    assignableMembers: members ?? [],
  });
}

interface CreateWorkoutBody {
  name?: string;
  level?: string;
  days?: WorkoutDayInput[];
}

export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if ((session.role !== 'owner' && session.role !== 'trainer') || !session.gymId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: CreateWorkoutBody;
  try {
    body = (await request.json()) as CreateWorkoutBody;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const name = body.name?.trim() ?? '';
  const level = (body.level ?? 'beginner').trim().toLowerCase();
  const days = normalizeWorkoutDays(body.days);

  if (!name) {
    return NextResponse.json({ error: 'Template name is required.' }, { status: 400 });
  }
  if (!ALLOWED_LEVELS.has(level)) {
    return NextResponse.json({ error: 'Invalid difficulty level.' }, { status: 400 });
  }
  if (days.length === 0) {
    return NextResponse.json(
      { error: 'Add at least one workout day with exercises.' },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data: plan, error } = await supabase
    .from('workout_plans')
    .insert({
      gym_id: session.gymId,
      name,
      level,
      days_json: days,
      created_by: session.userId,
    })
    .select('id, gym_id, name, level, days_json, created_by, created_at')
    .single();

  if (error || !plan) {
    return NextResponse.json(
      { error: error?.message ?? 'Could not create workout plan.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ plan: { ...plan, canDelete: true } }, { status: 201 });
}
