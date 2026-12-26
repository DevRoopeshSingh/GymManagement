'use client';

import React from 'react';
import Image from 'next/image';
import { Users, UserCheck, AlertCircle, IndianRupee } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import Link from 'next/link';
import styles from './dashboard.module.css';

// Mock Data
const kpis = [
  { label: 'Total Members', value: '142', icon: Users },
  { label: 'Active Members', value: '120', icon: UserCheck },
  { label: 'Expiring This Week', value: '8', icon: AlertCircle },
  { label: 'Revenue This Month', value: '₹45,000', icon: IndianRupee },
];

const renewals = [
  { id: 1, name: 'Rahul Sharma', plan: '3 Months Pro', expiry: 'Today', status: 'critical' },
  { id: 2, name: 'Priya Patel', plan: '1 Month Basic', expiry: 'Tomorrow', status: 'critical' },
  { id: 3, name: 'Amit Kumar', plan: '6 Months Elite', expiry: 'In 3 days', status: 'warning' },
  { id: 4, name: 'Neha Singh', plan: '1 Month Basic', expiry: 'In 5 days', status: 'warning' },
];

export default function Dashboard() {
  return (
    <div className={styles.container}>
      <header className={styles.heroBanner}>
        <Image
          src="/images/gym-reception.jpg"
          alt="Modern dark gym reception counter"
          fill
          priority
          sizes="(max-width: 1200px) 100vw, 1200px"
          className={styles.heroBannerImg}
        />
        <div className={styles.heroBannerScrim} aria-hidden="true" />
        <div className={styles.heroBannerContent}>
          <h1 className={styles.title}>Dashboard</h1>
          <Link href="/members/new">
            <Button variant="primary">Add Member</Button>
          </Link>
        </div>
      </header>

      <section className={styles.kpiGrid}>
        {kpis.map((kpi, index) => {
          const Icon = kpi.icon;
          return (
            <div key={index} className={styles.kpiCard}>
              <div className={styles.kpiIconWrapper}>
                <Icon size={24} />
              </div>
              <div className={styles.kpiInfo}>
                <span className={styles.kpiLabel}>{kpi.label}</span>
                <span className={styles.kpiValue}>{kpi.value}</span>
              </div>
            </div>
          );
        })}
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Upcoming Renewals</h2>
        <div className={styles.tableContainer}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.th}>Member Name</th>
                <th className={styles.th}>Plan</th>
                <th className={styles.th}>Expiry Date</th>
                <th className={styles.th}>Action</th>
              </tr>
            </thead>
            <tbody>
              {renewals.map((member) => (
                <tr key={member.id} className={styles.tr}>
                  <td className={styles.td}>{member.name}</td>
                  <td className={styles.td}>{member.plan}</td>
                  <td className={styles.td}>
                    <span className={`${styles.badge} ${member.status === 'critical' ? styles.badgeDanger : styles.badgeWarning}`}>
                      {member.expiry}
                    </span>
                  </td>
                  <td className={styles.td}>
                    <button className={styles.actionBtn}>Record Payment</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
