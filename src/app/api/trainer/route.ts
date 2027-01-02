import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { getSessionContext } from '@/utils/supabase/auth';
import { getIstTodayDateString } from '@/utils/dates';

interface AssignmentJoin {
  id: string;
  member_id: string;
  created_at: string;
  gym_members:
    | { id: string; name: string; phone: string | null; fitness_goals: string | null; status: string }
    | Array<{ id: string; name: string; phone: string | null; fitness_goals: string | null; status: string }>
    | null;
}

interface AssignedWorkoutJoin {
  member_id: string;
  is_active: boolean;
  workout_plans: { name: string } | Array<{ name: string }> | null;
}

interface AssignedDietJoin {
  member_id: string;
  is_active: boolean;
  diet_plans: { name: string } | Array<{ name: string }> | null;
}

function unwrapOne<T>(val: T | T[] | null): T | null {
  if (!val) return null;
  return Array.isArray(val) ? val[0] ?? null : val;
}

export async function GET() {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (session.role !== 'trainer' || !session.gymId) {
    return NextResponse.json(
      { error: 'Only gym trainers can access this resource.' },
      { status: 403 }
    );
  }

  const supabase = await createClient();
  const istToday = getIstTodayDateString();

  // Strictly scoped to this trainer's active assignments in their gym (RLS also enforces this)
  const { data: assignments, error: assignErr } = await supabase
    .from('trainer_assignments')
    .select('id, member_id, created_at, gym_members(id, name, phone, fitness_goals, status)')
    .eq('gym_id', session.gymId)
    .eq('trainer_user_id', session.userId)
    .order('created_at', { ascending: false });

  if (assignErr) {
    return NextResponse.json({ error: assignErr.message }, { status: 500 });
  }

  const memberIds = (assignments ?? []).map((a) => a.member_id);

  if (memberIds.length === 0) {
    return NextResponse.json({
      date: istToday,
      assignedMembers: [],
    });
  }

  const [
    { data: attendanceRows, error: attErr },
    { data: workoutRows, error: wpErr },
    { data: dietRows, error: dpErr },
  ] = await Promise.all([
    supabase
      .from('attendance')
      .select('member_id')
      .eq('gym_id', session.gymId)
      .eq('attendance_date', istToday)
      .in('member_id', memberIds),
    supabase
      .from('assigned_workout_plans')
      .select('member_id, is_active, workout_plans(name)')
      .eq('gym_id', session.gymId)
      .eq('is_active', true)
      .in('member_id', memberIds),
    supabase
      .from('assigned_diet_plans')
      .select('member_id, is_active, diet_plans(name)')
      .eq('gym_id', session.gymId)
      .eq('is_active', true)
      .in('member_id', memberIds),
  ]);

  if (attErr || wpErr || dpErr) {
    return NextResponse.json(
      {
        error:
          attErr?.message ??
          wpErr?.message ??
          dpErr?.message ??
          'Could not load assigned member details.',
      },
      { status: 500 }
    );
  }

  const checkedInSet = new Set((attendanceRows ?? []).map((r) => r.member_id));

  const workoutByMember = new Map<string, string>();
  for (const row of (workoutRows ?? []) as unknown as AssignedWorkoutJoin[]) {
    const plan = unwrapOne(row.workout_plans);
    if (plan?.name && !workoutByMember.has(row.member_id)) {
      workoutByMember.set(row.member_id, plan.name);
    }
  }

  const dietByMember = new Map<string, string>();
  for (const row of (dietRows ?? []) as unknown as AssignedDietJoin[]) {
    const plan = unwrapOne(row.diet_plans);
    if (plan?.name && !dietByMember.has(row.member_id)) {
      dietByMember.set(row.member_id, plan.name);
    }
  }

  const assignedMembers = ((assignments ?? []) as unknown as AssignmentJoin[])
    .map((a) => {
      const m = unwrapOne(a.gym_members);
      if (!m) return null;
      return {
        id: m.id,
        name: m.name,
        phone: m.phone ?? null,
        fitnessGoals: m.fitness_goals ?? null,
        status: m.status,
        checkedInToday: checkedInSet.has(m.id),
        activeWorkoutPlan: workoutByMember.get(m.id) ?? null,
        activeDietPlan: dietByMember.get(m.id) ?? null,
        assignedAt: a.created_at,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return NextResponse.json({
    date: istToday,
    assignedMembers,
  });
}
