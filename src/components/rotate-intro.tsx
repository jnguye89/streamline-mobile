import { useEventListener } from 'expo';
import { Image } from 'expo-image';
import * as ScreenOrientation from 'expo-screen-orientation';
import { SymbolView } from 'expo-symbols';
import { useVideoPlayer, VideoView } from 'expo-video';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { PhoneMaxSide } from '@/components/watch/watch-layout';
import { Spacing } from '@/constants/theme';
import { type Intro, pickIntro } from '@/data/intros';

const Beach = require('@/assets/images/splash-beach.png');
// If someone can't rotate (Portrait Orientation Lock is on, say), offer a tap after this long.
const TAP_HINT_MS = 4000;
// Leaving the upright intro dips to black for the switch to landscape, so the person (already
// holding the phone sideways) never sees the screen turn: fade in, then the turn, then fade out.
const DIP_IN_MS = 200;
const DIP_HOLD_MS = 450;

const IntroContext = createContext(false);

/** Whether the rotate-to-start intro has finished; until then nothing should play. */
export function useIntroDone() {
  return useContext(IntroContext);
}

type Props = {
  children: ReactNode;
  /** Fires once there's something to show (or nothing to wait for), for the splash on top. */
  onReady: () => void;
  /** Whether the splash on top has gone, so the intro video can start from its first frame. */
  play: boolean;
};

/**
 * Every launch held upright opens on "Turn your phone 90°": the app is watched in landscape,
 * and most people open it holding the phone upright. It plays one of the bundled intro videos,
 * a different one each time, with the turn baked in, so the screen stays in portrait and it
 * plays to the end (or a tap). Should a video fail, its poster (or a beach photo) with the same
 * prompt stands in, and turning the phone ends that one. Either way the app then locks to
 * landscape (behind a dip to black when the screen was held upright) and fades into the feed,
 * which loads underneath meanwhile. Opened in landscape already, it goes straight through.
 *
 * Only a regular iPhone gets the intro and the lock. Anything wider (the iPhone Duo, folded or
 * open) has no intro and no lock: the feed follows the screen's shape. The Duo can't take a lock
 * anyway: opened, iOS decides its orientation, and a landscape lock set while it was folded can
 * keep it from turning upright until the app is relaunched.
 */
export function RotateIntro({ children, onReady, play }: Props) {
  // What's on screen is the signal, not the device's reported orientation, which can lag or
  // disagree: wider than tall means the person is already holding it sideways.
  const { width, height } = useWindowDimensions();
  // A regular iPhone is watched in landscape; anything wider turns freely.
  const phone = Math.min(width, height) <= PhoneMaxSide;
  const passThrough = width > height || !phone;
  // null when the still prompt stands in.
  const [intro, setIntro] = useState<Intro | null>(() => (passThrough ? null : pickIntro()));
  // The still prompt's picture: the failed intro's poster, else the beach.
  const [fallbackPoster, setFallbackPoster] = useState<number>(Beach);
  const [finished, setFinished] = useState(false);
  const done = finished || passThrough;

  // Once through, it stays through: a window that later turns upright doesn't bring the intro
  // back.
  if (passThrough && !finished) setFinished(true);
  // The black that covers the switch to landscape.
  const [dip, setDip] = useState(false);
  const [showTapHint, setShowTapHint] = useState(false);

  // The intro video carries its own turn, so the screen mustn't turn with the phone.
  useEffect(() => {
    if (!intro || done) return;
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch((e) =>
      console.warn('Couldn’t lock to portrait:', e)
    );
  }, [intro, done]);

  // From here on a regular iPhone only runs in landscape (only this screen may be upright).
  // Anything wider is never locked, so there's nothing to undo.
  useEffect(() => {
    if (!done || !phone) return;
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch((e) =>
      console.warn('Couldn’t lock to landscape:', e)
    );
  }, [done, phone]);

  // Opened sideways or wider than a phone, the intro never draws, so there's nothing to wait for.
  useEffect(() => {
    if (done) onReady();
  }, [done, onReady]);

  // Once it's black, turn the screen; it's done when the turn lands (or can't happen).
  useEffect(() => {
    if (!dip || done) return;
    const turn = setTimeout(() => {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE)
        .catch((e) => console.warn('Couldn’t lock to landscape:', e))
        .finally(() => setFinished(true));
    }, DIP_IN_MS);
    return () => clearTimeout(turn);
  }, [dip, done]);

  // Then let the turn finish under the black before it fades into the feed.
  useEffect(() => {
    if (!dip || !done) return;
    const reveal = setTimeout(() => setDip(false), DIP_HOLD_MS);
    return () => clearTimeout(reveal);
  }, [dip, done]);

  useEffect(() => {
    if (intro) return;
    const hint = setTimeout(() => setShowTapHint(true), TAP_HINT_MS);
    return () => clearTimeout(hint);
  }, [intro]);

  const fallBack = (poster: number) => {
    ScreenOrientation.unlockAsync().catch(() => {});
    setFallbackPoster(poster);
    setIntro(null);
  };

  return (
    <IntroContext.Provider value={done}>
      {children}
      {!done && (
        <Animated.View exiting={FadeOut.duration(350)} style={StyleSheet.absoluteFill}>
          {intro ? (
            <IntroVideo
              intro={intro}
              play={play}
              onReady={onReady}
              onEnd={() => setDip(true)}
              onFail={(posterOk) => fallBack(posterOk ? intro.poster : Beach)}
            />
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Turn your phone sideways to start, or tap to continue"
              onPress={() => setDip(true)}
              style={StyleSheet.absoluteFill}>
              <Image
                source={fallbackPoster}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                onDisplay={onReady}
              />
              <View style={styles.prompt} pointerEvents="none">
                <RockingPhone />
                <ThemedText type="subtitle" style={styles.text}>
                  Turn your phone 90°
                </ThemedText>
                <ThemedText
                  type="small"
                  style={[styles.text, styles.hint, !showTapHint && styles.hidden]}>
                  or tap to continue
                </ThemedText>
              </View>
            </Pressable>
          )}
        </Animated.View>
      )}
      {dip && (
        <Animated.View
          entering={FadeIn.duration(DIP_IN_MS)}
          exiting={FadeOut.duration(350)}
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.dip]}
        />
      )}
    </IntroContext.Provider>
  );
}

