import Link from 'next/link';
import Image from 'next/image';
import { Activity, AlertCircle, ArrowRight, CreditCard, Users } from 'lucide-react';
import styles from './page.module.css';

const PULSE_BARS = [
  { day: 'Mon', pct: 64, active: false },
  { day: 'Tue', pct: 76, active: false },
  { day: 'Wed', pct: 58, active: false },
  { day: 'Thu', pct: 84, active: false },
  { day: 'Fri', pct: 72, active: false },
  { day: 'Sat', pct: 95, active: true },
  { day: 'Sun', pct: 46, active: false },
];

const FEATURES = [
  {
    title: 'Owner & Trainer Tools',
    description:
      'Manage members, issue single-use expiring invites, and mark daily attendance in Asia/Kolkata time.',
    Icon: Users,
    image: '/images/coaching-floor.jpg',
    imagePosition: '50% 20%',
  },
  {
    title: 'Workout & Diet Tracking',
    description:
      'Assign personalized workout and diet templates and review member logs and progress charts.',
    Icon: Activity,
    image: '/images/wellness-nutrition.jpg',
    imagePosition: '50% 55%',
  },
  {
    title: 'Billing & Renewals',
    description:
      'Record payments, manage active memberships, and stay ahead of every upcoming renewal.',
    Icon: CreditCard,
    image: '/images/gym-reception.jpg',
    imagePosition: '50% 55%',
  },
];

export default function Home() {
  return (
    <div className={styles.main}>
      <div className={styles.heroMedia} aria-hidden="true">
        <Image
          src="/images/hero-gym.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className={styles.heroMediaImg}
        />
        <div className={styles.heroMediaScrim} />
      </div>
      <div className={styles.ambientGlow} aria-hidden="true" />
      <div className={styles.gridOverlay} aria-hidden="true" />

      <div className={styles.container}>
        <section className={styles.hero} aria-labelledby="hero-heading">
          <div className={styles.heroCopy}>
            <div className={styles.eyebrow}>
              <span className={styles.eyebrowDot} aria-hidden="true" />
              Multi-tenant &bull; Role-isolated &bull; IST-native
            </div>

            <h1 id="hero-heading" className={styles.title}>
              Manage Your Gym with <span className={styles.highlight}>Precision</span>
            </h1>

            <p className={styles.description}>
              One focused platform for gym owners to run operations, trainers to coach assigned members, and members to track workouts, nutrition, and progress.
            </p>

            <div className={styles.actions}>
              <Link href="/signup" className={styles.ctaPrimary}>
                Register Your Gym
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <Link href="/login" className={styles.ctaSecondary}>
                Sign In
              </Link>
            </div>
          </div>

          <div className={styles.proofWrapper} aria-hidden="true">
            <div className={styles.proofGlow} />
            <div className={styles.proofCard}>
              <div className={styles.proofHeader}>
                <div className={styles.proofTitleGroup}>
                  <Activity size={16} color="var(--accent-text)" />
                  <span>Daily Check-In Pulse</span>
                </div>
                <span className={styles.livePill}>
                  <span className={styles.livePulse} />
                  Preview
                </span>
              </div>

              <div className={styles.proofStats}>
                <div className={styles.statTile}>
                  <div className={`${styles.statValue} ${styles.statValueAccent}`}>84</div>
                  <div className={styles.statLabel}>Check-ins today (IST)</div>
                </div>
                <div className={styles.statTile}>
                  <div className={styles.statValue}>92%</div>
                  <div className={styles.statLabel}>Active renewal rate</div>
                </div>
              </div>

              <div className={styles.pulseBars}>
                {PULSE_BARS.map((bar) => (
                  <div key={bar.day} className={styles.pulseCol}>
                    <div className={styles.pulseTrack}>
                      <div
                        className={`${styles.pulseFill} ${bar.active ? styles.pulseFillActive : ''}`}
                        style={{ height: `${bar.pct}%` }}
                      />
                    </div>
                    <span className={`${styles.pulseDay} ${bar.active ? styles.pulseDayActive : ''}`}>
                      {bar.day}
                    </span>
                  </div>
                ))}
              </div>

              <div className={styles.alertStrip}>
                <span className={styles.alertLeft}>
                  <AlertCircle size={15} />
                  3 renewals due in 7 days
                </span>
                <span className={styles.alertMeta}>Asia/Kolkata</span>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="features-heading">
          <h2 id="features-heading" className={styles.srOnly}>
            Platform features
          </h2>
          <div className={styles.features}>
            {FEATURES.map(({ title, description, Icon, image, imagePosition }) => (
              <article key={title} className={styles.featureCard}>
                <div className={styles.featureMedia} aria-hidden="true">
                  <Image
                    src={image}
                    alt=""
                    fill
                    sizes="(max-width: 767px) 100vw, (max-width: 960px) 50vw, 380px"
                    className={styles.featureMediaImg}
                    style={{ objectPosition: imagePosition }}
                  />
                  <div className={styles.featureMediaScrim} />
                </div>
                <div className={styles.featureBody}>
                  <span className={styles.featureIconWrap} aria-hidden="true">
                    <Icon size={20} />
                  </span>
                  <h3 className={styles.featureTitle}>{title}</h3>
                  <p className={styles.featureDescription}>{description}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
