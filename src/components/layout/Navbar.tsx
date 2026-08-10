import React from 'react';
import Link from 'next/link';
import { Dumbbell } from 'lucide-react';
import { Button } from '../ui/Button';
import styles from './Navbar.module.css';

export function Navbar() {
  return (
    <nav className={styles.navbar}>
      <Link href="/" className={styles.logo}>
        <Dumbbell size={24} />
        <span>FitGym</span>
      </Link>
      
      <div className={styles.links}>
        <Link href="/dashboard" className={styles.link}>Dashboard</Link>
        <Link href="/members" className={styles.link}>Members</Link>
        <Link href="/plans" className={styles.link}>Plans</Link>
      </div>

      <div className={styles.actions}>
        <Link href="/login">
          <Button variant="ghost">Log in</Button>
        </Link>
        <Link href="/signup">
          <Button variant="primary">Sign up</Button>
        </Link>
      </div>
    </nav>
  );
}
