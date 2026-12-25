import { NextResponse } from 'next/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { createClient } from '@/utils/supabase/server';

interface SignupOwnerBody {
  name?: string;
  email?: string;
  phone?: string;
  password?: string;
  gymName?: string;
  address?: string;
}

export async function POST(request: Request) {
  let body: SignupOwnerBody;
  try {
    body = (await request.json()) as SignupOwnerBody;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const name = body.name?.trim() ?? '';
  const email = body.email?.trim().toLowerCase() ?? '';
  const phone = body.phone?.trim() || null;
  const password = body.password ?? '';
  const gymName = body.gymName?.trim() ?? '';
  const address = body.address?.trim() ?? '';

  if (!name || !email || !password || !gymName || !address) {
    return NextResponse.json(
      { error: 'Please fill in all required fields.' },
      { status: 400 }
    );
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json(
      { error: 'Password must be at least 8 characters.' },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  let createdAuthUserId: string | null = null;
  let createdGymId: string | null = null;

  try {
    // 1. Create Supabase Auth user (role & gym are stored strictly in public DB tables)
    const { data: authData, error: authError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (authError || !authData.user) {
      const status = authError?.message?.toLowerCase().includes('already') ? 409 : 400;
      return NextResponse.json(
        { error: authError?.message ?? 'Could not create account.' },
        { status }
      );
    }

    createdAuthUserId = authData.user.id;

    // 2. Insert public.users row as owner (never editable by the user)
    const { error: userError } = await admin.from('users').insert({
      id: createdAuthUserId,
      role: 'owner',
      name,
      email,
      phone,
    });

    if (userError) {
      throw new Error(
        userError.code === '23505'
          ? 'An account with this phone number or email already exists.'
          : userError.message
      );
    }

    // 3. Create gym profile with Asia/Kolkata timezone
    const { data: gym, error: gymError } = await admin
      .from('gym_profiles')
      .insert({
        owner_user_id: createdAuthUserId,
        name: gymName,
        address,
        timezone: 'Asia/Kolkata',
        currency: 'INR',
      })
      .select('gym_id')
      .single();

    if (gymError || !gym) {
      throw new Error(gymError?.message ?? 'Could not create gym profile.');
    }

    createdGymId = gym.gym_id;

    // 4. Register owner in gym_staff
    const { error: staffError } = await admin.from('gym_staff').insert({
      gym_id: createdGymId,
      user_id: createdAuthUserId,
      role: 'owner',
      status: 'active',
    });

    if (staffError) {
      throw new Error(staffError.message);
    }

    // 5. Sign the new owner in so session cookies are set immediately
    const supabase = await createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      return NextResponse.json(
        { redirectTo: '/login', message: 'Account created. Please log in.' },
        { status: 201 }
      );
    }

    return NextResponse.json({ redirectTo: '/dashboard' }, { status: 201 });
  } catch (err) {
    // Roll back any partially created records
    if (createdGymId) {
      await admin.from('gym_profiles').delete().eq('gym_id', createdGymId);
    }
    if (createdAuthUserId) {
      await admin.from('users').delete().eq('id', createdAuthUserId);
      await admin.auth.admin.deleteUser(createdAuthUserId);
    }

    const message = err instanceof Error ? err.message : 'Signup failed. Please try again.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
