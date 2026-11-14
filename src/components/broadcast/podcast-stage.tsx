import { StyleSheet, View } from 'react-native';
import { RenderModeType, RtcSurfaceView, VideoSourceType } from 'react-native-agora';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

type Props = {
  /** Guests in the channel, in the order they joined. */
  guestUids: number[];
  /** Usernames by Agora uid, for the labels; unknown guests go unlabelled. */
  names: Map<number, string>;
};

/**
 * The camera screen's video: just the host's camera, or once guests join, everyone side by
 * side, tiled the same way the API tiles the restreams (sideBySideLayout): one row for up to
 * three people, two rows (three on top) for four or five, host first.
 */
export function PodcastStage({ guestUids, names }: Props) {
  // uid 0 is our own camera.
  const people = [0, ...guestUids].slice(0, 5);
  const rows = people.length <= 3 ? [people] : [people.slice(0, 3), people.slice(3)];
  const alone = people.length === 1;

  return (
    <View style={[StyleSheet.absoluteFill, styles.stage]} pointerEvents="none">
      {rows.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((uid) => (
            <View key={uid} style={styles.tile}>
              <RtcSurfaceView
                style={StyleSheet.absoluteFill}
                // Cameras fill their tiles so there are no bars between people.
                // No `connection` prop for guests: that switches the view to
                // setupRemoteVideoEx, which never draws on a plain joinChannel.
                canvas={
                  uid === 0
                    ? {
                        uid: 0,
                        sourceType: VideoSourceType.VideoSourceCamera,
                        renderMode: RenderModeType.RenderModeHidden,
                      }
                    : { uid, renderMode: RenderModeType.RenderModeHidden }
                }
              />
              {!alone && uid !== 0 && names.get(uid) && (
                <ThemedText type="small" numberOfLines={1} style={styles.name}>
                  {names.get(uid)}
                </ThemedText>
              )}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    gap: 2,
    backgroundColor: '#000000',
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    gap: 2,
  },
  tile: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#17181C',
  },
  name: {
    position: 'absolute',
    left: Spacing.two,
    bottom: Spacing.two,
    maxWidth: '80%',
    color: '#ffffff',
    textShadowColor: 'rgba(0,0,0,0.7)',
    textShadowRadius: 3,
  },
});
