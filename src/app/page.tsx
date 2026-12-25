import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Users, Activity, CreditCard } from 'lucide-react';
import styles from './page.module.css';

export default function Home() {
  return (
    <div className={styles.main}>
      <section className={styles.hero}>
        <h1 className={styles.title}>
          Manage Your Gym with <span className={styles.highlight}>Ease</span>
        </h1>
        <p className={styles.description}>
          One platform for gym owners to run operations, trainers to coach assigned members, and members to track workouts, diet, and progress.
        </p>
        <div className={styles.actions}>
          <Link href="/signup">
            <Button variant="primary">Register Your Gym</Button>
          </Link>
          <Link href="/login">
            <Button variant="secondary">Sign In</Button>
          </Link>
        </div>
      </section>

      <section className={styles.features}>
        <Card className={styles.featureCard}>
          <CardHeader>
            <Users className={styles.featureIcon} size={32} />
            <CardTitle>Owner &amp; Trainer Tools</CardTitle>
            <CardDescription>Manage members, invite trainers and members securely, and track daily attendance.</CardDescription>
          </CardHeader>
        </Card>

        <Card className={styles.featureCard}>
          <CardHeader>
            <Activity className={styles.featureIcon} size={32} />
            <CardTitle>Workout &amp; Diet Tracking</CardTitle>
            <CardDescription>Assign personalized workout and diet plans and monitor member progress over time.</CardDescription>
          </CardHeader>
        </Card>

        <Card className={styles.featureCard}>
          <CardHeader>
            <CreditCard className={styles.featureIcon} size={32} />
            <CardTitle>Billing &amp; Renewals</CardTitle>
            <CardDescription>Record payments, track active memberships, and never miss an upcoming renewal.</CardDescription>
          </CardHeader>
        </Card>
      </section>
    </div>
  );
}
