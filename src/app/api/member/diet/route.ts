import { NextResponse } from 'next/server';
import { requireMemberSession } from '@/utils/supabase/member';
import { getIstTodayDateString } from '@/utils/dates';

interface DietPlanJoin {
  diet_plans:
    | {
        id: string;
        name: string;
        goal: string;
        meals_json: Array<{ meal: string; items: string[] | string }>;
        macros_json: { calories: number; protein: number; carbs: number; fat: number } | null;
      }
    | Array<{
        id: string;
        name: string;
        goal: string;
        meals_json: Array<{ meal: string; items: string[] | string }>;
        macros_json: { calories: number; protein: number; carbs: number; fat: number } | null;
      }>
    | null;
}

const ML_PER_GLASS = 250;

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
      .from('assigned_diet_plans')
      .select('id, diet_plans(id, name, goal, meals_json, macros_json)')
      .eq('gym_id', session.gymId!)
      .eq('member_id', member.id)
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(1),
    supabase
      .from('diet_logs')
      .select('id, date, meals_json, water_ml, notes, created_at')
      .eq('gym_id', session.gymId!)
      .eq('member_id', member.id)
      .eq('date', istToday)
      .order('created_at', { ascending: false })
      .limit(1),
  ]);

  if (asErr || logErr) {
    return NextResponse.json(
      { error: asErr?.message ?? logErr?.message ?? 'Could not load diet data.' },
      { status: 500 }
    );
  }

  const rawPlan = ((assignedRows ?? []) as unknown as DietPlanJoin[])[0]?.diet_plans ?? null;
  const plan = Array.isArray(rawPlan) ? rawPlan[0] ?? null : rawPlan;
  const todayLog = (logRows ?? [])[0] ?? null;

  return NextResponse.json({
    date: istToday,
    dailyWaterGoalMl: member.daily_water_goal_ml || 2500,
    assignedPlan: plan
      ? {
          id: plan.id,
          name: plan.name,
          goal: plan.goal,
          meals: plan.meals_json ?? [],
          macros: plan.macros_json ?? null,
        }
      : null,
    todayLog,
  });
}

interface MealEntry {
  meal?: string;
  items?: string;
  completed?: boolean;
}

export async function POST(request: Request) {
  const auth = await requireMemberSession();
  if (!auth.ok) return auth.response;

  const { session, member, supabase } = auth;
  const istToday = getIstTodayDateString();

  let body: { meals?: MealEntry[]; waterGlasses?: number; waterMl?: number; notes?: string };
  try {
    body = (await request.json()) as {
      meals?: MealEntry[];
      waterGlasses?: number;
      waterMl?: number;
      notes?: string;
    };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const rawWaterMl =
    typeof body.waterMl === 'number'
      ? body.waterMl
      : typeof body.waterGlasses === 'number'
        ? body.waterGlasses * ML_PER_GLASS
        : 0;

  if (!Number.isFinite(rawWaterMl) || rawWaterMl < 0 || rawWaterMl > 20_000) {
    return NextResponse.json({ error: 'Enter a valid water intake amount.' }, { status: 400 });
  }

  const meals = Array.isArray(body.meals)
    ? body.meals
        .map((m) => ({
          meal: String(m.meal ?? '').trim(),
          items: String(m.items ?? '').trim(),
          completed: Boolean(m.completed),
        }))
        .filter((m) => m.meal)
    : [];

  const { data: existing } = await supabase
    .from('diet_logs')
    .select('id')
    .eq('gym_id', session.gymId!)
    .eq('member_id', member.id)
    .eq('date', istToday)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const payload = {
    meals_json: meals,
    water_ml: Math.round(rawWaterMl),
    notes: body.notes?.trim() || null,
  };

  if (existing) {
    const { data: updated, error } = await supabase
      .from('diet_logs')
      .update(payload)
      .eq('id', existing.id)
      .select('id, date, meals_json, water_ml, notes, created_at')
      .single();

    if (error || !updated) {
      return NextResponse.json(
        { error: error?.message ?? 'Could not update diet log.' },
        { status: 500 }
      );
    }
    return NextResponse.json({ log: updated });
  }

  const { data: inserted, error } = await supabase
    .from('diet_logs')
    .insert({
      gym_id: session.gymId!,
      member_id: member.id,
      member_user_id: session.userId,
      date: istToday,
      ...payload,
    })
    .select('id, date, meals_json, water_ml, notes, created_at')
    .single();

  if (error || !inserted) {
    return NextResponse.json(
      { error: error?.message ?? 'Could not save diet log.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ log: inserted }, { status: 201 });
}
