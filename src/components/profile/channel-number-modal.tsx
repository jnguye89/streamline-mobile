import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { ProfileColors } from '@/components/profile/profile-colors';
import { AccentColor } from '@/components/profile/profile-grid';
import { SkriinIcon } from '@/components/skriin-icon';
import { ChannelError, getFreeChannelNumbers } from '@/data/channels';

const MAX_DIGITS = 3;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'] as const;

/** For every Modal of the channel boxes: the app is mostly sideways. */
export const ModalOrientations = [
  'landscape',
  'landscape-left',
  'landscape-right',
  'portrait',
] as const;

export type ChannelNumberCardProps = {
  /** "New channel", or "Channel number" to change one. */
  title: string;
  /** The button: "Create" or "Save". */
  action: string;
  /** What your channels are called before the number: "Hashem". */
  name: string;
  /** The number it has now, when changing one: picking it again isn't a change. */
  current?: number | null;
  onClose: () => void;
  /** Makes or saves it; a ChannelError (say, the number was just taken) is shown in the box. */
  onSubmit: (number: number) => Promise<unknown>;
};

/** A new channel, in its own box over the page. */
export function NewChannelModal({
  visible,
  name,
  onClose,
  onCreate,
}: {
  visible: boolean;
  name: string;
  onClose: () => void;
  onCreate: (number: number) => Promise<unknown>;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      supportedOrientations={[...ModalOrientations]}
      onRequestClose={onClose}>
      {/* Mounted only while open, so each time starts empty with fresh free numbers. */}
      {visible && (
        <ChannelNumberCard
          title="New channel"
          action="Create"
          name={name}
          onClose={onClose}
          onSubmit={onCreate}
        />
      )}
    </Modal>
  );
}

/**
 * Your name and a number of 1 to 3 digits ("Hashem 15"), for a new channel or a new number for
 * one. The free numbers that follow on from yours are a tap away; any other is typed on the
 * keypad. Goes inside a Modal; it brings its own backdrop.
 */
