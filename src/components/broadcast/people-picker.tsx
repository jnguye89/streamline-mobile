import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useAuth0 } from 'react-native-auth0';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SkriinIcon } from '@/components/skriin-icon';
import { ThemedText } from '@/components/themed-text';
import { colorFor } from '@/components/user-mark';
import { LikeColor } from '@/components/watch/heart-burst';
import { Spacing } from '@/constants/theme';
import { searchUsers, type UserSearchResult } from '@/data/users';

/** Up to four guests, like streamline-ui's podcast page. */
export const MaxGuests = 4;

const PanelWidth = 340;
const DebounceMs = 250;

type Props = {
  /** Top of the panel, in screen points: level with the button that opened it. */
  top: number;
  /** Right edge of the panel, in screen points from the right: just left of that button. */
  right: number;
  selected: UserSearchResult[];
  onChangeSelected: (selected: UserSearchResult[]) => void;
  /** People already invited or on the call: shown, but not picked again. */
  inCall: string[];
  /** False until the app is connected for calls. */
  canCall: boolean;
  /** Rings the selected people. */
  onCall: () => void;
  onClose: () => void;
};

/**
 * Search for people to call into a podcast: the mobile counterpart of streamline-ui's
 * "People" picker.
 */
export function PeoplePicker({
  top,
  right,
  selected,
  onChangeSelected,
  inCall,
  canCall,
  onCall,
  onClose,
}: Props) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { user } = useAuth0();
  const keyboardHeight = useKeyboardHeight();

  const [query, setQuery] = useState('');
  // The latest answer and what it was for; anything else typed since is still loading.
  const [answer, setAnswer] = useState<{ term: string; users: UserSearchResult[]; error: boolean }>();

  const term = query.trim();
  const current = term && answer?.term === term ? answer : undefined;
  const loading = !!term && !current;
  const results = current?.users ?? [];
  const error = current?.error ?? false;

  useEffect(() => {
    if (!term) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchUsers(term, controller.signal)
        .then((users) =>
          setAnswer({ term, users: users.filter((u) => isCallable(u, user?.sub)), error: false })
        )
        .catch((e) => {
          if (controller.signal.aborted) return;
          console.warn('Couldn’t search users:', e);
          setAnswer({ term, users: [], error: true });
        });
    }, DebounceMs);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term, user?.sub]);

  const isSelected = (u: UserSearchResult) => selected.some((s) => s.auth0UserId === u.auth0UserId);
  const full = selected.length + inCall.length >= MaxGuests;
  const toggle = (u: UserSearchResult) => {
    if (isSelected(u)) onChangeSelected(selected.filter((s) => s.auth0UserId !== u.auth0UserId));
    else if (!full) onChangeSelected([...selected, u]);
  };

  // In landscape the keyboard covers half the screen, which leaves room for about two rows.
  const maxHeight = Math.max(100, height - top - Math.max(keyboardHeight, insets.bottom) - Spacing.two);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Pressable
        accessibilityLabel="Close people search"
        style={StyleSheet.absoluteFill}
        onPress={onClose}
      />
      <View style={[styles.panel, { top, right, maxHeight }]}>
        <View style={styles.header}>
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder="Invite people…"
            placeholderTextColor="rgba(255,255,255,0.5)"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            clearButtonMode="while-editing"
            keyboardAppearance="dark"
            selectionColor={LikeColor}
            accessibilityLabel="Search users to invite to a podcast"
            style={styles.input}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Call ${selected.map((u) => u.username).join(', ')}`}
            accessibilityState={{ disabled: !canCall || selected.length === 0 }}
            disabled={!canCall || selected.length === 0}
            onPress={onCall}
            style={({ pressed }) => [
              styles.callButton,
              (!canCall || selected.length === 0) && styles.disabled,
              pressed && styles.pressed,
            ]}>
            <ThemedText type="smallBold" style={styles.text}>
              {canCall ? `Call${selected.length ? ` ${selected.length}` : ''}` : 'Connecting…'}
            </ThemedText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            hitSlop={8}
            onPress={onClose}
            style={({ pressed }) => pressed && styles.pressed}>
            <SkriinIcon name="close" size={20} />
          </Pressable>
        </View>

        <FlatList
          data={results}
          keyExtractor={(u) => u.auth0UserId}
          keyboardShouldPersistTaps="handled"
          style={styles.list}
          ListEmptyComponent={
            <View style={styles.empty}>
              {loading ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <ThemedText type="small" style={styles.muted}>
                  {error
                    ? 'Couldn’t search right now.'
                    : term
                      ? `No one called “${term}”.`
                      : 'Find people by username.'}
                </ThemedText>
              )}
            </View>
          }
          renderItem={({ item }) => {
            const already = inCall.includes(item.auth0UserId);
            const on = already || isSelected(item);
            const disabled = already || (!on && full);
            return (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel={item.username}
                accessibilityState={{ checked: on, disabled }}
                disabled={disabled}
                onPress={() => toggle(item)}
                style={({ pressed }) => [styles.row, disabled && styles.disabled, pressed && styles.pressed]}>
                <View style={[styles.avatar, { backgroundColor: colorFor(item.auth0UserId) }]}>
                  <ThemedText type="smallBold" style={styles.text}>
                    {item.username.charAt(0).toUpperCase()}
                  </ThemedText>
                </View>
                <ThemedText type="small" numberOfLines={1} style={[styles.text, styles.name]}>
                  {item.username}
                </ThemedText>
                <View style={[styles.check, on && styles.checkOn]}>
                  {on && (
                    <ThemedText type="smallBold" style={styles.text}>
                      ✓
                    </ThemedText>
                  )}
                </View>
              </Pressable>
            );
          }}
        />
      </View>
    </View>
  );
}

/**
 * Real people other than yourself. Bot accounts (ids starting "bot|", like the chess bot
 * "bot|stockfish") can't answer a call, so they're left out.
 */
function isCallable(u: UserSearchResult, myId: string | undefined) {
  return u.auth0UserId !== myId && !u.auth0UserId.startsWith('bot|');
}

function useKeyboardHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const subs = [
      Keyboard.addListener('keyboardWillShow', (e) => setHeight(e.endCoordinates.height)),
      Keyboard.addListener('keyboardDidShow', (e) => setHeight(e.endCoordinates.height)),
      Keyboard.addListener('keyboardWillHide', () => setHeight(0)),
      Keyboard.addListener('keyboardDidHide', () => setHeight(0)),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);
  return height;
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    width: PanelWidth,
    padding: Spacing.two,
    gap: Spacing.one,
    borderRadius: 28,
    backgroundColor: 'rgba(23,24,28,0.94)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingRight: Spacing.two,
  },
  input: {
    flex: 1,
    height: 40,
    paddingHorizontal: Spacing.three,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.12)',
    color: '#ffffff',
    fontSize: 16,
  },
  list: {
    flexGrow: 0,
  },
  empty: {
    paddingVertical: Spacing.three,
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.one + Spacing.half,
    paddingHorizontal: Spacing.two,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    flex: 1,
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  callButton: {
    height: 32,
    paddingHorizontal: Spacing.three,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: LikeColor,
  },
  checkOn: {
    borderColor: LikeColor,
    backgroundColor: LikeColor,
  },
  text: {
    color: '#ffffff',
  },
  muted: {
    color: 'rgba(255,255,255,0.6)',
  },
  disabled: {
    opacity: 0.4,
  },
  pressed: {
    opacity: 0.7,
  },
});
