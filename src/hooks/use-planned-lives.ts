import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import type { LiveAudience } from '@/data/live-settings';
import {
  createPlannedLive,
  deletePlannedLive,
  getPlannedLives,
  type PlannedLive,
  PlannedLiveError,
} from '@/data/planned-lives';

/** The lives you've put on your profile for later: loading them, adding one, taking one off. */
export function usePlannedLives() {
  const [planned, setPlanned] = useState<PlannedLive[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    getPlannedLives()
      .then((loaded) => {
        if (!cancelled) setPlanned(loaded);
      })
      .catch((e) => {
        console.warn('Failed to load your planned lives:', e);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = () => {
    setFailed(false);
    setAttempt((n) => n + 1);
  };

  /** Puts one on your profile. True once it's saved. */
  const plan = async (startsAt: Date, audience: LiveAudience) => {
    if (saving) return false;
    setSaving(true);
    try {
      const made = await createPlannedLive(startsAt, audience);
      if (!mounted.current) return true;
      setPlanned((list) =>
        [...(list ?? []), made].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
      );
      return true;
    } catch (e) {
      if (!mounted.current) return false;
      if (e instanceof PlannedLiveError) {
        Alert.alert('Couldn’t put it on your profile', e.message);
      } else {
        console.warn('Failed to plan a live:', e);
        Alert.alert('Couldn’t save', 'Please check your connection and try again.');
      }
      return false;
    } finally {
      if (mounted.current) setSaving(false);
    }
  };

  /** Takes one off your profile (shown gone at once, put back if it doesn't go). */
  const cancel = async (live: PlannedLive) => {
    setPlanned((list) => list?.filter((p) => p.id !== live.id) ?? null);
    try {
      await deletePlannedLive(live.id);
    } catch (e) {
      console.warn('Failed to take a planned live off:', e);
      if (!mounted.current) return;
      setPlanned((list) =>
        [...(list ?? []), live].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
      );
      Alert.alert('Couldn’t take it off', 'Please check your connection and try again.');
    }
  };

  return {
    /** Soonest first; null until loaded. */
    planned,
    failed,
    retry,
    saving,
    plan,
    cancel,
  };
}
