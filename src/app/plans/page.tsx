'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Check, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { createClient } from '@/utils/supabase/client';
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

export default function PlansList() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const fetchPlans = React.useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase.from('plans').select('*').order('created_at', { ascending: false });
    if (data) setPlans(data as Plan[]);
  }, []);

  // Fetch plans on mount
  React.useEffect(() => {
    let active = true;
    const loadPlans = async () => {
      const supabase = createClient();
      const { data } = await supabase.from('plans').select('*').order('created_at', { ascending: false });
      if (active && data) setPlans(data as Plan[]);
    };
    void loadPlans();
    return () => {
      active = false;
    };
  }, []);

  // Form state
  const [planName, setPlanName] = useState('');
  const [duration, setDuration] = useState('');
  const [price, setPrice] = useState('');
  const [features, setFeatures] = useState('');

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planName || !duration || !price) return;

    const supabase = createClient();
    
    // In a real app we'd attach the gym_id from the logged-in user.
    // For now we will rely on Supabase to insert if gym_id allows nullable or we fetch a dummy.
    // Wait, gym_profiles must exist first. We'll pass a dummy gym_id if it's missing, or we'll get it from auth.
    // For the MVP, we just assume the first gym profile.
    const { data: gymProfile } = await supabase.from('gym_profiles').select('gym_id').limit(1).single();

    if (!gymProfile) {
      alert("Please create a Gym Profile first.");
      return;
    }

    const { error } = await supabase.from('plans').insert([
      {
        gym_id: gymProfile.gym_id,
        name: planName,
        duration_days: parseInt(duration),
        price: parseInt(price),
        features_json: features.split('\n').filter(f => f.trim() !== ''),
      }
    ]);

    if (!error) {
      fetchPlans();
      setIsModalOpen(false);
      // Reset form
      setPlanName('');
      setDuration('');
      setPrice('');
      setFeatures('');
    } else {
      console.error(error);
      alert("Failed to create plan");
    }
  };

  return (
    <div className={styles.container}>
      <header className={styles.heroBanner}>
        <Image
          src="/images/plans-membership.jpg"
          alt="Minimalist dark gym locker lounge"
          fill
          sizes="(max-width: 1200px) 100vw, 1200px"
          className={styles.heroBannerImg}
        />
        <div className={styles.heroBannerScrim} aria-hidden="true" />
        <div className={styles.heroBannerContent}>
          <h1 className={styles.title}>Membership Plans</h1>
          <Button variant="primary" onClick={() => setIsModalOpen(true)}>Create Plan</Button>
        </div>
      </header>

      <div className={styles.grid}>
        {plans.map((plan) => (
          <Card key={plan.id} className={styles.planCard}>
            <CardHeader>
              <CardTitle>{plan.name}</CardTitle>
              <CardDescription>
                <div className={styles.planPrice}>
                  ₹{plan.price.toLocaleString()} <span className={styles.planDuration}>/ {plan.duration_days} days</span>
                </div>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className={styles.featuresList}>
                {(plan.features_json || []).map((feature: string, i: number) => (
                  <li key={i} className={styles.featureItem}>
                    <Check size={16} className={styles.checkIcon} />
                    {feature}
                  </li>
                ))}
              </ul>
              
              <div className={styles.cardFooter}>
                <Button variant="ghost">Edit</Button>
                <Button variant="danger">Delete</Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {isModalOpen && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalContent}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Create New Plan</h2>
              <button className={styles.closeBtn} onClick={() => setIsModalOpen(false)}>
                <X size={24} />
              </button>
            </div>
            
            <form onSubmit={handleCreatePlan}>
              <div className={styles.modalBody}>
                <Input 
                  label="Plan Name" 
                  placeholder="e.g. Annual VIP" 
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  required 
                />
                
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <Input 
                    label="Duration (days)" 
                    type="number" 
                    placeholder="365" 
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    required 
                  />
                  <Input 
                    label="Price (₹)" 
                    type="number" 
                    placeholder="12000" 
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    required 
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.875rem', fontWeight: 500, color: 'var(--text-primary)', display: 'block', marginBottom: 'var(--spacing-1)' }}>
                    Features (one per line)
                  </label>
                  <textarea 
                    className={styles.textarea}
                    placeholder="Access to all equipment&#10;Free locker&#10;Monthly progress tracking"
                    value={features}
                    onChange={(e) => setFeatures(e.target.value)}
                  />
                </div>
              </div>
              
              <div className={styles.modalFooter}>
                <Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                <Button type="submit" variant="primary">Create Plan</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
