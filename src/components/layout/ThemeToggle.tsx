'use client';

import React, { useEffect, useSyncExternalStore } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import styles from './ThemeToggle.module.css';

export type ThemePreference = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'fitgym-theme';
const THEME_EVENT = 'fitgym-theme-change';

function readStoredPreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    if (val === 'light' || val === 'dark' || val === 'system') return val;
  } catch {
    // Ignore storage access errors
  }
  return 'system';
}

function resolveTheme(pref: ThemePreference): 'light' | 'dark' {
  if (pref !== 'system') return pref;
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark';
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function applyTheme(pref: ThemePreference) {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', resolveTheme(pref));
  document.documentElement.setAttribute('data-theme-pref', pref);
}

function subscribeTheme(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) callback();
  };
  const onCustom = () => callback();
  window.addEventListener('storage', onStorage);
  window.addEventListener(THEME_EVENT, onCustom);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(THEME_EVENT, onCustom);
  };
}

function getServerSnapshot(): ThemePreference {
  return 'system';
}

const OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  Icon: React.ComponentType<{ size?: number }>;
}> = [
  { value: 'light', label: 'Light theme', Icon: Sun },
  { value: 'dark', label: 'Dark theme', Icon: Moon },
  { value: 'system', label: 'System theme', Icon: Monitor },
];

export function ThemeToggle() {
  const preference = useSyncExternalStore(
    subscribeTheme,
    readStoredPreference,
    getServerSnapshot
  );

  // Sync attribute and live OS scheme changes when preference is 'system'
  useEffect(() => {
    applyTheme(preference);

    if (preference !== 'system' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const handleChange = () => applyTheme('system');
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, [preference]);

  const handleSelect = (next: ThemePreference) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors
    }
    applyTheme(next);
    window.dispatchEvent(new Event(THEME_EVENT));
  };

  return (
    <div className={styles.group} role="radiogroup" aria-label="Color theme">
      {OPTIONS.map(({ value, label, Icon }) => {
        const active = preference === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            className={`${styles.option} ${active ? styles.optionActive : ''}`}
            onClick={() => handleSelect(value)}
          >
            <Icon size={14} />
          </button>
        );
      })}
    </div>
  );
}
