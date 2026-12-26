'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import styles from './diet-plans.module.css';

// Mock Data
const initialDietPlans = [
  { 
    id: 1, 
    name: 'Fat Loss Fundamentals', 
    goal: 'weight_loss', 
    macros: { calories: 1800, protein: 140, carbs: 150, fat: 60 },
    meals: [
      { meal: 'Breakfast', items: 'Oatmeal, 2 Boiled Eggs, Black Coffee' },
      { meal: 'Lunch', items: 'Grilled Chicken Breast, Quinoa, Broccoli' },
      { meal: 'Dinner', items: 'Baked Salmon, Sweet Potato, Asparagus' }
    ]
  },
  { 
    id: 2, 
    name: 'Lean Bulk', 
    goal: 'muscle_gain',
    macros: { calories: 2800, protein: 180, carbs: 300, fat: 80 }, 
    meals: [
      { meal: 'Breakfast', items: '4 Scrambled Eggs, 2 slices Whole Wheat Toast, Avocado' },
      { meal: 'Pre-Workout', items: 'Banana, Whey Protein Shake' },
      { meal: 'Lunch', items: 'Chicken Thighs, White Rice, Mixed Vegetables' },
      { meal: 'Dinner', items: 'Lean Ground Beef, Pasta, Tomato Sauce' }
    ]
  },
];

export default function DietPlansList() {
  const [plans] = useState(initialDietPlans);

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
          <h1 className={styles.title}>Diet Templates</h1>
          <Button variant="primary">Create Diet Plan</Button>
        </div>
      </header>

      <div className={styles.grid}>
        {plans.map((plan) => (
          <Card key={plan.id}>
            <CardHeader>
              <CardTitle>{plan.name}</CardTitle>
              <span className={`${styles.badge} ${
                plan.goal === 'weight_loss' ? styles.badgeWeightLoss : 
                plan.goal === 'muscle_gain' ? styles.badgeMuscleGain : 
                styles.badgeMaintenance
              }`}>
                {plan.goal.replace('_', ' ').toUpperCase()}
              </span>
            </CardHeader>
            <CardContent>
              <div className={styles.macros}>
                <span>{plan.macros.calories} kcal</span>
                <span>{plan.macros.protein}g P</span>
                <span>{plan.macros.carbs}g C</span>
                <span>{plan.macros.fat}g F</span>
              </div>

              <div className={styles.mealsList}>
                {plan.meals.map((m, i) => (
                  <div key={i} className={styles.mealItem}>
                    <div className={styles.mealName}>{m.meal}</div>
                    <div className={styles.foodItems}>{m.items}</div>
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
