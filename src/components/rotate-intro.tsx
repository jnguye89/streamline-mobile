import { Image } from 'expo-image';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as SplashScreen from 'expo-splash-screen';
import { SymbolView } from 'expo-symbols';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

// The native launch screen is this same photo, so the hand-off is seamless.
const Beach = require('@/assets/images/splash-beach.png');
// If someone can't rotate (Portrait Orientation Lock is on, say), offer a tap after this long.
const TAP_HINT_MS = 4000;

const IntroContext = createContext(false);

/** Whether the rotate-to-start intro has finished; until then nothing should play. */
export function useIntroDone() {
  return useContext(IntroContext);
}

SplashScreen.preventAutoHideAsync().catch(() => {});

/**
 * Every launch opens on a beach with "Turn your phone 90°": the app is watched in landscape,
 * and most people open it holding the phone upright. Turning it (or, if that can't work, a
 * tap) locks the app to landscape and fades into the feed, which loads underneath meanwhile.
 * Opened in landscape already, it goes straight through.
 */
export function RotateIntro({ children }: { children: ReactNode }) {
  // What's on screen is the signal, not the device's reported orientation, which can lag or
  // disagree: wider than tall means the person is already holding it sideways.
  const { width, height } = useWindowDimensions();
  const [tapped, setTapped] = useState(false);
  const done = tapped || width > height;
  const [showTapHint, setShowTapHint] = useState(false);

  // From here on the app only runs in landscape (only this screen may be upright).
  useEffect(() => {
    if (!done) return;
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch((e) =>
      console.warn('Couldn’t lock to landscape:', e)
    );
    // Opened sideways, the intro never draws, so the launch screen has to be dismissed here.
    SplashScreen.hide();
  }, [done]);

  useEffect(() => {
    const hint = setTimeout(() => setShowTapHint(true), TAP_HINT_MS);
    return () => clearTimeout(hint);
  }, []);

  return (
    <IntroContext.Provider value={done}>
      {children}
      {!done && (
        <Animated.View exiting={FadeOut.duration(350)} style={StyleSheet.absoluteFill}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Turn your phone sideways to start, or tap to continue"
            onPress={() => setTapped(true)}
            style={StyleSheet.absoluteFill}>
            <Image
              source={Beach}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              // Swap the native launch screen out only once the same picture is on screen here.
              onDisplay={() => SplashScreen.hide()}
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
        </Animated.View>
      )}
    </IntroContext.Provider>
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
});
