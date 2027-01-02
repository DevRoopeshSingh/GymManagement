'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { GlassWater } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import styles from './diet.module.css';

interface MealItemState {
  id: string;
  meal: string;
  items: string;
  completed: boolean;
}

interface DietApiResponse {
  date?: string;
  dailyWaterGoalMl?: number;
  assignedPlan?: {
    id: string;
    name: string;
    goal: string;
    meals: Array<{ meal: string; items: string[] | string }>;
  } | null;
  todayLog?: {
    id: string;
    meals_json: Array<{ meal: string; items?: string; completed?: boolean }>;
    water_ml: number;
    notes: string | null;
  } | null;
  error?: string;
}

const ML_PER_GLASS = 250;

export default function MemberDiet() {
  const [planName, setPlanName] = useState('');
  const [goalGlasses, setGoalGlasses] = useState(10);
  const [meals, setMeals] = useState<MealItemState[]>([]);
  const [waterGlasses, setWaterGlasses] = useState(0);
  const [isSaved, setIsSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const hydrateFromApi = (data: DietApiResponse) => {
    setPlanName(data.assignedPlan?.name ?? '');
    const goalMl = data.dailyWaterGoalMl ?? 2500;
    setGoalGlasses(Math.max(1, Math.round(goalMl / ML_PER_GLASS)));

    const logMeals = data.todayLog?.meals_json ?? [];
    const loggedMap = new Map(logMeals.map((m) => [m.meal, Boolean(m.completed)]));

    if (data.assignedPlan?.meals && data.assignedPlan.meals.length > 0) {
      setMeals(
        data.assignedPlan.meals.map((m, idx) => ({
          id: `${idx}-${m.meal}`,
          meal: m.meal,
          items: Array.isArray(m.items) ? m.items.join(', ') : String(m.items ?? ''),
          completed: loggedMap.get(m.meal) ?? false,
        }))
      );
    } else if (logMeals.length > 0) {
      setMeals(
        logMeals.map((m, idx) => ({
          id: `${idx}-${m.meal}`,
          meal: m.meal,
          items: m.items ?? '',
          completed: Boolean(m.completed),
        }))
      );
    } else {
      setMeals([]);
    }

    if (data.todayLog) {
      setWaterGlasses(Math.max(0, Math.round((data.todayLog.water_ml ?? 0) / ML_PER_GLASS)));
      setIsSaved(true);
    } else {
      setWaterGlasses(0);
      setIsSaved(false);
    }
  };

  const loadDiet = useCallback(async () => {
    setError('');
    try {
      const res = await fetch('/api/member/diet', { cache: 'no-store' });
      const data = (await res.json()) as DietApiResponse;
      if (!res.ok) {
        setError(data.error ?? 'Could not load your diet log.');
        return;
      }
      hydrateFromApi(data);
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
        const res = await fetch('/api/member/diet', { cache: 'no-store' });
        const data = (await res.json()) as DietApiResponse;
        if (!active) return;
        if (!res.ok) {
          setError(data.error ?? 'Could not load your diet log.');
          return;
        }
        hydrateFromApi(data);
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

  const toggleMeal = (id: string) => {
    setMeals((prev) =>
      prev.map((m) => (m.id === id ? { ...m, completed: !m.completed } : m))
    );
  };

  const handleSaveLogs = async () => {
    setError('');
    setSaving(true);
    try {
      const res = await fetch('/api/member/diet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          meals: meals.map((m) => ({
            meal: m.meal,
            items: m.items,
            completed: m.completed,
          })),
          waterGlasses,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not save diet log.');
        return;
      }
      setIsSaved(true);
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.container}>
      <header className={styles.heroBanner}>
        <Image
          src="/images/wellness-nutrition.jpg"
          alt="Balanced high-protein meal bowl and water bottle"
          fill
          sizes="(max-width: 820px) 100vw, 820px"
          className={styles.heroBannerImg}
        />
        <div className={styles.heroBannerScrim} aria-hidden="true" />
        <div className={styles.heroBannerContent}>
          <h1 className={styles.title}>Today&apos;s Diet</h1>
          <p className={styles.subText}>
            {planName ? `${planName} — Track meals and hydration` : 'Track your meals and hydration'}
          </p>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '1rem',
            marginBottom: '1.25rem',
            padding: '0.85rem 1rem',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--danger-bg)',
            border: '1px solid var(--danger-border)',
            color: 'var(--danger-text)',
            fontSize: '0.88rem',
          }}
        >
          <span>{error}</span>
          <Button type="button" variant="secondary" onClick={() => void loadDiet()}>
            Retry
          </Button>
        </div>
      )}

      {loading ? (
        <Card>
          <CardContent style={{ padding: 'var(--spacing-6)', color: 'var(--text-muted)' }}>
            Loading your diet plan...
          </CardContent>
        </Card>
      ) : isSaved ? (
        <Card>
          <CardContent style={{ padding: 'var(--spacing-8)', textAlign: 'center' }}>
            <h2 style={{ color: 'var(--success)', marginBottom: 'var(--spacing-2)' }}>
              Daily Log Saved!
            </h2>
            <p className={styles.subText}>
              Hydration logged: {waterGlasses} / {goalGlasses} glasses ({waterGlasses * ML_PER_GLASS} ml).
            </p>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsSaved(false)}
              style={{ marginTop: 'var(--spacing-4)' }}
            >
              Update Log
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className={styles.card}>
          <CardHeader>
            <CardTitle>Log your meals</CardTitle>
          </CardHeader>
          <CardContent>
            {meals.length === 0 ? (
              <p className={styles.subText} style={{ marginBottom: '0.5rem' }}>
                No diet template assigned yet. You can still track your daily water intake below.
              </p>
            ) : (
              <div className={styles.mealList}>
                {meals.map((meal) => (
                  <div key={meal.id} className={styles.mealItem} data-meal-name={meal.meal}>
                    <div className={styles.mealHeader}>
                      <div className={styles.mealName}>{meal.meal}</div>
                      <input
                        type="checkbox"
                        aria-label={`Mark ${meal.meal} completed`}
                        className={styles.checkbox}
                        checked={meal.completed}
                        onChange={() => toggleMeal(meal.id)}
                      />
                    </div>
                    <div className={styles.mealItems}>{meal.items}</div>
                  </div>
                ))}
              </div>
            )}

            <div className={styles.waterSection}>
              <div className={styles.waterInfo}>
                <GlassWater className={styles.waterIcon} size={28} />
                <div>
                  <div style={{ fontWeight: 600 }}>Water Intake</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    Goal: {goalGlasses} glasses ({goalGlasses * ML_PER_GLASS} ml)
                  </div>
                </div>
              </div>
              <div className={styles.waterControls}>
                <Button
                  type="button"
                  variant="secondary"
                  aria-label="Decrease water glasses"
                  onClick={() => setWaterGlasses((prev) => Math.max(0, prev - 1))}
                >
                  -
                </Button>
                <span className={styles.waterCount} data-testid="water-count">
                  {waterGlasses}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  aria-label="Increase water glasses"
                  onClick={() => setWaterGlasses((prev) => prev + 1)}
                >
                  +
                </Button>
              </div>
            </div>

            <div className={styles.actions}>
              <Button
                type="button"
                variant="primary"
                disabled={saving}
                onClick={() => void handleSaveLogs()}
              >
                {saving ? 'Saving...' : 'Save Daily Log'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
