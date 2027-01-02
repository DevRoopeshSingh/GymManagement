'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Users, UserCheck, AlertCircle, IndianRupee, X } from 'lucide-react';
import { Button, getButtonClasses } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { formatDisplayDate, formatInr } from '@/utils/dates';
import styles from './dashboard.module.css';

interface DashboardKpis {
  totalMembers: number;
  activeMembers: number;
  expiringThisWeek: number;
  revenueThisMonth: number;
}

interface RenewalItem {
  membershipId: string;
  memberId: string;
  memberName: string;
  memberPhone: string | null;
  planId: string;
  planName: string;
  planPrice: number;
  durationDays: number;
  endDate: string;
  daysLeft: number;
  expiryLabel: string;
  urgency: 'critical' | 'warning';
}

export default function Dashboard() {
  const [kpis, setKpis] = useState<DashboardKpis | null>(null);
  const [renewals, setRenewals] = useState<RenewalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Record Payment modal state
  const [activeRenewal, setActiveRenewal] = useState<RenewalItem | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'upi' | 'cash' | 'card' | 'other'>('upi');
  const [paymentError, setPaymentError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoadError('');
    try {
      const res = await fetch('/api/dashboard', { cache: 'no-store' });
      const data = (await res.json()) as {
        kpis?: DashboardKpis;
        renewals?: RenewalItem[];
        error?: string;
      };
      if (!res.ok) {
        setLoadError(data.error ?? 'Failed to load dashboard data.');
        return;
      }
      setKpis(
        data.kpis ?? {
          totalMembers: 0,
          activeMembers: 0,
          expiringThisWeek: 0,
          revenueThisMonth: 0,
        }
      );
      setRenewals(data.renewals ?? []);
    } catch {
      setLoadError('Unable to reach server. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const res = await fetch('/api/dashboard', { cache: 'no-store' });
        const data = (await res.json()) as {
          kpis?: DashboardKpis;
          renewals?: RenewalItem[];
          error?: string;
        };
        if (!active) return;
        if (!res.ok) {
          setLoadError(data.error ?? 'Failed to load dashboard data.');
          return;
        }
        setKpis(
          data.kpis ?? {
            totalMembers: 0,
            activeMembers: 0,
            expiringThisWeek: 0,
            revenueThisMonth: 0,
          }
        );
        setRenewals(data.renewals ?? []);
      } catch {
        if (active) setLoadError('Unable to reach server. Please try again.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, []);

  // Close payment dialog on Escape
  useEffect(() => {
    if (!activeRenewal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        setActiveRenewal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeRenewal, submitting]);

  const openPaymentModal = (item: RenewalItem) => {
    setActiveRenewal(item);
    setAmount(item.planPrice > 0 ? String(item.planPrice) : '');
    setMethod('upi');
    setPaymentError('');
  };

  const closePaymentModal = () => {
    if (submitting) return;
    setActiveRenewal(null);
    setPaymentError('');
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRenewal) return;
    setPaymentError('');

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setPaymentError('Please enter a valid payment amount greater than zero.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          membershipId: activeRenewal.membershipId,
          amount: parsedAmount,
          method,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setPaymentError(data.error ?? 'Could not record payment.');
        setSubmitting(false);
        return;
      }

      setActiveRenewal(null);
      await loadDashboard();
    } catch {
      setPaymentError('Unable to reach server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const kpiCards = [
    {
      label: 'Total Members',
      value: kpis ? kpis.totalMembers.toLocaleString('en-IN') : '—',
      icon: Users,
    },
    {
      label: 'Active Members',
      value: kpis ? kpis.activeMembers.toLocaleString('en-IN') : '—',
      icon: UserCheck,
    },
    {
      label: 'Expiring This Week',
      value: kpis ? kpis.expiringThisWeek.toLocaleString('en-IN') : '—',
      icon: AlertCircle,
    },
    {
      label: 'Revenue This Month',
      value: kpis ? formatInr(kpis.revenueThisMonth) : '—',
      icon: IndianRupee,
    },
  ];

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
          <Link href="/members/new" className={getButtonClasses({ variant: 'primary' })}>
            Add Member
          </Link>
        </div>
      </header>

      {loadError && (
        <div className={styles.errorBanner} role="alert">
          <span>{loadError}</span>
          <Button type="button" variant="secondary" onClick={() => void loadDashboard()}>
            Retry
          </Button>
        </div>
      )}

      <section className={styles.kpiGrid} aria-label="Key metrics">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className={styles.kpiCard}>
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
              {loading ? (
                <tr>
                  <td colSpan={4} className={styles.emptyCell}>
                    Loading upcoming renewals...
                  </td>
                </tr>
              ) : renewals.length === 0 ? (
                <tr>
                  <td colSpan={4} className={styles.emptyCell}>
                    No memberships expiring in the next 7 days.
                  </td>
                </tr>
              ) : (
                renewals.map((member) => (
                  <tr key={member.membershipId} className={styles.tr}>
                    <td className={styles.td}>
                      <Link href={`/members/${member.memberId}`} className={styles.memberLink}>
                        {member.memberName}
                      </Link>
                    </td>
                    <td className={styles.td}>{member.planName}</td>
                    <td className={styles.td}>
                      <span
                        title={`Ends ${formatDisplayDate(member.endDate)}`}
                        className={`${styles.badge} ${
                          member.urgency === 'critical' ? styles.badgeDanger : styles.badgeWarning
                        }`}
                      >
                        {member.expiryLabel}
                      </span>
                    </td>
                    <td className={styles.td}>
                      <button
                        type="button"
                        className={styles.actionBtn}
                        onClick={() => openPaymentModal(member)}
                      >
                        Record Payment
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {activeRenewal && (
        <div
          className={styles.modalOverlay}
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closePaymentModal();
          }}
        >
          <div
            className={styles.modalContent}
            role="dialog"
            aria-modal="true"
            aria-labelledby="record-payment-title"
          >
            <div className={styles.modalHeader}>
              <h2 id="record-payment-title" className={styles.modalTitle}>
                Record Payment
              </h2>
              <button
                type="button"
                className={styles.closeBtn}
                aria-label="Close payment modal"
                onClick={closePaymentModal}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleConfirmPayment} noValidate>
              <div className={styles.modalBody}>
                <div className={styles.modalSummary}>
                  <div className={styles.summaryRow}>
                    <span className={styles.summaryLabel}>Member</span>
                    <span className={styles.summaryValue}>{activeRenewal.memberName}</span>
                  </div>
                  <div className={styles.summaryRow}>
                    <span className={styles.summaryLabel}>Plan</span>
                    <span className={styles.summaryValue}>
                      {activeRenewal.planName} ({activeRenewal.durationDays} days)
                    </span>
                  </div>
                  <div className={styles.summaryRow}>
                    <span className={styles.summaryLabel}>Current Expiry</span>
                    <span className={styles.summaryValue}>
                      {formatDisplayDate(activeRenewal.endDate)}
                    </span>
                  </div>
                </div>

                {paymentError && (
                  <p className={styles.formError} role="alert">
                    {paymentError}
                  </p>
                )}

                <Input
                  label="Amount (₹)"
                  type="number"
                  min={1}
                  step="1"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={String(activeRenewal.planPrice || 1500)}
                  required
                />

                <div>
                  <label htmlFor="payment-method-select" className={styles.modalLabel}>
                    Payment Method
                  </label>
                  <select
                    id="payment-method-select"
                    className={styles.select}
                    value={method}
                    onChange={(e) =>
                      setMethod(e.target.value as 'upi' | 'cash' | 'card' | 'other')
                    }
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
                  onClick={closePaymentModal}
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
