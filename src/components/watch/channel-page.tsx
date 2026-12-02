import { StyleSheet, Text, View } from 'react-native';

import { SkriinIcon } from '@/components/skriin-icon';
import { VodPage } from '@/components/watch/vod-page';
import { useWatchStage } from '@/components/watch/watch-layout';
import { Spacing } from '@/constants/theme';
import type { Channel } from '@/data/channels';
import type { Vod } from '@/data/videos';

type ChannelPageProps = {
  channel: Channel;
  /** Which of its videos is on. */
  position: number;
  active: boolean;
  previewing: boolean;
  /** Moves the channel on to another of its videos. */
  onSeek: (position: number) => void;
  /** After the last video of a channel that doesn't loop: on to the next thing in the feed. */
  onEnded?: () => void;
  onError: () => void;
  onPlaying: () => void;
  onUpdate: (patch: Partial<Vod>) => void;
};

/**
 * A channel in the feed: its videos back to back, each in its own player like any video. After
 * the last one it starts over if it loops, else the feed moves on as it does after a video.
 */
export function ChannelPage({ channel, position, onSeek, onEnded, ...page }: ChannelPageProps) {
  const { side } = useWatchStage();
  const count = channel.videos.length;
  const at = Math.min(position, count - 1);
  const video = channel.videos[at];
  const last = at === count - 1;

  // A single looping video just replays (VodPage does that with no onEnded).
  const ended =
    count === 1 && channel.loop
      ? undefined
      : () => {
          if (!last) onSeek(at + 1);
          else if (channel.loop || !onEnded) onSeek(0);
          else onEnded();
        };

  return (
    <View style={styles.page}>
      {/* Keyed by video: each one gets a fresh player, as if swiped to. */}
      <VodPage key={video.id} video={video} onEnded={ended} {...page} />
      <View pointerEvents="none" style={[styles.badgeRow, { left: side, right: side }]}>
        <View
          style={styles.badge}
          accessible
          accessibilityLabel={`Channel, video ${at + 1} of ${count}${channel.loop ? ', loops' : ''}`}>
          {channel.loop && <SkriinIcon name="loop" size={13} />}
          <Text style={styles.badgeText}>
            Channel · {at + 1}/{count}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  badgeRow: {
    position: 'absolute',
    top: Spacing.three,
    alignItems: 'center',
  },
  badge: {
    height: 24,
    paddingHorizontal: 10,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(20,20,22,0.6)',
  },
  badgeText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