/**
 * One intro video over its poster: the poster is what the splash reveals, and the video takes
 * over from its first frame once the splash has gone. A tap skips it.
 */
function IntroVideo({
  intro,
  play,
  onReady,
  onEnd,
  onFail,
}: {
  intro: Intro;
  play: boolean;
  onReady: () => void;
  onEnd: () => void;
  /** The video (or, when `posterOk` is false, its poster too) can't be shown. */
  onFail: (posterOk: boolean) => void;
}) {
  const player = useVideoPlayer(intro.video, (p) => {
    // Never stops the music someone is already listening to.
    p.audioMixingMode = 'mixWithOthers';
  });
  // Hidden until its first frame, so the poster never gives way to a black view.
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (play) player.play();
  }, [play, player]);

  useEventListener(player, 'playingChange', ({ isPlaying }) => {
    if (isPlaying) setStarted(true);
  });
  useEventListener(player, 'playToEnd', onEnd);
  useEventListener(player, 'statusChange', ({ status, error }) => {
    if (status !== 'error') return;
    console.warn('Intro video failed, showing its poster:', error);
    onFail(true);
  });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Turn your phone sideways. ${intro.line} Tap to skip.`}
      onPress={onEnd}
      style={StyleSheet.absoluteFill}>
      <Image
        source={intro.poster}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        onDisplay={onReady}
        onError={() => onFail(false)}
      />
      <VideoView
        player={player}
        style={[StyleSheet.absoluteFill, !started && styles.hidden]}
        contentFit="cover"
        nativeControls={false}
        pointerEvents="none"
      />
    </Pressable>
  );
}

/** The phone outline, tipping over to landscape and back, as a hint. */
function RockingPhone() {
  const angle = useSharedValue(0);
  useEffect(() => {
    angle.set(
      withRepeat(
        withSequence(
          withDelay(
            600,
            withTiming(-90, {
              duration: 700,
              easing: Easing.inOut(Easing.cubic),
            })
          ),
          withDelay(
            500,
            withTiming(0, {
              duration: 500,
              easing: Easing.inOut(Easing.cubic),
            })
          )
        ),
        -1
      )
    );
  }, [angle]);
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${angle.get()}deg` }],
  }));

  return (
    <Animated.View style={[styles.phone, style]}>
      <SymbolView
        name={{ ios: 'iphone', android: 'smartphone', web: 'smartphone' }}
        tintColor="#ffffff"
        size={64}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  prompt: {
    position: 'absolute',
    left: Spacing.four,
    right: Spacing.four,
    // Where the original artwork placed it: over the water, above the shore.
    top: '56%',
    alignItems: 'center',
    gap: Spacing.three,
  },
  phone: {
    // A soft dark glow so the white outline reads over bright water, like the artwork.
    shadowColor: '#000000',
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 0 },
  },
  text: {
    color: '#ffffff',
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowRadius: 8,
  },
  hint: {
    opacity: 0.85,
  },
  hidden: {
    opacity: 0,
  },
  dip: {
    backgroundColor: '#000000',
  },
});
