import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { getSessionContext } from '@/utils/supabase/auth';
import { DEFAULT_INVITE_EXPIRY_DAYS, generateInviteToken } from '@/utils/invites';

export async function GET() {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (session.role !== 'owner' || !session.gymId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const supabase = await createClient();
  const [{ data: invites, error: invError }, { data: unlinkedMembers, error: memError }] =
    await Promise.all([
      supabase
        .from('invites')
        .select('id, email, role, member_id, expires_at, accepted_at, revoked_at, created_at')
        .eq('gym_id', session.gymId)
        .order('created_at', { ascending: false }),
      supabase
        .from('gym_members')
        .select('id, name, email, phone')
        .eq('gym_id', session.gymId)
        .is('user_id', null)
        .order('name', { ascending: true }),
    ]);

  if (invError) {
    return NextResponse.json({ error: invError.message }, { status: 500 });
  }
  if (memError) {
    return NextResponse.json({ error: memError.message }, { status: 500 });
  }

  const memberNameById = new Map<string, string>();
  for (const m of unlinkedMembers ?? []) {
    memberNameById.set(m.id, m.name);
  }

  // Also fetch names for any already-linked members referenced by accepted invites
  const linkedMemberIds = (invites ?? [])
    .map((inv) => inv.member_id)
    .filter((id): id is string => Boolean(id) && !memberNameById.has(id!));

  if (linkedMemberIds.length > 0) {
    const { data: linked } = await supabase
      .from('gym_members')
      .select('id, name')
      .eq('gym_id', session.gymId)
      .in('id', linkedMemberIds);
    for (const m of linked ?? []) {
      memberNameById.set(m.id, m.name);
    }
  }

  const enrichedInvites = (invites ?? []).map((inv) => ({
    ...inv,
    member_name: inv.member_id ? memberNameById.get(inv.member_id) ?? null : null,
  }));

  return NextResponse.json({
    invites: enrichedInvites,
    unlinkedMembers: unlinkedMembers ?? [],
  });
}

interface CreateInviteBody {
  email?: string;
  role?: 'trainer' | 'member';
  memberId?: string;
  expiresInDays?: number;
}

export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (session.role !== 'owner' || !session.gymId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: CreateInviteBody;
  try {
    body = (await request.json()) as CreateInviteBody;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const email = body.email?.trim().toLowerCase() ?? '';
  const role = body.role;
  const memberId = body.memberId?.trim() || null;
  const rawDays = Number(body.expiresInDays ?? DEFAULT_INVITE_EXPIRY_DAYS);
  const expiresInDays = Number.isFinite(rawDays)
    ? Math.min(30, Math.max(1, Math.floor(rawDays)))
    : DEFAULT_INVITE_EXPIRY_DAYS;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
  }
  if (role !== 'trainer' && role !== 'member') {
    return NextResponse.json({ error: 'Invite role must be trainer or member.' }, { status: 400 });
  }
  if (role === 'member' && !memberId) {
    return NextResponse.json(
      { error: 'Please select an existing member record to link this invite to.' },
      { status: 400 }
    );
  }
  if (role === 'trainer' && memberId) {
    return NextResponse.json(
      { error: 'Trainer invites cannot be linked to a member record.' },
      { status: 400 }
    );
  }

  const supabase = await createClient();

  if (role === 'member' && memberId) {
    const { data: member, error: memError } = await supabase
      .from('gym_members')
      .select('id, gym_id, user_id')
      .eq('id', memberId)
      .eq('gym_id', session.gymId)
      .maybeSingle();

    if (memError || !member) {
      return NextResponse.json({ error: 'Member record not found in your gym.' }, { status: 404 });
    }
    if (member.user_id) {
      return NextResponse.json(
        { error: 'This member already has a linked login account.' },
        { status: 409 }
      );
    }
  }

  const { rawToken, tokenHash } = generateInviteToken();
  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString();

  const { data: invite, error } = await supabase
    .from('invites')
    .insert({
      gym_id: session.gymId,
      email,
      role,
      member_id: role === 'member' ? memberId : null,
      token_hash: tokenHash,
      expires_at: expiresAt,
      created_by: session.userId,
    })
    .select('id, email, role, member_id, expires_at, accepted_at, revoked_at, created_at')
    .single();

  if (error || !invite) {
    return NextResponse.json(
      { error: error?.message ?? 'Could not create invite.' },
      { status: 500 }
    );
  }

  const origin = new URL(request.url).origin;
  const inviteUrl = `${origin}/invite/${rawToken}`;

  return NextResponse.json({ invite, inviteUrl }, { status: 201 });
}
