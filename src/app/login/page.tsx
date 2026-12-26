import React, { Suspense } from 'react';
import { LoginForm } from './LoginForm';
import styles from './login.module.css';

export default function LoginPage() {
  return (
    <Suspense fallback={<div className={styles.page} />}>
      <LoginForm />
    </Suspense>
  );
}
