import { StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { LiveStats } from '@/components/watch/item-bars';
import { LiveChannel } from '@/components/watch/live-channel';
import { useFillZoom, usePinchToFill } from '@/components/watch/video-fill';
import { useWatchStage } from '@/components/watch/watch-layout';
import type { LiveStream } from '@/data/live-streams';

type LivePageProps = {
  stream: LiveStream;
  /** Only the page on screen joins the channel; off-screen it's just a title card. */
  active: boolean;
  onError: () => void;
};

/** One live stream in the feed. */
export function LivePage({ stream, active, onError }: LivePageProps) {
  // Pinch out to fill the screen, pinch in for the stream's own shape (see video-fill).
  const pinch = usePinchToFill(active);
  // Live video's size isn't known here; the zoom assumes 16:9, which phones broadcast.
  const zoom = useFillZoom(null);
  // Between the side bars, or edge to edge where there are none.
  const { side } = useWatchStage();

  return (
    <View style={styles.page}>
      {active ? (
        <Animated.View style={[styles.video, { left: side, right: side }, zoom]}>
          <LiveChannel stream={stream} onError={onError} />
        </Animated.View>
      ) : (
        <View style={styles.centered}>
          <ThemedText type="subtitle" style={styles.onVideo}>
            {stream.username ? `${stream.username} is live` : 'Live now'}
          </ThemedText>
        </View>
      )}

      <GestureDetector gesture={pinch}>
        <View style={StyleSheet.absoluteFill} />
      </GestureDetector>

      <LiveStats stream={stream} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: '#000000',
    // A zoomed-in stream spills past the screen; keep it off its neighbors while they swipe.
    overflow: 'hidden',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  video: {
    ...StyleSheet.absoluteFill,
  },
  onVideo: {
    color: '#ffffff',
  },
});
