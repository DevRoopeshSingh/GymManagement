'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Dumbbell, Menu, X, LogOut } from 'lucide-react';
import { Button } from '../ui/Button';
import { ThemeToggle } from './ThemeToggle';
import { getRoleHomePath, type UserRole } from '@/utils/roles';
import styles from './Navbar.module.css';

interface NavLink {
  href: string;
  label: string;
  exact?: boolean;
}

const LINKS_BY_ROLE: Record<UserRole, NavLink[]> = {
  owner: [
    { href: '/dashboard', label: 'Dashboard', exact: true },
    { href: '/members', label: 'Members' },
    { href: '/plans', label: 'Plans' },
    { href: '/attendance', label: 'Attendance' },
    { href: '/workout-plans', label: 'Workouts' },
    { href: '/diet-plans', label: 'Diets' },
    { href: '/invites', label: 'Invites' },
  ],
  trainer: [
    { href: '/trainer', label: 'Dashboard', exact: true },
    { href: '/workout-plans', label: 'Workouts' },
    { href: '/diet-plans', label: 'Diets' },
  ],
  member: [
    { href: '/member', label: 'Dashboard', exact: true },
    { href: '/member/workouts', label: 'Workouts' },
    { href: '/member/diet', label: 'Diet' },
    { href: '/member/progress', label: 'Progress' },
  ],
};

function isNavItemActive(pathname: string, item: NavLink): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

interface NavbarClientProps {
  user: {
    name: string;
    role: UserRole;
  } | null;
}

export function NavbarClient({ user }: NavbarClientProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const isLoginPage = pathname === '/login';
  const isSignupPage = pathname === '/signup';
  const navLinks = user ? LINKS_BY_ROLE[user.role] : [];
  const logoHref = user ? getRoleHomePath(user.role) : '/';

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setMobileOpen(false);
      setLoggingOut(false);
      router.push('/login');
      router.refresh();
    }
  };

  return (
    <>
      <nav className={styles.navbar}>
        <Link href={logoHref} className={styles.logo} onClick={() => setMobileOpen(false)}>
          <span className={styles.logoMark}>
            <Dumbbell size={18} />
          </span>
          <span>FitGym</span>
        </Link>

        {navLinks.length > 0 && (
          <div className={styles.links}>
            {navLinks.map((item) => {
              const active = isNavItemActive(pathname, item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`${styles.link} ${active ? styles.linkActive : ''}`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        )}

        <div className={styles.actions}>
          <ThemeToggle />
          {user ? (
            <>
              <span className={styles.actionDivider} aria-hidden="true" />
              <div className={styles.userGroup}>
                <span className={styles.roleBadge}>{user.role}</span>
                <span className={styles.userName}>{user.name}</span>
              </div>
              <span className={styles.actionDivider} aria-hidden="true" />
              <Button
                variant="ghost"
                className={styles.logoutBtn}
                onClick={handleLogout}
                disabled={loggingOut}
              >
                <LogOut size={15} />
                <span>{loggingOut ? 'Signing out...' : 'Log out'}</span>
              </Button>
            </>
          ) : (
            <>
              {!isLoginPage && (
                <Link href="/login" className={`${styles.navBtn} ${styles.navBtnGhost}`}>
                  Log in
                </Link>
              )}
              {!isSignupPage && (
                <Link href="/signup" className={`${styles.navBtn} ${styles.navBtnPrimary}`}>
                  Register Gym
                </Link>
              )}
            </>
          )}
        </div>

        <button
          type="button"
          className={styles.mobileToggle}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </nav>

      {mobileOpen && (
        <div className={styles.mobileMenu}>
          {navLinks.length > 0 && (
            <div className={styles.mobileLinks}>
              {navLinks.map((item) => {
                const active = isNavItemActive(pathname, item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`${styles.mobileLink} ${active ? styles.mobileLinkActive : ''}`}
                    onClick={() => setMobileOpen(false)}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
          )}

          <div className={styles.mobileFooter}>
            <div className={styles.mobileIdentity}>
              <ThemeToggle />
              {user && (
                <>
                  <span className={styles.actionDivider} aria-hidden="true" />
                  <span className={styles.roleBadge}>{user.role}</span>
                  <span className={styles.mobileUserName}>{user.name}</span>
                </>
              )}
            </div>
            {user ? (
              <Button
                variant="secondary"
                className={styles.mobileLogoutBtn}
                onClick={handleLogout}
                disabled={loggingOut}
              >
                <LogOut size={14} />
                <span>{loggingOut ? 'Signing out...' : 'Log out'}</span>
              </Button>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                {!isLoginPage && (
                  <Link
                    href="/login"
                    className={`${styles.navBtn} ${styles.navBtnGhost}`}
                    onClick={() => setMobileOpen(false)}
                  >
                    Log in
                  </Link>
                )}
                {!isSignupPage && (
                  <Link
                    href="/signup"
                    className={`${styles.navBtn} ${styles.navBtnPrimary}`}
                    onClick={() => setMobileOpen(false)}
                  >
                    Register Gym
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
