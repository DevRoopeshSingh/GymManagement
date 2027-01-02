'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { Search, UserPlus, UtensilsCrossed, X } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import styles from './diet-plans.module.css';

interface DietMeal {
  meal: string;
  items: string[] | string;
}

interface DietMacros {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

interface DietPlan {
  id: string;
  gym_id: string;
  name: string;
  goal: 'weight_loss' | 'muscle_gain' | 'maintenance';
  macros_json: DietMacros | null;
  meals_json: DietMeal[];
  created_by: string | null;
  canDelete: boolean;
}

interface MemberOption {
  id: string;
  name: string;
  phone: string | null;
}

function formatItems(items: string[] | string): string {
  return Array.isArray(items) ? items.join(', ') : items;
}

function serializeMeals(meals: DietMeal[]): string {
  return (meals ?? [])
    .map((m) => `${m.meal}: ${formatItems(m.items)}`)
    .join('\n');
}

function parseMealsText(text: string): Array<{ meal: string; items: string[] }> {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const idx = line.indexOf(':');
      if (idx === -1) return { meal: '', items: [] };
      const meal = line.slice(0, idx).trim();
      const items = line
        .slice(idx + 1)
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      return { meal, items };
    })
    .filter((m) => m.meal && m.items.length > 0);
}

