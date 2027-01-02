'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { IST_TIMEZONE } from '@/utils/dates';
import styles from './attendance.module.css';

interface AttendanceMember {
  id: string;
  name: string;
  phone: string;
  planName: string;
  isPresent: boolean;
  checkInAt: string | null;
}

function formatHeaderDate(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).toLocaleDateString('en-GB', {
    timeZone: IST_TIMEZONE,
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export default function Attendance() {
  const [members, setMembers] = useState<AttendanceMember[]>([]);
  const [istDate, setIstDate] = useState('');
  const [canMark, setCanMark] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pendingIds, setPendingIds] = useState<Record<string, boolean>>({});

  const loadAttendance = useCallback(async () => {
    setError('');
    try {
      const res = await fetch('/api/attendance', { cache: 'no-store' });
      const data = (await res.json()) as {
        date?: string;
        canMark?: boolean;
        members?: AttendanceMember[];
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? 'Could not load attendance.');
        return;
      }
      setIstDate(data.date ?? '');
      setCanMark(Boolean(data.canMark));
      setMembers(data.members ?? []);
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const res = await fetch('/api/attendance', { cache: 'no-store' });
        const data = (await res.json()) as {
          date?: string;
          canMark?: boolean;
          members?: AttendanceMember[];
          error?: string;
        };
        if (!active) return;
        if (!res.ok) {
          setError(data.error ?? 'Could not load attendance.');
          return;
        }
        setIstDate(data.date ?? '');
        setCanMark(Boolean(data.canMark));
        setMembers(data.members ?? []);
      } catch {
        if (active) setError('Unable to reach server. Please try again.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, []);

  const filteredMembers = members.filter(
    (m) =>
      m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.phone.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const toggleAttendance = async (member: AttendanceMember) => {
    if (!canMark || pendingIds[member.id]) return;
    setError('');
    setPendingIds((prev) => ({ ...prev, [member.id]: true }));

    try {
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memberId: member.id,
          present: !member.isPresent,
        }),
      });
      const data = (await res.json()) as {
        isPresent?: boolean;
        checkInAt?: string | null;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? 'Could not update attendance.');
        return;
      }

      setMembers((prev) =>
        prev.map((m) =>
          m.id === member.id
            ? {
                ...m,
                isPresent: Boolean(data.isPresent),
                checkInAt: data.checkInAt ?? null,
              }
            : m
        )
      );
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setPendingIds((prev) => {
        const next = { ...prev };
        delete next[member.id];
        return next;
      });
    }
  };

  return (
    <div className={styles.container}>
      <header className={styles.heroBanner}>
        <Image
          src="/images/gym-reception.jpg"
          alt="Gym check-in reception desk"
          fill
          sizes="(max-width: 860px) 100vw, 860px"
          className={styles.heroBannerImg}
        />
        <div className={styles.heroBannerScrim} aria-hidden="true" />
        <div className={styles.heroBannerContent}>
          <h1 className={styles.title}>Mark Attendance</h1>
          <p className={styles.subText}>
            {istDate ? formatHeaderDate(istDate) : 'Loading date...'}
          </p>
        </div>
      </header>

      <div className={styles.card}>
        {error && (
          <div
            role="alert"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '1rem',
              marginBottom: '1rem',
              padding: '0.75rem 0.9rem',
              borderRadius: 'var(--radius-md)',
              backgroundColor: 'var(--danger-bg)',
              border: '1px solid var(--danger-border)',
              color: 'var(--danger-text)',
              fontSize: '0.86rem',
            }}
          >
            <span>{error}</span>
            <Button type="button" variant="secondary" onClick={() => void loadAttendance()}>
              Retry
            </Button>
          </div>
        )}

        <div className={styles.searchSection}>
          <div className={styles.searchInput}>
            <Input
              placeholder="Search member by name..."
              aria-label="Search members"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        <div className={styles.list}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: 'var(--spacing-4)', color: 'var(--text-secondary)' }}>
              Loading today&apos;s attendance...
            </div>
          ) : (
            filteredMembers.map((member) => {
              const busy = Boolean(pendingIds[member.id]);
              return (
                <div
                  key={member.id}
                  className={styles.memberItem}
                  data-member-id={member.id}
                >
                  <div className={styles.memberInfo}>
                    <span className={styles.memberName}>{member.name}</span>
                    <span className={styles.memberPlan}>{member.planName}</span>
                  </div>

                  <div>
                    {member.isPresent ? (
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={!canMark || busy}
                        onClick={() => void toggleAttendance(member)}
                        style={{ color: 'var(--success)' }}
                      >
                        {busy ? 'Saving...' : '✓ Marked Present'}
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={!canMark || busy}
                        onClick={() => void toggleAttendance(member)}
                      >
                        {busy ? 'Saving...' : 'Mark Present'}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
          {!loading && filteredMembers.length === 0 && (
            <div style={{ textAlign: 'center', padding: 'var(--spacing-4)', color: 'var(--text-secondary)' }}>
              No members found.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
