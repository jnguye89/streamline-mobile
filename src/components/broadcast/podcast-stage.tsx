import { StyleSheet, View } from 'react-native';
import { RenderModeType, RtcSurfaceView, VideoSourceType } from 'react-native-agora';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

const LocalCamera = {
  uid: 0,
  sourceType: VideoSourceType.VideoSourceCamera,
  renderMode: RenderModeType.RenderModeHidden,
};
/** Picture in picture: both cameras, as the one video that goes out. */
const LocalPip = {
  uid: 0,
  sourceType: VideoSourceType.VideoSourceTranscoded,
  renderMode: RenderModeType.RenderModeHidden,
};

type Props = {
  /** Whether the engine is up and previewing; camera views mounted before that never draw. */
  ready: boolean;
  /** Guests in the channel, in the order they joined. */
  guestUids: number[];
  /** Usernames by Agora uid, for the labels; unknown guests go unlabelled. */
  names: Map<number, string>;
  /** Picture in picture is on: our own view shows both cameras. */
  pip?: boolean;
};

/**
 * The camera screen's video: just the host's camera, or once guests join, everyone side by
 * side, tiled the same way the API tiles the restreams (sideBySideLayout): one row for up to
 * three people, two rows (three on top) for four or five, host first.
 */
export function PodcastStage({ ready, guestUids, names, pip = false }: Props) {
  const local = pip ? LocalPip : LocalCamera;
  if (!ready) return <View style={[StyleSheet.absoluteFill, styles.stage]} pointerEvents="none" />;

  // Alone: our camera straight on the screen, as before podcasts; tiles only once someone joins.
  if (guestUids.length === 0) {
    // Keyed by source: a surface view sets itself up once, on mount.
    return <RtcSurfaceView key={pip ? 'pip' : 'camera'} style={StyleSheet.absoluteFill} canvas={local} />;
  }

  // uid 0 is our own camera.
  const people = [0, ...guestUids].slice(0, 5);
  const rows = people.length <= 3 ? [people] : [people.slice(0, 3), people.slice(3)];

  return (
    <View style={[StyleSheet.absoluteFill, styles.stage]} pointerEvents="none">
      {rows.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((uid) => (
            <View key={uid} style={styles.tile}>
              <RtcSurfaceView
                key={uid === 0 && pip ? 'pip' : 'camera'}
                style={StyleSheet.absoluteFill}
                // Cameras fill their tiles so there are no bars between people.
                // No `connection` prop for guests: that switches the view to
                // setupRemoteVideoEx, which never draws on a plain joinChannel.
                canvas={
                  uid === 0 ? local : { uid, renderMode: RenderModeType.RenderModeHidden }
                }
              />
              {uid !== 0 && names.get(uid) && (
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
