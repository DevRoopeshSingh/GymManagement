import Link from 'next/link';
import Image from 'next/image';
import { redirect } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { getButtonClasses } from '@/components/ui/Button';
import { getSessionContext } from '@/utils/supabase/auth';
import { getRoleHomePath } from '@/utils/roles';
import { AssignedMembersCard } from './AssignedMembersCard';
import styles from './trainer.module.css';

export default async function TrainerHomePage() {
  const session = await getSessionContext();
  if (!session) {
    redirect('/login?next=%2Ftrainer');
  }
  if (session.role !== 'trainer') {
    redirect(getRoleHomePath(session.role));
  }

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
          <h1 className={styles.title}>Hi, {session.name}!</h1>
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
            <Link
              href="/workout-plans"
              className={getButtonClasses({ variant: 'secondary' })}
            >
              Open Workout Plans
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Diet Templates</CardTitle>
            <CardDescription>Build meal plans and macro targets for assigned members.</CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/diet-plans"
              className={getButtonClasses({ variant: 'secondary' })}
            >
              Open Diet Plans
            </Link>
          </CardContent>
        </Card>
      </div>

      <AssignedMembersCard />
    </div>
  );
}
