import React from 'react';
import { Activity, Flame, ShieldCheck, TrendingUp } from 'lucide-react';
import styles from './login.module.css';

const PULSE_DATA = [
  { day: 'Mon', pct: 62, active: false },
  { day: 'Tue', pct: 74, active: false },
  { day: 'Wed', pct: 58, active: false },
  { day: 'Thu', pct: 86, active: false },
  { day: 'Fri', pct: 79, active: false },
  { day: 'Sat', pct: 94, active: true },
  { day: 'Sun', pct: 48, active: false },
];

const RECENT_CHECKINS = [
  { initials: 'AK', name: 'Ananya K.', time: '06:42 IST' },
  { initials: 'RS', name: 'Rohan S.', time: '06:55 IST' },
  { initials: 'PM', name: 'Priya M.', time: '07:10 IST' },
];

/**
 * Purely decorative product preview for desktop viewports (>= 1024px).
 * Uses sample preview visuals only; never displays live tenant data before auth.
 */
export function LoginShowcase() {
  return (
    <aside className={styles.showcase} aria-label="FitGym platform preview">
      <div className={styles.showcaseIntro}>
        <span className={styles.showcaseTag}>
          <ShieldCheck size={14} aria-hidden="true" />
          Role-isolated &bull; IST-native
        </span>
        <h2 className={styles.showcaseHeadline}>
          Run the floor. <span className={styles.showcaseHighlight}>Track every rep.</span>
        </h2>
        <p className={styles.showcaseCopy}>
          One focused workspace for owners managing renewals and attendance, trainers guiding assigned clients, and members logging workouts and nutrition.
        </p>
      </div>

      <div className={styles.previewDeck} aria-hidden="true">
        <div className={styles.previewCard}>
          <div className={styles.previewHeader}>
            <div className={styles.previewTitleGroup}>
              <Activity size={16} color="#b6ff2e" />
              <span>Attendance Pulse</span>
            </div>
            <span className={styles.livePill}>
              <span className={styles.livePulse} />
              Preview
            </span>
          </div>

          <div className={styles.metricStrip}>
            <div className={styles.metricTile}>
              <div className={`${styles.metricValue} ${styles.metricValueAccent}`}>84</div>
              <div className={styles.metricLabel}>Check-ins today</div>
            </div>
            <div className={styles.metricTile}>
              <div className={styles.metricValue}>92%</div>
              <div className={styles.metricLabel}>Renewal rate</div>
            </div>
            <div className={styles.metricTile}>
              <div className={styles.metricValue}>+18%</div>
              <div className={styles.metricLabel}>WoW sessions</div>
            </div>
          </div>

          <div className={styles.pulseBars}>
            {PULSE_DATA.map((bar) => (
              <div key={bar.day} className={styles.pulseBarCol}>
                <div className={styles.pulseBarTrack}>
                  <div
                    className={`${styles.pulseBarFill} ${bar.active ? styles.pulseBarFillActive : ''}`}
                    style={{ height: `${bar.pct}%` }}
                  />
                </div>
                <span className={`${styles.pulseDay} ${bar.active ? styles.pulseDayActive : ''}`}>
                  {bar.day}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className={styles.miniRow}>
          <div className={styles.previewCard}>
            <div className={styles.previewHeader} style={{ marginBottom: '0.75rem' }}>
              <div className={styles.previewTitleGroup}>
                <TrendingUp size={15} color="#2ef2c8" />
                <span>Morning Floor</span>
              </div>
            </div>
            <div className={styles.checkinList}>
              {RECENT_CHECKINS.map((entry) => (
                <div key={entry.initials} className={styles.checkinItem}>
                  <div className={styles.checkinPerson}>
                    <span className={styles.avatarChip}>{entry.initials}</span>
                    <span>{entry.name}</span>
                  </div>
                  <span className={styles.checkinTime}>{entry.time}</span>
                </div>
              ))}
            </div>
          </div>

          <div className={styles.previewCard}>
            <div className={styles.streakCardBody}>
              <div className={styles.previewTitleGroup}>
                <Flame size={15} color="#b6ff2e" />
                <span>Member Streak</span>
              </div>
              <div className={styles.streakValue}>
                <span className={styles.streakNum}>14</span>
                <span className={styles.streakUnit}>days active</span>
              </div>
              <div>
                <div className={styles.streakTrack}>
                  <div className={styles.streakFill} />
                </div>
                <p className={styles.streakCaption} style={{ marginTop: '0.45rem' }}>
                  +7.5 kg Bench est. 1RM
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
