import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ProfileColors } from '@/components/profile/profile-colors';
import { LikeColor } from '@/components/watch/heart-burst';
import { SupportUrl, TermsUrl } from '@/constants/legal';
import { deleteAccount, forgetUserProfile } from '@/data/users';
import { useAuthActions } from '@/hooks/use-auth-actions';

type AccountMenuProps = {
  userId: string;
  top: number;
  left: number;
  maxHeight: number;
  onChangePhoto: () => void;
  onClose: () => void;
};

/** What drops down from your name on your profile. Tapping anywhere else closes it. */
export function AccountMenu({ userId, top, left, maxHeight, onChangePhoto, onClose }: AccountMenuProps) {
  const { signOut } = useAuthActions();
  const [deleting, setDeleting] = useState(false);

  const go = (action: () => void) => () => {
    onClose();
    action();
  };

  const confirmLogOut = () =>
    Alert.alert('Log out?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: async () => {
          await signOut();
          // Nothing left to show here once signed out; back to the feed.
          router.back();
        },
      },
    ]);

  const remove = async () => {
    setDeleting(true);
    try {
      await deleteAccount();
    } catch (e) {
      console.warn('Account deletion failed:', e);
      setDeleting(false);
      Alert.alert('Couldn’t delete your account', 'Please check your connection and try again.');
      return;
    }
    forgetUserProfile(userId);
    await signOut();
    router.back();
    Alert.alert('Your account has been deleted.');
  };

  // Deleting the account from inside the app is required by the App Store. Kept last, away
  // from Log out, and confirmed first.
  const confirmDelete = () =>
    Alert.alert(
      'Delete your account?',
      'This permanently deletes your account, videos and likes. This can’t be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: remove },
      ]
    );

  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close menu"
        disabled={deleting}
        onPress={onClose}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.menu, { top, left, maxHeight }]}>
        <ScrollView alwaysBounceVertical={false}>
          <Item label="Change photo" disabled={deleting} onPress={go(onChangePhoto)} />
          {/* Type the code your TV shows, to send it a simulcast stream key. */}
          <Item label="Link to your TV" disabled={deleting} onPress={go(() => router.push('/link'))} />
          <Item label="Blocked users" disabled={deleting} onPress={go(() => router.push('/blocked-users'))} />
          <Item label="Terms of Use" disabled={deleting} onPress={go(() => Linking.openURL(TermsUrl))} />
          <Item label="Contact us" disabled={deleting} onPress={go(() => Linking.openURL(SupportUrl))} />
          <Item label="Log out" disabled={deleting} onPress={go(confirmLogOut)} />
          <View style={styles.separator} />
          {/* Stays open while it works, so there's something to see. */}
          <Item label="Delete account" danger busy={deleting} disabled={deleting} onPress={confirmDelete} />
        </ScrollView>
      </View>
    </View>
  );
}

type ItemProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
  busy?: boolean;
};

function Item({ label, onPress, disabled, danger, busy }: ItemProps) {
  return (
    <Pressable
      accessibilityRole="menuitem"
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
      <Text style={[styles.label, danger && styles.danger]}>{label}</Text>
      {busy && <ActivityIndicator size="small" color={LikeColor} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  menu: {
    position: 'absolute',
    width: 220,
    paddingVertical: 6,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: ProfileColors.outline,
    backgroundColor: ProfileColors.tile,
    overflow: 'hidden',
  },
  item: {
    minHeight: 40,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pressed: {
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  label: {
    color: ProfileColors.text,
    fontSize: 15,
    fontWeight: '500',
  },
  danger: {
    color: LikeColor,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 4,
    backgroundColor: ProfileColors.outline,
  },
});
