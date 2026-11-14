import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { LiveChannel } from '@/components/watch/live-channel';
import { SideBarWidth } from '@/components/watch/side-bars';
import { Spacing } from '@/constants/theme';
import type { LiveStream } from '@/data/live-streams';

type LivePageProps = {
  stream: LiveStream;
  /** Only the page on screen joins the channel; off-screen it's just a title card. */
  active: boolean;
  onError: () => void;
};

/** One live stream in the feed. */
export function LivePage({ stream, active, onError }: LivePageProps) {
  return (
    <View style={styles.page}>
      {active ? (
        <View style={styles.video}>
          <LiveChannel stream={stream} onError={onError} />
        </View>
      ) : (
        <View style={styles.centered}>
          <ThemedText type="subtitle" style={styles.onVideo}>
            {stream.username ? `${stream.username} is live` : 'Live now'}
          </ThemedText>
        </View>
      )}

      {/* Over the top-left of the video. Its ⋯ is in the side bar (see ItemBars). */}
      <View pointerEvents="box-none" style={styles.topBar}>
        <View style={styles.liveBadge}>
          <ThemedText type="smallBold" style={styles.onVideo}>
            LIVE
          </ThemedText>
        </View>
        {stream.username && (
          <ThemedText type="smallBold" style={styles.onVideo}>
            {stream.username}
          </ThemedText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: '#000000',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  video: {
    ...StyleSheet.absoluteFill,
    left: SideBarWidth,
    right: SideBarWidth,
  },
  topBar: {
    position: 'absolute',
    top: Spacing.three,
    left: SideBarWidth + Spacing.three,
    right: SideBarWidth + Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  liveBadge: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: Spacing.one,
    backgroundColor: '#E5484D',
  },
  onVideo: {
    color: '#ffffff',
  },
});
