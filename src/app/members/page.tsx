'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { getButtonClasses } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { formatDisplayDate } from '@/utils/dates';
import styles from './members.module.css';

interface MemberRow {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  planName: string;
  status: string;
  joinedAt: string;
}

export default function MembersList() {
  const [allMembers, setAllMembers] = useState<MemberRow[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch('/api/members', { cache: 'no-store' });
        const data = (await res.json()) as { members?: MemberRow[]; error?: string };
        if (!active) return;
        if (!res.ok) {
          setError(data.error ?? 'Failed to load members.');
          return;
        }
        setAllMembers(data.members ?? []);
      } catch {
        if (active) setError('Unable to reach server.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const members = allMembers.filter(
    (m) =>
      m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.phone.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className={styles.container}>
      <header className={styles.heroBanner}>
        <Image
          src="/images/coaching-floor.jpg"
          alt="Trainer and member on the gym floor"
          fill
          sizes="(max-width: 1200px) 100vw, 1200px"
          className={styles.heroBannerImg}
        />
        <div className={styles.heroBannerScrim} aria-hidden="true" />
        <div className={styles.heroBannerContent}>
          <h1 className={styles.title}>Members</h1>
          <Link href="/members/new" className={getButtonClasses({ variant: 'primary' })}>
            Add Member
          </Link>
        </div>
      </header>

      <div className={styles.controls}>
        <div className={styles.search}>
          <Input
            placeholder="Search by name or phone..."
            aria-label="Search members"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {error && (
        <p
          role="alert"
          style={{
            marginBottom: '1rem',
            padding: '0.75rem 1rem',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--danger-bg)',
            border: '1px solid var(--danger-border)',
            color: 'var(--danger-text)',
            fontSize: '0.88rem',
          }}
        >
          {error}
        </p>
      )}

      <div className={styles.tableContainer}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.th}>Name</th>
              <th className={styles.th}>Phone</th>
              <th className={styles.th}>Current Plan</th>
              <th className={styles.th}>Status</th>
              <th className={styles.th}>Joined Date</th>
              <th className={styles.th}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className={styles.td} style={{ textAlign: 'center', padding: '2rem' }}>
                  Loading members...
                </td>
              </tr>
            ) : (
              members.map((member) => (
                <tr key={member.id} className={styles.tr}>
                  <td className={styles.td}>{member.name}</td>
                  <td className={styles.td}>{member.phone}</td>
                  <td className={styles.td}>{member.planName}</td>
                  <td className={styles.td}>
                    <span
                      className={`${styles.badge} ${
                        member.status === 'active' ? styles.badgeActive : styles.badgeExpired
                      }`}
                    >
                      {member.status.charAt(0).toUpperCase() + member.status.slice(1)}
                    </span>
                  </td>
                  <td className={styles.td}>{formatDisplayDate(member.joinedAt)}</td>
                  <td className={styles.td}>
                    <Link href={`/members/${member.id}`} className={styles.actionBtn}>
                      View Profile
                    </Link>
                  </td>
                </tr>
              ))
            )}
            {!loading && members.length === 0 && (
              <tr>
                <td colSpan={6} className={styles.td} style={{ textAlign: 'center', padding: '2rem' }}>
                  No members found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
