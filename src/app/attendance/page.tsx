'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import styles from './attendance.module.css';

// Mock Data
const initialMembers = [
  { id: 1, name: 'Rahul Sharma', plan: '3 Months Pro', isPresent: false },
  { id: 2, name: 'Priya Patel', plan: '1 Month Basic', isPresent: true },
  { id: 3, name: 'Amit Kumar', plan: '6 Months Elite', isPresent: false },
];

export default function Attendance() {
  const [members, setMembers] = useState(initialMembers);
  const [searchTerm, setSearchTerm] = useState('');

  const filteredMembers = members.filter(m => 
    m.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const toggleAttendance = (id: number) => {
    setMembers(members.map(m => 
      m.id === id ? { ...m, isPresent: !m.isPresent } : m
    ));
  };

  return (
    <div className={styles.container}>
      <header className={styles.heroBanner}>
        <Image
          src="/images/gym-reception.jpg"
          alt="Gym check-in reception desk"
          fill
          sizes="(max-width: 860px) 100vw, 860px"
          className={styles.heroBannerImg}
        />
        <div className={styles.heroBannerScrim} aria-hidden="true" />
        <div className={styles.heroBannerContent}>
          <h1 className={styles.title}>Mark Attendance</h1>
          <p className={styles.subText}>{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}</p>
        </div>
      </header>

      <div className={styles.card}>
        <div className={styles.searchSection}>
          <div className={styles.searchInput}>
            <Input 
              placeholder="Search member by name..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        <div className={styles.list}>
          {filteredMembers.map((member) => (
            <div key={member.id} className={styles.memberItem}>
              <div className={styles.memberInfo}>
                <span className={styles.memberName}>{member.name}</span>
                <span className={styles.memberPlan}>{member.plan}</span>
              </div>
              
              <div>
                {member.isPresent ? (
                  <Button variant="ghost" onClick={() => toggleAttendance(member.id)} style={{ color: 'var(--success)' }}>
                    ✓ Marked Present
                  </Button>
                ) : (
                  <Button variant="secondary" onClick={() => toggleAttendance(member.id)}>
                    Mark Present
                  </Button>
                )}
              </div>
            </div>
          ))}
          {filteredMembers.length === 0 && (
            <div style={{ textAlign: 'center', padding: 'var(--spacing-4)', color: 'var(--text-secondary)' }}>
              No members found.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
