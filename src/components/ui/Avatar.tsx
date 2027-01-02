'use client';

import React, { useState } from 'react';
import styles from './Avatar.module.css';

export type AvatarSize = 'sm' | 'md' | 'lg';
type AvatarTone = 'gradient' | 'accent' | 'mint' | 'neutral';

export interface AvatarProps {
  name: string;
  src?: string | null;
  alt?: string;
  size?: AvatarSize;
  className?: string;
}

const SIZE_PX: Record<AvatarSize, number> = {
  sm: 32,
  md: 40,
  lg: 58,
};

const TONES: AvatarTone[] = ['gradient', 'accent', 'mint', 'neutral'];

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getDeterministicTone(name: string): AvatarTone {
  const normalized = name.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return TONES[hash % TONES.length];
}

export function Avatar({ name, src, alt, size = 'md', className = '' }: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const trimmedSrc = src?.trim() || '';
  const showImage = Boolean(trimmedSrc) && failedSrc !== trimmedSrc;
  const px = SIZE_PX[size];
  const tone = getDeterministicTone(name);
  const initials = getInitials(name);
  const isDecorative = alt === undefined || alt === '';

  return (
    <span
      className={`${styles.avatar} ${styles[size]} ${showImage ? styles.hasImage : styles[tone]} ${className}`}
      aria-hidden={isDecorative ? 'true' : undefined}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element -- Allows optional external/unconfigured avatar URLs with safe onError initials fallback.
        <img
          src={trimmedSrc}
          alt={alt ?? ''}
          width={px}
          height={px}
          loading="lazy"
          decoding="async"
          className={styles.img}
          onError={() => setFailedSrc(trimmedSrc)}
        />
      ) : (
        <span className={styles.initials}>{initials}</span>
      )}
    </span>
  );
}
