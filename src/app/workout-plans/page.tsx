'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { CalendarDays, Search, UserPlus, X } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import styles from './workout-plans.module.css';

interface WorkoutDay {
  day: string;
  exercises: string[] | string;
}

interface WorkoutPlan {
  id: string;
  gym_id: string;
  name: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  days_json: WorkoutDay[];
  created_by: string | null;
  canDelete: boolean;
}

interface MemberOption {
  id: string;
  name: string;
  phone: string | null;
}

function formatExercises(exercises: string[] | string): string {
  return Array.isArray(exercises) ? exercises.join(', ') : exercises;
}

function serializeDays(days: WorkoutDay[]): string {
  return (days ?? [])
    .map((d) => `${d.day}: ${formatExercises(d.exercises)}`)
    .join('\n');
}

function parseDaysText(text: string): Array<{ day: string; exercises: string[] }> {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const idx = line.indexOf(':');
      if (idx === -1) return { day: '', exercises: [] };
      const day = line.slice(0, idx).trim();
      const exercises = line
        .slice(idx + 1)
        .split(',')
        .map((e) => e.trim())
        .filter(Boolean);
      return { day, exercises };
    })
    .filter((d) => d.day && d.exercises.length > 0);
}

export default function WorkoutPlansList() {
  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [levelFilter, setLevelFilter] = useState<'all' | 'beginner' | 'intermediate' | 'advanced'>('all');

  // Create / Edit modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<WorkoutPlan | null>(null);
  const [name, setName] = useState('');
  const [level, setLevel] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner');
  const [daysText, setDaysText] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete modal state
  const [deletingPlan, setDeletingPlan] = useState<WorkoutPlan | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  // Assign modal state
  const [assigningPlan, setAssigningPlan] = useState<WorkoutPlan | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [assignError, setAssignError] = useState('');
  const [assigning, setAssigning] = useState(false);

  const loadData = useCallback(async () => {
    setLoadError('');
    try {
      const res = await fetch('/api/workout-plans', { cache: 'no-store' });
      const data = (await res.json()) as {
        plans?: WorkoutPlan[];
        assignableMembers?: MemberOption[];
        error?: string;
      };
      if (!res.ok) {
        setLoadError(data.error ?? 'Could not load workout templates.');
        return;
      }
      setPlans(data.plans ?? []);
      setMembers(data.assignableMembers ?? []);
    } catch {
      setLoadError('Unable to reach server. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const res = await fetch('/api/workout-plans', { cache: 'no-store' });
        const data = (await res.json()) as {
          plans?: WorkoutPlan[];
          assignableMembers?: MemberOption[];
          error?: string;
        };
        if (!active) return;
        if (!res.ok) {
          setLoadError(data.error ?? 'Could not load workout templates.');
          return;
        }
        setPlans(data.plans ?? []);
        setMembers(data.assignableMembers ?? []);
      } catch {
        if (active) setLoadError('Unable to reach server. Please try again.');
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
    if (!isFormOpen && !deletingPlan && !assigningPlan) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (deletingPlan && !deleting) setDeletingPlan(null);
      else if (assigningPlan && !assigning) setAssigningPlan(null);
      else if (isFormOpen && !saving) setIsFormOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFormOpen, deletingPlan, assigningPlan, saving, deleting, assigning]);

  const openCreateModal = () => {
    setEditingPlan(null);
    setName('');
    setLevel('beginner');
    setDaysText('');
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditModal = (plan: WorkoutPlan) => {
    setEditingPlan(plan);
    setName(plan.name);
    setLevel(plan.level ?? 'beginner');
    setDaysText(serializeDays(plan.days_json ?? []));
    setFormError('');
    setIsFormOpen(true);
  };

  const openAssignModal = (plan: WorkoutPlan) => {
    setAssigningPlan(plan);
    setSelectedMemberId(members[0]?.id ?? '');
    setAssignError('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setNotice('');

    const trimmedName = name.trim();
    const parsedDays = parseDaysText(daysText);
    if (!trimmedName) {
      setFormError('Template name is required.');
      return;
    }
    if (parsedDays.length === 0) {
      setFormError('Add at least one line in the format "Day: Exercise 1, Exercise 2".');
      return;
    }

    setSaving(true);
    try {
      const url = editingPlan ? `/api/workout-plans/${editingPlan.id}` : '/api/workout-plans';
      const method = editingPlan ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmedName, level, days: parsedDays }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFormError(data.error ?? 'Could not save workout template.');
        return;
      }
      setIsFormOpen(false);
      setEditingPlan(null);
      setNotice(editingPlan ? `Updated "${trimmedName}".` : `Created "${trimmedName}".`);
      await loadData();
    } catch {
      setFormError('Unable to reach server. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingPlan) return;
    setDeleteError('');
    setNotice('');
    setDeleting(true);

    try {
      const res = await fetch(`/api/workout-plans/${deletingPlan.id}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setDeleteError(data.error ?? 'Could not delete workout template.');
        return;
      }
      const removedName = deletingPlan.name;
      setDeletingPlan(null);
      setNotice(`Deleted "${removedName}".`);
      await loadData();
    } catch {
      setDeleteError('Unable to reach server. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningPlan) return;
    setAssignError('');
    setNotice('');

    if (!selectedMemberId) {
      setAssignError('Please select a member.');
      return;
    }

    setAssigning(true);
    try {
      const res = await fetch('/api/workout-plans/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workoutPlanId: assigningPlan.id,
          memberId: selectedMemberId,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        memberName?: string;
        planName?: string;
      };
      if (!res.ok) {
        setAssignError(data.error ?? 'Could not assign workout plan.');
        return;
      }
      setAssigningPlan(null);
      setNotice(`Assigned "${data.planName ?? assigningPlan.name}" to ${data.memberName ?? 'member'}.`);
    } catch {
      setAssignError('Unable to reach server. Please try again.');
    } finally {
      setAssigning(false);
    }
  };

  const filteredPlans = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return plans.filter((plan) => {
      if (levelFilter !== 'all' && plan.level !== levelFilter) return false;
      if (!q) return true;
      const inName = plan.name.toLowerCase().includes(q);
      const inDays = (plan.days_json ?? []).some(
        (d) =>
          d.day.toLowerCase().includes(q) ||
          formatExercises(d.exercises).toLowerCase().includes(q)
      );
      return inName || inDays;
    });
  }, [plans, searchTerm, levelFilter]);

  const levelCounts = useMemo(
    () => ({
      all: plans.length,
      beginner: plans.filter((p) => p.level === 'beginner').length,
      intermediate: plans.filter((p) => p.level === 'intermediate').length,
      advanced: plans.filter((p) => p.level === 'advanced').length,
    }),
    [plans]
  );

  return (
    <div className={styles.container}>
      <header className={styles.heroBanner}>
        <Image
          src="/images/workout-templates.jpg"
          alt="Dumbbell rack and adjustable weight bench"
          fill
          sizes="(max-width: 1200px) 100vw, 1200px"
          className={styles.heroBannerImg}
        />
        <div className={styles.heroBannerScrim} aria-hidden="true" />
        <div className={styles.heroBannerContent}>
          <div>
            <div className={styles.heroMeta}>
              <h1 className={styles.title}>Workout Templates</h1>
              <Badge tone="accent">{loading ? '—' : `${plans.length} total`}</Badge>
            </div>
            <p className={styles.heroSubText}>
              Reusable training splits ready to assign to members.
            </p>
          </div>
          <Button type="button" variant="primary" onClick={openCreateModal}>
            Create Workout Plan
          </Button>
        </div>
      </header>

      <div className={styles.toolbar}>
        <div className={styles.searchWrap}>
          <Search size={15} className={styles.searchIcon} aria-hidden="true" />
          <Input
            placeholder="Search templates or exercises..."
            aria-label="Search workout templates"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className={styles.searchInput}
          />
        </div>

        <div className={styles.filterPills} role="group" aria-label="Filter by difficulty">
          {(['all', 'beginner', 'intermediate', 'advanced'] as const).map((key) => {
            const active = levelFilter === key;
            const label = key === 'all' ? 'All' : key.charAt(0).toUpperCase() + key.slice(1);
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                className={`${styles.filterPill} ${active ? styles.filterPillActive : ''}`}
                onClick={() => setLevelFilter(key)}
              >
                <span>{label}</span>
                <span className={styles.filterCount}>{levelCounts[key]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loadError && (
        <div className={styles.errorBanner} role="alert">
          <span>{loadError}</span>
          <Button type="button" variant="secondary" onClick={() => void loadData()}>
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
        <div className={styles.emptyState}>Loading workout templates...</div>
      ) : plans.length === 0 ? (
        <div className={styles.emptyState}>
          No workout templates yet. Create your first workout plan to get started.
        </div>
      ) : filteredPlans.length === 0 ? (
        <div className={styles.emptyState}>
          <p>No workout templates match your current filter.</p>
          <Button
            type="button"
            variant="secondary"
            className={styles.clearBtn}
            onClick={() => {
              setSearchTerm('');
              setLevelFilter('all');
            }}
          >
            Clear Filters
          </Button>
        </div>
      ) : (
        <div className={styles.grid}>
          {filteredPlans.map((plan) => (
            <Card key={plan.id} className={styles.planCard} data-workout-plan-id={plan.id}>
              <CardHeader className={styles.cardHeader}>
                <CardTitle>{plan.name}</CardTitle>
                <div className={styles.cardMetaRow}>
                  <Badge
                    tone={
                      plan.level === 'beginner'
                        ? 'success'
                        : plan.level === 'intermediate'
                          ? 'warning'
                          : 'danger'
                    }
                  >
                    {plan.level.charAt(0).toUpperCase() + plan.level.slice(1)}
                  </Badge>
                  <Badge tone="neutral">
                    <CalendarDays size={12} aria-hidden="true" />
                    <span>
                      {(plan.days_json ?? []).length}{' '}
                      {(plan.days_json ?? []).length === 1 ? 'day' : 'days'}
                    </span>
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className={styles.cardContent}>
                <div className={styles.daysList}>
                  {(plan.days_json ?? []).map((d, i) => (
                    <div key={i} className={styles.dayItem}>
                      <div className={styles.dayName}>{d.day}</div>
                      <div className={styles.exercises}>{formatExercises(d.exercises)}</div>
                    </div>
                  ))}
                </div>

                <div className={styles.cardFooter}>
                  <div className={styles.cardSecondaryActions}>
                    <Button type="button" variant="ghost" onClick={() => openEditModal(plan)}>
                      Edit
                    </Button>
                    {plan.canDelete && (
                      <Button
                        type="button"
                        variant="danger"
                        onClick={() => {
                          setDeleteError('');
                          setDeletingPlan(plan);
                        }}
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    className={styles.assignBtn}
                    onClick={() => openAssignModal(plan)}
                  >
                    <UserPlus size={14} aria-hidden="true" />
                    <span>Assign to Member</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {isFormOpen && (
        <div
          className={styles.modalOverlay}
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setIsFormOpen(false);
          }}
        >
          <div
            className={styles.modalContent}
            role="dialog"
            aria-modal="true"
            aria-labelledby="workout-form-title"
          >
            <div className={styles.modalHeader}>
              <h2 id="workout-form-title" className={styles.modalTitle}>
                {editingPlan ? 'Edit Workout Plan' : 'Create Workout Plan'}
              </h2>
              <button
                type="button"
                className={styles.closeBtn}
                aria-label="Close workout modal"
                onClick={() => !saving && setIsFormOpen(false)}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave} noValidate>
              <div className={styles.modalBody}>
                {formError && (
                  <p className={styles.formError} role="alert">
                    {formError}
                  </p>
                )}

                <Input
                  label="Template Name"
                  placeholder="e.g. Full Body Fundamentals"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />

                <div>
                  <label htmlFor="workout-level" className={styles.fieldLabel}>
                    Difficulty Level
                  </label>
                  <select
                    id="workout-level"
                    className={styles.select}
                    value={level}
                    onChange={(e) =>
                      setLevel(e.target.value as 'beginner' | 'intermediate' | 'advanced')
                    }
                  >
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="advanced">Advanced</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="workout-days" className={styles.fieldLabel}>
                    Schedule (one day per line)
                  </label>
                  <textarea
                    id="workout-days"
                    className={styles.textarea}
                    placeholder={'Monday: Squats 3x10, Pushups 3x12, Plank 3x45s\nWednesday: Lunges 3x10, Rows 3x12'}
                    value={daysText}
                    onChange={(e) => setDaysText(e.target.value)}
                  />
                  <p className={styles.helperText}>
                    Format: Day: Exercise 1, Exercise 2, Exercise 3
                  </p>
                </div>
              </div>

              <div className={styles.modalFooter}>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={saving}
                  onClick={() => setIsFormOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving ? 'Saving...' : editingPlan ? 'Save Changes' : 'Create Template'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deletingPlan && (
        <div
          className={styles.modalOverlay}
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) setDeletingPlan(null);
          }}
        >
          <div
            className={styles.modalContent}
            role="dialog"
            aria-modal="true"
            aria-labelledby="workout-delete-title"
          >
            <div className={styles.modalHeader}>
              <h2 id="workout-delete-title" className={styles.modalTitle}>
                Delete Workout Plan
              </h2>
              <button
                type="button"
                className={styles.closeBtn}
                aria-label="Close delete confirmation"
                onClick={() => !deleting && setDeletingPlan(null)}
              >
                <X size={20} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <p className={styles.confirmText}>
                Are you sure you want to delete{' '}
                <span className={styles.confirmName}>{deletingPlan.name}</span>? This will also
                remove any active assignments referencing it.
              </p>
              {deleteError && (
                <p className={styles.formError} role="alert">
                  {deleteError}
                </p>
              )}
            </div>
            <div className={styles.modalFooter}>
              <Button
                type="button"
                variant="ghost"
                disabled={deleting}
                onClick={() => setDeletingPlan(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
              >
                {deleting ? 'Deleting...' : 'Delete Template'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {assigningPlan && (
        <div
          className={styles.modalOverlay}
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !assigning) setAssigningPlan(null);
          }}
        >
          <div
            className={styles.modalContent}
            role="dialog"
            aria-modal="true"
            aria-labelledby="workout-assign-title"
          >
            <div className={styles.modalHeader}>
              <h2 id="workout-assign-title" className={styles.modalTitle}>
                Assign Workout Plan
              </h2>
              <button
                type="button"
                className={styles.closeBtn}
                aria-label="Close assign modal"
                onClick={() => !assigning && setAssigningPlan(null)}
              >
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleConfirmAssign} noValidate>
              <div className={styles.modalBody}>
                <p className={styles.confirmText}>
                  Assign <span className={styles.confirmName}>{assigningPlan.name}</span> to a
                  member. Any previously active workout plan for that member will be replaced.
                </p>
                {assignError && (
                  <p className={styles.formError} role="alert">
                    {assignError}
                  </p>
                )}
                <div>
                  <label htmlFor="assign-workout-member" className={styles.fieldLabel}>
                    Select Member
                  </label>
                  <select
                    id="assign-workout-member"
                    className={styles.select}
                    value={selectedMemberId}
                    onChange={(e) => setSelectedMemberId(e.target.value)}
                    disabled={members.length === 0}
                  >
                    {members.length === 0 ? (
                      <option value="">No eligible members found</option>
                    ) : (
                      members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} {m.phone ? `(${m.phone})` : ''}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>
              <div className={styles.modalFooter}>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={assigning}
                  onClick={() => setAssigningPlan(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={assigning || members.length === 0}
                >
                  {assigning ? 'Assigning...' : 'Assign Plan'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
