import { NextResponse } from 'next/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { createClient } from '@/utils/supabase/server';
import { getRoleHomePath, hashInviteToken, type UserRole } from '@/utils/invites';

interface AcceptInviteBody {
  token?: string;
  name?: string;
  phone?: string;
  password?: string;
}

export async function POST(request: Request) {
  let body: AcceptInviteBody;
  try {
    body = (await request.json()) as AcceptInviteBody;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const rawToken = body.token?.trim() ?? '';
  const nameInput = body.name?.trim() ?? '';
  const phone = body.phone?.trim() || null;
  const password = body.password ?? '';

  if (!rawToken) {
    return NextResponse.json({ error: 'Missing invite token.' }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json(
      { error: 'Password must be at least 8 characters.' },
      { status: 400 }
    );
  }

  const tokenHash = hashInviteToken(rawToken);
  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  // Atomically claim the single-use invite; role & gym_id come ONLY from this DB row
  const { data: invite, error: claimError } = await admin
    .from('invites')
    .update({ accepted_at: nowIso })
    .eq('token_hash', tokenHash)
    .is('accepted_at', null)
    .is('revoked_at', null)
    .gt('expires_at', nowIso)
    .select('id, gym_id, email, role, member_id')
    .maybeSingle();

  if (claimError || !invite) {
    return NextResponse.json(
      { error: 'This invite link is invalid, expired, revoked, or already used.' },
      { status: 410 }
    );
  }

  const inviteRole = invite.role as UserRole;
  let createdAuthUserId: string | null = null;
  let linkedMemberId: string | null = null;

  try {
    let resolvedName = nameInput;

    if (inviteRole === 'member') {
      if (!invite.member_id) {
        throw new Error('Member invite is missing its linked member record.');
      }
      const { data: member, error: memErr } = await admin
        .from('gym_members')
        .select('id, name, phone, user_id')
        .eq('id', invite.member_id)
        .eq('gym_id', invite.gym_id)
        .maybeSingle();

      if (memErr || !member) {
        throw new Error('Linked member record no longer exists.');
      }
      if (member.user_id) {
        throw new Error('This member record is already linked to a login.');
      }
      if (!resolvedName) {
        resolvedName = member.name;
      }
    }

    if (!resolvedName) {
      throw new Error('Please enter your full name.');
    }

    // 1. Create Supabase Auth user with invite.email (never client-supplied role/gym)
    const { data: authData, error: authError } = await admin.auth.admin.createUser({
      email: invite.email,
      password,
      email_confirm: true,
    });

    if (authError || !authData.user) {
      throw new Error(authError?.message ?? 'Could not create user account.');
    }

    createdAuthUserId = authData.user.id;

    // 2. Insert public.users with role strictly from invite record
    const { error: userError } = await admin.from('users').insert({
      id: createdAuthUserId,
      role: inviteRole,
      name: resolvedName,
      email: invite.email,
      phone,
    });

    if (userError) {
      throw new Error(
        userError.code === '23505'
          ? 'An account with this phone number or email already exists.'
          : userError.message
      );
    }

    // 3. Link gym_staff (trainer) OR existing gym_members record (member)
    if (inviteRole === 'trainer') {
      const { error: staffError } = await admin.from('gym_staff').insert({
        gym_id: invite.gym_id,
        user_id: createdAuthUserId,
        role: 'trainer',
        status: 'active',
      });
      if (staffError) {
        throw new Error(staffError.message);
      }
    } else if (inviteRole === 'member' && invite.member_id) {
      // Trigger sync_member_user_id_on_link automatically updates existing memberships/attendance
      const { data: updatedMember, error: linkError } = await admin
        .from('gym_members')
        .update({ user_id: createdAuthUserId })
        .eq('id', invite.member_id)
        .eq('gym_id', invite.gym_id)
        .is('user_id', null)
        .select('id')
        .maybeSingle();

      if (linkError || !updatedMember) {
        throw new Error('Could not link login to the existing member record.');
      }
      linkedMemberId = updatedMember.id;
    }

    // 4. Record who accepted the invite
    await admin
      .from('invites')
      .update({ accepted_by_user_id: createdAuthUserId })
      .eq('id', invite.id);

    // 5. Sign in the newly created user so cookies are set immediately
    const supabase = await createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: invite.email,
      password,
    });

    const redirectTo = getRoleHomePath(inviteRole);
    if (signInError) {
      return NextResponse.json(
        { redirectTo: '/login', message: 'Account created. Please log in.' },
        { status: 201 }
      );
    }

    return NextResponse.json({ redirectTo }, { status: 201 });
  } catch (err) {
    // Roll back cleanly so the invite remains usable if something failed
    if (linkedMemberId) {
      await admin
        .from('gym_members')
        .update({ user_id: null })
        .eq('id', linkedMemberId)
        .eq('user_id', createdAuthUserId);
    }
    if (createdAuthUserId) {
      await admin.from('users').delete().eq('id', createdAuthUserId);
      await admin.auth.admin.deleteUser(createdAuthUserId);
    }
    await admin
      .from('invites')
      .update({ accepted_at: null, accepted_by_user_id: null })
      .eq('id', invite.id);

    const message = err instanceof Error ? err.message : 'Could not accept invite.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
