import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { SkriinIcon } from '@/components/skriin-icon';
import { colorFor } from '@/components/user-mark';
import { BarButton, BarFont, BarIconSize, BarPhotoSize } from '@/components/watch/side-bars';
import { useOpenProfile } from '@/hooks/use-open-profile';
import { useUserProfile } from '@/hooks/use-user-profile';

export { colorFor } from '@/components/user-mark';

type BarPhotoProps = {
  /** Whose photo; picks the colour of the initial circle. */
  userId: string | null | undefined;
  photo: string | null | undefined;
  name: string | null | undefined;
};

/**
 * A person in a side bar: their photo in a 28 pt circle with a thin white ring, else their
 * initial on their colour, else the person icon while there's nothing to show.
 */
export function BarPhoto({ userId, photo, name }: BarPhotoProps) {
  if (photo) {
    return <Image source={photo} style={[styles.circle, styles.ring]} contentFit="cover" />;
  }
  if (userId && name) {
    return (
      <View style={[styles.circle, styles.ring, styles.initialCircle, { backgroundColor: colorFor(userId) }]}>
        <Text style={styles.initial}>{name.charAt(0).toUpperCase()}</Text>
      </View>
    );
  }
  return <SkriinIcon name="person" size={BarIconSize} />;
}

/**
 * The video or stream owner, bottom of the right bar: their photo with their username under
 * it. Tapping it opens their profile (or your own, for your own videos).
 */
export function OwnerAvatar({ ownerId, fallbackName }: { ownerId: string | null; fallbackName?: string | null }) {
  const profile = useUserProfile(ownerId);
  const username = profile?.username ?? fallbackName ?? null;
  const openProfile = useOpenProfile();

  return (
    <BarButton
      side="right"
      row={4}
      icon={<BarPhoto userId={ownerId} photo={profile?.picture} name={username} />}
      label={username ?? ''}
      accessibilityLabel={username ? `${username}'s profile` : 'Video owner’s profile'}
      disabled={!ownerId}
      onPress={() => openProfile(ownerId)}
    />
  );
}

const styles = StyleSheet.create({
  circle: {
    width: BarPhotoSize,
    height: BarPhotoSize,
    borderRadius: BarPhotoSize / 2,
  },
  ring: {
    borderWidth: 1.25,
    borderColor: '#ffffff',
  },
  initialCircle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: {
    fontFamily: BarFont,
    fontSize: 14,
    lineHeight: 16,
    color: '#ffffff',
  },
});