export function ChannelNumberCard({
  title,
  action,
  name,
  current,
  onClose,
  onSubmit,
}: ChannelNumberCardProps) {
  const [digits, setDigits] = useState('');
  const [free, setFree] = useState<number[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Numbers get taken, so these are asked for each time.
  useEffect(() => {
    let cancelled = false;
    getFreeChannelNumbers()
      .then((r) => !cancelled && setFree(r.free))
      .catch((e) => {
        console.warn('Failed to load free channel numbers:', e);
        if (!cancelled) setFree([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const typed = digits ? Number(digits) : null;
  // Its own number again isn't a change.
  const number = typed !== null && typed !== current ? typed : null;
  const shown = typed ?? free?.[0] ?? null;

  const type = (key: string) => {
    setError(null);
    // No leading zero: "07" would be the same channel as "7".
    if (digits.length >= MAX_DIGITS || (key === '0' && !digits)) return;
    setDigits(digits + key);
  };

  const create = async () => {
    if (!number || creating) return;
    setCreating(true);
    setError(null);
    try {
      await onSubmit(number);
      onClose();
    } catch (e) {
      if (e instanceof ChannelError) setError(e.message);
      else {
        console.warn(`${action} channel number failed:`, e);
        setError('Couldn’t save it. Check your connection and try again.');
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close" onPress={onClose} />
      <View style={styles.card} accessibilityViewIsModal>
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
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

        <View
          style={styles.nameRow}
          accessible
          accessibilityLabel={typed ? `${name} ${typed}` : `${name}, no number yet`}>
          <Text numberOfLines={1} adjustsFontSizeToFit style={styles.name}>
            {name}
          </Text>
          {Array.from({ length: MAX_DIGITS }, (_, i) => (
            <View key={i} style={[styles.digit, i === digits.length && styles.digitNext]}>
              {digits[i] ? (
                <Text style={styles.digitText}>{digits[i]}</Text>
              ) : (
                <View style={styles.dot} />
              )}
            </View>
          ))}
        </View>

        <View style={styles.freeRow}>
          <Text style={styles.freeLabel}>Free now</Text>
          {free === null ? (
            <ActivityIndicator size="small" color={ProfileColors.secondary} />
          ) : (
            free.map((n) => {
              const on = typed === n;
              return (
                <Pressable
                  key={n}
                  accessibilityRole="button"
                  accessibilityLabel={`${name} ${n}`}
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    setError(null);
                    setDigits(String(n));
                  }}
                  style={({ pressed }) => [
                    styles.freeChip,
                    on && styles.freeChipOn,
                    pressed && styles.pressed,
                  ]}>
                  <Text style={styles.freeText}>{n}</Text>
                </Pressable>
              );
            })
          )}
        </View>

        <View style={styles.keys}>
          {KEYS.map((key) => (
            <Key key={key} label={key} onPress={() => type(key)} />
          ))}
          <Key
            label="Delete"
            onPress={() => {
              setError(null);
              setDigits(digits.slice(0, -1));
            }}
            disabled={!digits}>
            <SymbolView
              name={{
                ios: 'delete.left',
                android: 'backspace',
                web: 'backspace',
              }}
              tintColor="#ffffff"
              size={20}
            />
          </Key>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={number ? `${action} ${name} ${number}` : action}
            accessibilityState={{
              disabled: !number || creating,
              busy: creating,
            }}
            disabled={!number || creating}
            onPress={create}
            style={({ pressed }) => [
              styles.key,
              styles.create,
              (!number || creating) && styles.createOff,
              pressed && styles.pressed,
            ]}>
            {creating ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={[styles.keyText, styles.createText, !number && styles.createTextOff]}>
                {action}
              </Text>
            )}
          </Pressable>
        </View>

        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : (
          <Text style={styles.hint}>
            Tap a free number, or type your own: 1 to 3 numbers.
            {shown ? ` People find the channel as “${name} ${shown}”.` : ''}
          </Text>
        )}
      </View>
    </View>
  );
}

function Key({
  label,
  onPress,
  disabled,
  children,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.key, pressed && styles.keyPressed]}>
      {children ?? <Text style={styles.keyText}>{label}</Text>}
    </Pressable>
  );
}

const KEY_GAP = 8;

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
    padding: 18,
    gap: 12,
    borderRadius: 26,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ProfileColors.outline,
    backgroundColor: '#1c1c1f',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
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
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  name: {
    flexShrink: 1,
    marginRight: 8,
    color: ProfileColors.text,
    fontSize: 34,
    fontWeight: '800',
  },
  digit: {
    width: 40,
    height: 52,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ProfileColors.tile,
  },
  digitNext: {
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  digitText: {
    color: ProfileColors.text,
    fontSize: 28,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  freeRow: {
    minHeight: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  freeLabel: {
    marginRight: 2,
    color: ProfileColors.secondary,
    fontSize: 13,
    fontWeight: '600',
  },
  freeChip: {
    minWidth: 42,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ProfileColors.tile,
  },
  freeChipOn: {
    backgroundColor: AccentColor,
  },
  freeText: {
    color: ProfileColors.text,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  keys: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: KEY_GAP,
  },
  key: {
    // Six across.
    width: `${(100 - 5 * 1.8) / 6}%`,
    flexGrow: 1,
    height: 42,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ProfileColors.tile,
  },
  keyPressed: {
    backgroundColor: '#3a3a40',
  },
  keyText: {
    color: ProfileColors.text,
    fontSize: 19,
    fontWeight: '700',
  },
  create: {
    backgroundColor: AccentColor,
  },
  createOff: {
    backgroundColor: 'rgba(79,70,229,0.45)',
  },
  createText: {
    fontSize: 15,
  },
  createTextOff: {
    color: 'rgba(255,255,255,0.5)',
  },
  hint: {
    color: ProfileColors.secondary,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
  error: {
    color: '#ff8a9e',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
  },
});
