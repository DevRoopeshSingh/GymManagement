'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import styles from './trainer.module.css';

interface AssignedMember {
  id: string;
  name: string;
  phone: string | null;
  fitnessGoals: string | null;
  status: string;
  checkedInToday: boolean;
  activeWorkoutPlan: string | null;
  activeDietPlan: string | null;
  assignedAt: string;
}

export function AssignedMembersCard() {
  const [members, setMembers] = useState<AssignedMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAssigned = useCallback(async () => {
    setError('');
    try {
      const res = await fetch('/api/trainer', { cache: 'no-store' });
      const data = (await res.json()) as {
        assignedMembers?: AssignedMember[];
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? 'Could not load assigned members.');
        return;
      }
      setMembers(data.assignedMembers ?? []);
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
        const res = await fetch('/api/trainer', { cache: 'no-store' });
        const data = (await res.json()) as {
          assignedMembers?: AssignedMember[];
          error?: string;
        };
        if (!active) return;
        if (!res.ok) {
          setError(data.error ?? 'Could not load assigned members.');
          return;
        }
        setMembers(data.assignedMembers ?? []);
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

  return (
    <Card className={styles.assignedCard}>
      <CardHeader>
        <CardTitle>Assigned Members</CardTitle>
        <CardDescription>
          Members currently assigned to you for coaching and today&apos;s check-in status (IST).
        </CardDescription>
      </CardHeader>
      <CardContent>
        {error && (
          <div className={styles.errorBanner} role="alert">
            <span>{error}</span>
            <Button type="button" variant="secondary" onClick={() => void loadAssigned()}>
              Retry
            </Button>
          </div>
        )}

        {loading ? (
          <p className={styles.stateText}>Loading assigned members...</p>
        ) : members.length === 0 ? (
          <p className={styles.stateText}>
            No members assigned to you yet. Ask your gym owner to assign members.
          </p>
        ) : (
          <div className={styles.memberList}>
            {members.map((member) => (
              <div
                key={member.id}
                className={styles.memberRow}
                data-assigned-member-id={member.id}
              >
                <div className={styles.memberMeta}>
                  <div className={styles.memberName}>{member.name}</div>
                  <div className={styles.memberDetail}>
                    Workout: <span>{member.activeWorkoutPlan ?? 'Not assigned'}</span>
                    {' · '}
                    Diet: <span>{member.activeDietPlan ?? 'Not assigned'}</span>
                  </div>
                  {member.fitnessGoals && (
                    <div className={styles.memberDetail}>Goal: {member.fitnessGoals}</div>
                  )}
                </div>

                <span
                  className={`${styles.badge} ${
                    member.checkedInToday ? styles.badgePresent : styles.badgePending
                  }`}
                >
                  {member.checkedInToday ? 'Checked in today' : 'Not checked in'}
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
