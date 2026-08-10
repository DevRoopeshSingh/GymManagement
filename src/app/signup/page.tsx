'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { createClient } from '@/utils/supabase/client';
import styles from './signup.module.css';

type Role = 'owner' | 'member' | 'trainer';

export default function Signup() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [role, setRole] = useState<Role>('owner');
  const [error, setError] = useState('');

  // Step 1 data
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Step 2 data (Owner only)
  const [gymName, setGymName] = useState('');
  const [address, setAddress] = useState('');

  const handleNext = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !password) {
      setError('Please fill in all basic information');
      return;
    }
    setError('');

    if (role === 'owner') {
      setStep(2);
    } else {
      // Supabase signup for members/trainers
      const supabase = createClient();
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            name,
            role,
          }
        }
      });

      if (error) {
        setError(error.message);
        return;
      }
      router.push('/member');
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (role === 'owner' && (!gymName || !address)) {
      setError('Please fill in all gym details');
      return;
    }
    
    const supabase = createClient();
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          name,
          role,
          gymName,
          address
        }
      }
    });

    if (error) {
      setError(error.message);
      return;
    }

    router.push('/dashboard');
  };

  return (
    <div className={styles.container}>
      <Card className={styles.card}>
        <CardHeader>
          <CardTitle>{step === 1 ? 'Create an account' : 'Setup your Gym'}</CardTitle>
          <CardDescription>
            {step === 1 ? 'Join us and start your fitness journey' : 'Tell us about your fitness center'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {error && <div className={styles.error}>{error}</div>}

          {step === 1 && (
            <form className={styles.form} onSubmit={handleNext}>
              <div className={styles.roleSelect}>
                {(['owner', 'member', 'trainer'] as Role[]).map((r) => (
                  <div
                    key={r}
                    className={`${styles.roleOption} ${role === r ? styles.selected : ''}`}
                    onClick={() => setRole(r)}
                  >
                    {r.charAt(0).toUpperCase() + r.slice(1)}
                  </div>
                ))}
              </div>

              <Input label="Full Name" placeholder="John Doe" value={name} onChange={(e) => setName(e.target.value)} />
              <Input label="Email or Phone" placeholder="john@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              <Input label="Password" type="password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} />
              
              <div className={styles.actions}>
                <Button type="submit" variant="primary" fullWidth>
                  {role === 'owner' ? 'Continue' : 'Sign Up'}
                </Button>
              </div>
            </form>
          )}

          {step === 2 && role === 'owner' && (
            <form className={styles.form} onSubmit={handleSignup}>
              <Input label="Gym Name" placeholder="FitZone Gym" value={gymName} onChange={(e) => setGymName(e.target.value)} />
              <Input label="Gym Address" placeholder="123 Main St, City" value={address} onChange={(e) => setAddress(e.target.value)} />
              
              <div className={styles.actions}>
                <Button type="button" variant="ghost" onClick={() => setStep(1)}>Back</Button>
                <Button type="submit" variant="primary" fullWidth>Complete Setup</Button>
              </div>
            </form>
          )}

          {step === 1 && (
            <div className={styles.footer}>
              Already have an account? <Link href="/login" className={styles.link}>Log in</Link>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
