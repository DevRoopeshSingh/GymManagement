'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { formatDisplayDate, formatInr } from '@/utils/dates';
import styles from './member.module.css';

interface MemberOverview {
  member: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
  };
  membership: {
    id: string;
    planName: string;
    planPrice: number;
    durationDays: number;
    startDate: string;
    endDate: string;
    status: string;
  } | null;
  recentPayments: Array<{
    id: string;
    amount: number;
    method: string;
    status: string;
    paidAt: string;
  }>;
  pendingRenewalRequest: { createdAt: string } | null;
}

export default function MemberDashboard() {
  const [data, setData] = useState<MemberOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [requesting, setRequesting] = useState(false);
  const [renewalMessage, setRenewalMessage] = useState('');

  const loadOverview = useCallback(async () => {
    setError('');
    try {
      const res = await fetch('/api/member/overview', { cache: 'no-store' });
      const json = (await res.json()) as MemberOverview & { error?: string };
      if (!res.ok) {
        setError(json.error ?? 'Could not load your dashboard.');
        return;
      }
      setData(json);
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const res = await fetch('/api/member/overview', { cache: 'no-store' });
        const json = (await res.json()) as MemberOverview & { error?: string };
        if (!active) return;
        if (!res.ok) {
          setError(json.error ?? 'Could not load your dashboard.');
          return;
        }
        setData(json);
      } catch {
        if (active) setError('Unable to reach server. Please try again.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, []);

  const handleRequestRenewal = async () => {
    setError('');
    setRenewalMessage('');
    setRequesting(true);
    try {
      const res = await fetch('/api/member/renewal-request', { method: 'POST' });
      const json = (await res.json()) as {
        status?: string;
        deduped?: boolean;
        createdAt?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(json.error ?? 'Could not send renewal request.');
        return;
      }
      setData((prev) =>
        prev
          ? {
              ...prev,
              pendingRenewalRequest: { createdAt: json.createdAt ?? new Date().toISOString() },
            }
          : prev
      );
      setRenewalMessage(
        json.deduped
          ? 'Renewal request is already pending with your gym owner.'
          : 'Renewal request sent to your gym owner.'
      );
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setRequesting(false);
    }
  };

  const firstName = data?.member.name.split(' ')[0] ?? 'Member';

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
          <h1 className={styles.welcomeText}>
            {loading ? 'Welcome back!' : `Hi, ${firstName}!`}
          </h1>
          <p className={styles.subText}>Here is your fitness overview</p>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '1rem',
            marginBottom: '1.25rem',
            padding: '0.85rem 1rem',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--danger-bg)',
            border: '1px solid var(--danger-border)',
            color: 'var(--danger-text)',
            fontSize: '0.88rem',
          }}
        >
          <span>{error}</span>
          <Button type="button" variant="secondary" onClick={() => void loadOverview()}>
            Retry
          </Button>
        </div>
      )}

      {renewalMessage && (
        <div
          role="status"
          style={{
            marginBottom: '1.25rem',
            padding: '0.85rem 1rem',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--success-bg)',
            border: '1px solid var(--success-border)',
            color: 'var(--success-text)',
            fontSize: '0.88rem',
          }}
        >
          {renewalMessage}
        </div>
      )}

      {loading ? (
        <p style={{ color: 'var(--text-muted)' }}>Loading your membership details...</p>
      ) : (
        <div className={styles.grid}>
          <Card className={styles.planCard}>
            <CardContent style={{ padding: 'var(--spacing-6)' }}>
              <div className={styles.planTitle}>Current Plan</div>
              {data?.membership ? (
                <>
                  <div className={styles.planName}>{data.membership.planName}</div>

                  <div className={styles.planDates}>
                    <div>
                      <div style={{ opacity: 0.8, fontSize: '0.75rem' }}>Started</div>
                      <div>{formatDisplayDate(data.membership.startDate)}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ opacity: 0.8, fontSize: '0.75rem' }}>Expires</div>
                      <div>{formatDisplayDate(data.membership.endDate)}</div>
                    </div>
                  </div>

                  <div style={{ marginTop: 'var(--spacing-4)' }}>
                    {data.pendingRenewalRequest ? (
                      <Button variant="secondary" fullWidth disabled>
                        Renewal Request Pending
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="primary"
                        fullWidth
                        disabled={requesting}
                        onClick={() => void handleRequestRenewal()}
                      >
                        {requesting
                          ? 'Sending request...'
                          : `Renew Plan (${formatInr(data.membership.planPrice)})`}
                      </Button>
                    )}
                  </div>
                </>
              ) : (
                <p className={styles.subText} style={{ marginTop: '0.75rem' }}>
                  No active membership assigned yet. Contact your gym owner to get started.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent Payments</CardTitle>
            </CardHeader>
            <CardContent>
              {!data || data.recentPayments.length === 0 ? (
                <p className={styles.detailLabel}>No payments recorded yet.</p>
              ) : (
                data.recentPayments.map((payment) => (
                  <div key={payment.id} className={styles.detailRow}>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span className={styles.detailValue}>{formatInr(payment.amount)}</span>
                      <span className={styles.detailLabel}>
                        via {payment.method.toUpperCase()}
                      </span>
                    </div>
                    <span className={styles.detailLabel}>
                      {new Date(payment.paidAt).toLocaleDateString('en-GB', {
                        timeZone: 'Asia/Kolkata',
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
