'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { formatDisplayDate } from '@/utils/dates';
import styles from './progress.module.css';

interface ProgressEntry {
  id: string;
  date: string;
  weightKg: number;
  notes: string | null;
}

export default function MemberProgress() {
  const [history, setHistory] = useState<ProgressEntry[]>([]);
  const [weight, setWeight] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldError, setFieldError] = useState('');

  const loadHistory = useCallback(async () => {
    setError('');
    try {
      const res = await fetch('/api/member/progress', { cache: 'no-store' });
      const data = (await res.json()) as { history?: ProgressEntry[]; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not load progress history.');
        return;
      }
      setHistory(data.history ?? []);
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
        const res = await fetch('/api/member/progress', { cache: 'no-store' });
        const data = (await res.json()) as { history?: ProgressEntry[]; error?: string };
        if (!active) return;
        if (!res.ok) {
          setError(data.error ?? 'Could not load progress history.');
          return;
        }
        setHistory(data.history ?? []);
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

  const handleLogProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFieldError('');

    const parsedWeight = Number(weight);
    if (!weight.trim() || !Number.isFinite(parsedWeight) || parsedWeight <= 0 || parsedWeight > 500) {
      setFieldError('Enter a valid weight in kg (greater than 0 and under 500).');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/member/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          weightKg: parsedWeight,
          notes: notes.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { entry?: ProgressEntry; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not save progress log.');
        return;
      }
      setWeight('');
      setNotes('');
      await loadHistory();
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
          src="/images/member-progress.jpg"
          alt="Smart scale, measuring tape, and kettlebell on dark floor"
          fill
          sizes="(max-width: 820px) 100vw, 820px"
          className={styles.heroBannerImg}
        />
        <div className={styles.heroBannerScrim} aria-hidden="true" />
        <div className={styles.heroBannerContent}>
          <h1 className={styles.title}>Progress Tracking</h1>
          <p className={styles.subText}>Log your weight and see your journey</p>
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
          <Button type="button" variant="secondary" onClick={() => void loadHistory()}>
            Retry
          </Button>
        </div>
      )}

      <Card className={styles.card}>
        <CardHeader>
          <CardTitle>Log Today&apos;s Weight</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogProgress} noValidate>
            <div className={styles.logGrid}>
              <Input
                label="Weight (kg)"
                type="number"
                step="0.1"
                min="1"
                placeholder="75.5"
                value={weight}
                onChange={(e) => {
                  setWeight(e.target.value);
                  if (fieldError) setFieldError('');
                }}
                error={fieldError}
                required
              />
              <Input
                label="Notes (Optional)"
                placeholder="Feeling great today!"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <div className={styles.actions}>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? 'Saving...' : 'Log Progress'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>History</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              Loading progress history...
            </p>
          ) : history.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              No progress entries yet. Log your first weight above!
            </p>
          ) : (
            <div className={styles.historyList}>
              {history.map((log) => (
                <div key={log.id} className={styles.historyItem} data-progress-id={log.id}>
                  <div>
                    <div className={styles.historyDate}>{formatDisplayDate(log.date)}</div>
                    {log.notes && (
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-body)', marginTop: '0.15rem' }}>
                        {log.notes}
                      </div>
                    )}
                  </div>
                  <div className={styles.historyWeight}>{log.weightKg.toFixed(1)} kg</div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
