import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import {
  ChannelError,
  createChannel,
  deleteChannel,
  getMyChannels,
  type MyChannel,
  type MyChannelChange,
  type MyChannels,
  updateChannel,
} from '@/data/channels';

/**
 * Your channels, and the one you're working on: loading them, switching between them, making
 * new ones, and saving each change as it's made (shown at once, undone if it doesn't save).
 */
export function useMyChannels() {
  const [list, setList] = useState<MyChannels | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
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
    getMyChannels()
      .then((loaded) => {
        if (cancelled) return;
        setList(loaded);
        setSelectedId((id) =>
          loaded.channels.some((c) => c.id === id) ? id : (loaded.channels[0]?.id ?? null)
        );
      })
      .catch((e) => {
        console.warn('Failed to load your channels:', e);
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

  const channel = list?.channels.find((c) => c.id === selectedId) ?? null;

  const replace = (next: MyChannel) =>
    setList(
      (l) =>
        l && {
          ...l,
          channels: l.channels.map((c) => (c.id === next.id ? next : c)),
        }
    );

  /** One change at a time, to the channel you're on: the controls wait while it saves. */
  const save = async (change: MyChannelChange) => {
    if (!channel || saving) return;
    const before = channel;
    const { durations: _, ...shown } = change;
    replace({ ...channel, ...shown });
    setSaving(true);
    try {
      const saved = await updateChannel(channel.id, change);
      if (mounted.current) replace(saved);
    } catch (e) {
      if (!mounted.current) return;
      replace(before);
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

  /** A new channel, which becomes the one you're on. Throws a ChannelError when the number is taken. */
  const create = async (number: number) => {
    const made = await createChannel(number);
    if (!mounted.current) return made;
    setList(
      (l) =>
        l && {
          ...l,
          channels: [...l.channels, made].sort((a, b) => (a.number ?? 0) - (b.number ?? 0)),
        }
    );
    setSelectedId(made.id);
    return made;
  };

  /** A new number for the channel you're on. Throws a ChannelError when it's taken. */
  const renumber = async (number: number) => {
    if (!channel) return;
    const saved = await updateChannel(channel.id, { number });
    if (!mounted.current) return;
    setList(
      (l) =>
        l && {
          ...l,
          channels: l.channels
            .map((c) => (c.id === saved.id ? saved : c))
            .sort((a, b) => (a.number ?? 0) - (b.number ?? 0)),
        }
    );
  };

  /** Deletes a channel; you move to the one before it (or the first). */
  const remove = async (id: number) => {
    if (saving || !list) return;
    setSaving(true);
    try {
      await deleteChannel(id);
      if (!mounted.current) return;
      const index = list.channels.findIndex((c) => c.id === id);
      const rest = list.channels.filter((c) => c.id !== id);
      setList({ ...list, channels: rest });
      setSelectedId(rest[Math.max(index - 1, 0)]?.id ?? null);
    } catch (e) {
      console.warn('Failed to delete a channel:', e);
      if (mounted.current)
        Alert.alert('Couldn’t delete it', 'Please check your connection and try again.');
    } finally {
      if (mounted.current) setSaving(false);
    }
  };

  return {
    /** All of them, in number order; null until loaded. */
    channels: list?.channels ?? null,
    /** "Hashem": what a new one would be called, before its number. */
    name: list?.name ?? '',
    max: list?.max ?? 0,
    /** The one you're on; null when you have none. */
    channel,
    select: setSelectedId,
    failed,
    retry,
    saving,
    save,
    create,
    renumber,
    remove,
  };
}
