import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import {
  ChannelError,
  getMyChannel,
  type MyChannel,
  type MyChannelChange,
  updateMyChannel,
} from '@/data/channels';

/** Your channel: loading it, and saving each change as it's made (shown at once, undone if it doesn't save). */
export function useMyChannel() {
  const [channel, setChannel] = useState<MyChannel | null>(null);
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
    getMyChannel()
      .then((loaded) => {
        if (!cancelled) setChannel(loaded);
      })
      .catch((e) => {
        console.warn('Failed to load your channel:', e);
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

  /** One change at a time: the controls wait while it saves. */
  const save = async (change: MyChannelChange) => {
    if (!channel || saving) return;
    const before = channel;
    const { durations: _, ...shown } = change;
    setChannel({ ...channel, ...shown });
    setSaving(true);
    try {
      const saved = await updateMyChannel(change);
      if (mounted.current) setChannel(saved);
    } catch (e) {
      if (!mounted.current) return;
      setChannel(before);
      if (e instanceof ChannelError) {
        Alert.alert('Couldn’t change your channel', e.message);
      } else {
        console.warn('Failed to save your channel:', e);
        Alert.alert('Couldn’t save', 'Please check your connection and try again.');
      }
    } finally {
      if (mounted.current) setSaving(false);
    }
  };

  return { channel, failed, retry, saving, save };
}
