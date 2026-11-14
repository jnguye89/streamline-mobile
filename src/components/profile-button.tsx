import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAuth0 } from 'react-native-auth0';

import { colorFor, UserMark, OnVideoShadow } from '@/components/user-mark';
import { BarPosition, BarSlot } from '@/components/watch/side-bars';
import { isDefaultAuth0Avatar } from '@/data/users';
import { useAuthActions } from '@/hooks/use-auth-actions';
import { useUsername } from '@/hooks/use-user-profile';

export const ProfileButtonSize = 40;

/**
 * Account button at the top of the watch screen's right bar. Signed out it opens Auth0
 * Universal Login, which has its own sign-up link; signed in it shows your photo (or your
 * initial) and opens the profile page.
 */
export function ProfileButton() {
  const { user, isLoading } = useAuth0();
  const { signIn } = useAuthActions();
  // Same name the profile page shows: your Streamline username, else Auth0's profile.
  const username = useUsername(user?.sub ?? null);
  const name = username ?? user?.nickname ?? user?.name;
  const photo = user?.picture && !isDefaultAuth0Avatar(user.picture) ? user.picture : null;

  return (
    <BarSlot side="right" top={BarPosition.first}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={user ? 'Your profile' : 'Log in or sign up'}
        disabled={isLoading}
        onPress={user ? () => router.push('/profile') : signIn}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        {photo ? (
          <Image source={photo} style={styles.avatar} contentFit="cover" />
        ) : user && name ? (
          <View style={[styles.avatar, styles.initialCircle, { backgroundColor: colorFor(user.sub) }]}>
            <UserMark name={name} />
          </View>
        ) : (
          <UserMark name={null} />
        )}
      </Pressable>
    </BarSlot>
  );
}

const styles = StyleSheet.create({
  button: {
    width: ProfileButtonSize,
    height: ProfileButtonSize,
    borderRadius: ProfileButtonSize / 2,
    alignItems: 'center',
    justifyContent: 'center',
    ...OnVideoShadow,
  },
  avatar: {
    width: ProfileButtonSize,
    height: ProfileButtonSize,
    borderRadius: ProfileButtonSize / 2,
  },
  initialCircle: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  pressed: {
    opacity: 0.7,
  },
});
