'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { GlassWater } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import styles from './diet.module.css';

// Mock Assigned Diet Plan
const todayDiet = {
  meals: [
    { id: 1, name: 'Breakfast', items: 'Oatmeal, 2 Boiled Eggs, Black Coffee' },
    { id: 2, name: 'Lunch', items: 'Grilled Chicken Breast, Quinoa, Broccoli' },
    { id: 3, name: 'Snack', items: 'Protein Shake, Handful of Almonds' },
    { id: 4, name: 'Dinner', items: 'Baked Salmon, Sweet Potato, Asparagus' }
  ]
};

export default function MemberDiet() {
  const [loggedMeals, setLoggedMeals] = useState<Record<number, boolean>>({});
  const [waterGlasses, setWaterGlasses] = useState(0);
  const [isSaved, setIsSaved] = useState(false);

  const toggleMeal = (id: number) => {
    setLoggedMeals(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSaveLogs = () => {
    // In real app, save to Supabase
    setIsSaved(true);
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
          <p className={styles.subText}>Track your meals and hydration</p>
        </div>
      </header>

      {isSaved ? (
        <Card>
          <CardContent style={{ padding: 'var(--spacing-8)', textAlign: 'center' }}>
            <h2 style={{ color: 'var(--success)', marginBottom: 'var(--spacing-2)' }}>Great Job! 🎉</h2>
            <p className={styles.subText}>Your food log has been saved for today.</p>
            <Button variant="secondary" onClick={() => setIsSaved(false)} style={{ marginTop: 'var(--spacing-4)' }}>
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
            <div className={styles.mealList}>
              {todayDiet.meals.map((meal) => (
                <div key={meal.id} className={styles.mealItem}>
                  <div className={styles.mealHeader}>
                    <div className={styles.mealName}>{meal.name}</div>
                    <input 
                      type="checkbox" 
                      className={styles.checkbox}
                      checked={!!loggedMeals[meal.id]}
                      onChange={() => toggleMeal(meal.id)}
                    />
                  </div>
                  <div className={styles.mealItems}>{meal.items}</div>
                </div>
              ))}
            </div>

            <div className={styles.waterSection}>
              <div className={styles.waterInfo}>
                <GlassWater className={styles.waterIcon} size={28} />
                <div>
                  <div style={{ fontWeight: 600 }}>Water Intake</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Goal: 8 glasses</div>
                </div>
              </div>
              <div className={styles.waterControls}>
                <Button variant="secondary" onClick={() => setWaterGlasses(Math.max(0, waterGlasses - 1))}>-</Button>
                <span className={styles.waterCount}>{waterGlasses}</span>
                <Button variant="secondary" onClick={() => setWaterGlasses(waterGlasses + 1)}>+</Button>
              </div>
            </div>

            <div className={styles.actions}>
              <Button variant="primary" onClick={handleSaveLogs}>
                Save Daily Log
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
