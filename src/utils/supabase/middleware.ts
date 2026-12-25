import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { getSupabaseEnv, hasSupabaseEnv } from './env';
import { getRoleHomePath, type UserRole } from '@/utils/roles';

const OWNER_PREFIXES = ['/dashboard', '/members', '/plans', '/attendance', '/invites', '/trainers', '/payments'];
const STAFF_PREFIXES = ['/workout-plans', '/diet-plans'];
const TRAINER_PREFIXES = ['/trainer'];
const MEMBER_PREFIXES = ['/member'];

function matchesPrefix(pathname: string, prefixes: string[]): boolean {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function isPublicPath(pathname: string): boolean {
  if (pathname === '/' || pathname === '/login' || pathname === '/signup') return true;
  if (pathname.startsWith('/invite/')) return true;
  if (pathname.startsWith('/api/auth/')) return true;
  if (pathname === '/api/invites/preview' || pathname === '/api/invites/accept') return true;
  return false;
}

function isProtectedApi(pathname: string): boolean {
  return pathname.startsWith('/api/') && !isPublicPath(pathname);
}

function redirectWithCookies(request: NextRequest, target: string, baseResponse: NextResponse) {
  const url = request.nextUrl.clone();
  const parsed = new URL(target, url.origin);
  url.pathname = parsed.pathname;
  url.search = parsed.search;
  const response = NextResponse.redirect(url);
  baseResponse.cookies.getAll().forEach((cookie) => {
    response.cookies.set(cookie);
  });
  return response;
}

export async function updateSession(request: NextRequest) {
  const { pathname } = request.nextUrl;
  let supabaseResponse = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  // Fail closed when Supabase env vars are missing — never bypass protection
  if (!hasSupabaseEnv()) {
    if (isProtectedApi(pathname)) {
      return NextResponse.json(
        { error: 'Authentication service is not configured.' },
        { status: 503 }
      );
    }
    if (!isPublicPath(pathname)) {
      return redirectWithCookies(request, '/login?error=config', supabaseResponse);
    }
    return supabaseResponse;
  }

  const { url, publishableKey } = getSupabaseEnv();

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const publicRoute = isPublicPath(pathname);

  // Unauthenticated access
  if (!user) {
    if (isProtectedApi(pathname)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!publicRoute) {
      const nextParam = encodeURIComponent(pathname + request.nextUrl.search);
      return redirectWithCookies(request, `/login?next=${nextParam}`, supabaseResponse);
    }
    return supabaseResponse;
  }

  // Always resolve role from public.users (never user_metadata)
  const { data: profile } = await supabase
    .from('users')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  const role = (profile?.role as UserRole | undefined) ?? null;

  // Authenticated user with no public.users row cannot access protected routes
  if (!role) {
    if (isProtectedApi(pathname)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    if (!publicRoute) {
      return redirectWithCookies(request, '/login?error=profile', supabaseResponse);
    }
    return supabaseResponse;
  }

  const homePath = getRoleHomePath(role);

  // Keep signed-in users out of login/signup pages
  if (pathname === '/login' || pathname === '/signup') {
    return redirectWithCookies(request, homePath, supabaseResponse);
  }

  // Enforce role boundaries on app pages (API routes also verify roles independently)
  if (!pathname.startsWith('/api/')) {
    if (matchesPrefix(pathname, OWNER_PREFIXES) && role !== 'owner') {
      return redirectWithCookies(request, homePath, supabaseResponse);
    }
    if (matchesPrefix(pathname, STAFF_PREFIXES) && role !== 'owner' && role !== 'trainer') {
      return redirectWithCookies(request, homePath, supabaseResponse);
    }
    if (matchesPrefix(pathname, TRAINER_PREFIXES) && role !== 'trainer') {
      return redirectWithCookies(request, homePath, supabaseResponse);
    }
    if (matchesPrefix(pathname, MEMBER_PREFIXES) && role !== 'member') {
      return redirectWithCookies(request, homePath, supabaseResponse);
    }
  }

  return supabaseResponse;
}
