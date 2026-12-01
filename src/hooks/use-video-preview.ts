import { createVideoPlayer, type VideoThumbnail } from 'expo-video';
import { useEffect, useSyncExternalStore } from 'react';

import type { Vod } from '@/data/videos';

/*
 * A still and the length of each video on your profile. The API stores neither for uploads, so
 * they're read from the video itself: opened for a moment, a few at a time, then let go — a page
 * of videos never keeps a page of players alive. Kept for the session.
 */

export type VideoPreview = {
  thumbnail: VideoThumbnail | null;
  /** Seconds, or null when it couldn't be read. */
  duration: number | null;
};

// Many videos open on black or fade in.
const POSTER_SECONDS = 3;
const MAX_WIDTH = 640;
const PARALLEL = 4;
const TIMEOUT_MS = 20_000;

const previews = new Map<number, VideoPreview>();
const requested = new Set<number>();
const queue: Vod[] = [];
const listeners = new Set<() => void>();
let running = 0;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function request(video: Vod) {
  if (requested.has(video.id)) return;
  requested.add(video.id);
  queue.push(video);
  pump();
}

function pump() {
  while (running < PARALLEL) {
    const video = queue.shift();
    if (!video) return;
    running++;
    read(video)
      .then((preview) => {
        previews.set(video.id, preview);
        listeners.forEach((listener) => listener());
      })
      .catch((e) => {
        console.warn(`Couldn’t read video ${video.id}:`, e);
        // Let the next time it's shown try again.
        requested.delete(video.id);
      })
      .finally(() => {
        running--;
        pump();
      });
  }
}

async function read(video: Vod): Promise<VideoPreview> {
  const player = createVideoPlayer(null);
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error('timed out')), TIMEOUT_MS);
      const subscription = player.addListener('statusChange', ({ status, error }) => {
        if (status === 'readyToPlay') finish();
        else if (status === 'error') finish(new Error(error?.message ?? 'can’t play'));
      });
      function finish(error?: Error) {
        clearTimeout(timer);
        subscription.remove();
        if (error) reject(error);
        else resolve();
      }
      player.replaceAsync(video.src).catch(finish);
    });

    const duration = Number.isFinite(player.duration) && player.duration > 0 ? player.duration : null;
    let thumbnail: VideoThumbnail | null = null;
    if (!video.thumbnail) {
      try {
        const at = duration === null ? 0 : Math.min(POSTER_SECONDS, duration / 3);
        [thumbnail] = await player.generateThumbnailsAsync(at, { maxWidth: MAX_WIDTH });
      } catch (e) {
        // Some streams can't make stills; the card then stays plain.
        console.warn(`No still for video ${video.id}:`, e);
      }
    }
    return { thumbnail: thumbnail ?? null, duration };
  } finally {
    player.release();
  }
}

/** A video's still and length, or null until they've been read. */
export function useVideoPreview(video: Vod): VideoPreview | null {
  useEffect(() => request(video), [video]);
  return useSyncExternalStore(subscribe, () => previews.get(video.id) ?? null);
}

/** How long some videos are together, or null until every length is known. */
export function useTotalDuration(videos: Vod[]): number | null {
  useEffect(() => videos.forEach(request), [videos]);
  return useSyncExternalStore(subscribe, () => {
    let total = 0;
    for (const { id } of videos) {
      const duration = previews.get(id)?.duration;
      if (duration == null) return null;
      total += duration;
    }
    return total;
  });
}
