'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Search } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { getButtonClasses } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { formatDisplayDate } from '@/utils/dates';
import styles from './members.module.css';

interface MemberRow {
  id: string;
  name: string;
  avatarUrl?: string | null;
  phone: string;
  email: string | null;
  planName: string;
  status: string;
  joinedAt: string;
}

export default function MembersList() {
  const [allMembers, setAllMembers] = useState<MemberRow[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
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

  const counts = useMemo(() => {
    const active = allMembers.filter((m) => m.status === 'active').length;
    return { all: allMembers.length, active, inactive: allMembers.length - active };
  }, [allMembers]);

  const members = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allMembers.filter((m) => {
      if (statusFilter === 'active' && m.status !== 'active') return false;
      if (statusFilter === 'inactive' && m.status === 'active') return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        m.planName.toLowerCase().includes(q)
      );
    });
  }, [allMembers, searchTerm, statusFilter]);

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
          <div className={styles.heroMeta}>
            <h1 className={styles.title}>Members</h1>
            <Badge tone="accent">{loading ? '—' : `${allMembers.length} total`}</Badge>
          </div>
          <Link href="/members/new" className={getButtonClasses({ variant: 'primary' })}>
            Add Member
          </Link>
        </div>
      </header>

      <div className={styles.controls}>
        <div className={styles.search}>
          <Search size={15} className={styles.searchIcon} aria-hidden="true" />
          <Input
            placeholder="Search by name, phone, or plan..."
            aria-label="Search members"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className={styles.searchInput}
          />
        </div>
        <div className={styles.filterPills} role="group" aria-label="Filter members by status">
          {(
            [
              { key: 'all', label: 'All' },
              { key: 'active', label: 'Active' },
              { key: 'inactive', label: 'Inactive' },
            ] as const
          ).map(({ key, label }) => {
            const active = statusFilter === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                className={`${styles.filterPill} ${active ? styles.filterPillActive : ''}`}
                onClick={() => setStatusFilter(key)}
              >
                <span>{label}</span>
                <span className={styles.filterCount}>{counts[key]}</span>
              </button>
            );
          })}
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
                  <td className={styles.td}>
                    <div className={styles.memberCell}>
                      <Avatar name={member.name} src={member.avatarUrl} size="sm" />
                      <span className={styles.memberName}>{member.name}</span>
                    </div>
                  </td>
                  <td className={styles.td}>{member.phone}</td>
                  <td className={styles.td}>{member.planName}</td>
                  <td className={styles.td}>
                    <Badge tone={member.status === 'active' ? 'success' : 'danger'} dot>
                      {member.status.charAt(0).toUpperCase() + member.status.slice(1)}
                    </Badge>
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
