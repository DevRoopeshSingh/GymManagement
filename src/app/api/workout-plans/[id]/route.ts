import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { getSessionContext } from '@/utils/supabase/auth';
import { normalizeWorkoutDays, type WorkoutDayInput } from '../route';

const UUID_REGEX = /^[0-9a-f-]{36}$/i;
const ALLOWED_LEVELS = new Set(['beginner', 'intermediate', 'advanced']);

interface UpdateWorkoutBody {
  name?: string;
  level?: string;
  days?: WorkoutDayInput[];
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if ((session.role !== 'owner' && session.role !== 'trainer') || !session.gymId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  if (!id || !UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid workout plan id.' }, { status: 400 });
  }

  let body: UpdateWorkoutBody;
  try {
    body = (await request.json()) as UpdateWorkoutBody;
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
    .update({ name, level, days_json: days })
    .eq('id', id)
    .eq('gym_id', session.gymId)
    .select('id, gym_id, name, level, days_json, created_by, created_at')
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!plan) {
    return NextResponse.json({ error: 'Workout plan not found in your gym.' }, { status: 404 });
  }

  return NextResponse.json({
    plan: {
      ...plan,
      canDelete: session.role === 'owner' || plan.created_by === session.userId,
    },
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if ((session.role !== 'owner' && session.role !== 'trainer') || !session.gymId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  if (!id || !UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid workout plan id.' }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: existing, error: fetchErr } = await supabase
    .from('workout_plans')
    .select('id, created_by')
    .eq('id', id)
    .eq('gym_id', session.gymId)
    .maybeSingle();

  if (fetchErr) {
    return NextResponse.json({ error: fetchErr.message }, { status: 500 });
  }
  if (!existing) {
    return NextResponse.json({ error: 'Workout plan not found in your gym.' }, { status: 404 });
  }
  if (session.role === 'trainer' && existing.created_by !== session.userId) {
    return NextResponse.json(
      { error: 'Trainers can only delete workout templates they created.' },
      { status: 403 }
    );
  }

  const { data: deleted, error } = await supabase
    .from('workout_plans')
    .delete()
    .eq('id', id)
    .eq('gym_id', session.gymId)
    .select('id')
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!deleted) {
    return NextResponse.json({ error: 'Workout plan not found in your gym.' }, { status: 404 });
  }

  return NextResponse.json({ deletedId: deleted.id });
}
