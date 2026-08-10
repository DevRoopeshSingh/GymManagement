'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import styles from './new.module.css';

export default function AddMember() {
  const router = useRouter();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Mock submit
    router.push('/members');
  };

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <h1 className={styles.title}>Add New Member</h1>
      </header>

      <div className={styles.formCard}>
        <form onSubmit={handleSubmit}>
          <div className={styles.formGrid}>
            <h2 className={styles.sectionTitle}>Personal Information</h2>
            
            <Input label="Full Name" placeholder="Jane Doe" required />
            <Input label="Phone Number" placeholder="+91 9876543210" required />
            <Input label="Date of Birth" type="date" required />
            
            <div className="input-group">
              <label className={styles.label} style={{ fontSize: '0.875rem', fontWeight: 500, color: 'var(--text-primary)', display: 'block', marginBottom: 'var(--spacing-1)' }}>Gender</label>
              <select style={{ width: '100%', height: '2.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', backgroundColor: 'var(--surface)', padding: '0 var(--spacing-3)' }}>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>

            <h2 className={styles.sectionTitle}>Emergency Contact</h2>
            <Input label="Contact Name" placeholder="John Doe" />
            <Input label="Contact Phone" placeholder="+91 9876543210" />

            <h2 className={styles.sectionTitle}>Membership Plan</h2>
            
            <div className="input-group">
              <label className={styles.label} style={{ fontSize: '0.875rem', fontWeight: 500, color: 'var(--text-primary)', display: 'block', marginBottom: 'var(--spacing-1)' }}>Select Plan</label>
              <select style={{ width: '100%', height: '2.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', backgroundColor: 'var(--surface)', padding: '0 var(--spacing-3)' }}>
                <option value="1">1 Month Basic (₹1,500)</option>
                <option value="2">3 Months Pro (₹4,000)</option>
                <option value="3">6 Months Elite (₹7,500)</option>
              </select>
            </div>

            <Input label="Start Date" type="date" defaultValue={new Date().toISOString().split('T')[0]} required />
            
            <div className={styles.fullWidth}>
              <Input label="Fitness Goals (Optional)" placeholder="Weight loss, muscle gain, etc." />
            </div>
          </div>

          <div className={styles.actions}>
            <Button type="button" variant="ghost" onClick={() => router.back()}>Cancel</Button>
            <Button type="submit" variant="primary">Save Member</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
