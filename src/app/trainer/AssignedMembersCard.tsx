'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ClipboardCheck,
  Dumbbell,
  Search,
  UserCheck,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button, getButtonClasses } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import styles from './trainer.module.css';

interface AssignedMember {
  id: string;
  name: string;
  avatarUrl?: string | null;
  phone: string | null;
  fitnessGoals: string | null;
  status: string;
  checkedInToday: boolean;
  activeWorkoutPlan: string | null;
  activeDietPlan: string | null;
  assignedAt: string;
}

interface TemplateOption {
  id: string;
  name: string;
  meta: string;
}

type MemberFilter =
  | 'all'
  | 'checked_in'
  | 'not_checked_in'
  | 'missing_workout'
  | 'missing_diet';

interface AssignModalState {
  type: 'workout' | 'diet';
  member: AssignedMember;
}

interface WorkoutApiPlan {
  id: string;
  name: string;
  level: string;
}

interface DietApiPlan {
  id: string;
  name: string;
  goal: string;
}

function formatLabel(value: string): string {
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function AssignedMembersCard() {
  const [members, setMembers] = useState<AssignedMember[]>([]);
  const [workoutTemplates, setWorkoutTemplates] = useState<TemplateOption[]>([]);
  const [dietTemplates, setDietTemplates] = useState<TemplateOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Search & click-to-filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState<MemberFilter>('all');

  // Inline assign modal state
  const [assignModal, setAssignModal] = useState<AssignModalState | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [assignError, setAssignError] = useState('');
  const [assigning, setAssigning] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setError('');
    try {
      const [trainerRes, workoutRes, dietRes] = await Promise.all([
        fetch('/api/trainer', { cache: 'no-store' }),
        fetch('/api/workout-plans', { cache: 'no-store' }),
        fetch('/api/diet-plans', { cache: 'no-store' }),
      ]);

      const trainerData = (await trainerRes.json()) as {
        assignedMembers?: AssignedMember[];
        error?: string;
      };
      if (!trainerRes.ok) {
        setError(trainerData.error ?? 'Could not load assigned members.');
        return;
      }
      setMembers(trainerData.assignedMembers ?? []);

      if (workoutRes.ok) {
        const wData = (await workoutRes.json()) as { plans?: WorkoutApiPlan[] };
        setWorkoutTemplates(
          (wData.plans ?? []).map((p) => ({
            id: p.id,
            name: p.name,
            meta: formatLabel(p.level),
          }))
        );
      }

      if (dietRes.ok) {
        const dData = (await dietRes.json()) as { plans?: DietApiPlan[] };
        setDietTemplates(
          (dData.plans ?? []).map((p) => ({
            id: p.id,
            name: p.name,
            meta: formatLabel(p.goal),
          }))
        );
      }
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
        const [trainerRes, workoutRes, dietRes] = await Promise.all([
          fetch('/api/trainer', { cache: 'no-store' }),
          fetch('/api/workout-plans', { cache: 'no-store' }),
          fetch('/api/diet-plans', { cache: 'no-store' }),
        ]);

        if (!active) return;

        const trainerData = (await trainerRes.json()) as {
          assignedMembers?: AssignedMember[];
          error?: string;
        };
        if (!trainerRes.ok) {
          setError(trainerData.error ?? 'Could not load assigned members.');
          return;
        }
        setMembers(trainerData.assignedMembers ?? []);

        if (workoutRes.ok) {
          const wData = (await workoutRes.json()) as { plans?: WorkoutApiPlan[] };
          if (active) {
            setWorkoutTemplates(
              (wData.plans ?? []).map((p) => ({
                id: p.id,
                name: p.name,
                meta: formatLabel(p.level),
              }))
            );
          }
        }

        if (dietRes.ok) {
          const dData = (await dietRes.json()) as { plans?: DietApiPlan[] };
          if (active) {
            setDietTemplates(
              (dData.plans ?? []).map((p) => ({
                id: p.id,
                name: p.name,
                meta: formatLabel(p.goal),
              }))
            );
          }
        }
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

  useEffect(() => {
    if (!assignModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !assigning) {
        setAssignModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [assignModal, assigning]);

  const counts = useMemo(() => {
    const total = members.length;
    const checkedIn = members.filter((m) => m.checkedInToday).length;
    const notCheckedIn = total - checkedIn;
    const missingWorkout = members.filter((m) => !m.activeWorkoutPlan).length;
    const missingDiet = members.filter((m) => !m.activeDietPlan).length;
    return { total, checkedIn, notCheckedIn, missingWorkout, missingDiet };
  }, [members]);

  const filteredMembers = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return members.filter((m) => {
      if (activeFilter === 'checked_in' && !m.checkedInToday) return false;
      if (activeFilter === 'not_checked_in' && m.checkedInToday) return false;
      if (activeFilter === 'missing_workout' && m.activeWorkoutPlan) return false;
      if (activeFilter === 'missing_diet' && m.activeDietPlan) return false;

      if (!query) return true;
      return (
        m.name.toLowerCase().includes(query) ||
        (m.fitnessGoals ?? '').toLowerCase().includes(query) ||
        (m.activeWorkoutPlan ?? '').toLowerCase().includes(query) ||
        (m.activeDietPlan ?? '').toLowerCase().includes(query)
      );
    });
  }, [members, activeFilter, searchTerm]);

  const openAssignModal = (type: 'workout' | 'diet', member: AssignedMember) => {
    const list = type === 'workout' ? workoutTemplates : dietTemplates;
    setAssignModal({ type, member });
    setSelectedTemplateId(list[0]?.id ?? '');
    setAssignError('');
  };

  const handleConfirmAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModal) return;
    setAssignError('');
    setNotice('');

    if (!selectedTemplateId) {
      setAssignError(`Please select a ${assignModal.type} template.`);
      return;
    }

    setAssigning(true);
    try {
      const endpoint =
        assignModal.type === 'workout'
          ? '/api/workout-plans/assign'
          : '/api/diet-plans/assign';
      const body =
        assignModal.type === 'workout'
          ? { workoutPlanId: selectedTemplateId, memberId: assignModal.member.id }
          : { dietPlanId: selectedTemplateId, memberId: assignModal.member.id };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as {
        error?: string;
        planName?: string;
        memberName?: string;
      };
      if (!res.ok) {
        setAssignError(data.error ?? `Could not assign ${assignModal.type} plan.`);
        return;
      }

      const assignedName = data.planName ?? 'template';
      const memberName = data.memberName ?? assignModal.member.name;
      setAssignModal(null);
      setNotice(`Assigned "${assignedName}" to ${memberName}.`);
      await loadWorkspace();
    } catch {
      setAssignError('Unable to reach server. Please try again.');
    } finally {
      setAssigning(false);
    }
  };

  const kpiChips: Array<{
    key: MemberFilter;
    label: string;
    value: number;
    tone: 'accent' | 'success' | 'warning';
    Icon: React.ComponentType<{ size?: number }>;
  }> = [
    { key: 'all', label: 'Assigned Members', value: counts.total, tone: 'accent', Icon: Users },
    { key: 'checked_in', label: 'Checked In Today', value: counts.checkedIn, tone: 'success', Icon: UserCheck },
    { key: 'missing_workout', label: 'Missing Workout', value: counts.missingWorkout, tone: 'warning', Icon: Dumbbell },
    { key: 'missing_diet', label: 'Missing Diet', value: counts.missingDiet, tone: 'warning', Icon: UtensilsCrossed },
  ];

  const filterOptions: Array<{ key: MemberFilter; label: string; count: number }> = [
    { key: 'all', label: 'All', count: counts.total },
    { key: 'checked_in', label: 'Checked in', count: counts.checkedIn },
    { key: 'not_checked_in', label: 'Not checked in', count: counts.notCheckedIn },
    { key: 'missing_workout', label: 'Missing workout', count: counts.missingWorkout },
    { key: 'missing_diet', label: 'Missing diet', count: counts.missingDiet },
  ];

  const modalTemplates = assignModal
    ? assignModal.type === 'workout'
      ? workoutTemplates
      : dietTemplates
    : [];

  const toggleFilter = (next: MemberFilter) => {
    setActiveFilter((prev) => (prev === next && next !== 'all' ? 'all' : next));
  };

  return (
    <>
      <section className={styles.kpiStrip} aria-label="Roster overview filters">
        {kpiChips.map(({ key, label, value, tone, Icon }) => {
          const isActive = activeFilter === key;
          const isZero = value === 0 && key !== 'all';
          return (
            <button
              key={key}
              type="button"
              aria-pressed={isActive}
              onClick={() => toggleFilter(key)}
              className={`${styles.kpiChip} ${isActive ? styles.kpiChipActive : ''}`}
            >
              <span
                className={`${styles.kpiIcon} ${
                  tone === 'success'
                    ? styles.kpiIconSuccess
                    : tone === 'warning' && !isZero
                      ? styles.kpiIconWarning
                      : styles.kpiIconAccent
                }`}
                aria-hidden="true"
              >
                <Icon size={17} />
              </span>
              <span className={styles.kpiText}>
                <span className={styles.kpiLabel}>{label}</span>
                <span className={styles.kpiValue}>{loading ? '—' : value}</span>
              </span>
            </button>
          );
        })}
      </section>

      <div className={styles.grid}>
        <Card className={styles.shortcutCard}>
          <CardHeader className={styles.shortcutHeader}>
            <div className={styles.shortcutTopRow}>
              <span className={styles.shortcutIcon} aria-hidden="true">
                <Dumbbell size={18} />
              </span>
              <Badge tone="accent">
                {loading ? '—' : `${workoutTemplates.length} templates`}
              </Badge>
            </div>
            <CardTitle>Workout Templates</CardTitle>
            <CardDescription>Create and manage workout routines for your gym.</CardDescription>
          </CardHeader>
          <CardContent className={styles.shortcutContent}>
            <Link
              href="/workout-plans"
              className={getButtonClasses({ variant: 'primary', className: styles.shortcutBtn })}
            >
              <span>Open Workout Plans</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </CardContent>
        </Card>

        <Card className={styles.shortcutCard}>
          <CardHeader className={styles.shortcutHeader}>
            <div className={styles.shortcutTopRow}>
              <span className={`${styles.shortcutIcon} ${styles.shortcutIconMint}`} aria-hidden="true">
                <UtensilsCrossed size={18} />
              </span>
              <Badge tone="info">
                {loading ? '—' : `${dietTemplates.length} templates`}
              </Badge>
            </div>
            <CardTitle>Diet Templates</CardTitle>
            <CardDescription>Build meal plans and macro targets for assigned members.</CardDescription>
          </CardHeader>
          <CardContent className={styles.shortcutContent}>
            <Link
              href="/diet-plans"
              className={getButtonClasses({ variant: 'secondary', className: styles.shortcutBtn })}
            >
              <span>Open Diet Plans</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </CardContent>
        </Card>
      </div>

      <Card className={styles.assignedCard}>
        <CardHeader className={styles.assignedHeader}>
          <div className={styles.assignedHeadingRow}>
            <div>
              <CardTitle>Assigned Members</CardTitle>
              <CardDescription>
                Members currently assigned to you for coaching and today&apos;s check-in status (IST).
              </CardDescription>
            </div>
            <Badge tone="neutral">
              <ClipboardCheck size={12} aria-hidden="true" />
              <span>
                {loading ? 'Loading' : `${filteredMembers.length} of ${members.length}`}
              </span>
            </Badge>
          </div>

          <div className={styles.toolbar}>
            <div className={styles.searchWrap}>
              <Search size={15} className={styles.searchIcon} aria-hidden="true" />
              <Input
                placeholder="Search by member, goal, or plan..."
                aria-label="Search assigned members"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className={styles.searchInput}
              />
            </div>

            <div className={styles.filterPills} role="group" aria-label="Filter assigned members">
              {filterOptions.map((opt) => {
                const active = activeFilter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={active}
                    className={`${styles.filterPill} ${active ? styles.filterPillActive : ''}`}
                    onClick={() => setActiveFilter(opt.key)}
                  >
                    <span>{opt.label}</span>
                    <span className={styles.filterCount}>{opt.count}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {error && (
            <div className={styles.errorBanner} role="alert">
              <span>{error}</span>
              <Button type="button" variant="secondary" onClick={() => void loadWorkspace()}>
                Retry
              </Button>
            </div>
          )}

          {notice && (
            <div className={styles.successBanner} role="status">
              <span>{notice}</span>
              <button
                type="button"
                className={styles.closeBtn}
                aria-label="Dismiss notification"
                onClick={() => setNotice('')}
              >
                <X size={16} />
              </button>
            </div>
          )}

          {loading ? (
            <p className={styles.stateText}>Loading assigned members...</p>
          ) : members.length === 0 ? (
            <p className={styles.stateText}>
              No members assigned to you yet. Ask your gym owner to assign members.
            </p>
          ) : filteredMembers.length === 0 ? (
            <div className={styles.emptyFilter}>
              <p className={styles.stateText}>No assigned members match the current filter.</p>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setSearchTerm('');
                  setActiveFilter('all');
                }}
              >
                Clear Filters
              </Button>
            </div>
          ) : (
            <div className={styles.memberList}>
              {filteredMembers.map((member) => (
                <article
                  key={member.id}
                  className={styles.memberRow}
                  data-assigned-member-id={member.id}
                >
                  <div className={styles.memberTop}>
                    <div className={styles.memberIdentity}>
                      <Avatar name={member.name} src={member.avatarUrl} size="md" />
                      <div className={styles.memberTitleGroup}>
                        <div className={styles.memberName}>{member.name}</div>
                        <Badge tone={member.checkedInToday ? 'success' : 'warning'} dot>
                          {member.checkedInToday ? 'Checked in today' : 'Not checked in'}
                        </Badge>
                      </div>
                    </div>

                    <div className={styles.quickActions}>
                      <Button
                        type="button"
                        variant={member.activeWorkoutPlan ? 'ghost' : 'secondary'}
                        className={styles.quickBtn}
                        onClick={() => openAssignModal('workout', member)}
                      >
                        <Dumbbell size={13} aria-hidden="true" />
                        <span>{member.activeWorkoutPlan ? 'Change Workout' : 'Assign Workout'}</span>
                      </Button>
                      <Button
                        type="button"
                        variant={member.activeDietPlan ? 'ghost' : 'secondary'}
                        className={styles.quickBtn}
                        onClick={() => openAssignModal('diet', member)}
                      >
                        <UtensilsCrossed size={13} aria-hidden="true" />
                        <span>{member.activeDietPlan ? 'Change Diet' : 'Assign Diet'}</span>
                      </Button>
                    </div>
                  </div>

                  <dl className={styles.metaGrid}>
                    <div className={styles.metaCell}>
                      <dt className={styles.metaLabel}>Workout</dt>
                      <dd className={styles.metaValue}>
                        {member.activeWorkoutPlan ? (
                          <span className={styles.metaAssigned}>{member.activeWorkoutPlan}</span>
                        ) : (
                          <Badge tone="warning">Not assigned</Badge>
                        )}
                      </dd>
                    </div>

                    <div className={styles.metaCell}>
                      <dt className={styles.metaLabel}>Diet</dt>
                      <dd className={styles.metaValue}>
                        {member.activeDietPlan ? (
                          <span className={styles.metaAssigned}>{member.activeDietPlan}</span>
                        ) : (
                          <Badge tone="warning">Not assigned</Badge>
                        )}
                      </dd>
                    </div>

                    <div className={styles.metaCell}>
                      <dt className={styles.metaLabel}>Goal</dt>
                      <dd className={styles.metaValue}>
                        {member.fitnessGoals ? (
                          <span>{member.fitnessGoals}</span>
                        ) : (
                          <span className={styles.metaEmpty}>Not specified</span>
                        )}
                      </dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {assignModal && (
        <div
          className={styles.modalOverlay}
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !assigning) setAssignModal(null);
          }}
        >
          <div
            className={styles.modalContent}
            role="dialog"
            aria-modal="true"
            aria-labelledby="trainer-assign-modal-title"
          >
            <div className={styles.modalHeader}>
              <h2 id="trainer-assign-modal-title" className={styles.modalTitle}>
                {assignModal.type === 'workout' ? 'Assign Workout Plan' : 'Assign Diet Plan'}
              </h2>
              <button
                type="button"
                className={styles.closeBtn}
                aria-label="Close assign modal"
                onClick={() => !assigning && setAssignModal(null)}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleConfirmAssign} noValidate>
              <div className={styles.modalBody}>
                <p className={styles.confirmText}>
                  Choose a {assignModal.type} template for{' '}
                  <span className={styles.confirmName}>{assignModal.member.name}</span>. Any
                  previously active {assignModal.type} plan will be replaced.
                </p>

                {assignError && (
                  <p className={styles.formError} role="alert">
                    {assignError}
                  </p>
                )}

                <div>
                  <label htmlFor="trainer-assign-template" className={styles.fieldLabel}>
                    {assignModal.type === 'workout' ? 'Workout Template' : 'Diet Template'}
                  </label>
                  <select
                    id="trainer-assign-template"
                    className={styles.select}
                    value={selectedTemplateId}
                    onChange={(e) => setSelectedTemplateId(e.target.value)}
                    disabled={modalTemplates.length === 0}
                  >
                    {modalTemplates.length === 0 ? (
                      <option value="">No templates created yet</option>
                    ) : (
                      modalTemplates.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.name} ({tpl.meta})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                {modalTemplates.length === 0 && (
                  <p className={styles.helperText}>
                    Create a template first on{' '}
                    <Link
                      href={assignModal.type === 'workout' ? '/workout-plans' : '/diet-plans'}
                      className={styles.inlineLink}
                    >
                      {assignModal.type === 'workout' ? 'Workout Plans' : 'Diet Plans'}
                    </Link>
                    .
                  </p>
                )}
              </div>

              <div className={styles.modalFooter}>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={assigning}
                  onClick={() => setAssignModal(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={assigning || modalTemplates.length === 0}
                >
                  {assigning ? 'Assigning...' : 'Assign Plan'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
