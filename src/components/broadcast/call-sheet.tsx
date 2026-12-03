import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useAuth0 } from 'react-native-auth0';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccentColor } from '@/components/profile/profile-grid';
import { SkriinIcon } from '@/components/skriin-icon';
import { colorFor } from '@/components/user-mark';
import { type OnlinePerson, searchUsers, type UserSearchResult } from '@/data/users';
import type { Guest } from '@/hooks/use-podcast-calls';

/** Up to four guests, like streamline-ui's podcast page. */
export const MaxGuests = 4;

const CardWidth = 520;
const DebounceMs = 250;

type Person = UserSearchResult & { picture?: string | null };

type Props = {
  /**
   * How it was opened: Call ("Who do you want to call?") or the person+ button ("Invite
   * people"). Only the wording differs.
   */
  mode: 'call' | 'invite';
  /** People on skriin right now; null until checked. */
  online: OnlinePerson[] | null;
  /** Everyone called or invited from this screen, and how it's going. */
  guests: Guest[];
  /** False until the app is connected for calls. */
  canCall: boolean;
  /** Whether the call would be part of a live (changes what the sheet says). */
  live: boolean;
  /** Rings them now, or invites them if they're not on. */
  onCall: (person: Person) => void;
  /** Stops ringing someone or calls off an invite. */
  onCancel: (auth0UserId: string) => void;
  onClose: () => void;
};

/**
 * "Who do you want to call?": the people on skriin right now, each a tap from being rung into
 * this screen's call, and a search for anyone else. Someone who isn't on is invited instead, and
 * rung the moment they come on (while the camera screen stays open).
 */
