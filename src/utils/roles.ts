export type UserRole = 'owner' | 'trainer' | 'member';

export function getRoleHomePath(role: UserRole): string {
  switch (role) {
    case 'owner':
      return '/dashboard';
    case 'trainer':
      return '/trainer';
    case 'member':
      return '/member';
  }
}

export function getSafeRedirectPath(
  nextPath: string | null | undefined,
  fallback: string
): string {
  if (!nextPath || !nextPath.startsWith('/') || nextPath.startsWith('//')) {
    return fallback;
  }
  return nextPath;
}
