import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { getRoleHomePath, getSafeRedirectPath, type UserRole } from '@/utils/invites';

interface LoginBody {
  email?: string;
  password?: string;
  next?: string;
}

export async function POST(request: Request) {
  let body: LoginBody;
  try {
    body = (await request.json()) as LoginBody;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const email = body.email?.trim().toLowerCase() ?? '';
  const password = body.password ?? '';

  if (!email || !password) {
    return NextResponse.json({ error: 'Please enter email and password.' }, { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error || !data.user) {
    return NextResponse.json(
      { error: error?.message ?? 'Invalid email or password.' },
      { status: 401 }
    );
  }

  // Always resolve role from public.users — never trust user_metadata
  const { data: profile, error: profileError } = await supabase
    .from('users')
    .select('role')
    .eq('id', data.user.id)
    .single();

  if (profileError || !profile) {
    await supabase.auth.signOut();
    return NextResponse.json(
      { error: 'Account profile not found. Please contact your gym owner.' },
      { status: 403 }
    );
  }

  const role = profile.role as UserRole;
  const fallback = getRoleHomePath(role);
  const nextPath = getSafeRedirectPath(body.next, fallback);

  // Only honor ?next if it matches the user's role area
  const allowNext =
    (role === 'owner' && !nextPath.startsWith('/member') && !nextPath.startsWith('/trainer')) ||
    (role === 'trainer' &&
      (nextPath.startsWith('/trainer') ||
        nextPath.startsWith('/workout-plans') ||
        nextPath.startsWith('/diet-plans'))) ||
    (role === 'member' && nextPath.startsWith('/member'));

  return NextResponse.json({ redirectTo: allowNext ? nextPath : fallback });
}
