import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { getSessionContext } from '@/utils/supabase/auth';
import {
  normalizeDietMeals,
  normalizeMacros,
  type DietMacrosInput,
  type DietMealInput,
} from '../route';

const UUID_REGEX = /^[0-9a-f-]{36}$/i;
const ALLOWED_GOALS = new Set(['weight_loss', 'muscle_gain', 'maintenance']);

interface UpdateDietBody {
  name?: string;
  goal?: string;
  macros?: DietMacrosInput;
  meals?: DietMealInput[];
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
    return NextResponse.json({ error: 'Invalid diet plan id.' }, { status: 400 });
  }

  let body: UpdateDietBody;
  try {
    body = (await request.json()) as UpdateDietBody;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const name = body.name?.trim() ?? '';
  const goal = (body.goal ?? 'weight_loss').trim().toLowerCase();
  const macros = normalizeMacros(body.macros);
  const meals = normalizeDietMeals(body.meals);

  if (!name) {
    return NextResponse.json({ error: 'Template name is required.' }, { status: 400 });
  }
  if (!ALLOWED_GOALS.has(goal)) {
    return NextResponse.json({ error: 'Invalid diet goal.' }, { status: 400 });
  }
  if (!macros || macros.calories <= 0) {
    return NextResponse.json({ error: 'Enter valid macro targets (calories > 0).' }, { status: 400 });
  }
  if (meals.length === 0) {
    return NextResponse.json(
      { error: 'Add at least one meal with food items.' },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data: plan, error } = await supabase
    .from('diet_plans')
    .update({ name, goal, macros_json: macros, meals_json: meals })
    .eq('id', id)
    .eq('gym_id', session.gymId)
    .select('id, gym_id, name, goal, meals_json, macros_json, created_by, created_at')
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!plan) {
    return NextResponse.json({ error: 'Diet plan not found in your gym.' }, { status: 404 });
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
    return NextResponse.json({ error: 'Invalid diet plan id.' }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: existing, error: fetchErr } = await supabase
    .from('diet_plans')
    .select('id, created_by')
    .eq('id', id)
    .eq('gym_id', session.gymId)
    .maybeSingle();

  if (fetchErr) {
    return NextResponse.json({ error: fetchErr.message }, { status: 500 });
  }
  if (!existing) {
    return NextResponse.json({ error: 'Diet plan not found in your gym.' }, { status: 404 });
  }
  if (session.role === 'trainer' && existing.created_by !== session.userId) {
    return NextResponse.json(
      { error: 'Trainers can only delete diet templates they created.' },
      { status: 403 }
    );
  }

  const { data: deleted, error } = await supabase
    .from('diet_plans')
    .delete()
    .eq('id', id)
    .eq('gym_id', session.gymId)
    .select('id')
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!deleted) {
    return NextResponse.json({ error: 'Diet plan not found in your gym.' }, { status: 404 });
  }

  return NextResponse.json({ deletedId: deleted.id });
}
