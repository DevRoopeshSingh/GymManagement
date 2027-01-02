'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { getIstTodayDateString } from '@/utils/dates';
import styles from './new.module.css';

interface PlanOption {
  id: string;
  name: string;
  duration_days: number;
  price: number;
}

export default function AddMember() {
  const router = useRouter();
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(true);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('male');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [planId, setPlanId] = useState('');
  const [startDate, setStartDate] = useState(() => getIstTodayDateString());
  const [fitnessGoals, setFitnessGoals] = useState('');

  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; phone?: string; planId?: string; startDate?: string }>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const loadPlans = async () => {
      try {
        const res = await fetch('/api/members', { cache: 'no-store' });
        const data = (await res.json()) as { plans?: PlanOption[]; error?: string };
        if (!active) return;
        if (!res.ok) {
          setError(data.error ?? 'Could not load membership plans.');
          return;
        }
        const loadedPlans = data.plans ?? [];
        setPlans(loadedPlans);
        if (loadedPlans.length > 0) {
          setPlanId(loadedPlans[0].id);
          setFieldErrors((p) => (p.planId ? { ...p, planId: undefined } : p));
        }
      } catch {
        if (active) setError('Unable to load membership plans.');
      } finally {
        if (active) setLoadingPlans(false);
      }
    };
    void loadPlans();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const nextErrors: typeof fieldErrors = {};
    if (!name.trim()) nextErrors.name = 'Full name is required.';
    if (!phone.trim()) nextErrors.phone = 'Phone number is required.';
    if (!planId) nextErrors.planId = 'Please select a membership plan.';
    if (!startDate) nextErrors.startDate = 'Start date is required.';

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          dob: dob || undefined,
          gender,
          emergencyContactName: emergencyContactName.trim() || undefined,
          emergencyContactPhone: emergencyContactPhone.trim() || undefined,
          planId,
          startDate,
          fitnessGoals: fitnessGoals.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not save member.');
        setSubmitting(false);
        return;
      }

      router.push('/members');
      router.refresh();
    } catch {
      setError('Unable to reach server. Please try again.');
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <h1 className={styles.title}>Add New Member</h1>
      </header>

      <div className={styles.formCard}>
        <form onSubmit={handleSubmit} noValidate>
          {error && (
            <p
              role="alert"
              style={{
                marginBottom: '1rem',
                padding: '0.7rem 0.9rem',
                borderRadius: 'var(--radius-md)',
                backgroundColor: 'var(--danger-bg)',
                border: '1px solid var(--danger-border)',
                color: 'var(--danger-text)',
                fontSize: '0.86rem',
              }}
            >
              {error}
            </p>
          )}

          <div className={styles.formGrid}>
            <h2 className={styles.sectionTitle}>Personal Information</h2>

            <Input
              label="Full Name"
              placeholder="Jane Doe"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
              }}
              error={fieldErrors.name}
              required
            />
            <Input
              label="Phone Number"
              placeholder="+91 9876543210"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: undefined }));
              }}
              error={fieldErrors.phone}
              required
            />
            <Input
              label="Email (Optional)"
              type="email"
              placeholder="member@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              label="Date of Birth"
              type="date"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
            />

            <div>
              <label
                htmlFor="member-gender"
                className={styles.label}
                style={{ display: 'block', marginBottom: '0.4rem' }}
              >
                Gender
              </label>
              <select
                id="member-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                style={{
                  width: '100%',
                  height: '2.7rem',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-subtle)',
                  backgroundColor: 'var(--surface-field)',
                  padding: '0 0.85rem',
                }}
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>

            <h2 className={styles.sectionTitle}>Emergency Contact</h2>
            <Input
              label="Contact Name"
              placeholder="John Doe"
              value={emergencyContactName}
              onChange={(e) => setEmergencyContactName(e.target.value)}
            />
            <Input
              label="Contact Phone"
              placeholder="+91 9876543210"
              value={emergencyContactPhone}
              onChange={(e) => setEmergencyContactPhone(e.target.value)}
            />

            <h2 className={styles.sectionTitle}>Membership Plan</h2>

            <div>
              <label
                htmlFor="member-plan"
                className={styles.label}
                style={{ display: 'block', marginBottom: '0.4rem' }}
              >
                Select Plan
              </label>
              <select
                id="member-plan"
                value={planId}
                onChange={(e) => {
                  setPlanId(e.target.value);
                  if (fieldErrors.planId) setFieldErrors((p) => ({ ...p, planId: undefined }));
                }}
                disabled={loadingPlans || plans.length === 0}
                style={{
                  width: '100%',
                  height: '2.7rem',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-subtle)',
                  backgroundColor: 'var(--surface-field)',
                  padding: '0 0.85rem',
                }}
              >
                {loadingPlans ? (
                  <option value="">Loading plans...</option>
                ) : plans.length === 0 ? (
                  <option value="">No plans available — create a plan first</option>
                ) : (
                  plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (₹{Number(p.price).toLocaleString('en-IN')})
                    </option>
                  ))
                )}
              </select>
              {fieldErrors.planId && (
                <span role="alert" style={{ color: 'var(--danger-text)', fontSize: '0.8rem', marginTop: '0.25rem', display: 'block' }}>
                  {fieldErrors.planId}
                </span>
              )}
            </div>

            <Input
              label="Start Date"
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (fieldErrors.startDate) setFieldErrors((p) => ({ ...p, startDate: undefined }));
              }}
              error={fieldErrors.startDate}
              required
            />

            <div className={styles.fullWidth}>
              <Input
                label="Fitness Goals (Optional)"
                placeholder="Weight loss, muscle gain, etc."
                value={fitnessGoals}
                onChange={(e) => setFitnessGoals(e.target.value)}
              />
            </div>
          </div>

          <div className={styles.actions}>
            <Button
              type="button"
              variant="ghost"
              onClick={() => router.back()}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting || loadingPlans}>
              {submitting ? 'Saving...' : 'Save Member'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
