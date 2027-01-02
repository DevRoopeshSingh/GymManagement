import React from 'react';
import styles from './Badge.module.css';

export type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'accent' | 'neutral';

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  dot?: boolean;
}

export function Badge({
  children,
  tone = 'neutral',
  dot = false,
  className = '',
  ...props
}: BadgeProps) {
  return (
    <span className={`${styles.badge} ${styles[tone]} ${className}`} {...props}>
      {dot && <span className={styles.dot} aria-hidden="true" />}
      {children}
    </span>
  );
}
