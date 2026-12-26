'use client';

import React, { useId, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, Eye, EyeOff, Fingerprint, Info, Loader2 } from 'lucide-react';
import { InviteCodeDisclosure } from './InviteCodeDisclosure';
import { LoginShowcase } from './LoginShowcase';
import styles from './login.module.css';

export interface LoginFormProps {
  /** Optional handler to wire Google OAuth (e.g., supabase.auth.signInWithOAuth). */
  onGoogleSignIn?: () => Promise<void> | void;
  /** Optional handler to wire Passkey or Magic Link sign-in. */
  onPasskeySignIn?: (email: string) => Promise<void> | void;
  /** Optional handler to wire password reset flow. */
  onForgotPassword?: (email: string) => Promise<void> | void;
}

function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.5 14.6 2.6 12 2.6 6.8 2.6 2.6 6.8 2.6 12s4.2 9.4 9.4 9.4c5.4 0 9-3.8 9-9.1 0-.6-.1-1.1-.2-1.6H12Z"
      />
      <path
        fill="#FBBC05"
        d="M3.7 7.4l3.2 2.3C7.8 7.6 9.7 6 12 6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.5 14.6 2.6 12 2.6c-3.6 0-6.8 2-8.3 4.8Z"
      />
      <path
        fill="#34A853"
        d="M12 21.4c2.5 0 4.7-.8 6.3-2.3l-2.9-2.4c-.8.6-1.9 1.1-3.4 1.1-2.6 0-4.9-1.8-5.7-4.2l-3.2 2.5c1.5 3.1 4.7 5.3 8.9 5.3Z"
      />
      <path
        fill="#4285F4"
        d="M21 12.3c0-.6-.1-1.1-.2-1.6H12v3.9h5.5c-.3 1.2-1 2.2-2.1 2.9l2.9 2.4c1.7-1.6 2.7-4 2.7-7.6Z"
      />
    </svg>
  );
}

