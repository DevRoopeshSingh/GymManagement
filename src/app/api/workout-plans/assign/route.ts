import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { getSessionContext } from '@/utils/supabase/auth';
import { getIstTodayDateString } from '@/utils/dates';

const UUID_REGEX = /^[0-9a-f-]{36}$/i;

interface AssignBody {
  workoutPlanId?: string;
  memberId?: string;
  notes?: string;
}

export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if ((session.role !== 'owner' && session.role !== 'trainer') || !session.gymId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: AssignBody;
  try {
    body = (await request.json()) as AssignBody;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const workoutPlanId = body.workoutPlanId?.trim() ?? '';
  const memberId = body.memberId?.trim() ?? '';
  const notes = body.notes?.trim() || null;

  if (!UUID_REGEX.test(workoutPlanId) || !UUID_REGEX.test(memberId)) {
    return NextResponse.json(
      { error: 'Valid workoutPlanId and memberId are required.' },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const [{ data: plan }, { data: member }] = await Promise.all([
    supabase
      .from('workout_plans')
      .select('id, name')
      .eq('id', workoutPlanId)
      .eq('gym_id', session.gymId)
      .maybeSingle(),
    // RLS ensures trainers only see assigned members
    supabase
      .from('gym_members')
      .select('id, name')
      .eq('id', memberId)
      .eq('gym_id', session.gymId)
      .maybeSingle(),
  ]);

  if (!plan) {
    return NextResponse.json({ error: 'Workout plan not found in your gym.' }, { status: 404 });
  }
  if (!member) {
    return NextResponse.json(
      { error: 'Member not found or not assigned to you.' },
      { status: 404 }
    );
  }

  // Deactivate previous active workout plan assignment for this member
  await supabase
    .from('assigned_workout_plans')
    .update({ is_active: false })
    .eq('gym_id', session.gymId)
    .eq('member_id', memberId)
    .eq('is_active', true);

  const { data: assignment, error } = await supabase
    .from('assigned_workout_plans')
    .insert({
      gym_id: session.gymId,
      member_id: memberId,
      workout_plan_id: workoutPlanId,
      assigned_by: session.userId,
      start_date: getIstTodayDateString(),
      is_active: true,
      notes,
    })
    .select('id, member_id, workout_plan_id, start_date, is_active')
    .single();

  if (error || !assignment) {
    return NextResponse.json(
      { error: error?.message ?? 'Could not assign workout plan.' },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      assignment,
      memberName: member.name,
      planName: plan.name,
    },
    { status: 201 }
  );
}
