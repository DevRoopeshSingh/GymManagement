import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { getSessionContext } from '@/utils/supabase/auth';

const ALLOWED_GOALS = new Set(['weight_loss', 'muscle_gain', 'maintenance']);

export interface DietMealInput {
  meal?: string;
  items?: string[] | string;
}

export interface DietMacrosInput {
  calories?: number | string;
  protein?: number | string;
  carbs?: number | string;
  fat?: number | string;
}

export function normalizeDietMeals(raw: unknown): Array<{ meal: string; items: string[] }> {
  if (!Array.isArray(raw)) return [];
  const meals: Array<{ meal: string; items: string[] }> = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as DietMealInput;
    const meal = typeof obj.meal === 'string' ? obj.meal.trim() : '';
    const items = Array.isArray(obj.items)
      ? obj.items.map((x) => String(x).trim()).filter(Boolean)
      : typeof obj.items === 'string'
        ? obj.items
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
        : [];
    if (meal && items.length > 0) {
      meals.push({ meal, items });
    }
  }
  return meals;
}

export function normalizeMacros(raw: DietMacrosInput | undefined) {
  const calories = Number(raw?.calories ?? 0);
  const protein = Number(raw?.protein ?? 0);
  const carbs = Number(raw?.carbs ?? 0);
  const fat = Number(raw?.fat ?? 0);
  if (
    !Number.isFinite(calories) || calories < 0 ||
    !Number.isFinite(protein) || protein < 0 ||
    !Number.isFinite(carbs) || carbs < 0 ||
    !Number.isFinite(fat) || fat < 0
  ) {
    return null;
  }
  return { calories, protein, carbs, fat };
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
      .from('diet_plans')
      .select('id, gym_id, name, goal, meals_json, macros_json, created_by, created_at')
      .eq('gym_id', session.gymId)
      .order('created_at', { ascending: false }),
    supabase
      .from('gym_members')
      .select('id, name, phone')
      .eq('gym_id', session.gymId)
      .eq('status', 'active')
      .order('name', { ascending: true }),
  ]);

  if (plansErr || memErr) {
    return NextResponse.json(
      { error: plansErr?.message ?? memErr?.message ?? 'Could not load diet plans.' },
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

interface CreateDietBody {
  name?: string;
  goal?: string;
  macros?: DietMacrosInput;
  meals?: DietMealInput[];
}

export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if ((session.role !== 'owner' && session.role !== 'trainer') || !session.gymId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: CreateDietBody;
  try {
    body = (await request.json()) as CreateDietBody;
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
    .insert({
      gym_id: session.gymId,
      name,
      goal,
      macros_json: macros,
      meals_json: meals,
      created_by: session.userId,
    })
    .select('id, gym_id, name, goal, meals_json, macros_json, created_by, created_at')
    .single();

  if (error || !plan) {
    return NextResponse.json(
      { error: error?.message ?? 'Could not create diet plan.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ plan: { ...plan, canDelete: true } }, { status: 201 });
}