export function LoginForm({
  onGoogleSignIn,
  onPasskeySignIn,
  onForgotPassword,
}: LoginFormProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') ?? undefined;
  const queryError = searchParams.get('error');

  const emailId = useId();
  const emailErrId = useId();
  const passwordId = useId();
  const passwordErrId = useId();
  const rememberId = useId();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [formError, setFormError] = useState(
    queryError === 'config'
      ? 'Authentication service is not configured. Please check server environment variables.'
      : queryError === 'profile'
        ? 'Your login is missing a gym profile. Please contact your gym owner.'
        : ''
  );
  const [infoMessage, setInfoMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);

  const triggerFailure = (message: string) => {
    setInfoMessage('');
    setFormError(message);
    setShakeKey((k) => k + 1);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setInfoMessage('');
    setFormError('');

    const trimmedEmail = email.trim();
    let hasError = false;

    if (!trimmedEmail) {
      setEmailError('Enter your email address.');
      hasError = true;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setEmailError('Enter a valid email address.');
      hasError = true;
    } else {
      setEmailError('');
    }

    if (!password) {
      setPasswordError('Enter your password.');
      hasError = true;
    } else {
      setPasswordError('');
    }

    if (hasError) {
      setShakeKey((k) => k + 1);
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmedEmail,
          password,
          next: nextPath,
          keepSignedIn,
        }),
      });

      const data = (await response.json()) as { error?: string; redirectTo?: string };
      if (!response.ok) {
        triggerFailure(data.error ?? 'Invalid email or password.');
        setIsSubmitting(false);
        return;
      }

      router.push(data.redirectTo ?? '/');
      router.refresh();
    } catch {
      triggerFailure('Unable to reach server. Please try again.');
      setIsSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setFormError('');
    if (onGoogleSignIn) {
      await onGoogleSignIn();
      return;
    }
    setInfoMessage(
      'Google sign-in is not enabled yet. Use your email and password, or connect Supabase OAuth.'
    );
  };

  const handlePasskey = async () => {
    setFormError('');
    if (onPasskeySignIn) {
      await onPasskeySignIn(email.trim());
      return;
    }
    setInfoMessage(
      'Passkey / Magic Link sign-in is not enabled yet. Use your email and password to continue.'
    );
  };

  const handleForgot = async () => {
    setFormError('');
    if (onForgotPassword) {
      await onForgotPassword(email.trim());
      return;
    }
    setInfoMessage(
      'Password reset is not connected yet. Contact your gym owner or check back once email reset is enabled.'
    );
  };

  return (
    <div className={styles.page}>
      <div className={styles.ambientBg} aria-hidden="true" />
      <div className={styles.gridOverlay} aria-hidden="true" />

      <div className={styles.shell}>
        <section className={styles.authColumn} aria-label="Sign in">
          <div className={styles.cardWrapper}>
            <div className={styles.cardGlow} aria-hidden="true" />

            <div
              key={shakeKey}
              className={`${styles.card} ${shakeKey > 0 ? styles.cardShake : ''}`}
            >
              <header className={styles.cardHeader}>
                <div className={styles.eyebrow}>
                  <span className={styles.eyebrowDot} aria-hidden="true" />
                  FitGym Access
                </div>
                <h1 className={styles.title}>Welcome back</h1>
                <p className={styles.subtitle}>Sign in with your email and password</p>
              </header>

              {formError && (
                <div className={styles.alertError} role="alert" aria-live="assertive">
                  <AlertCircle size={16} className={styles.alertIcon} aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              {infoMessage && (
                <div className={styles.alertInfo} role="status" aria-live="polite">
                  <Info size={16} className={styles.alertIcon} aria-hidden="true" />
                  <span>{infoMessage}</span>
                </div>
              )}

              <form className={styles.form} onSubmit={handleLogin} noValidate>
                <div className={styles.field}>
                  <label htmlFor={emailId} className={styles.label}>
                    Email
                  </label>
                  <input
                    id={emailId}
                    type="email"
                    name="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    className={`${styles.input} ${emailError ? styles.inputError : ''}`}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (emailError) setEmailError('');
                    }}
                    aria-invalid={Boolean(emailError)}
                    aria-describedby={emailError ? emailErrId : undefined}
                    required
                  />
                  {emailError && (
                    <span id={emailErrId} className={styles.fieldError} role="alert">
                      {emailError}
                    </span>
                  )}
                </div>

                <div className={styles.field}>
                  <div className={styles.labelRow}>
                    <label htmlFor={passwordId} className={styles.label}>
                      Password
                    </label>
                    <button
                      type="button"
                      className={styles.forgotLink}
                      onClick={handleForgot}
                    >
                      Forgot password?
                    </button>
                  </div>

                  <div className={styles.inputWrap}>
                    <input
                      id={passwordId}
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      autoComplete="current-password"
                      placeholder="••••••••"
                      className={`${styles.input} ${styles.inputWithIconRight} ${
                        passwordError ? styles.inputError : ''
                      }`}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (passwordError) setPasswordError('');
                      }}
                      aria-invalid={Boolean(passwordError)}
                      aria-describedby={passwordError ? passwordErrId : undefined}
                      required
                    />
                    <button
                      type="button"
                      className={styles.eyeButton}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((prev) => !prev)}
                    >
                      {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>

                  {passwordError && (
                    <span id={passwordErrId} className={styles.fieldError} role="alert">
                      {passwordError}
                    </span>
                  )}
                </div>

                <div className={styles.rememberRow}>
                  <label htmlFor={rememberId} className={styles.checkboxLabel}>
                    <input
                      id={rememberId}
                      type="checkbox"
                      className={styles.checkbox}
                      checked={keepSignedIn}
                      onChange={(e) => setKeepSignedIn(e.target.checked)}
                    />
                    Keep me signed in
                  </label>
                </div>

                <button type="submit" className={styles.primaryBtn} disabled={isSubmitting}>
                  {isSubmitting ? (
                    <>
                      <Loader2 size={17} className={styles.spinner} aria-hidden="true" />
                      Signing in...
                    </>
                  ) : (
                    'Log In'
                  )}
                </button>
              </form>

              <div className={styles.divider}>Or continue with</div>

              <div className={styles.secondaryGrid}>
                <button type="button" className={styles.secondaryBtn} onClick={handleGoogle}>
                  <GoogleMark />
                  Continue with Google
                </button>
                <button type="button" className={styles.secondaryBtn} onClick={handlePasskey}>
                  <Fingerprint size={16} aria-hidden="true" />
                  Passkey / Magic link
                </button>
              </div>

              <InviteCodeDisclosure />

              <p className={styles.registerRow}>
                Opening a gym?
                <Link href="/signup" className={styles.registerLink}>
                  Create an owner account
                </Link>
              </p>
              <p className={styles.helperCopy}>
                Trainers &amp; members join using the invite link sent by their gym owner.
              </p>
            </div>

            <footer className={styles.legalFooter} aria-label="Footer links">
              <a
                href="#privacy"
                className={styles.legalLink}
                onClick={(e) => {
                  e.preventDefault();
                  setFormError('');
                  setInfoMessage('Privacy policy page will be published before production launch.');
                }}
              >
                Privacy
              </a>
              <a
                href="#terms"
                className={styles.legalLink}
                onClick={(e) => {
                  e.preventDefault();
                  setFormError('');
                  setInfoMessage('Terms of service page will be published before production launch.');
                }}
              >
                Terms
              </a>
              <a
                href="#help"
                className={styles.legalLink}
                onClick={(e) => {
                  e.preventDefault();
                  setFormError('');
                  setInfoMessage('Need access? Ask your gym owner for a new invite link or contact support.');
                }}
              >
                Help
              </a>
            </footer>
          </div>
        </section>

        <LoginShowcase />
      </div>
    </div>
  );
}
