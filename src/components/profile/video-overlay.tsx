import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SkriinIcon } from '@/components/skriin-icon';
import type { Vod } from '@/data/videos';

/** A video playing over the whole profile, with the system's controls and a Close. */
export function VideoOverlay({ video, onClose }: { video: Vod; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const player = useVideoPlayer(video.src, (p) => p.play());

  // Android's back closes the video, not the profile.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  return (
    <View style={styles.overlay} accessibilityViewIsModal>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="contain"
        fullscreenOptions={{ enable: false }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close video"
        hitSlop={8}
        onPress={onClose}
        style={({ pressed }) => [
          styles.close,
          { top: insets.top + 12, left: Math.max(insets.left, 12) },
          pressed && styles.pressed,
        ]}>
        <SkriinIcon name="close" size={18} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#000000',
  },
  close: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(40,40,44,0.85)',
  },
  pressed: {
    opacity: 0.7,
  },
});
