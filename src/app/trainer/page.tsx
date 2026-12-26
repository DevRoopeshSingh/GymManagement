import Link from 'next/link';
import Image from 'next/image';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { getSessionContext } from '@/utils/supabase/auth';
import styles from './trainer.module.css';

export default async function TrainerHomePage() {
  const session = await getSessionContext();

  return (
    <div className={styles.container}>
      <header className={styles.heroBanner}>
        <Image
          src="/images/coaching-floor.jpg"
          alt="Trainer coaching a member on the gym floor"
          fill
          priority
          sizes="(max-width: 1080px) 100vw, 1080px"
          className={styles.heroBannerImg}
        />
        <div className={styles.heroBannerScrim} aria-hidden="true" />
        <div className={styles.heroBannerContent}>
          <h1 className={styles.title}>Hi, {session?.name ?? 'Trainer'}!</h1>
          <p className={styles.subText}>
            Your trainer workspace shows only your assigned members and coaching templates (no billing or revenue).
          </p>
        </div>
      </header>

      <div className={styles.grid}>
        <Card>
          <CardHeader>
            <CardTitle>Workout Templates</CardTitle>
            <CardDescription>Create and manage workout routines for your gym.</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/workout-plans">
              <Button variant="secondary">Open Workout Plans</Button>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Diet Templates</CardTitle>
            <CardDescription>Build meal plans and macro targets for assigned members.</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/diet-plans">
              <Button variant="secondary">Open Diet Plans</Button>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Assigned Members</CardTitle>
            <CardDescription>
              Assigned member roster and progress review screens will be added in step 5.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    </div>
  );
}
