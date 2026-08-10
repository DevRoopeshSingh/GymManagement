'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import styles from './profile.module.css';

export default function MemberProfile() {
  const router = useRouter();
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI');

  // Mock data
  const member = {
    name: 'Rahul Sharma',
    phone: '+91 9876543210',
    dob: '15 May 1995',
    gender: 'Male',
    goals: 'Muscle Gain',
    emergencyContact: 'Rohan Sharma (+91 9876543211)',
    plan: {
      name: '3 Months Pro',
      status: 'active',
      startDate: '12 Jan 2024',
      endDate: '12 Apr 2024',
      price: 4000
    },
    payments: [
      { id: 1, date: '12 Jan 2024', amount: 4000, method: 'UPI', status: 'Success' }
    ]
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    // Record payment logic
    setIsPaymentModalOpen(false);
  };

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.profileInfo}>
          <button onClick={() => router.back()} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}>
            <ArrowLeft size={24} />
          </button>
          <div className={styles.avatar}>
            {member.name.charAt(0)}
          </div>
          <div>
            <h1 className={styles.name}>{member.name}</h1>
            <p className={styles.phone}>{member.phone}</p>
          </div>
        </div>
        <Button variant="primary">Edit Profile</Button>
      </header>

      <div className={styles.grid}>
        <div className={styles.section}>
          <Card>
            <CardHeader>
              <CardTitle>Personal Details</CardTitle>
            </CardHeader>
            <CardContent>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Date of Birth</span>
                <span className={styles.detailValue}>{member.dob}</span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Gender</span>
                <span className={styles.detailValue}>{member.gender}</span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Goals</span>
                <span className={styles.detailValue}>{member.goals}</span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Emergency Contact</span>
                <span className={styles.detailValue}>{member.emergencyContact}</span>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className={styles.section}>
          <Card>
            <CardHeader>
              <div className={styles.cardHeader}>
                <CardTitle>Current Plan</CardTitle>
                <span className={`${styles.badge} ${member.plan.status === 'active' ? styles.badgeActive : styles.badgeExpired}`}>
                  {member.plan.status.toUpperCase()}
                </span>
              </div>
            </CardHeader>
            <CardContent>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Plan Name</span>
                <span className={styles.detailValue}>{member.plan.name}</span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Duration</span>
                <span className={styles.detailValue}>{member.plan.startDate} to {member.plan.endDate}</span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Price</span>
                <span className={styles.detailValue}>₹{member.plan.price}</span>
              </div>
              
              <div style={{ marginTop: 'var(--spacing-4)' }}>
                <Button variant="secondary" fullWidth onClick={() => setIsPaymentModalOpen(true)}>
                  Record Payment / Renew
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Payment History</CardTitle>
            </CardHeader>
            <CardContent>
              {member.payments.map(payment => (
                <div key={payment.id} className={styles.detailRow}>
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <span className={styles.detailValue}>₹{payment.amount} via {payment.method}</span>
                    <span className={styles.detailLabel}>{payment.date}</span>
                  </div>
                  <span className={`${styles.badge} ${styles.badgeActive}`}>{payment.status}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {isPaymentModalOpen && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalContent}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Record Payment</h2>
              <button className={styles.closeBtn} onClick={() => setIsPaymentModalOpen(false)}>
                <X size={24} />
              </button>
            </div>
            
            <form onSubmit={handleRecordPayment}>
              <div className={styles.modalBody}>
                <Input 
                  label="Amount (₹)" 
                  type="number" 
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  placeholder={member.plan.price.toString()}
                  required 
                />
                
                <div>
                  <label style={{ fontSize: '0.875rem', fontWeight: 500, color: 'var(--text-primary)', display: 'block', marginBottom: 'var(--spacing-1)' }}>Payment Method</label>
                  <select 
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    style={{ width: '100%', height: '2.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)', backgroundColor: 'var(--surface)', padding: '0 var(--spacing-3)' }}
                  >
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                  </select>
                </div>
              </div>
              
              <div className={styles.modalFooter}>
                <Button type="button" variant="ghost" onClick={() => setIsPaymentModalOpen(false)}>Cancel</Button>
                <Button type="submit" variant="primary">Confirm Payment</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
