import { useEventListener } from 'expo';
import { Image } from 'expo-image';
import {
  createVideoPlayer,
  useVideoPlayer,
  type VideoPlayer,
  type VideoThumbnail,
  VideoView,
} from 'expo-video';
import { useEffect, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';

import { SkriinIcon } from '@/components/skriin-icon';
import type { PosterItem } from '@/data/posters';

type PosterPictureProps = {
  item: PosterItem;
  /** "contain" shows all of it, as the TV will; "cover" fills a thumbnail. */
  fit: 'contain' | 'cover';
  /** A video plays (muted) instead of standing still. */
  playing?: boolean;
  /** A playing video starts over at the end; off, it stops and calls onEnd. */
  loop?: boolean;
  onEnd?: () => void;
};

/** One picture on a poster: a photo, or a video (played, or as a still in thumbnails). */
export function PosterPicture({ item, fit, playing, loop = true, onEnd }: PosterPictureProps) {
  if (item.kind === 'image') {
    return <Image source={item.url} style={StyleSheet.absoluteFill} contentFit={fit} />;
  }
  if (playing) {
    return (
      <PlayingVideo
        key={`${item.url}-${loop}`}
        url={item.url}
        fit={fit}
        loop={loop}
        onEnd={onEnd}
      />
    );
  }
  return <VideoStill url={item.url} fit={fit} />;
}

function PlayingVideo({
  url,
  fit,
  loop,
  onEnd,
}: {
  url: string;
  fit: 'contain' | 'cover';
  loop: boolean;
  onEnd?: () => void;
}) {
  const player = useVideoPlayer(url, (p) => {
    p.muted = true;
    p.loop = loop;
    p.play();
  });
  useEventListener(player, 'playToEnd', () => onEnd?.());
  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit={fit}
      nativeControls={false}
      allowsPictureInPicture={false}
    />
  );
}

function VideoStill({ url, fit }: { url: string; fit: 'contain' | 'cover' }) {
  const still = usePosterStill(url);
  return (
    <View style={[StyleSheet.absoluteFill, styles.still]}>
      {still ? <Image source={still} style={StyleSheet.absoluteFill} contentFit={fit} /> : null}
      <View style={styles.play}>
        <SkriinIcon name="play" size={14} />
      </View>
    </View>
  );
}

// Stills for poster videos, made once per video and kept while the app runs.
const stills = new Map<string, VideoThumbnail | null>();
const asked = new Set<string>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Resolves once the player has opened its video, so a frame can be read from it. */
function whenReady(player: VideoPlayer, url: string) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error('timed out')), 20_000);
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
    player.replaceAsync(url).catch(finish);
  });
}

async function makeStill(url: string) {
  const player = createVideoPlayer(null);
  try {
    await whenReady(player, url);
    const [thumbnail] = await player.generateThumbnailsAsync(0.5, { maxWidth: 480 });
    stills.set(url, thumbnail ?? null);
  } catch (e) {
    console.warn('No still for a poster video:', e);
    stills.set(url, null);
  } finally {
    player.release();
    listeners.forEach((l) => l());
  }
}

function usePosterStill(url: string): VideoThumbnail | null {
  useEffect(() => {
    if (asked.has(url)) return;
    asked.add(url);
    void makeStill(url);
  }, [url]);
  return useSyncExternalStore(subscribe, () => stills.get(url) ?? null);
}

const styles = StyleSheet.create({
  still: {
    backgroundColor: '#000000',
  },
  play: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
});
