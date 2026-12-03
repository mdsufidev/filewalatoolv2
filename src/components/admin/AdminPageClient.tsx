'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AdminPanel } from './AdminPanel';
import { getStoredAuthUser } from '@/core/authStorage';
import type { UserProfile } from '@/components/auth/SignInModal';

export function AdminPageClient() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);

  useEffect(() => {
    const user = getStoredAuthUser();
    if (user) {
      setCurrentUser(user as UserProfile);
    }
  }, []);

  return <AdminPanel currentUser={currentUser} onBackHome={() => router.push('/')} />;
}
