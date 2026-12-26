'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import styles from './workouts.module.css';

// Mock Assigned Workout Plan
const todayWorkout = {
  day: 'Monday',
  exercises: [
    { id: 1, name: 'Barbell Squats', sets: 3, reps: 10, weight: '' },
    { id: 2, name: 'Pushups', sets: 3, reps: 15, weight: '0' },
    { id: 3, name: 'Plank', sets: 3, reps: 60, weight: '0' } // reps = seconds here for simplicity
  ]
};

export default function MemberWorkouts() {
  const [exercises, setExercises] = useState(todayWorkout.exercises);
  const [isLogged, setIsLogged] = useState(false);

  const handleUpdateExercise = (id: number, field: string, value: string) => {
    setExercises(exercises.map(ex => 
      ex.id === id ? { ...ex, [field]: value } : ex
    ));
  };

  const handleLogWorkout = () => {
    // In real app, save to Supabase
    setIsLogged(true);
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
          <p className={styles.subText}>{todayWorkout.day} Routine</p>
        </div>
      </header>

      {isLogged ? (
        <Card>
          <CardContent style={{ padding: 'var(--spacing-8)', textAlign: 'center' }}>
            <h2 style={{ color: 'var(--success)', marginBottom: 'var(--spacing-2)' }}>Great Job! 🎉</h2>
            <p className={styles.subText}>Your workout has been logged successfully.</p>
            <Button variant="secondary" onClick={() => setIsLogged(false)} style={{ marginTop: 'var(--spacing-4)' }}>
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
                <div key={exercise.id} className={styles.exerciseItem}>
                  <div className={styles.exerciseName}>{exercise.name}</div>
                  <div className={styles.logGrid}>
                    <div>
                      <div className={styles.logLabel}>Sets</div>
                      <Input 
                        type="number" 
                        value={exercise.sets.toString()} 
                        onChange={(e) => handleUpdateExercise(exercise.id, 'sets', e.target.value)} 
                      />
                    </div>
                    <div>
                      <div className={styles.logLabel}>Reps/Secs</div>
                      <Input 
                        type="number" 
                        value={exercise.reps.toString()} 
                        onChange={(e) => handleUpdateExercise(exercise.id, 'reps', e.target.value)} 
                      />
                    </div>
                    <div>
                      <div className={styles.logLabel}>Weight (kg)</div>
                      <Input 
                        type="number" 
                        placeholder="e.g. 60"
                        value={exercise.weight} 
                        onChange={(e) => handleUpdateExercise(exercise.id, 'weight', e.target.value)} 
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className={styles.actions}>
              <Button variant="primary" onClick={handleLogWorkout}>
                Save Workout Log
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
