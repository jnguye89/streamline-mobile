import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet } from 'react-native';

import { OnVideoShadow } from '@/components/user-mark';
import { BarPosition, BarSlot } from '@/components/watch/side-bars';

type ModeButtonProps = {
  /** Where it goes: the sound wave goes to Yap, the TV back to Watch. */
  to: 'watch' | 'yap';
  /** Centre from the top of the screen; defaults to the second spot in the left bar. */
  top?: number;
  /** Replaces the default navigation, e.g. to confirm leaving a live stream first. */
  onPress?: () => void;
};

/**
 * Switches between Watch and Yap from the left bar. On Watch it's the sound wave (to Yap); on
 * Yap it's a TV (back to Watch); the camera screen shows both.
 */
export function ModeButton({ to, top = BarPosition.second, onPress }: ModeButtonProps) {
  const go = () => {
    if (to === 'yap') router.push('/yap');
    else if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <BarSlot side="left" top={top}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={to === 'yap' ? 'Yap' : 'Watch'}
        onPress={onPress ?? go}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <SymbolView
          name={
            to === 'yap'
              ? { ios: 'waveform', android: 'graphic_eq', web: 'graphic_eq' }
              : { ios: 'tv', android: 'tv', web: 'tv' }
          }
          tintColor="#ffffff"
          size={26}
        />
      </Pressable>
    </BarSlot>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    ...OnVideoShadow,
  },
  pressed: {
    opacity: 0.7,
  },
});
