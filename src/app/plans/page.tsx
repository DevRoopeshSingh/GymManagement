'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Check, Pencil, Trash2, X } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { RoleBanner } from '@/components/ui/RoleBanner';
import styles from './plans.module.css';

interface Plan {
  id: string;
  gym_id: string;
  name: string;
  duration_days: number;
  price: number;
  features_json: string[] | null;
  created_at: string;
}

interface FieldErrors {
  name?: string;
  duration?: string;
  price?: string;
}

export default function PlansList() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Create / Edit modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [planName, setPlanName] = useState('');
  const [duration, setDuration] = useState('');
  const [price, setPrice] = useState('');
  const [features, setFeatures] = useState('');
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);

  // Delete confirmation modal state
  const [deletingPlan, setDeletingPlan] = useState<Plan | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  const fetchPlans = useCallback(async () => {
    setLoadError('');
    try {
      const res = await fetch('/api/plans', { cache: 'no-store' });
      const data = (await res.json()) as { plans?: Plan[]; error?: string };
      if (!res.ok) {
        setLoadError(data.error ?? 'Could not load plans.');
        return;
      }
      setPlans(data.plans ?? []);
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
        const res = await fetch('/api/plans', { cache: 'no-store' });
        const data = (await res.json()) as { plans?: Plan[]; error?: string };
        if (!active) return;
        if (!res.ok) {
          setLoadError(data.error ?? 'Could not load plans.');
          return;
        }
        setPlans(data.plans ?? []);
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

  // Close open dialogs on Escape
  useEffect(() => {
    if (!isFormOpen && !deletingPlan) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (deletingPlan && !deleting) {
        setDeletingPlan(null);
        setDeleteError('');
      } else if (isFormOpen && !saving) {
        setIsFormOpen(false);
        setEditingPlan(null);
        setFormError('');
        setFieldErrors({});
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFormOpen, deletingPlan, saving, deleting]);

  const openCreateModal = () => {
    setEditingPlan(null);
    setPlanName('');
    setDuration('');
    setPrice('');
    setFeatures('');
    setFormError('');
    setFieldErrors({});
    setIsFormOpen(true);
  };

  const openEditModal = (plan: Plan) => {
    setEditingPlan(plan);
    setPlanName(plan.name);
    setDuration(String(plan.duration_days));
    setPrice(String(plan.price));
    setFeatures((plan.features_json ?? []).join('\n'));
    setFormError('');
    setFieldErrors({});
    setIsFormOpen(true);
  };

  const closeFormModal = () => {
    if (saving) return;
    setIsFormOpen(false);
    setEditingPlan(null);
    setFormError('');
    setFieldErrors({});
  };

  const openDeleteModal = (plan: Plan) => {
    setDeletingPlan(plan);
    setDeleteError('');
  };

  const closeDeleteModal = () => {
    if (deleting) return;
    setDeletingPlan(null);
    setDeleteError('');
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const nextErrors: FieldErrors = {};
    const trimmedName = planName.trim();
    const parsedDuration = Number(duration);
    const parsedPrice = Number(price);

    if (!trimmedName) {
      nextErrors.name = 'Plan name is required.';
    }
    if (!duration.trim() || !Number.isInteger(parsedDuration) || parsedDuration <= 0) {
      nextErrors.duration = 'Enter a whole number greater than zero.';
    }
    if (!price.trim() || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
      nextErrors.price = 'Enter a valid price (0 or greater).';
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      const url = editingPlan ? `/api/plans/${editingPlan.id}` : '/api/plans';
      const method = editingPlan ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          durationDays: parsedDuration,
          price: parsedPrice,
          features: features
            .split('\n')
            .map((f) => f.trim())
            .filter(Boolean),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFormError(data.error ?? `Failed to ${editingPlan ? 'update' : 'create'} plan.`);
        setSaving(false);
        return;
      }

      setIsFormOpen(false);
      setEditingPlan(null);
      await fetchPlans();
    } catch {
      setFormError('Unable to reach server. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingPlan) return;
    setDeleteError('');
    setDeleting(true);

    try {
      const res = await fetch(`/api/plans/${deletingPlan.id}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setDeleteError(data.error ?? 'Could not delete plan.');
        setDeleting(false);
        return;
      }

      setDeletingPlan(null);
      await fetchPlans();
    } catch {
      setDeleteError('Unable to reach server. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className={styles.container}>
      <RoleBanner
        role="owner"
        src="/images/plans-membership.jpg"
        alt="Minimalist dark gym locker lounge"
        objectPosition="64% 58%"
        priority
        sizes="(max-width: 1200px) 100vw, 1200px"
        className={styles.bannerGap}
      >
        <div className={styles.heroBannerContent}>
          <div>
            <div className={styles.heroMeta}>
              <h1 className={styles.title}>Membership Plans</h1>
              <Badge tone="accent">{loading ? '—' : `${plans.length} plans`}</Badge>
            </div>
            <p className={styles.heroSubText}>
              Configure pricing tiers, billing durations, and included perks.
            </p>
          </div>
          <Button type="button" variant="primary" onClick={openCreateModal}>
            Create Plan
          </Button>
        </div>
      </RoleBanner>

      {loadError && (
        <div className={styles.errorBanner} role="alert">
          <span>{loadError}</span>
          <Button type="button" variant="secondary" onClick={() => void fetchPlans()}>
            Retry
          </Button>
        </div>
      )}

      {loading ? (
        <div className={styles.emptyState}>Loading membership plans...</div>
      ) : plans.length === 0 ? (
        <div className={styles.emptyState}>
          No membership plans yet. Create your first plan to get started.
        </div>
      ) : (
        <div className={styles.grid}>
          {plans.map((plan) => {
            const featureList = plan.features_json || [];
            return (
              <Card key={plan.id} className={styles.planCard} data-plan-id={plan.id}>
                <CardHeader className={styles.cardHeader}>
                  <div className={styles.cardTitleRow}>
                    <CardTitle>{plan.name}</CardTitle>
                    <Badge tone="info">
                      <CalendarDays size={12} aria-hidden="true" />
                      <span>{plan.duration_days} days</span>
                    </Badge>
                  </div>
                  <div className={styles.planPrice}>
                    <span className={styles.priceAmount}>
                      ₹{Number(plan.price).toLocaleString('en-IN')}
                    </span>
                    <span className={styles.planDuration}>/ {plan.duration_days} days</span>
                  </div>
                </CardHeader>
                <CardContent className={styles.cardContent}>
                  {featureList.length > 0 ? (
                    <ul className={styles.featuresList}>
                      {featureList.map((feature: string, i: number) => (
                        <li key={i} className={styles.featureItem}>
                          <Check size={15} className={styles.checkIcon} aria-hidden="true" />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className={styles.noFeatures}>No perks listed yet.</p>
                  )}

                  <div className={styles.cardFooter}>
                    <Button
                      type="button"
                      variant="danger"
                      className={styles.deleteBtn}
                      onClick={() => openDeleteModal(plan)}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      <span>Delete</span>
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      className={styles.editBtn}
                      onClick={() => openEditModal(plan)}
                    >
                      <Pencil size={14} aria-hidden="true" />
                      <span>Edit</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {isFormOpen && (
        <div
          className={styles.modalOverlay}
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeFormModal();
          }}
        >
          <div
            className={styles.modalContent}
            role="dialog"
            aria-modal="true"
            aria-labelledby="plan-form-modal-title"
          >
            <div className={styles.modalHeader}>
              <h2 id="plan-form-modal-title" className={styles.modalTitle}>
                {editingPlan ? 'Edit Plan' : 'Create New Plan'}
              </h2>
              <button
                type="button"
                className={styles.closeBtn}
                aria-label="Close plan modal"
                onClick={closeFormModal}
              >
                <X size={24} />
              </button>
            </div>

            <form onSubmit={handleSavePlan} noValidate>
              <div className={styles.modalBody}>
                {formError && (
                  <p className={styles.formError} role="alert">
                    {formError}
                  </p>
                )}

                <Input
                  label="Plan Name"
                  placeholder="e.g. Annual VIP"
                  value={planName}
                  onChange={(e) => {
                    setPlanName(e.target.value);
                    if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
                  }}
                  error={fieldErrors.name}
                  required
                />

                <div className={styles.twoCol}>
                  <Input
                    label="Duration (days)"
                    type="number"
                    min={1}
                    step="1"
                    placeholder="365"
                    value={duration}
                    onChange={(e) => {
                      setDuration(e.target.value);
                      if (fieldErrors.duration) {
                        setFieldErrors((p) => ({ ...p, duration: undefined }));
                      }
                    }}
                    error={fieldErrors.duration}
                    required
                  />
                  <Input
                    label="Price (₹)"
                    type="number"
                    min={0}
                    step="1"
                    placeholder="12000"
                    value={price}
                    onChange={(e) => {
                      setPrice(e.target.value);
                      if (fieldErrors.price) setFieldErrors((p) => ({ ...p, price: undefined }));
                    }}
                    error={fieldErrors.price}
                    required
                  />
                </div>

                <div>
                  <label htmlFor="plan-features" className={styles.fieldLabel}>
                    Features (one per line)
                  </label>
                  <textarea
                    id="plan-features"
                    className={styles.textarea}
                    placeholder={'Access to all equipment\nFree locker\nMonthly progress tracking'}
                    value={features}
                    onChange={(e) => setFeatures(e.target.value)}
                  />
                </div>
              </div>

              <div className={styles.modalFooter}>
                <Button type="button" variant="ghost" onClick={closeFormModal} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving ? 'Saving...' : editingPlan ? 'Save Changes' : 'Create Plan'}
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
            if (e.target === e.currentTarget) closeDeleteModal();
          }}
        >
          <div
            className={styles.modalContent}
            role="dialog"
            aria-modal="true"
            aria-labelledby="plan-delete-modal-title"
          >
            <div className={styles.modalHeader}>
              <h2 id="plan-delete-modal-title" className={styles.modalTitle}>
                Delete Plan
              </h2>
              <button
                type="button"
                className={styles.closeBtn}
                aria-label="Close delete confirmation"
                onClick={closeDeleteModal}
              >
                <X size={24} />
              </button>
            </div>

            <div className={styles.modalBody}>
              <p className={styles.confirmText}>
                Are you sure you want to delete{' '}
                <span className={styles.confirmPlanName}>{deletingPlan.name}</span>? This action
                cannot be undone.
              </p>

              {deleteError && (
                <p className={styles.formError} role="alert">
                  {deleteError}
                </p>
              )}
            </div>

            <div className={styles.modalFooter}>
              <Button type="button" variant="ghost" onClick={closeDeleteModal} disabled={deleting}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
              >
                {deleting ? 'Deleting...' : 'Delete Plan'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
