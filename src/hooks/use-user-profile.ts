import { useEffect, useState } from 'react';

import { getUserProfile, type UserProfile } from '@/data/users';

/**
 * A user's Streamline username and photo, or null while loading or if unavailable. Profiles
 * are public, so this works signed out too.
 */
export function useUserProfile(userId: string | null): UserProfile | null {
  const [lookup, setLookup] = useState<{ userId: string; profile: UserProfile | null } | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    getUserProfile(userId).then((profile) => {
      if (!cancelled) setLookup({ userId, profile });
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Ignore a result for a different user.
  return userId && lookup?.userId === userId ? lookup.profile : null;
}

/** Just the username from useUserProfile. */
export function useUsername(userId: string | null): string | null {
  return useUserProfile(userId)?.username ?? null;
}
