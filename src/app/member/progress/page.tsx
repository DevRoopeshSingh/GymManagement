'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import styles from './progress.module.css';

// Mock Progress History
const initialHistory = [
  { id: 1, date: '10 Aug 2024', weight: 75.5 },
  { id: 2, date: '01 Aug 2024', weight: 76.2 },
  { id: 3, date: '15 Jul 2024', weight: 77.0 },
  { id: 4, date: '01 Jul 2024', weight: 78.5 },
];

export default function MemberProgress() {
  const [history, setHistory] = useState(initialHistory);
  const [weight, setWeight] = useState('');
  const [notes, setNotes] = useState('');

  const handleLogProgress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!weight) return;

    const newLog = {
      id: Date.now(),
      date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      weight: parseFloat(weight)
    };

    setHistory([newLog, ...history]);
    setWeight('');
    setNotes('');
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

      <Card className={styles.card}>
        <CardHeader>
          <CardTitle>Log Today&apos;s Weight</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogProgress}>
            <div className={styles.logGrid}>
              <Input 
                label="Weight (kg)" 
                type="number" 
                step="0.1"
                placeholder="75.5"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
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
              <Button type="submit" variant="primary">Log Progress</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>History</CardTitle>
        </CardHeader>
        <CardContent>
          <div className={styles.historyList}>
            {history.map((log) => (
              <div key={log.id} className={styles.historyItem}>
                <div className={styles.historyDate}>{log.date}</div>
                <div className={styles.historyWeight}>{log.weight.toFixed(1)} kg</div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