export default function DietPlansList() {
  const [plans, setPlans] = useState<DietPlan[]>([]);
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [goalFilter, setGoalFilter] = useState<'all' | 'weight_loss' | 'muscle_gain' | 'maintenance'>('all');

  // Create / Edit modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<DietPlan | null>(null);
  const [name, setName] = useState('');
  const [goal, setGoal] = useState<'weight_loss' | 'muscle_gain' | 'maintenance'>('weight_loss');
  const [calories, setCalories] = useState('2000');
  const [protein, setProtein] = useState('140');
  const [carbs, setCarbs] = useState('200');
  const [fat, setFat] = useState('65');
  const [mealsText, setMealsText] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete modal state
  const [deletingPlan, setDeletingPlan] = useState<DietPlan | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  // Assign modal state
  const [assigningPlan, setAssigningPlan] = useState<DietPlan | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [assignError, setAssignError] = useState('');
  const [assigning, setAssigning] = useState(false);

  const loadData = useCallback(async () => {
    setLoadError('');
    try {
      const res = await fetch('/api/diet-plans', { cache: 'no-store' });
      const data = (await res.json()) as {
        plans?: DietPlan[];
        assignableMembers?: MemberOption[];
        error?: string;
      };
      if (!res.ok) {
        setLoadError(data.error ?? 'Could not load diet templates.');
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
        const res = await fetch('/api/diet-plans', { cache: 'no-store' });
        const data = (await res.json()) as {
          plans?: DietPlan[];
          assignableMembers?: MemberOption[];
          error?: string;
        };
        if (!active) return;
        if (!res.ok) {
          setLoadError(data.error ?? 'Could not load diet templates.');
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
    setGoal('weight_loss');
    setCalories('2000');
    setProtein('140');
    setCarbs('200');
    setFat('65');
    setMealsText('');
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditModal = (plan: DietPlan) => {
    setEditingPlan(plan);
    setName(plan.name);
    setGoal(plan.goal ?? 'weight_loss');
    setCalories(String(plan.macros_json?.calories ?? 0));
    setProtein(String(plan.macros_json?.protein ?? 0));
    setCarbs(String(plan.macros_json?.carbs ?? 0));
    setFat(String(plan.macros_json?.fat ?? 0));
    setMealsText(serializeMeals(plan.meals_json ?? []));
    setFormError('');
    setIsFormOpen(true);
  };

  const openAssignModal = (plan: DietPlan) => {
    setAssigningPlan(plan);
    setSelectedMemberId(members[0]?.id ?? '');
    setAssignError('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setNotice('');

    const trimmedName = name.trim();
    const parsedMeals = parseMealsText(mealsText);
    const parsedMacros = {
      calories: Number(calories),
      protein: Number(protein),
      carbs: Number(carbs),
      fat: Number(fat),
    };

    if (!trimmedName) {
      setFormError('Template name is required.');
      return;
    }
    if (!Number.isFinite(parsedMacros.calories) || parsedMacros.calories <= 0) {
      setFormError('Calories must be greater than zero.');
      return;
    }
    if (parsedMeals.length === 0) {
      setFormError('Add at least one line in the format "Meal: Item 1, Item 2".');
      return;
    }

    setSaving(true);
    try {
      const url = editingPlan ? `/api/diet-plans/${editingPlan.id}` : '/api/diet-plans';
      const method = editingPlan ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          goal,
          macros: parsedMacros,
          meals: parsedMeals,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFormError(data.error ?? 'Could not save diet template.');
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
      const res = await fetch(`/api/diet-plans/${deletingPlan.id}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setDeleteError(data.error ?? 'Could not delete diet template.');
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
      const res = await fetch('/api/diet-plans/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dietPlanId: assigningPlan.id,
          memberId: selectedMemberId,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        memberName?: string;
        planName?: string;
      };
      if (!res.ok) {
        setAssignError(data.error ?? 'Could not assign diet plan.');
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
      if (goalFilter !== 'all' && plan.goal !== goalFilter) return false;
      if (!q) return true;
      const inName = plan.name.toLowerCase().includes(q);
      const inMeals = (plan.meals_json ?? []).some(
        (m) =>
          m.meal.toLowerCase().includes(q) ||
          formatItems(m.items).toLowerCase().includes(q)
      );
      return inName || inMeals;
    });
  }, [plans, searchTerm, goalFilter]);

  const goalCounts = useMemo(
    () => ({
      all: plans.length,
      weight_loss: plans.filter((p) => p.goal === 'weight_loss').length,
      muscle_gain: plans.filter((p) => p.goal === 'muscle_gain').length,
      maintenance: plans.filter((p) => p.goal === 'maintenance').length,
    }),
    [plans]
  );

  return (
    <div className={styles.container}>
      <header className={styles.heroBanner}>
        <Image
          src="/images/wellness-nutrition.jpg"
          alt="Balanced meal prep bowl and water bottle"
          fill
          sizes="(max-width: 1200px) 100vw, 1200px"
          className={styles.heroBannerImg}
        />
        <div className={styles.heroBannerScrim} aria-hidden="true" />
        <div className={styles.heroBannerContent}>
          <div>
            <div className={styles.heroMeta}>
              <h1 className={styles.title}>Diet Templates</h1>
              <Badge tone="info">{loading ? '—' : `${plans.length} total`}</Badge>
            </div>
            <p className={styles.heroSubText}>
              Structured meal plans and macro targets for your roster.
            </p>
          </div>
          <Button type="button" variant="primary" onClick={openCreateModal}>
            Create Diet Plan
          </Button>
        </div>
      </header>

      <div className={styles.toolbar}>
        <div className={styles.searchWrap}>
          <Search size={15} className={styles.searchIcon} aria-hidden="true" />
          <Input
            placeholder="Search templates or foods..."
            aria-label="Search diet templates"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className={styles.searchInput}
          />
        </div>

        <div className={styles.filterPills} role="group" aria-label="Filter by goal">
          {(
            [
              { key: 'all', label: 'All' },
              { key: 'weight_loss', label: 'Weight Loss' },
              { key: 'muscle_gain', label: 'Muscle Gain' },
              { key: 'maintenance', label: 'Maintenance' },
            ] as const
          ).map(({ key, label }) => {
            const active = goalFilter === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                className={`${styles.filterPill} ${active ? styles.filterPillActive : ''}`}
                onClick={() => setGoalFilter(key)}
              >
                <span>{label}</span>
                <span className={styles.filterCount}>{goalCounts[key]}</span>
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
        <div className={styles.emptyState}>Loading diet templates...</div>
      ) : plans.length === 0 ? (
        <div className={styles.emptyState}>
          No diet templates yet. Create your first diet plan to get started.
        </div>
      ) : filteredPlans.length === 0 ? (
        <div className={styles.emptyState}>
          <p>No diet templates match your current filter.</p>
          <Button
            type="button"
            variant="secondary"
            className={styles.clearBtn}
            onClick={() => {
              setSearchTerm('');
              setGoalFilter('all');
            }}
          >
            Clear Filters
          </Button>
        </div>
      ) : (
        <div className={styles.grid}>
          {filteredPlans.map((plan) => (
            <Card key={plan.id} className={styles.planCard} data-diet-plan-id={plan.id}>
              <CardHeader className={styles.cardHeader}>
                <CardTitle>{plan.name}</CardTitle>
                <div className={styles.cardMetaRow}>
                  <Badge
                    tone={
                      plan.goal === 'weight_loss'
                        ? 'success'
                        : plan.goal === 'muscle_gain'
                          ? 'warning'
                          : 'accent'
                    }
                  >
                    {plan.goal.replace('_', ' ').toUpperCase()}
                  </Badge>
                  <Badge tone="neutral">
                    <UtensilsCrossed size={12} aria-hidden="true" />
                    <span>
                      {(plan.meals_json ?? []).length}{' '}
                      {(plan.meals_json ?? []).length === 1 ? 'meal' : 'meals'}
                    </span>
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className={styles.cardContent}>
                {plan.macros_json && (
                  <div className={styles.macros}>
                    <span>{plan.macros_json.calories} kcal</span>
                    <span>{plan.macros_json.protein}g P</span>
                    <span>{plan.macros_json.carbs}g C</span>
                    <span>{plan.macros_json.fat}g F</span>
                  </div>
                )}

                <div className={styles.mealsList}>
                  {(plan.meals_json ?? []).map((m, i) => (
                    <div key={i} className={styles.mealItem}>
                      <div className={styles.mealName}>{m.meal}</div>
                      <div className={styles.foodItems}>{formatItems(m.items)}</div>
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
            aria-labelledby="diet-form-title"
          >
            <div className={styles.modalHeader}>
              <h2 id="diet-form-title" className={styles.modalTitle}>
                {editingPlan ? 'Edit Diet Plan' : 'Create Diet Plan'}
              </h2>
              <button
                type="button"
                className={styles.closeBtn}
                aria-label="Close diet modal"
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
                  placeholder="e.g. Lean Bulk"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />

                <div>
                  <label htmlFor="diet-goal" className={styles.fieldLabel}>
                    Goal
                  </label>
                  <select
                    id="diet-goal"
                    className={styles.select}
                    value={goal}
                    onChange={(e) =>
                      setGoal(e.target.value as 'weight_loss' | 'muscle_gain' | 'maintenance')
                    }
                  >
                    <option value="weight_loss">Weight Loss</option>
                    <option value="muscle_gain">Muscle Gain</option>
                    <option value="maintenance">Maintenance</option>
                  </select>
                </div>

                <div className={styles.macroGrid}>
                  <Input
                    label="Calories (kcal)"
                    type="number"
                    min={1}
                    value={calories}
                    onChange={(e) => setCalories(e.target.value)}
                    required
                  />
                  <Input
                    label="Protein (g)"
                    type="number"
                    min={0}
                    value={protein}
                    onChange={(e) => setProtein(e.target.value)}
                  />
                  <Input
                    label="Carbs (g)"
                    type="number"
                    min={0}
                    value={carbs}
                    onChange={(e) => setCarbs(e.target.value)}
                  />
                  <Input
                    label="Fat (g)"
                    type="number"
                    min={0}
                    value={fat}
                    onChange={(e) => setFat(e.target.value)}
                  />
                </div>

                <div>
                  <label htmlFor="diet-meals" className={styles.fieldLabel}>
                    Meals (one meal per line)
                  </label>
                  <textarea
                    id="diet-meals"
                    className={styles.textarea}
                    placeholder={'Breakfast: Oatmeal, 2 Boiled Eggs\nLunch: Grilled Chicken, Rice, Broccoli'}
                    value={mealsText}
                    onChange={(e) => setMealsText(e.target.value)}
                  />
                  <p className={styles.helperText}>
                    Format: Meal Name: Food 1, Food 2, Food 3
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
            aria-labelledby="diet-delete-title"
          >
            <div className={styles.modalHeader}>
              <h2 id="diet-delete-title" className={styles.modalTitle}>
                Delete Diet Plan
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
            aria-labelledby="diet-assign-title"
          >
            <div className={styles.modalHeader}>
              <h2 id="diet-assign-title" className={styles.modalTitle}>
                Assign Diet Plan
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
                  member. Any previously active diet plan for that member will be replaced.
                </p>
                {assignError && (
                  <p className={styles.formError} role="alert">
                    {assignError}
                  </p>
                )}
                <div>
                  <label htmlFor="assign-diet-member" className={styles.fieldLabel}>
                    Select Member
                  </label>
                  <select
                    id="assign-diet-member"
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
