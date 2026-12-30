import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ModalOrientations } from '@/components/profile/channel-number-modal';
import { ProfileColors } from '@/components/profile/profile-colors';
import { SkriinIcon } from '@/components/skriin-icon';
import { colorFor, UserMark } from '@/components/user-mark';
import { isDefaultAuth0Avatar } from '@/data/users';

const AVATAR = 36;

export type Person = { auth0UserId: string; username: string; picture: string | null };

type PeopleListProps = {
  title: string;
  load: () => Promise<Person[]>;
  /** The button on each row, which takes them off the list. */
  action: string;
  onAction: (person: Person) => Promise<unknown>;
  empty: string;
  loadFailed: string;
  actionFailed: string;
  /** Tapping a row, besides its button. */
  onOpen?: (person: Person) => void;
  onClose: () => void;
};

/** People in a box over your profile, each with a button that takes them off the list. */
export function PeopleModal({ visible, ...list }: PeopleListProps & { visible: boolean }) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      supportedOrientations={[...ModalOrientations]}
      onRequestClose={list.onClose}>
      {/* Mounted only while open, so the list is fresh each time. */}
      {visible && <PeopleCard {...list} />}
    </Modal>
  );
}

function PeopleCard({
  title,
  load,
  action,
  onAction,
  empty,
  loadFailed,
  actionFailed,
  onOpen,
  onClose,
}: PeopleListProps) {
  const [users, setUsers] = useState<Person[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Whose button is being saved.
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    load()
      .then((list) => {
        if (!cancelled) setUsers(list);
      })
      .catch((e) => {
        console.warn(`Couldn’t load ${title}:`, e);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt, load, title]);

  const retry = () => {
    setFailed(false);
    setAttempt((n) => n + 1);
  };

  const act = async (user: Person) => {
    setSaving(user.auth0UserId);
    try {
      await onAction(user);
      setUsers((list) => list?.filter((u) => u.auth0UserId !== user.auth0UserId) ?? null);
    } catch (e) {
      console.warn(`${action} failed:`, e);
      Alert.alert(actionFailed, 'Please check your connection and try again.');
    } finally {
      setSaving(null);
    }
  };

  let body;
  if (users?.length) {
    body = (
      <ScrollView style={styles.list} alwaysBounceVertical={false}>
        {users.map((user) => (
          <View key={user.auth0UserId} style={styles.row}>
            <Pressable
              accessible={!!onOpen}
              accessibilityRole={onOpen ? 'button' : undefined}
              accessibilityLabel={onOpen ? `${user.username}’s profile` : undefined}
              disabled={!onOpen}
              onPress={() => onOpen?.(user)}
              style={({ pressed }) => [styles.person, pressed && styles.pressed]}>
              {user.picture && !isDefaultAuth0Avatar(user.picture) ? (
                <Image source={user.picture} style={styles.avatar} contentFit="cover" />
              ) : (
                <View style={[styles.avatar, { backgroundColor: colorFor(user.auth0UserId) }]}>
                  <UserMark name={user.username} />
                </View>
              )}
              <Text numberOfLines={1} style={styles.name}>
                {user.username}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${action} ${user.username}`}
              accessibilityState={{ busy: saving === user.auth0UserId }}
              disabled={!!saving}
              onPress={() => void act(user)}
              style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
              {saving === user.auth0UserId ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <Text style={styles.actionText}>{action}</Text>
              )}
            </Pressable>
          </View>
        ))}
      </ScrollView>
    );
  } else if (users) {
    body = <Text style={styles.message}>{empty}</Text>;
  } else if (failed) {
    body = (
      <View style={styles.failed}>
        <Text style={styles.message}>{loadFailed}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={retry}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
          <Text style={styles.actionText}>Try again</Text>
        </Pressable>
      </View>
    );
  } else {
    body = <ActivityIndicator color={ProfileColors.secondary} style={styles.loading} />;
  }

  return (
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close" onPress={onClose} />
      <View style={styles.card} accessibilityViewIsModal>
        <View style={styles.header}>
          <Text numberOfLines={1} style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            hitSlop={8}
            onPress={onClose}
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
            <SkriinIcon name="close" size={14} />
          </Pressable>
        </View>
        {body}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  card: {
    width: 470,
    maxWidth: '92%',
    maxHeight: '86%',
    padding: 18,
    gap: 8,
    borderRadius: 26,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ProfileColors.outline,
    backgroundColor: '#1c1c1f',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  title: {
    flex: 1,
    color: ProfileColors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  close: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ProfileColors.tile,
  },
  pressed: {
    opacity: 0.6,
  },
  message: {
    color: ProfileColors.secondary,
    fontSize: 15,
    fontWeight: '500',
    paddingBottom: 4,
  },
  failed: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  loading: {
    paddingVertical: 8,
  },
  list: {
    flexGrow: 0,
  },
  row: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  person: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  name: {
    flex: 1,
    color: ProfileColors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  action: {
    minWidth: 84,
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ProfileColors.tile,
  },
  actionText: {
    color: ProfileColors.text,
    fontSize: 13,
    fontWeight: '700',
  },
});
