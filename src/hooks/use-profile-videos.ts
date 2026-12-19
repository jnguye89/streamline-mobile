import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { getUserVideos, type Vod } from '@/data/videos';

/** Newest first: a fresh upload is the one you want to set, and a visitor to see. */
async function loadVideos(userId: string) {
  return (await getUserVideos(userId)).sort((a, b) => b.id - a.id);
}

/**
 * A profile's videos: loading, trying again, and pulling down for more. `viewer` is who's
 * signed in, when it can change what comes back (someone else's profile: their Subscribers
 * videos unlock for subscribers). After the app starts, sign-in can arrive after the first
 * load, so a change of viewer loads them again.
 */
export function useProfileVideos(userId: string, viewer?: string | null) {
  const [videos, setVideos] = useState<Vod[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadVideos(userId)
      .then((list) => {
        if (!cancelled) setVideos(list);
      })
      .catch((e) => {
        console.warn('Failed to load videos:', e);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, viewer, attempt]);

  const retry = () => {
    setFailed(false);
    setAttempt((n) => n + 1);
  };

  const reload = async () => setVideos(await loadVideos(userId));

  const refresh = async () => {
    setRefreshing(true);
    try {
      await reload();
    } catch (e) {
      console.warn('Failed to refresh videos:', e);
      Alert.alert('Couldn’t refresh', 'Please check your connection and try again.');
    } finally {
      setRefreshing(false);
    }
  };

  return { videos, setVideos, failed, retry, reload, refreshing, refresh };
}

export type ProfileVideos = ReturnType<typeof useProfileVideos>;
