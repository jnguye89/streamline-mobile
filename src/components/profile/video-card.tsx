import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ProfileColors } from '@/components/profile/profile-colors';
import { VisibilityChip } from '@/components/profile/visibility-chip';
import { SkriinIcon } from '@/components/skriin-icon';
import { chipLabel } from '@/data/video-visibility';
import type { Vod } from '@/data/videos';
import { useVideoPreview } from '@/hooks/use-video-preview';
import { formatCount } from '@/lib/format-count';
import { formatClock } from '@/lib/format-duration';

type VideoCardProps = {
  video: Vod;
  width: number;
  selected?: boolean;
  /** Picking several: each card gets a tick circle. */
  selecting?: boolean;
  /** Someone else's video. */
  viewer?: boolean;
  onPress: () => void;
};

/** One of a profile's videos in the grid: its still, who can watch, views and length. */
export function VideoCard({ video, width, selected, selecting, viewer, onPress }: VideoCardProps) {
  const preview = useVideoPreview(video);
  const still = video.thumbnail ?? preview?.thumbnail;
  const length = preview?.duration ? formatClock(preview.duration) : null;

  return (
    <Pressable
      accessibilityRole={selecting ? 'checkbox' : 'button'}
      accessibilityState={selecting ? { checked: selected } : { selected }}
      accessibilityLabel={[viewer && 'Play video', chipLabel(video), length, `${video.viewCount} views`].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [styles.card, { width }, pressed && styles.pressed]}>
      {still ? <Image source={still} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}

      <VisibilityChip video={video} viewer={viewer} />
      <View pointerEvents="none" style={[styles.chip, styles.views]}>
        <SkriinIcon name="eye" size={13} />
        <Text style={styles.chipText}>{formatCount(video.viewCount)}</Text>
      </View>
      {length && (
        <View pointerEvents="none" style={[styles.chip, styles.length]}>
          <Text style={styles.chipText}>{length}</Text>
        </View>
      )}
      {selected && <View pointerEvents="none" style={styles.ring} />}
      {selecting && (
        <View pointerEvents="none" style={[styles.tick, selected && styles.ticked]}>
          {selected && <SkriinIcon name="check" size={14} color="#111111" />}
        </View>
      )}
    </Pressable>
  );
}

const RADIUS = 9;

const styles = StyleSheet.create({
  card: {
    aspectRatio: 16 / 9,
    borderRadius: RADIUS,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: ProfileColors.panel,
  },
  pressed: {
    opacity: 0.85,
  },
  ring: {
    ...StyleSheet.absoluteFill,
    borderRadius: RADIUS,
    borderCurve: 'continuous',
    borderWidth: 2.5,
    borderColor: '#ffffff',
  },
  chip: {
    position: 'absolute',
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 20,
    paddingHorizontal: 7,
    borderRadius: 10,
    backgroundColor: 'rgba(20,20,22,0.72)',
  },
  views: {
    left: 6,
  },
  length: {
    right: 6,
  },
  chipText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  tick: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 21,
    height: 21,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  ticked: {
    backgroundColor: '#ffffff',
  },
});
