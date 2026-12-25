import { NextResponse } from 'next/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { hashInviteToken } from '@/utils/invites';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawToken = searchParams.get('token')?.trim() ?? '';

  if (!rawToken) {
    return NextResponse.json({ valid: false, reason: 'Missing invite token.' }, { status: 400 });
  }

  const tokenHash = hashInviteToken(rawToken);
  const admin = createAdminClient();

  const { data: invite, error } = await admin
    .from('invites')
    .select('gym_id, email, role, member_id, expires_at, accepted_at, revoked_at')
    .eq('token_hash', tokenHash)
    .maybeSingle();

  if (error || !invite) {
    return NextResponse.json({ valid: false, reason: 'Invite link is invalid.' }, { status: 404 });
  }
  if (invite.revoked_at) {
    return NextResponse.json(
      { valid: false, reason: 'This invite link has been revoked.' },
      { status: 410 }
    );
  }
  if (invite.accepted_at) {
    return NextResponse.json(
      { valid: false, reason: 'This invite link has already been used.' },
      { status: 410 }
    );
  }
  if (new Date(invite.expires_at).getTime() <= Date.now()) {
    return NextResponse.json(
      { valid: false, reason: 'This invite link has expired.' },
      { status: 410 }
    );
  }

  const { data: gym } = await admin
    .from('gym_profiles')
    .select('name')
    .eq('gym_id', invite.gym_id)
    .maybeSingle();

  let memberName: string | null = null;
  if (invite.member_id) {
    const { data: member } = await admin
      .from('gym_members')
      .select('name')
      .eq('id', invite.member_id)
      .maybeSingle();
    memberName = member?.name ?? null;
  }

  return NextResponse.json({
    valid: true,
    gymName: gym?.name ?? 'Your Gym',
    role: invite.role,
    email: invite.email,
    memberName,
    expiresAt: invite.expires_at,
  });
}
