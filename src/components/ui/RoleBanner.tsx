'use client';

import React, { useCallback, useState } from 'react';
import Image from 'next/image';
import { getRoleBanner } from '@/utils/banners';
import type { UserRole } from '@/utils/roles';
import styles from './RoleBanner.module.css';

export interface RoleBannerProps {
  role: UserRole;
  src?: string;
  alt?: string;
  objectPosition?: string;
  sizes?: string;
  priority?: boolean;
  className?: string;
  children: React.ReactNode;
}

export function RoleBanner({
  role,
  src,
  alt,
  objectPosition,
  sizes = '(max-width: 1200px) 100vw, 1200px',
  priority = false,
  className = '',
  children,
}: RoleBannerProps) {
  const asset = getRoleBanner(role);
  const resolvedSrc = (src ?? asset.src).trim();
  const resolvedAlt = alt ?? asset.alt;
  const resolvedPos = objectPosition ?? asset.objectPosition;

  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);

  const handleImgRef = useCallback(
    (node: HTMLImageElement | null) => {
      if (!node || !node.complete) return;
      if (node.naturalWidth > 0) {
        setLoadedSrc(resolvedSrc);
      } else {
        setFailedSrc(resolvedSrc);
      }
    },
    [resolvedSrc]
  );

  const showImage = Boolean(resolvedSrc) && failedSrc !== resolvedSrc;
  const isLoaded = loadedSrc === resolvedSrc;

  return (
    <header className={`${styles.banner} ${className}`}>
      {showImage && (
        <Image
          ref={handleImgRef}
          src={resolvedSrc}
          alt={resolvedAlt}
          fill
          priority={priority}
          sizes={sizes}
          style={{ objectPosition: resolvedPos }}
          className={`${styles.bannerImg} ${isLoaded ? styles.bannerImgLoaded : ''}`}
          onLoad={() => setLoadedSrc(resolvedSrc)}
          onError={() => setFailedSrc(resolvedSrc)}
        />
      )}
      <div className={styles.scrim} aria-hidden="true" />
      <div className={styles.content}>{children}</div>
    </header>
  );
}
