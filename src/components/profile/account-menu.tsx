import { SymbolView } from 'expo-symbols';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ProfileColors } from '@/components/profile/profile-colors';
import { LikeColor } from '@/components/watch/heart-burst';
import { SupportUrl, TermsUrl } from '@/constants/legal';
import { formatPrice, getSubscriptionSettings } from '@/data/subscription';
import { deleteAccount, forgetUserProfile } from '@/data/users';
import { openManageSubscriptions } from '@/hooks/use-creator-subscription';
import { useAuthActions } from '@/hooks/use-auth-actions';

type AccountMenuProps = {
  userId: string;
  top: number;
  left: number;
  maxHeight: number;
  onChangePhoto: () => void;
  /** Opens your subscription price, in its own box. */
  onSubscription: () => void;
  /** Opens who you follow, in its own box. */
  onFollowing: () => void;
  /** Opens who you've blocked, in its own box. */
  onBlockedUsers: () => void;
  onClose: () => void;
};

/** What drops down from your name on your profile. Tapping anywhere else closes it. */
export function AccountMenu({
  userId,
  top,
  left,
  maxHeight,
  onChangePhoto,
  onSubscription,
  onFollowing,
  onBlockedUsers,
  onClose,
}: AccountMenuProps) {
  const { signOut } = useAuthActions();
  const [deleting, setDeleting] = useState(false);
  // Your monthly price, beside Subscription price. Left blank until it loads (or if it can't).
  const [priceCents, setPriceCents] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    getSubscriptionSettings()
      .then((s) => {
        if (!cancelled) setPriceCents(s.priceCents);
      })
      .catch((e) => console.warn('Couldn’t load your subscription price:', e));
    return () => {
      cancelled = true;
    };
  }, []);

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
          <Item
            label="Subscription price"
            value={priceCents === null ? undefined : `${formatPrice(priceCents)}/mo`}
            chevron
            disabled={deleting}
            onPress={go(onSubscription)}
          />
          {/* Who you pay: Stripe's billing page, to cancel, renew or change card. */}
          <Item
            label="Manage subscriptions"
            chevron
            disabled={deleting}
            onPress={go(() => void openManageSubscriptions())}
          />
          <Item label="Following" disabled={deleting} onPress={go(onFollowing)} />
          <Item label="Change photo" disabled={deleting} onPress={go(onChangePhoto)} />
          {/* Type the code your TV shows, to send it a simulcast stream key. */}
          <Item label="Link to your TV" disabled={deleting} onPress={go(() => router.push('/link'))} />
          <Item label="Blocked users" disabled={deleting} onPress={go(onBlockedUsers)} />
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
  /** Shown on the right, greyed: what it's set to now. */
  value?: string;
  /** Opens something of its own. */
  chevron?: boolean;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
  busy?: boolean;
};

function Item({ label, value, chevron, onPress, disabled, danger, busy }: ItemProps) {
  return (
    <Pressable
      accessibilityRole="menuitem"
      accessibilityLabel={value ? `${label}, ${value}` : undefined}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
      <Text numberOfLines={1} style={[styles.label, danger && styles.danger]}>
        {label}
      </Text>
      {value && (
        <Text numberOfLines={1} style={styles.value}>
          {value}
        </Text>
      )}
      {chevron && (
        <SymbolView
          name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
          tintColor={ProfileColors.secondary}
          size={11}
        />
      )}
      {busy && <ActivityIndicator size="small" color={LikeColor} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  menu: {
    position: 'absolute',
    width: 280,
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
    gap: 8,
  },
  pressed: {
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  label: {
    flex: 1,
    color: ProfileColors.text,
    fontSize: 15,
    fontWeight: '500',
  },
  value: {
    color: ProfileColors.secondary,
    fontSize: 14,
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
