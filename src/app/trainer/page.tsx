import Image from 'next/image';
import { redirect } from 'next/navigation';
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
          sizes="(max-width: 1120px) 100vw, 1120px"
          className={styles.heroBannerImg}
        />
        <div className={styles.heroBannerScrim} aria-hidden="true" />
        <div className={styles.heroBannerContent}>
          <span className={styles.heroEyebrow}>Trainer Workspace</span>
          <h1 className={styles.title}>Hi, {session.name}!</h1>
          <p className={styles.subText}>
            Assigned members, daily check-ins (IST), and coaching templates — scoped to your roster only.
          </p>
        </div>
      </header>

      <AssignedMembersCard />
    </div>
  );
}
