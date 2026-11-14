import { Image } from 'expo-image';
import { Linking, Pressable, StyleSheet } from 'react-native';

import { OnVideoShadow } from '@/components/user-mark';
import { BarPosition, BarSlot } from '@/components/watch/side-bars';
import { StoreUrl } from '@/constants/legal';

// The bag with "Get a TV" under it, already drawn as shapes in the brand font. White, 44 x 36.
const GetATv = require('@/assets/images/icons/store_get_a_tv_stacked.png');

/** "Get a TV", third down the right bar on the watch screen, for live videos too. */
export function StoreButton() {
  return (
    <BarSlot side="right" top={BarPosition.third}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Get a TV"
        onPress={() => Linking.openURL(StoreUrl)}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Image source={GetATv} style={styles.icon} contentFit="contain" />
      </Pressable>
    </BarSlot>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 56,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    ...OnVideoShadow,
  },
  icon: {
    width: 44,
    height: 36,
  },
  pressed: {
    opacity: 0.7,
  },
});
