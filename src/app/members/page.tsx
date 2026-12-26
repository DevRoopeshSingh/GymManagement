'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import styles from './members.module.css';

// Mock Data
const initialMembers = [
  { id: 1, name: 'Rahul Sharma', phone: '+91 9876543210', plan: '3 Months Pro', status: 'active', joined: '12 Jan 2024' },
  { id: 2, name: 'Priya Patel', phone: '+91 9876543211', plan: '1 Month Basic', status: 'active', joined: '05 Feb 2024' },
  { id: 3, name: 'Amit Kumar', phone: '+91 9876543212', plan: '6 Months Elite', status: 'expired', joined: '10 Aug 2023' },
];

export default function MembersList() {
  const [searchTerm, setSearchTerm] = useState('');

  const members = initialMembers.filter(m => 
    m.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    m.phone.includes(searchTerm)
  );

  return (
    <div className={styles.container}>
      <header className={styles.heroBanner}>
        <Image
          src="/images/coaching-floor.jpg"
          alt="Trainer and member on the gym floor"
          fill
          sizes="(max-width: 1200px) 100vw, 1200px"
          className={styles.heroBannerImg}
        />
        <div className={styles.heroBannerScrim} aria-hidden="true" />
        <div className={styles.heroBannerContent}>
          <h1 className={styles.title}>Members</h1>
          <Link href="/members/new">
            <Button variant="primary">Add Member</Button>
          </Link>
        </div>
      </header>

      <div className={styles.controls}>
        <div className={styles.search}>
          <Input 
            placeholder="Search by name or phone..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <div className={styles.tableContainer}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.th}>Name</th>
              <th className={styles.th}>Phone</th>
              <th className={styles.th}>Current Plan</th>
              <th className={styles.th}>Status</th>
              <th className={styles.th}>Joined Date</th>
              <th className={styles.th}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {members.map((member) => (
              <tr key={member.id} className={styles.tr}>
                <td className={styles.td}>{member.name}</td>
                <td className={styles.td}>{member.phone}</td>
                <td className={styles.td}>{member.plan}</td>
                <td className={styles.td}>
                  <span className={`${styles.badge} ${member.status === 'active' ? styles.badgeActive : styles.badgeExpired}`}>
                    {member.status.charAt(0).toUpperCase() + member.status.slice(1)}
                  </span>
                </td>
                <td className={styles.td}>{member.joined}</td>
                <td className={styles.td}>
                  <button className={styles.actionBtn}>View Profile</button>
                </td>
              </tr>
            ))}
            {members.length === 0 && (
              <tr>
                <td colSpan={6} className={styles.td} style={{ textAlign: 'center', padding: '2rem' }}>
                  No members found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
