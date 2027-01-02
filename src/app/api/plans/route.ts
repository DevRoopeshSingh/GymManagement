import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { getSessionContext } from '@/utils/supabase/auth';

export async function GET() {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (session.role !== 'owner' || !session.gymId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const supabase = await createClient();
  const { data: plans, error } = await supabase
    .from('plans')
    .select('id, gym_id, name, duration_days, price, features_json, created_at')
    .eq('gym_id', session.gymId)
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ plans: plans ?? [] });
}

interface PlanBody {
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

export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (session.role !== 'owner' || !session.gymId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: PlanBody;
  try {
    body = (await request.json()) as PlanBody;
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
    .insert({
      gym_id: session.gymId,
      name,
      duration_days: durationDays,
      price,
      features_json: features,
    })
    .select('id, gym_id, name, duration_days, price, features_json, created_at')
    .single();

  if (error || !plan) {
    return NextResponse.json(
      { error: error?.message ?? 'Could not create plan.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ plan }, { status: 201 });
}
