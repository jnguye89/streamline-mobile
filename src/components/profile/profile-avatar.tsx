import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { colorFor } from '@/components/watch/owner-avatar';

export const ProfileAvatarSize = 32;

type ProfileAvatarProps = {
  userId: string;
  name: string | null;
  /** A real photo, or null for their initial on their colour. */
  photo: string | null;
  size?: number;
};

/** Whose profile it is: their photo, or their initial. */
export function ProfileAvatar({ userId, name, photo, size = ProfileAvatarSize }: ProfileAvatarProps) {
  const circle = { width: size, height: size, borderRadius: size / 2 };
  if (photo) return <Image source={photo} style={[styles.avatar, circle]} contentFit="cover" />;
  return (
    <View style={[styles.avatar, styles.center, circle, { backgroundColor: colorFor(userId) }]}>
      <Text style={[styles.initial, { fontSize: size * 0.44 }]}>{(name ?? '?').charAt(0).toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.85)',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: {
    color: '#ffffff',
    fontWeight: '600',
  },
});
