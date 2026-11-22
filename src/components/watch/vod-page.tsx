import { useEvent, useEventListener } from 'expo';
import { Image } from 'expo-image';
import { useVideoPlayer, type VideoPlayer, type VideoThumbnail, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import {
  Directions,
  GestureDetector,
  useExclusiveGestures,
  useFlingGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';

import { ThemedText } from '@/components/themed-text';
import { HeartBurst } from '@/components/watch/heart-burst';
import { likeVod, VodStats } from '@/components/watch/item-bars';
import { useFillZoom, usePinchToFill } from '@/components/watch/video-fill';
import { ProgressLine, VideoControls } from '@/components/watch/video-controls';
import { useWatchStage } from '@/components/watch/watch-layout';
import { Spacing } from '@/constants/theme';
import { addView, type Vod } from '@/data/videos';
import { useOpenProfile } from '@/hooks/use-open-profile';

// How long the controls stay up after the last tap while the video plays.
const CONTROLS_HIDE_MS = 3000;
// Size cap for the still frame shown over a video until it's visibly playing.
const POSTER_MAX_SIZE = 1280;

type VodPageProps = {
  video: Vod;
  /** The page on screen. Off-screen neighbors stay loaded but paused, ready to swipe in. */
  active: boolean;
  /** A swipe is pulling this page in: play it, muted, so it's already moving as it arrives. */
  previewing?: boolean;
  /** Called when playback finishes. Without it, the video just replays. */
  onEnded?: () => void;
  onError: () => void;
  onPlaying: () => void;
  onUpdate: (patch: Partial<Vod>) => void;
};

/**
 * One video in the feed: its own player, controls and double-tap like, plus its views, owner
 * and likes in the side bars, which slide with it. Share stays put (see ItemShare).
 */
export function VodPage({
  video,
  active,
  previewing = false,
  onEnded,
  onError,
  onPlaying,
  onUpdate,
}: VodPageProps) {
  const player = useVideoPlayer(video.src, (p) => {
    // Browsers only allow autoplay with sound off; native platforms autoplay unmuted.
    p.muted = Platform.OS === 'web';
    // Drives the progress bar in VideoControls.
    p.timeUpdateEventInterval = 0.25;
  });
  const viewed = useRef(false);

  // On screen and playing: the current page, or the one a swipe is pulling in.
  const playing = active || previewing;
  const mode = active ? 'active' : previewing ? 'preview' : 'idle';
  const lastMode = useRef(mode);

  // A still of the video, shown over it until it's visibly playing. The VideoView is
  // remounted when the page starts playing (see its key below) and is black until it draws,
  // and an off-screen neighbor may not draw at all — without this, every swipe flashes black.
  const [poster, setPoster] = useState<VideoThumbnail | null>(null);
  // Whether the current view has shown playback move on. iOS reports a view's first frame as
  // soon as it mounts, before anything is on screen, so progress is the only reliable signal.
  const [revealed, setRevealed] = useState(false);
  const startTime = useRef(0);

  useEffect(() => {
    const from = lastMode.current;
    lastMode.current = mode;
    if (mode === 'preview') {
      // Sound stays with the current video until the swipe lands.
      setMuted(player, true);
      startTime.current = player.currentTime;
      if (player.status !== 'error') player.play();
      return;
    }
    if (mode === 'idle') {
      player.pause();
      // A swipe that springs back leaves its video where it was, matching its still.
      if (from === 'preview') {
        seekTo(player, startTime.current);
        return;
      }
      // Swiping back to a video picks up where it left off, so the still should too.
      if (from === 'active' && player.currentTime > 0) {
        player
          .generateThumbnailsAsync(player.currentTime, {
            maxWidth: POSTER_MAX_SIZE,
            maxHeight: POSTER_MAX_SIZE,
          })
          .then(([frame]) => frame && setPoster(frame))
          .catch((e) => console.warn('Couldn’t capture video frame:', e));
      }
      return;
    }
    // Browsers only allow autoplay with sound off; native platforms play unmuted.
    setMuted(player, Platform.OS === 'web');
    // Arriving from a preview, it's already playing and on screen.
    if (from !== 'preview') startTime.current = player.currentTime;
    // A neighbor can fail while it's preloading off-screen, before anyone is watching it.
    if (player.status === 'error') onError();
    else player.play();
    // Only react to this page's mode changing, not to callback identity changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player, mode]);

  useEventListener(player, 'playToEnd', () => {
    if (!active) return;
    if (onEnded) onEnded();
    else player.replay();
  });

  useEventListener(player, 'statusChange', ({ status, error }) => {
    if (status !== 'error') return;
    console.warn('Failed to play video:', error?.message);
    if (active) onError();
  });

  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (playing && !revealed && currentTime > startTime.current) setRevealed(true);
  });

  // Count a view the first time a video actually starts playing, not on every resume.
  useEventListener(player, 'playingChange', ({ isPlaying }) => {
    // Paused because the page went off-screen: cover it again until it plays once more.
    if (!isPlaying && !playing) setRevealed(false);
    if (!isPlaying || !active) return;
    onPlaying();
    if (viewed.current) return;
    viewed.current = true;
    onUpdate({ viewCount: video.viewCount + 1 });
    addView(video.id).catch(() => {});
  });

  const { status } = useEvent(player, 'statusChange', { status: player.status });

  useEffect(() => {
    if (status !== 'readyToPlay' || poster !== null) return;
    let cancelled = false;
    player
      .generateThumbnailsAsync(0, { maxWidth: POSTER_MAX_SIZE, maxHeight: POSTER_MAX_SIZE })
      .then(([frame]) => {
        if (frame && !cancelled) setPoster(frame);
      })
      .catch((e) => console.warn('Couldn’t capture video frame:', e));
    return () => {
      cancelled = true;
    };
  }, [player, status, poster]);

  const onLike = () => likeVod(video, onUpdate);

  // Double tap anywhere on the video likes it. Already liked, it just shows the heart again —
  // it never unlikes, and never counts twice.
  const [bursts, setBursts] = useState<{ key: number; x: number; y: number }[]>([]);
  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    enabled: active,
    runOnJS: true,
    onActivate: ({ x, y }) => {
      onLike();
      setBursts((current) => [...current, { key: Date.now(), x, y }]);
    },
  });

  // A single tap shows/hides the controls. It only fires once a double tap has been ruled
  // out, so the first tap of a like doesn't flash them.
  const [controlsVisible, setControlsVisible] = useState(false);
  const [lastInteraction, setLastInteraction] = useState(0);
  const singleTap = useTapGesture({
    enabled: active,
    runOnJS: true,
    onActivate: () => {
      setControlsVisible((visible) => !visible);
      setLastInteraction(Date.now());
    },
  });
  // Swipe up for the owner's profile, same as tapping their icon. Horizontal swipes still
  // belong to the pager, which gives up as soon as a drag turns vertical.
  const openProfile = useOpenProfile();
  const swipeUp = useFlingGesture({
    direction: Directions.UP,
    enabled: active && !!video.user,
    runOnJS: true,
    onActivate: () => openProfile(video.user),
  });
  // Pinch out to fill the screen, pinch in for the video's own shape (see video-fill). The
  // video's size tells the zoom how far it has to grow to cover the screen.
  const pinch = usePinchToFill(active);
  const { videoTrack } = useEvent(player, 'videoTrackChange', { videoTrack: player.videoTrack });
  const size = videoTrack?.size;
  const zoom = useFillZoom(size && size.height > 0 ? size.width / size.height : null);
  // Between the side bars, or edge to edge where there are none.
  const { layout, side } = useWatchStage();
  // A pinch comes first, so lifting two fingers off after one doesn't also count as a tap.
  const taps = useExclusiveGestures(pinch, doubleTap, singleTap);
  const pageGestures = useSimultaneousGestures(taps, swipeUp);

  // Tuck the controls away a few seconds after the last interaction while playing; paused,
  // they stay up.
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  useEffect(() => {
    if (!controlsVisible || !isPlaying) return;
    const timer = setTimeout(() => setControlsVisible(false), CONTROLS_HIDE_MS);
    return () => clearTimeout(timer);
  }, [controlsVisible, isPlaying, lastInteraction]);

  return (
    <View style={styles.page}>
      <Animated.View pointerEvents="none" style={[styles.video, { left: side, right: side }, zoom]}>
        <VideoView
          // iOS can stop drawing a view that was slid in from off-screen once its player
          // starts. A fresh view for the same player (and its buffer) draws reliably.
          key={playing ? 'playing' : 'idle'}
          player={player}
          style={StyleSheet.absoluteFill}
          // Between the side bars, every video keeps its own shape: horizontal video fills the
          // space (about 16:9 on an iPhone) and anything else fits inside it, never cropped.
          // Pinched out, the box zooms until it covers the screen (see useFillZoom).
          contentFit="contain"
          // Android: neighboring "cover" views misplace their video on the default SurfaceView,
          // and a TextureView also follows the pager's swipe transform. Ignored on iOS.
          surfaceType="textureView"
          nativeControls={false}
        />
        {poster && !(playing && revealed) && (
          <Image
            source={poster}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            pointerEvents="none"
          />
        )}
      </Animated.View>

      <GestureDetector gesture={pageGestures}>
        <View style={StyleSheet.absoluteFill} />
      </GestureDetector>

      {active && controlsVisible && (
        <VideoControls player={player} onInteract={() => setLastInteraction(Date.now())} />
      )}

      {status === 'error' && (
        <View pointerEvents="none" style={[styles.errorRow, { left: side, right: side }]}>
          <ThemedText type="smallBold" style={styles.onVideo}>
            This video couldn&apos;t be played.
          </ThemedText>
        </View>
      )}

      {active && layout !== 'bars' && <ProgressLine player={player} />}

      <VodStats video={video} onUpdate={onUpdate} />

      {bursts.map((burst) => (
        <HeartBurst
          key={burst.key}
          x={burst.x}
          y={burst.y}
          onDone={() => setBursts((current) => current.filter((b) => b.key !== burst.key))}
        />
      ))}
    </View>
  );
}

// Player settings change in response to props, outside the player's setup callback, where
// the React Compiler won't let a component assign to them directly.
function setMuted(player: VideoPlayer, muted: boolean) {
  player.muted = muted;
}

function seekTo(player: VideoPlayer, time: number) {
  player.currentTime = time;
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: '#000000',
    // A zoomed-in video spills past the screen; keep it off its neighbors while they swipe.
    overflow: 'hidden',
  },
  video: {
    ...StyleSheet.absoluteFill,
  },
  errorRow: {
    position: 'absolute',
    top: Spacing.three,
    alignItems: 'center',
  },
  onVideo: {
    color: '#ffffff',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 4,
  },
});
