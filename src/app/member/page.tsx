'use client';

import React from 'react';
import Image from 'next/image';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import styles from './member.module.css';

export default function MemberDashboard() {
  // Mock data
  const member = {
    name: 'Priya',
    plan: {
      name: '1 Month Basic',
      startDate: '05 Feb 2024',
      endDate: '05 Mar 2024',
      status: 'active',
      nextPayment: 1500
    },
    recentPayments: [
      { id: 1, date: '05 Feb 2024', amount: 1500, method: 'UPI' }
    ]
  };

  return (
    <div className={styles.container}>
      <header className={styles.heroBanner}>
        <Image
          src="/images/hero-gym.jpg"
          alt="Dark luxury gym interior"
          fill
          priority
          sizes="(max-width: 1040px) 100vw, 1040px"
          className={styles.heroBannerImg}
        />
        <div className={styles.heroBannerScrim} aria-hidden="true" />
        <div className={styles.heroBannerContent}>
          <h1 className={styles.welcomeText}>Hi, {member.name}!</h1>
          <p className={styles.subText}>Here is your fitness overview</p>
        </div>
      </header>

      <div className={styles.grid}>
        <Card className={styles.planCard}>
          <CardContent style={{ padding: 'var(--spacing-6)' }}>
            <div className={styles.planTitle}>Current Plan</div>
            <div className={styles.planName}>{member.plan.name}</div>
            
            <div className={styles.planDates}>
              <div>
                <div style={{ opacity: 0.8, fontSize: '0.75rem' }}>Started</div>
                <div>{member.plan.startDate}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ opacity: 0.8, fontSize: '0.75rem' }}>Expires</div>
                <div>{member.plan.endDate}</div>
              </div>
            </div>
            
            <div style={{ marginTop: 'var(--spacing-4)' }}>
              <Button variant="primary" fullWidth>
                Renew Plan (₹{member.plan.nextPayment})
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Payments</CardTitle>
          </CardHeader>
          <CardContent>
            {member.recentPayments.map(payment => (
              <div key={payment.id} className={styles.detailRow}>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span className={styles.detailValue}>₹{payment.amount}</span>
                  <span className={styles.detailLabel}>via {payment.method}</span>
                </div>
                <span className={styles.detailLabel}>{payment.date}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
