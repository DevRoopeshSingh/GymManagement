'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import styles from './workouts.module.css';

interface ExerciseLogItem {
  id: string;
  name: string;
  sets: string;
  reps: string;
  weight: string;
}

interface WorkoutApiResponse {
  date?: string;
  assignedPlan?: {
    id: string;
    name: string;
    level: string;
    days: Array<{ day: string; exercises: string[] | string }>;
  } | null;
  todayLog?: {
    id: string;
    exercises_json: Array<{ name: string; sets: number; reps: number; weight?: string }>;
    notes: string | null;
  } | null;
  error?: string;
}

function buildExercisesFromPlan(
  plan: NonNullable<WorkoutApiResponse['assignedPlan']>
): ExerciseLogItem[] {
  const firstDay = plan.days?.[0];
  if (!firstDay) return [];
  const rawList = Array.isArray(firstDay.exercises)
    ? firstDay.exercises
    : String(firstDay.exercises)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

  return rawList.map((label, idx) => {
    const match = label.match(/^(.*?)\s+(\d+)\s*x\s*(\d+)/i);
    if (match) {
      return {
        id: `${idx}-${match[1].trim()}`,
        name: match[1].trim(),
        sets: match[2],
        reps: match[3],
        weight: '',
      };
    }
    return {
      id: `${idx}-${label}`,
      name: label,
      sets: '3',
      reps: '10',
      weight: '',
    };
  });
}

