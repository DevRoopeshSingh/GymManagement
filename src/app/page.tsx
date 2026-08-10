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
          The all-in-one platform for gym owners to manage memberships, and for members to track workouts and progress.
        </p>
        <div className={styles.actions}>
          <Link href="/signup">
            <Button variant="primary">Get Started as Owner</Button>
          </Link>
          <Link href="/login">
            <Button variant="secondary">Member Login</Button>
          </Link>
        </div>
      </section>

      <section className={styles.features}>
        <Card className={styles.featureCard}>
          <CardHeader>
            <Users className={styles.featureIcon} size={32} />
            <CardTitle>Member Management</CardTitle>
            <CardDescription>Keep track of all your members, their plans, and progress in one place.</CardDescription>
          </CardHeader>
        </Card>
        
        <Card className={styles.featureCard}>
          <CardHeader>
            <Activity className={styles.featureIcon} size={32} />
            <CardTitle>Workout & Diet Plans</CardTitle>
            <CardDescription>Assign personalized workout and diet plans to members.</CardDescription>
          </CardHeader>
        </Card>

        <Card className={styles.featureCard}>
          <CardHeader>
            <CreditCard className={styles.featureIcon} size={32} />
            <CardTitle>Billing & Renewals</CardTitle>
            <CardDescription>Never miss a payment with automated reminders and renewal tracking.</CardDescription>
          </CardHeader>
        </Card>
      </section>
    </div>
  );
}
