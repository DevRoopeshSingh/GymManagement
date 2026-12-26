'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import styles from './workout-plans.module.css';

// Mock Data
const initialWorkoutPlans = [
  { 
    id: 1, 
    name: 'Full Body Fundamentals', 
    level: 'beginner', 
    days: [
      { day: 'Monday', exercises: 'Squats, Pushups, Plank' },
      { day: 'Wednesday', exercises: 'Lunges, Dumbbell Rows, Crunches' },
      { day: 'Friday', exercises: 'Deadlifts, Overhead Press, Russian Twists' }
    ]
  },
  { 
    id: 2, 
    name: 'Hypertrophy Split', 
    level: 'intermediate', 
    days: [
      { day: 'Monday', exercises: 'Bench Press, Incline DB Press, Tricep Extensions' },
      { day: 'Tuesday', exercises: 'Pullups, Barbell Rows, Bicep Curls' },
      { day: 'Thursday', exercises: 'Squats, Leg Press, Calf Raises' },
      { day: 'Friday', exercises: 'Overhead Press, Lateral Raises, Shrugs' }
    ]
  },
];

export default function WorkoutPlansList() {
  const [plans] = useState(initialWorkoutPlans);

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
          <h1 className={styles.title}>Workout Templates</h1>
          <Button variant="primary">Create Workout Plan</Button>
        </div>
      </header>

      <div className={styles.grid}>
        {plans.map((plan) => (
          <Card key={plan.id}>
            <CardHeader>
              <CardTitle>{plan.name}</CardTitle>
              <span className={`${styles.badge} ${
                plan.level === 'beginner' ? styles.badgeBeginner : 
                plan.level === 'intermediate' ? styles.badgeIntermediate : 
                styles.badgeAdvanced
              }`}>
                {plan.level.charAt(0).toUpperCase() + plan.level.slice(1)}
              </span>
            </CardHeader>
            <CardContent>
              <div className={styles.daysList}>
                {plan.days.map((d, i) => (
                  <div key={i} className={styles.dayItem}>
                    <div className={styles.dayName}>{d.day}</div>
                    <div className={styles.exercises}>{d.exercises}</div>
                  </div>
                ))}
              </div>
              
              <div className={styles.cardFooter}>
                <Button variant="ghost">Edit</Button>
                <Button variant="secondary">Assign to Member</Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
