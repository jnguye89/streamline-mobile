import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import { ProfileButtonSize } from '@/components/profile-button';
import { colorFor, UserMark, OnVideoShadow } from '@/components/user-mark';
import { useOpenProfile } from '@/hooks/use-open-profile';
import { useUserProfile } from '@/hooks/use-user-profile';

export { colorFor } from '@/components/user-mark';

/**
 * The video owner's photo — or their initial, or a person icon while it loads — sized to match
 * the profile button. Tapping it opens their profile (or your own, for your own videos).
 */
export function OwnerAvatar({ ownerId }: { ownerId: string | null }) {
  const profile = useUserProfile(ownerId);
  const username = profile?.username ?? null;
  const openProfile = useOpenProfile();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={username ? `${username}'s profile` : 'Video owner’s profile'}
      disabled={!ownerId}
      onPress={() => openProfile(ownerId)}
      style={({ pressed }) => [styles.icon, pressed && styles.pressed]}>
      {profile?.picture ? (
        <Image source={profile.picture} style={styles.photo} contentFit="cover" />
      ) : ownerId && username ? (
        <View style={[styles.photo, styles.initialCircle, { backgroundColor: colorFor(ownerId) }]}>
          <UserMark name={username} />
        </View>
      ) : (
        <UserMark name={null} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  icon: {
    width: ProfileButtonSize,
    height: ProfileButtonSize,
    alignItems: 'center',
    justifyContent: 'center',
    ...OnVideoShadow,
  },
  photo: {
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
