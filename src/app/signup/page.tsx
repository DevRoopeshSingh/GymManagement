'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import styles from './signup.module.css';

const HIGHLIGHTS = [
  'Isolated database per gym with strict Row Level Security',
  'Single-use expiring invite links for trainers & members',
  'Asia/Kolkata (IST) dates for attendance, logs & renewals',
];

export default function Signup() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Step 1: Owner account
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');

  // Step 2: Gym profile
  const [gymName, setGymName] = useState('');
  const [address, setAddress] = useState('');

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password) {
      setError('Please fill in your name, email, and password.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setError('');
    setStep(2);
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gymName.trim() || !address.trim()) {
      setError('Please fill in your gym name and address.');
      return;
    }

    setError('');
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/auth/signup-owner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          password,
          gymName: gymName.trim(),
          address: address.trim(),
        }),
      });

      const data = (await response.json()) as { error?: string; redirectTo?: string };
      if (!response.ok) {
        setError(data.error ?? 'Could not complete signup.');
        setIsSubmitting(false);
        return;
      }

      router.push(data.redirectTo ?? '/dashboard');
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
          src="/images/auth-strength.jpg"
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
            <div className={styles.stepPill}>Step {step} of 2</div>
            <CardTitle>{step === 1 ? 'Register your Gym' : 'Setup your Gym'}</CardTitle>
            <CardDescription>
              {step === 1
                ? 'Public signup creates a new gym and its owner account.'
                : 'Tell us about your fitness center (timezone defaults to Asia/Kolkata)'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {error && <div className={styles.error} role="alert">{error}</div>}

            {step === 1 && (
              <form className={styles.form} onSubmit={handleNext}>
                <Input
                  label="Full Name"
                  placeholder="John Doe"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
                <Input
                  label="Email"
                  type="email"
                  placeholder="owner@gym.com"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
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
                  label="Password"
                  type="password"
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={8}
                  required
                />

                <div className={styles.actions}>
                  <Button type="submit" variant="primary" fullWidth>
                    Continue
                  </Button>
                </div>
              </form>
            )}

            {step === 2 && (
              <form className={styles.form} onSubmit={handleSignup}>
                <Input
                  label="Gym Name"
                  placeholder="FitZone Gym"
                  value={gymName}
                  onChange={(e) => setGymName(e.target.value)}
                  required
                />
                <Input
                  label="Gym Address"
                  placeholder="123 Main St, City"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  required
                />

                <div className={styles.actions}>
                  <Button type="button" variant="ghost" onClick={() => setStep(1)} disabled={isSubmitting}>
                    Back
                  </Button>
                  <Button type="submit" variant="primary" fullWidth disabled={isSubmitting}>
                    {isSubmitting ? 'Creating gym...' : 'Complete Setup'}
                  </Button>
                </div>
              </form>
            )}

            {step === 1 && (
              <>
                <div className={styles.footer}>
                  Already have an account?{' '}
                  <Link href="/login" className={styles.link}>
                    Log in
                  </Link>
                </div>
                <div className={styles.footer} style={{ marginTop: '0.35rem' }}>
                  Are you a trainer or member? Ask your gym owner for an invite link.
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <aside className={styles.showcase} aria-label="Owner onboarding overview">
          <div className={styles.showcaseHero}>
            <Image
              src="/images/signup-owner.jpg"
              alt="Boutique gym owner managing operations on a tablet"
              fill
              priority
              sizes="(max-width: 1023px) 0px, 520px"
              className={styles.showcaseImg}
            />
            <div className={styles.showcaseScrim} aria-hidden="true" />
            <div className={styles.showcaseCaption}>
              <span className={styles.showcaseBadge}>
                <ShieldCheck size={14} aria-hidden="true" />
                Owner Onboarding
              </span>
              <h2 className={styles.showcaseTitle}>Launch your gym in under two minutes.</h2>
            </div>
          </div>

          <ul className={styles.highlightList}>
            {HIGHLIGHTS.map((item) => (
              <li key={item} className={styles.highlightItem}>
                <CheckCircle2 size={17} className={styles.highlightIcon} aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
