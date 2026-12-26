'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import styles from './invite.module.css';

interface InvitePreview {
  valid: boolean;
  reason?: string;
  gymName?: string;
  role?: 'trainer' | 'member';
  email?: string;
  memberName?: string | null;
  expiresAt?: string;
}

export default function AcceptInvitePage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const token = params.token;

  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const loadPreview = async () => {
      try {
        const res = await fetch(`/api/invites/preview?token=${encodeURIComponent(token)}`);
        const data = (await res.json()) as InvitePreview;
        if (!active) return;
        setPreview(data);
        if (data.memberName) {
          setName(data.memberName);
        }
      } catch {
        if (!active) return;
        setPreview({ valid: false, reason: 'Could not verify invite link.' });
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadPreview();
    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (preview?.role === 'trainer' && !name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setError('');
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/invites/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          name: name.trim() || undefined,
          phone: phone.trim() || undefined,
          password,
        }),
      });
      const data = (await res.json()) as { error?: string; redirectTo?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not accept invite.');
        setIsSubmitting(false);
        return;
      }

      router.push(data.redirectTo ?? '/');
      router.refresh();
    } catch {
      setError('Unable to reach server. Please try again.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.backdropMedia} aria-hidden="true">
        <Image
          src="/images/invite-welcome.jpg"
          alt=""
          fill
          sizes="100vw"
          className={styles.backdropImg}
        />
        <div className={styles.backdropScrim} />
      </div>

      <div className={styles.shell}>
        <Card className={styles.card}>
        <CardHeader>
          <CardTitle>Accept Invitation</CardTitle>
          <CardDescription>Set up your password to join your gym</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className={styles.muted}>Verifying invite link...</p>
          ) : !preview?.valid ? (
            <div className={styles.form}>
              <p className={styles.error}>{preview?.reason ?? 'This invite link is invalid.'}</p>
              <Link href="/login">
                <Button variant="secondary" fullWidth>
                  Go to Login
                </Button>
              </Link>
            </div>
          ) : (
            <form className={styles.form} onSubmit={handleSubmit}>
              <div className={styles.summary}>
                <div className={styles.summaryRow}>
                  <span className={styles.summaryLabel}>Gym</span>
                  <span className={styles.summaryValue}>{preview.gymName}</span>
                </div>
                <div className={styles.summaryRow}>
                  <span className={styles.summaryLabel}>Role</span>
                  <span className={styles.summaryValue}>
                    {preview.role === 'trainer' ? 'Trainer' : 'Member'}
                  </span>
                </div>
                <div className={styles.summaryRow}>
                  <span className={styles.summaryLabel}>Email</span>
                  <span className={styles.summaryValue}>{preview.email}</span>
                </div>
                {preview.expiresAt && (
                  <div className={styles.summaryRow}>
                    <span className={styles.summaryLabel}>Expires (IST)</span>
                    <span className={styles.summaryValue}>
                      {new Date(preview.expiresAt).toLocaleString('en-IN', {
                        timeZone: 'Asia/Kolkata',
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                )}
              </div>

              {error && <div className={styles.error}>{error}</div>}

              <Input
                label="Full Name"
                placeholder="Your full name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />

              <Input
                label="Phone (Optional)"
                type="tel"
                placeholder="+91 9876543210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />

              <Input
                label="Create Password"
                type="password"
                placeholder="At least 8 characters"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                required
              />

              <Button type="submit" variant="primary" fullWidth disabled={isSubmitting}>
                {isSubmitting ? 'Joining gym...' : 'Create Account & Join'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

        <aside className={styles.showcase} aria-hidden="true">
          <div className={styles.showcaseHero}>
            <Image
              src="/images/invite-welcome.jpg"
              alt=""
              fill
              priority
              sizes="(max-width: 1023px) 0px, 440px"
              className={styles.showcaseImg}
            />
            <div className={styles.showcaseScrim} />
            <div className={styles.showcaseCaption}>
              <span className={styles.showcaseBadge}>Single-Use Invite</span>
              <h2 className={styles.showcaseTitle}>Step onto your training floor.</h2>
              <p className={styles.showcaseCopy}>
                Your role and gym membership are verified securely on the server.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
