'use client';

import React, { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, KeyRound } from 'lucide-react';
import styles from './login.module.css';

function extractInviteToken(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    const parts = parsed.pathname.split('/').filter(Boolean);
    const inviteIndex = parts.indexOf('invite');
    if (inviteIndex !== -1 && parts[inviteIndex + 1]) {
      return parts[inviteIndex + 1];
    }
  } catch {
    // Raw invite code or relative /invite/<token> path
  }

  const relativeMatch = trimmed.match(/\/?invite\/([^/?#]+)/i);
  if (relativeMatch?.[1]) {
    return relativeMatch[1];
  }

  return /^[A-Za-z0-9_-]{8,}$/.test(trimmed) ? trimmed : null;
}

export function InviteCodeDisclosure() {
  const router = useRouter();
  const panelId = useId();
  const inputId = useId();
  const errorId = useId();

  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  const handleOpenInvite = (e: React.FormEvent) => {
    e.preventDefault();
    const token = extractInviteToken(code);
    if (!token) {
      setError('Paste a valid invite code or full /invite/... link.');
      return;
    }
    setError('');
    router.push(`/invite/${encodeURIComponent(token)}`);
  };

  return (
    <div className={styles.inviteSection}>
      <button
        type="button"
        className={styles.inviteToggle}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className={styles.inviteToggleLeft}>
          <KeyRound size={15} aria-hidden="true" />
          Have an invite code?
        </span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={`${styles.inviteChevron} ${open ? styles.inviteChevronOpen : ''}`}
        />
      </button>

      {open && (
        <div id={panelId} className={styles.invitePanel}>
          <form onSubmit={handleOpenInvite} className={styles.inviteForm} noValidate>
            <label htmlFor={inputId} className="sr-only" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0,0,0,0)', whiteSpace: 'nowrap' }}>
              Invite code or link
            </label>
            <input
              id={inputId}
              type="text"
              className={`${styles.input} ${error ? styles.inputError : ''}`}
              style={{ height: '2.5rem', fontSize: '0.84rem' }}
              placeholder="Paste invite code or link..."
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                if (error) setError('');
              }}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? errorId : undefined}
            />
            <button type="submit" className={styles.inviteBtn}>
              Continue
            </button>
          </form>
          {error && (
            <p id={errorId} className={styles.fieldError} role="alert">
              {error}
            </p>
          )}
          <p className={styles.inviteHelper}>
            Role and gym access are verified on the server from your single-use invite.
          </p>
        </div>
      )}
    </div>
  );
}