export default function MemberWorkouts() {
  const [planName, setPlanName] = useState('');
  const [dayLabel, setDayLabel] = useState('');
  const [exercises, setExercises] = useState<ExerciseLogItem[]>([]);
  const [notes, setNotes] = useState('');
  const [isLogged, setIsLogged] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const hydrateFromApi = (data: WorkoutApiResponse) => {
    setPlanName(data.assignedPlan?.name ?? '');
    setDayLabel(data.assignedPlan?.days?.[0]?.day ?? 'Today');
    if (data.todayLog && Array.isArray(data.todayLog.exercises_json) && data.todayLog.exercises_json.length > 0) {
      setExercises(
        data.todayLog.exercises_json.map((ex, i) => ({
          id: `${i}-${ex.name}`,
          name: ex.name,
          sets: String(ex.sets ?? 0),
          reps: String(ex.reps ?? 0),
          weight: ex.weight ?? '',
        }))
      );
      setNotes(data.todayLog.notes ?? '');
      setIsLogged(true);
    } else if (data.assignedPlan) {
      setExercises(buildExercisesFromPlan(data.assignedPlan));
      setNotes('');
      setIsLogged(false);
    } else {
      setExercises([]);
      setIsLogged(false);
    }
  };

  const loadWorkouts = useCallback(async () => {
    setError('');
    try {
      const res = await fetch('/api/member/workouts', { cache: 'no-store' });
      const data = (await res.json()) as WorkoutApiResponse;
      if (!res.ok) {
        setError(data.error ?? 'Could not load your workout plan.');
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
        const res = await fetch('/api/member/workouts', { cache: 'no-store' });
        const data = (await res.json()) as WorkoutApiResponse;
        if (!active) return;
        if (!res.ok) {
          setError(data.error ?? 'Could not load your workout plan.');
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

  const handleUpdateExercise = (id: string, field: 'sets' | 'reps' | 'weight', value: string) => {
    setExercises((prev) =>
      prev.map((ex) => (ex.id === id ? { ...ex, [field]: value } : ex))
    );
  };

  const handleLogWorkout = async () => {
    setError('');
    if (exercises.length === 0) {
      setError('No exercises available to log.');
      return;
    }

    const invalid = exercises.some(
      (ex) =>
        ex.sets === '' ||
        ex.reps === '' ||
        Number(ex.sets) < 0 ||
        Number(ex.reps) < 0 ||
        !Number.isFinite(Number(ex.sets)) ||
        !Number.isFinite(Number(ex.reps))
    );
    if (invalid) {
      setError('Please enter valid sets and reps for each exercise.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/member/workouts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exercises: exercises.map((ex) => ({
            name: ex.name,
            sets: Number(ex.sets),
            reps: Number(ex.reps),
            weight: ex.weight,
          })),
          notes,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not save workout log.');
        return;
      }
      setIsLogged(true);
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
          src="/images/auth-strength.jpg"
          alt="Barbell plates in a dark strength gym"
          fill
          sizes="(max-width: 820px) 100vw, 820px"
          className={styles.heroBannerImg}
        />
        <div className={styles.heroBannerScrim} aria-hidden="true" />
        <div className={styles.heroBannerContent}>
          <h1 className={styles.title}>Today&apos;s Workout</h1>
          <p className={styles.subText}>
            {planName ? `${planName} — ${dayLabel}` : 'Your assigned workout routine'}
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
          <Button type="button" variant="secondary" onClick={() => void loadWorkouts()}>
            Retry
          </Button>
        </div>
      )}

      {loading ? (
        <Card>
          <CardContent style={{ padding: 'var(--spacing-6)', color: 'var(--text-muted)' }}>
            Loading your workout plan...
          </CardContent>
        </Card>
      ) : exercises.length === 0 ? (
        <Card>
          <CardContent style={{ padding: 'var(--spacing-6)', color: 'var(--text-muted)' }}>
            No workout plan assigned yet. Ask your trainer or gym owner to assign a workout template.
          </CardContent>
        </Card>
      ) : isLogged ? (
        <Card>
          <CardContent style={{ padding: 'var(--spacing-8)', textAlign: 'center' }}>
            <h2 style={{ color: 'var(--success)', marginBottom: 'var(--spacing-2)' }}>
              Workout Logged!
            </h2>
            <p className={styles.subText}>
              Your workout log has been saved for today ({exercises.length} exercises).
            </p>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsLogged(false)}
              style={{ marginTop: 'var(--spacing-4)' }}
            >
              Edit Log
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className={styles.card}>
          <CardHeader>
            <CardTitle>Log your sets</CardTitle>
          </CardHeader>
          <CardContent>
            <div className={styles.exerciseList}>
              {exercises.map((exercise) => (
                <div
                  key={exercise.id}
                  className={styles.exerciseItem}
                  data-exercise-name={exercise.name}
                >
                  <div className={styles.exerciseName}>{exercise.name}</div>
                  <div className={styles.logGrid}>
                    <div>
                      <div className={styles.logLabel}>Sets</div>
                      <Input
                        aria-label={`${exercise.name} sets`}
                        type="number"
                        min={0}
                        value={exercise.sets}
                        onChange={(e) => handleUpdateExercise(exercise.id, 'sets', e.target.value)}
                      />
                    </div>
                    <div>
                      <div className={styles.logLabel}>Reps/Secs</div>
                      <Input
                        aria-label={`${exercise.name} reps`}
                        type="number"
                        min={0}
                        value={exercise.reps}
                        onChange={(e) => handleUpdateExercise(exercise.id, 'reps', e.target.value)}
                      />
                    </div>
                    <div>
                      <div className={styles.logLabel}>Weight (kg)</div>
                      <Input
                        aria-label={`${exercise.name} weight`}
                        type="number"
                        min={0}
                        placeholder="e.g. 60"
                        value={exercise.weight}
                        onChange={(e) =>
                          handleUpdateExercise(exercise.id, 'weight', e.target.value)
                        }
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ marginTop: '1.25rem' }}>
              <Input
                label="Session Notes (Optional)"
                placeholder="Felt strong on squats today"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <div className={styles.actions}>
              <Button
                type="button"
                variant="primary"
                disabled={saving}
                onClick={() => void handleLogWorkout()}
              >
                {saving ? 'Saving...' : 'Save Workout Log'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
