import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { getSessionContext } from '@/utils/supabase/auth';

const UUID_REGEX = /^[0-9a-f-]{36}$/i;

interface UpdatePlanBody {
  name?: string;
  durationDays?: number | string;
  price?: number | string;
  features?: string[] | string;
}

function normalizeFeatures(input: string[] | string | undefined): string[] {
  if (Array.isArray(input)) {
    return input.map((f) => String(f).trim()).filter(Boolean);
  }
  if (typeof input === 'string') {
    return input
      .split('\n')
      .map((f) => f.trim())
      .filter(Boolean);
  }
  return [];
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (session.role !== 'owner' || !session.gymId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  if (!id || !UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid plan id.' }, { status: 400 });
  }

  let body: UpdatePlanBody;
  try {
    body = (await request.json()) as UpdatePlanBody;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const name = body.name?.trim() ?? '';
  const durationDays = Number(body.durationDays);
  const price = Number(body.price);
  const features = normalizeFeatures(body.features);

  if (!name) {
    return NextResponse.json({ error: 'Plan name is required.' }, { status: 400 });
  }
  if (!Number.isInteger(durationDays) || durationDays <= 0) {
    return NextResponse.json(
      { error: 'Duration must be a whole number greater than zero.' },
      { status: 400 }
    );
  }
  if (!Number.isFinite(price) || price < 0) {
    return NextResponse.json(
      { error: 'Price must be zero or greater.' },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data: plan, error } = await supabase
    .from('plans')
    .update({
      name,
      duration_days: durationDays,
      price,
      features_json: features,
    })
    .eq('id', id)
    .eq('gym_id', session.gymId)
    .select('id, gym_id, name, duration_days, price, features_json, created_at')
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!plan) {
    return NextResponse.json({ error: 'Plan not found in your gym.' }, { status: 404 });
  }

  return NextResponse.json({ plan });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (session.role !== 'owner' || !session.gymId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  if (!id || !UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid plan id.' }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: deleted, error } = await supabase
    .from('plans')
    .delete()
    .eq('id', id)
    .eq('gym_id', session.gymId)
    .select('id')
    .maybeSingle();

  if (error) {
    // Foreign-key restriction when active/historical memberships reference this plan
    if (error.code === '23503') {
      return NextResponse.json(
        {
          error:
            'This plan is currently linked to existing memberships and cannot be deleted.',
        },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!deleted) {
    return NextResponse.json({ error: 'Plan not found in your gym.' }, { status: 404 });
  }

  return NextResponse.json({ deletedId: deleted.id });
}
