import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet } from 'react-native';
import { useAuth0 } from 'react-native-auth0';

import { ProfileButtonSize } from '@/components/profile-button';
import { OnVideoShadow } from '@/components/user-mark';
import { BarPosition, BarSlot } from '@/components/watch/side-bars';
import { useAuthActions } from '@/hooks/use-auth-actions';

/**
 * Shortcut to the go-live studio, at the top of the watch screen's left bar, opposite the
 * profile button. Going live needs an account, so signed out it opens login first.
 */
export function GoLiveButton() {
  const { user, isLoading } = useAuth0();
  const { signIn } = useAuthActions();

  return (
    <BarSlot side="left" top={BarPosition.first}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={user ? 'Go live' : 'Log in to go live'}
        disabled={isLoading}
        onPress={user ? () => router.push('/go-live') : signIn}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <SymbolView
          name={{ ios: 'video', android: 'videocam', web: 'videocam' }}
          tintColor="#ffffff"
          size={26}
        />
      </Pressable>
    </BarSlot>
  );
}

const styles = StyleSheet.create({
  button: {
    width: ProfileButtonSize,
    height: ProfileButtonSize,
    alignItems: 'center',
    justifyContent: 'center',
    ...OnVideoShadow,
  },
  pressed: {
    opacity: 0.7,
  },
});
