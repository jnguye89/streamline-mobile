import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import {
  getLiveSettings,
  type LiveAudience,
  type LiveSettings,
  updateLiveSettings,
} from '@/data/live-settings';

/**
 * Who can watch your lives: loaded from your account, and saved as soon as you choose (shown at
 * once, put back if it doesn't save).
 */
export function useLiveSettings() {
  const [settings, setSettings] = useState<LiveSettings | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Only the latest choice may land, however the saves finish.
  const latest = useRef(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    getLiveSettings()
      .then((loaded) => {
        if (!cancelled) setSettings(loaded);
      })
      .catch((e) => {
        console.warn('Failed to load your live settings:', e);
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

  const setAudience = async (audience: LiveAudience) => {
    if (!settings || settings.audience === audience) return;
    const before = settings;
    const call = ++latest.current;
    setSettings({ ...settings, audience });
    try {
      const saved = await updateLiveSettings({ audience });
      if (mounted.current && call === latest.current) setSettings(saved);
    } catch (e) {
      console.warn('Failed to save your live settings:', e);
      if (!mounted.current || call !== latest.current) return;
      setSettings(before);
      Alert.alert('Couldn’t save', 'Please check your connection and try again.');
    }
  };

  return {
    /** Null until loaded. */
    audience: settings?.audience ?? null,
    failed,
    retry,
    setAudience,
  };
}
