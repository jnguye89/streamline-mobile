import { StyleSheet, Text, View } from 'react-native';

import { SkriinIcon } from '@/components/skriin-icon';
import { chipLabel, visibilityOption, type VideoVisibilityState } from '@/data/video-visibility';

/**
 * Who can watch, at the top left of a video. Private stands out in white, as on the TV; a
 * viewer sees Subscribers with a lock.
 */
export function VisibilityChip({ video, viewer }: { video: VideoVisibilityState; viewer?: boolean }) {
  const light = video.visibility === 'private';
  const icon =
    viewer && video.visibility === 'subscribers' ? 'lock' : visibilityOption(video.visibility).icon;
  const color = light ? '#111111' : '#ffffff';
  return (
    <View pointerEvents="none" style={[styles.chip, light && styles.light]}>
      <SkriinIcon name={icon} size={12} color={color} />
      <Text numberOfLines={1} style={[styles.label, { color }]}>
        {chipLabel(video)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    position: 'absolute',
    top: 6,
    left: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 21,
    paddingHorizontal: 8,
    borderRadius: 11,
    backgroundColor: 'rgba(20,20,22,0.72)',
  },
  light: {
    backgroundColor: '#ffffff',
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
  },
});
