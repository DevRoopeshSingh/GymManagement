'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { Copy, Check } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import styles from './invites.module.css';

interface InviteRow {
  id: string;
  email: string;
  role: 'trainer' | 'member';
  member_id: string | null;
  member_name: string | null;
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

interface UnlinkedMember {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
}

function getInviteStatus(inv: InviteRow): { label: string; className: string } {
  if (inv.accepted_at) return { label: 'Accepted', className: styles.badgeAccepted };
  if (inv.revoked_at) return { label: 'Revoked', className: styles.badgeRevoked };
  if (new Date(inv.expires_at).getTime() <= Date.now()) {
    return { label: 'Expired', className: styles.badgeRevoked };
  }
  return { label: 'Pending', className: styles.badgePending };
}

export default function InvitesPage() {
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [unlinkedMembers, setUnlinkedMembers] = useState<UnlinkedMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<'trainer' | 'member'>('trainer');
  const [memberId, setMemberId] = useState('');
  const [email, setEmail] = useState('');
  const [expiresInDays, setExpiresInDays] = useState('7');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [generatedUrl, setGeneratedUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const loadInvites = useCallback(async () => {
    try {
      const res = await fetch('/api/invites');
      const data = (await res.json()) as {
        invites?: InviteRow[];
        unlinkedMembers?: UnlinkedMember[];
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? 'Could not load invites.');
        return;
      }
      setInvites(data.invites ?? []);
      setUnlinkedMembers(data.unlinkedMembers ?? []);
    } catch {
      setError('Could not load invites.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const res = await fetch('/api/invites');
        const data = (await res.json()) as {
          invites?: InviteRow[];
          unlinkedMembers?: UnlinkedMember[];
          error?: string;
        };
        if (!active) return;
        if (!res.ok) {
          setError(data.error ?? 'Could not load invites.');
          return;
        }
        setInvites(data.invites ?? []);
        setUnlinkedMembers(data.unlinkedMembers ?? []);
      } catch {
        if (active) setError('Could not load invites.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, []);

  const handleMemberChange = (nextId: string) => {
    setMemberId(nextId);
    const chosen = unlinkedMembers.find((m) => m.id === nextId);
    if (chosen?.email) {
      setEmail(chosen.email);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setGeneratedUrl('');
    setCopied(false);

    if (role === 'member' && !memberId) {
      setError('Please select a member record to link.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          role,
          memberId: role === 'member' ? memberId : undefined,
          expiresInDays: Number(expiresInDays) || 7,
        }),
      });
      const data = (await res.json()) as { inviteUrl?: string; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Could not create invite.');
        setSubmitting(false);
        return;
      }

      setGeneratedUrl(data.inviteUrl ?? '');
      setEmail('');
      setMemberId('');
      await loadInvites();
    } catch {
      setError('Unable to create invite.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopy = async () => {
    if (!generatedUrl) return;
    await navigator.clipboard.writeText(generatedUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRevoke = async (id: string) => {
    setError('');
    const res = await fetch(`/api/invites/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      setError(data.error ?? 'Could not revoke invite.');
      return;
    }
    await loadInvites();
  };

  return (
    <div className={styles.container}>
      <header className={styles.heroBanner}>
        <Image
          src="/images/invite-welcome.jpg"
          alt="Modern gym entrance hallway"
          fill
          sizes="(max-width: 1060px) 100vw, 1060px"
          className={styles.heroBannerImg}
        />
        <div className={styles.heroBannerScrim} aria-hidden="true" />
        <div className={styles.heroBannerContent}>
          <h1 className={styles.title}>Invites</h1>
          <p className={styles.subText}>
            Create single-use expiring links for trainers or existing member records.
          </p>
        </div>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Create Invite Link</CardTitle>
          <CardDescription>
            Role and gym are locked to the invite record on the server. Links expire after the selected days.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate}>
            <div className={styles.formGrid}>
              <div>
                <label className={styles.label} htmlFor="invite-role">
                  Role
                </label>
                <select
                  id="invite-role"
                  className={styles.select}
                  value={role}
                  onChange={(e) => {
                    setRole(e.target.value as 'trainer' | 'member');
                    setMemberId('');
                  }}
                >
                  <option value="trainer">Trainer</option>
                  <option value="member">Member (link existing record)</option>
                </select>
              </div>

              {role === 'member' && (
                <div>
                  <label className={styles.label} htmlFor="invite-member">
                    Existing Member
                  </label>
                  <select
                    id="invite-member"
                    className={styles.select}
                    value={memberId}
                    onChange={(e) => handleMemberChange(e.target.value)}
                    required
                  >
                    <option value="">Select unlinked member...</option>
                    {unlinkedMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} {m.phone ? `(${m.phone})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <Input
                label="Email"
                type="email"
                placeholder="person@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

              <Input
                label="Expires in (days)"
                type="number"
                min={1}
                max={30}
                value={expiresInDays}
                onChange={(e) => setExpiresInDays(e.target.value)}
                required
              />

              <Button type="submit" variant="primary" disabled={submitting}>
                {submitting ? 'Creating...' : 'Generate Link'}
              </Button>
            </div>
          </form>

          {error && <p className={styles.error}>{error}</p>}

          {generatedUrl && (
            <div className={styles.linkBox}>
              <strong>Single-use invite link created (copy now — it won&apos;t be shown again):</strong>
              <div className={styles.linkRow}>
                <code className={styles.linkCode}>{generatedUrl}</code>
                <Button type="button" variant="secondary" onClick={handleCopy}>
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                  <span style={{ marginLeft: '0.35rem' }}>{copied ? 'Copied' : 'Copy'}</span>
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Sent Invites</CardTitle>
        </CardHeader>
        <CardContent style={{ padding: 0 }}>
          {loading ? (
            <p className={styles.subText} style={{ padding: '1rem' }}>
              Loading invites...
            </p>
          ) : invites.length === 0 ? (
            <p className={styles.subText} style={{ padding: '1rem' }}>
              No invites created yet.
            </p>
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th className={styles.th}>Email</th>
                    <th className={styles.th}>Role</th>
                    <th className={styles.th}>Member Record</th>
                    <th className={styles.th}>Expires (IST)</th>
                    <th className={styles.th}>Status</th>
                    <th className={styles.th}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {invites.map((inv) => {
                    const status = getInviteStatus(inv);
                    const canRevoke = status.label === 'Pending';
                    return (
                      <tr key={inv.id} className={styles.tr}>
                        <td className={styles.td}>{inv.email}</td>
                        <td className={styles.td}>
                          {inv.role === 'trainer' ? 'Trainer' : 'Member'}
                        </td>
                        <td className={styles.td}>{inv.member_name ?? '—'}</td>
                        <td className={styles.td}>
                          {new Date(inv.expires_at).toLocaleString('en-IN', {
                            timeZone: 'Asia/Kolkata',
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className={styles.td}>
                          <span className={`${styles.badge} ${status.className}`}>
                            {status.label}
                          </span>
                        </td>
                        <td className={styles.td}>
                          {canRevoke ? (
                            <Button variant="ghost" onClick={() => handleRevoke(inv.id)}>
                              Revoke
                            </Button>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
