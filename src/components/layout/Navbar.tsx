import React from 'react';
import { getSessionContext } from '@/utils/supabase/auth';
import { NavbarClient } from './NavbarClient';

export async function Navbar() {
  const session = await getSessionContext();

  return (
    <NavbarClient
      user={
        session
          ? {
              name: session.name,
              role: session.role,
            }
          : null
      }
    />
  );
}
