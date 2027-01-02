'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, X } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { formatDisplayDate, formatInr } from '@/utils/dates';
import styles from './profile.module.css';

interface MemberDetail {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  dob: string | null;
  gender: string | null;
  fitness_goals: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  status: string;
  joined_at: string;
  membership: {
    id: string;
    planId: string;
    planName: string;
    planPrice: number;
    durationDays: number;
    startDate: string;
    endDate: string;
    status: string;
  } | null;
  payments: Array<{
    id: string;
    amount: number;
    method: string;
    status: string;
    paidAt: string;
  }>;
}

export default function MemberProfile() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const memberId = params?.id;

  const [member, setMember] = useState<MemberDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'cash' | 'card' | 'other'>('upi');
  const [paymentError, setPaymentError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadMember = useCallback(async () => {
    if (!memberId) return;
    setLoadError('');
    try {
      const res = await fetch(`/api/members/${memberId}`, { cache: 'no-store' });
      const data = (await res.json()) as { member?: MemberDetail; error?: string };
      if (!res.ok || !data.member) {
        setLoadError(data.error ?? 'Member not found.');
        return;
      }
      setMember(data.member);
      setPaymentAmount(
        data.member.membership?.planPrice ? String(data.member.membership.planPrice) : ''
      );
    } catch {
      setLoadError('Unable to reach server.');
    } finally {
      setLoading(false);
    }
  }, [memberId]);

  useEffect(() => {
    if (!memberId) return;
    let active = true;
    const init = async () => {
      try {
        const res = await fetch(`/api/members/${memberId}`, { cache: 'no-store' });
        const data = (await res.json()) as { member?: MemberDetail; error?: string };
        if (!active) return;
        if (!res.ok || !data.member) {
          setLoadError(data.error ?? 'Member not found.');
          return;
        }
        setMember(data.member);
        setPaymentAmount(
          data.member.membership?.planPrice ? String(data.member.membership.planPrice) : ''
        );
      } catch {
        if (active) setLoadError('Unable to reach server.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [memberId]);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member?.membership) return;
    setPaymentError('');

    const parsed = Number(paymentAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setPaymentError('Please enter a valid payment amount greater than zero.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          membershipId: member.membership.id,
          amount: parsed,
          method: paymentMethod,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setPaymentError(data.error ?? 'Could not record payment.');
        setSubmitting(false);
        return;
      }
      setIsPaymentModalOpen(false);
      await loadMember();
    } catch {
      setPaymentError('Unable to reach server.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className={styles.container}>
        <p style={{ color: 'var(--text-muted)' }}>Loading member profile...</p>
      </div>
    );
  }

  if (loadError || !member) {
    return (
      <div className={styles.container}>
        <Button type="button" variant="ghost" onClick={() => router.push('/members')}>
          <ArrowLeft size={18} />
          <span>Back to Members</span>
        </Button>
        <p role="alert" style={{ marginTop: '1rem', color: 'var(--danger-text)' }}>
          {loadError || 'Member not found.'}
        </p>
      </div>
    );
  }

  const emergencyDisplay =
    member.emergency_contact_name || member.emergency_contact_phone
      ? `${member.emergency_contact_name ?? ''}${
          member.emergency_contact_phone ? ` (${member.emergency_contact_phone})` : ''
        }`.trim()
      : '—';

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.profileInfo}>
          <button
            type="button"
            aria-label="Go back"
            onClick={() => router.back()}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}
          >
            <ArrowLeft size={24} />
          </button>
          <Avatar name={member.name} size="lg" />
          <div>
            <h1 className={styles.name}>{member.name}</h1>
            <p className={styles.phone}>{member.phone ?? 'No phone'}</p>
          </div>
        </div>
      </header>

      <div className={styles.grid}>
        <div className={styles.section}>
          <Card>
            <CardHeader>
              <CardTitle>Personal Details</CardTitle>
            </CardHeader>
            <CardContent>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Email</span>
                <span className={styles.detailValue}>{member.email ?? '—'}</span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Date of Birth</span>
                <span className={styles.detailValue}>
                  {member.dob ? formatDisplayDate(member.dob) : '—'}
                </span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Gender</span>
                <span className={styles.detailValue}>
                  {member.gender ? member.gender.charAt(0).toUpperCase() + member.gender.slice(1) : '—'}
                </span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Goals</span>
                <span className={styles.detailValue}>{member.fitness_goals ?? '—'}</span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Emergency Contact</span>
                <span className={styles.detailValue}>{emergencyDisplay}</span>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className={styles.section}>
          <Card>
            <CardHeader>
              <div className={styles.cardHeader}>
                <CardTitle>Current Plan</CardTitle>
                {member.membership && (
                  <span
                    className={`${styles.badge} ${
                      member.membership.status === 'active' ? styles.badgeActive : styles.badgeExpired
                    }`}
                  >
                    {member.membership.status.toUpperCase()}
                  </span>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {member.membership ? (
                <>
                  <div className={styles.detailRow}>
                    <span className={styles.detailLabel}>Plan Name</span>
                    <span className={styles.detailValue}>{member.membership.planName}</span>
                  </div>
                  <div className={styles.detailRow}>
                    <span className={styles.detailLabel}>Duration</span>
                    <span className={styles.detailValue}>
                      {formatDisplayDate(member.membership.startDate)} to{' '}
                      {formatDisplayDate(member.membership.endDate)}
                    </span>
                  </div>
                  <div className={styles.detailRow}>
                    <span className={styles.detailLabel}>Price</span>
                    <span className={styles.detailValue}>
                      {formatInr(member.membership.planPrice)}
                    </span>
                  </div>

                  <div style={{ marginTop: 'var(--spacing-4)' }}>
                    <Button
                      variant="secondary"
                      fullWidth
                      onClick={() => {
                        setPaymentError('');
                        setPaymentAmount(String(member.membership?.planPrice || ''));
                        setIsPaymentModalOpen(true);
                      }}
                    >
                      Record Payment / Renew
                    </Button>
                  </div>
                </>
              ) : (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  No active membership assigned yet.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Payment History</CardTitle>
            </CardHeader>
            <CardContent>
              {member.payments.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  No payments recorded yet.
                </p>
              ) : (
                member.payments.map((payment) => (
                  <div key={payment.id} className={styles.detailRow}>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span className={styles.detailValue}>
                        {formatInr(payment.amount)} via {payment.method.toUpperCase()}
                      </span>
                      <span className={styles.detailLabel}>
                        {new Date(payment.paidAt).toLocaleDateString('en-GB', {
                          timeZone: 'Asia/Kolkata',
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                    <span className={`${styles.badge} ${styles.badgeActive}`}>
                      {payment.status.charAt(0).toUpperCase() + payment.status.slice(1)}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {isPaymentModalOpen && member.membership && (
        <div
          className={styles.modalOverlay}
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) setIsPaymentModalOpen(false);
          }}
        >
          <div
            className={styles.modalContent}
            role="dialog"
            aria-modal="true"
            aria-labelledby="member-payment-modal-title"
          >
            <div className={styles.modalHeader}>
              <h2 id="member-payment-modal-title" className={styles.modalTitle}>
                Record Payment
              </h2>
              <button
                type="button"
                className={styles.closeBtn}
                aria-label="Close payment modal"
                onClick={() => setIsPaymentModalOpen(false)}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} noValidate>
              <div className={styles.modalBody}>
                {paymentError && (
                  <p role="alert" style={{ color: 'var(--danger-text)', fontSize: '0.84rem' }}>
                    {paymentError}
                  </p>
                )}

                <Input
                  label="Amount (₹)"
                  type="number"
                  min={1}
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  placeholder={String(member.membership.planPrice)}
                  required
                />

                <div>
                  <label
                    htmlFor="member-payment-method"
                    style={{
                      fontSize: '0.82rem',
                      fontWeight: 500,
                      color: 'var(--text-body)',
                      display: 'block',
                      marginBottom: '0.4rem',
                    }}
                  >
                    Payment Method
                  </label>
                  <select
                    id="member-payment-method"
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(e.target.value as 'upi' | 'cash' | 'card' | 'other')
                    }
                    style={{
                      width: '100%',
                      height: '2.7rem',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-subtle)',
                      backgroundColor: 'var(--surface-field)',
                      padding: '0 0.85rem',
                    }}
                  >
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                    <option value="card">Card</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              <div className={styles.modalFooter}>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setIsPaymentModalOpen(false)}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={submitting}>
                  {submitting ? 'Saving...' : 'Confirm Payment'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
