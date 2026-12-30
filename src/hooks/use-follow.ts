import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import {
  FollowError,
  followUser,
  getFollowStatus,
  unfollowUser,
  type FollowStatus,
} from '@/data/follows';

/**
 * Where following someone stands for you:
 * - loading / failed: asking the API, or that failed (tap to ask again);
 * - gone: the account no longer exists;
 * - ready: whether you follow them and how many do; `saving` while a change is on its way.
 */
export type FollowState =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'gone' }
  | { kind: 'ready'; status: FollowStatus; saving: boolean };

/** `viewerId` is you, or null signed out: signing in asks again. */
export function useFollow(userId: string, viewerId: string | null) {
  const [state, setState] = useState<FollowState>({ kind: 'loading' });
  // Only the newest request counts, so a slow answer can't undo a later one.
  const latest = useRef(0);

  const load = useCallback(() => {
    const request = ++latest.current;
    getFollowStatus(userId)
      .then((status) => {
        if (request === latest.current) setState({ kind: 'ready', status, saving: false });
      })
      .catch((e) => {
        if (request !== latest.current) return;
        if (e instanceof FollowError) return setState({ kind: 'gone' });
        console.warn('Couldn’t load follow status:', e);
        setState({ kind: 'failed' });
      });
  }, [userId]);

  useEffect(() => {
    const requests = latest;
    load();
    return () => {
      requests.current++;
    };
  }, [load, viewerId]);

  const reload = useCallback(() => {
    setState({ kind: 'loading' });
    load();
  }, [load]);

  const toggle = async () => {
    if (state.kind !== 'ready' || state.saving) return;
    const { status } = state;
    const request = ++latest.current;
    setState({ kind: 'ready', status, saving: true });
    try {
      const saved = await (status.following ? unfollowUser(userId) : followUser(userId));
      if (request === latest.current) setState({ kind: 'ready', status: saved, saving: false });
    } catch (e) {
      if (request !== latest.current) return;
      setState({ kind: 'ready', status, saving: false });
      if (e instanceof FollowError) return Alert.alert('Couldn’t follow', e.message);
      console.warn('Changing follow failed:', e);
      Alert.alert(
        status.following ? 'Couldn’t unfollow' : 'Couldn’t follow',
        'Please check your connection and try again.'
      );
    }
  };

  return { state, toggle, reload };
}
