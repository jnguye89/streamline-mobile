import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import {
  addPosterItem,
  createPoster,
  deletePoster,
  getMyPosters,
  type MyPosters,
  type Poster,
  type PosterChange,
  PosterError,
  updatePoster,
} from '@/data/posters';

function warn(what: string, e: unknown) {
  if (e instanceof PosterError) {
    Alert.alert(what, e.message);
  } else {
    console.warn(`${what}:`, e);
    Alert.alert(what, 'Please check your connection and try again.');
  }
}

/**
 * Your posters and the one you're working on: loading them, switching, making and deleting
 * them, adding pictures, and saving each change as it's made (shown at once, undone if it
 * doesn't save).
 */
export function useMyPosters() {
  const [list, setList] = useState<MyPosters | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  /** How many picked pictures are still going up. */
  const [uploading, setUploading] = useState(0);
  const mounted = useRef(true);
  // Changes go out one at a time, in the order they're made; the API's copy of the poster is
  // only shown once none are left to go, so a slow answer can't undo a newer change.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const pending = useRef(0);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    getMyPosters()
      .then((loaded) => {
        if (cancelled) return;
        setList(loaded);
        setSelectedId((id) =>
          loaded.posters.some((p) => p.id === id) ? id : (loaded.posters[0]?.id ?? null)
        );
      })
      .catch((e) => {
        console.warn('Failed to load your posters:', e);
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

  const poster = list?.posters.find((p) => p.id === selectedId) ?? null;

  const patch = (id: number, update: (p: Poster) => Poster) =>
    setList((l) => l && { ...l, posters: l.posters.map((p) => (p.id === id ? update(p) : p)) });

  /** Saves a change to the poster you're on. Changes go out as they're made, in order. */
  const save = async (change: PosterChange) => {
    if (!poster) return;
    const id = poster.id;
    const before = list;
    const byId = new Map(poster.items.map((i) => [i.id, i]));
    patch(id, (p) => ({
      ...p,
      ...change,
      items: change.itemIds ? change.itemIds.flatMap((i) => byId.get(i) ?? []) : p.items,
    }));
    // Only one poster is on the TV.
    if (change.onTv) {
      setList((l) => l && { ...l, posters: l.posters.map((p) => ({ ...p, onTv: p.id === id })) });
    }
    pending.current++;
    const sent = queue.current.then(() => updatePoster(id, change));
    queue.current = sent.catch(() => undefined);
    try {
      const saved = await sent;
      if (mounted.current && pending.current === 1) patch(id, () => saved);
    } catch (e) {
      if (!mounted.current) return;
      setList(before);
      warn('Couldn’t save your poster', e);
    } finally {
      pending.current--;
    }
  };

  const create = async (name: string) => {
    const made = await createPoster(name);
    if (!mounted.current) return;
    setList((l) => l && { ...l, posters: [...l.posters, made] });
    setSelectedId(made.id);
  };

  const remove = async (id: number) => {
    const before = list;
    const rest = list?.posters.filter((p) => p.id !== id) ?? [];
    setList((l) => l && { ...l, posters: rest });
    if (selectedId === id) setSelectedId(rest[0]?.id ?? null);
    try {
      await deletePoster(id);
    } catch (e) {
      if (!mounted.current) return;
      setList(before);
      setSelectedId(id);
      warn('Couldn’t delete that poster', e);
    }
  };

  /** Uploads picked files one after another onto the poster you're on. */
  const addItems = async (uris: string[]) => {
    if (!poster || !uris.length) return;
    const id = poster.id;
    setUploading((n) => n + uris.length);
    for (const uri of uris) {
      try {
        const saved = await addPosterItem(id, uri);
        // Only what the upload changed: settings saved meanwhile stay as they are here.
        if (mounted.current) {
          patch(id, (p) => ({ ...p, items: saved.items, currentItemId: saved.currentItemId }));
        }
      } catch (e) {
        if (mounted.current) warn('Couldn’t add that picture', e);
      } finally {
        if (mounted.current) setUploading((n) => n - 1);
      }
    }
  };

  return {
    posters: list?.posters ?? null,
    max: list?.max ?? 10,
    maxItems: list?.maxItems ?? 30,
    poster,
    failed,
    retry,
    uploading,
    select: setSelectedId,
    save,
    create,
    remove,
    addItems,
  };
}