export function CallSheet({
  mode,
  online,
  guests,
  canCall,
  live,
  onCall,
  onCancel,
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
  const searching = !!term && !current;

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

  const onlineIds = new Set(online?.map((p) => p.auth0UserId));
  const people: Person[] = term
    ? (current?.users ?? []).map((u) => online?.find((p) => p.auth0UserId === u.auth0UserId) ?? u)
    : (online ?? []);
  const active = guests.filter((g) => !Ended.has(g.status)).length;
  const full = active >= MaxGuests;

  const empty = term
    ? searching
      ? null
      : current?.error
        ? 'Couldn’t search. Check your connection and try again.'
        : `No one called “${term}”.`
    : online === null
      ? null
      : 'No one’s on right now. Search for someone above.';

  // In landscape the keyboard covers half the screen, so the card moves up and gets shorter.
  const top = insets.top + 12;
  const maxHeight = Math.max(160, height - top - Math.max(keyboardHeight, insets.bottom) - 12);

  return (
    <View style={styles.backdrop}>
      <Pressable accessibilityLabel="Close" style={StyleSheet.absoluteFill} onPress={onClose} />
      <View
        style={[
          styles.card,
          { maxHeight },
          keyboardHeight > 0 ? { position: 'absolute', top } : null,
        ]}
        accessibilityViewIsModal>
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            {mode === 'invite' ? 'Invite people' : 'Who do you want to call?'}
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
        <Text style={styles.sub}>
          {!canCall
            ? 'Connecting…'
            : live
              ? 'They join your live. Tap Call and it rings them now.'
              : mode === 'invite'
                ? 'They join what you start next: a live, a recording or a call.'
                : 'Private, not saved, not on your profile. Tap Call and it rings them now.'}
        </Text>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search for someone else"
          placeholderTextColor="rgba(255,255,255,0.45)"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
          keyboardAppearance="dark"
          selectionColor={AccentColor}
          accessibilityLabel="Search for someone to call"
          style={styles.input}
        />
        <FlatList
          data={people}
          keyExtractor={(p) => p.auth0UserId}
          keyboardShouldPersistTaps="handled"
          style={styles.list}
          ListEmptyComponent={
            empty ? (
              <Text style={styles.empty}>{empty}</Text>
            ) : (
              <ActivityIndicator color="#ffffff" style={styles.loading} />
            )
          }
          renderItem={({ item, index }) => (
            <PersonRow
              person={item}
              striped={index % 2 === 1}
              isOnline={onlineIds.has(item.auth0UserId)}
              guest={guests.find((g) => g.auth0UserId === item.auth0UserId)}
              canCall={canCall && !full}
              onCall={() => onCall(item)}
              onCancel={() => onCancel(item.auth0UserId)}
            />
          )}
        />
        {full && <Text style={styles.footer}>That’s {MaxGuests} people, the most on one call.</Text>}
      </View>
    </View>
  );
}

/** Calls that are over, which don't count toward the four and can be made again. */
const Ended = new Set<Guest['status']>(['declined', 'missed', 'failed']);

const GuestLine: Record<Guest['status'], string> = {
  dialing: 'Calling…',
  invited: 'Invited. Joins when they are on',
  ringing: 'Ringing…',
  connecting: 'Joining…',
  joined: 'On the call',
  declined: 'Declined',
  missed: 'No answer',
  failed: 'Couldn’t call',
};

function PersonRow({
  person,
  striped,
  isOnline,
  guest,
  canCall,
  onCall,
  onCancel,
}: {
  person: Person;
  striped: boolean;
  isOnline: boolean;
  guest: Guest | undefined;
  canCall: boolean;
  onCall: () => void;
  onCancel: () => void;
}) {
  const status = guest?.status;
  const waiting = status === 'dialing' || status === 'invited' || status === 'ringing' || status === 'connecting';
  // A finished call can be made again.
  const callable = !status || Ended.has(status);
  const line = status ? GuestLine[status] : isOnline ? 'On their TV now' : 'Not on right now';
  const action = isOnline ? 'Call' : 'Invite';

  return (
    <View style={[styles.row, striped && styles.rowStriped]}>
      {person.picture ? (
        <Image source={{ uri: person.picture }} style={styles.avatar} accessible={false} />
      ) : (
        <View style={[styles.avatar, { backgroundColor: colorFor(person.auth0UserId) }]}>
          <Text style={styles.letter}>{person.username.charAt(0).toUpperCase()}</Text>
        </View>
      )}
      <View style={styles.rowText}>
        <Text numberOfLines={1} style={styles.name}>
          {person.username}
        </Text>
        <Text numberOfLines={1} style={styles.status}>
          {line}
        </Text>
      </View>
      {callable && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${action} ${person.username}`}
          accessibilityState={{ disabled: !canCall }}
          disabled={!canCall}
          onPress={onCall}
          style={({ pressed }) => [
            styles.button,
            styles.buttonAccent,
            (pressed || !canCall) && styles.pressed,
          ]}>
          <Text style={styles.buttonText}>{action}</Text>
        </Pressable>
      )}
      {waiting && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={status === 'invited' ? `Call off the invite to ${person.username}` : `Stop calling ${person.username}`}
          onPress={onCancel}
          style={({ pressed }) => [styles.button, styles.buttonQuiet, pressed && styles.pressed]}>
          <Text style={styles.buttonText}>Cancel</Text>
        </Pressable>
      )}
    </View>
  );
}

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
  backdrop: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  card: {
    width: CardWidth,
    maxWidth: '86%',
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 14,
    gap: 10,
    borderRadius: 26,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: '#1c1c1f',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: {
    flex: 1,
    color: '#ffffff',
    fontSize: 19,
    fontWeight: '700',
  },
  close: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#26262a',
  },
  sub: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 13,
    fontWeight: '500',
  },
  input: {
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 12,
    color: '#ffffff',
    fontSize: 14,
    backgroundColor: '#26262a',
  },
  list: {
    flexGrow: 0,
  },
  row: {
    minHeight: 54,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 12,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowStriped: {
    backgroundColor: '#242428',
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  letter: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  rowText: {
    flex: 1,
  },
  name: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  status: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 12.5,
    fontWeight: '500',
  },
  button: {
    minWidth: 76,
    height: 36,
    paddingHorizontal: 16,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonAccent: {
    backgroundColor: AccentColor,
  },
  buttonQuiet: {
    backgroundColor: '#3a3a40',
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  empty: {
    paddingVertical: 14,
    color: 'rgba(255,255,255,0.6)',
    fontSize: 13,
    textAlign: 'center',
  },
  loading: {
    paddingVertical: 14,
  },
  footer: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 12,
  },
  pressed: {
    opacity: 0.5,
  },
});
