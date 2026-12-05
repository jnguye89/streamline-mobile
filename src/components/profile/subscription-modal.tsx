import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ModalOrientations } from '@/components/profile/channel-number-modal';
import { ProfileColors } from '@/components/profile/profile-colors';
import { SkriinIcon } from '@/components/skriin-icon';
import {
  formatPrice,
  getSubscriptionSettings,
  parsePrice,
  PresetSubscriptionPricesCents,
  updateSubscriptionSettings,
} from '@/data/subscription';

type Page = 'menu' | 'price' | 'custom';

/**
 * Your subscription, in its own box over your profile: your name, then your monthly price.
 * Tapping the price opens the picker: a few prices a tap away, or your own. Each pick is saved
 * straight away and changes it everywhere.
 */
export function SubscriptionModal({
  visible,
  name,
  onClose,
}: {
  visible: boolean;
  name: string;
  onClose: () => void;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      supportedOrientations={[...ModalOrientations]}
      onRequestClose={onClose}>
      {/* Mounted only while open, so each time starts on the first page with a fresh price. */}
      {visible && <SubscriptionCard name={name} onClose={onClose} />}
    </Modal>
  );
}

function SubscriptionCard({ name, onClose }: { name: string; onClose: () => void }) {
  const [page, setPage] = useState<Page>('menu');
  const [price, setPrice] = useState<number | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState('');

  // Bumped to ask again after a failed load.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getSubscriptionSettings()
      .then((s) => !cancelled && setPrice(s.priceCents))
      .catch((e) => {
        console.warn('Failed to load subscription price:', e);
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const save = async (cents: number) => {
    if (saving || cents === price) return true;
    const before = price;
    // Shown picked at once; put back if it can't be saved.
    setPrice(cents);
    setSaving(true);
    setError(null);
    try {
      const saved = await updateSubscriptionSettings({ priceCents: cents });
      setPrice(saved.priceCents);
      return true;
    } catch (e) {
      console.warn('Saving subscription price failed:', e);
      setPrice(before);
      setError('Couldn’t save it. Check your connection and try again.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const typedCents = parsePrice(typed);
  const isPreset = price !== null && (PresetSubscriptionPricesCents as readonly number[]).includes(price);

  const back = () => {
    setError(null);
    setPage(page === 'custom' ? 'price' : 'menu');
  };

  return (
    // Typing a price brings up the keyboard, and in landscape its Done bar covers the middle of
    // the screen and swallows taps on Save, so that page sits at the top instead.
    <View style={[styles.backdrop, page === 'custom' && styles.backdropTop]}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close" onPress={onClose} />
      <View style={styles.card} accessibilityViewIsModal>
        <View style={styles.header}>
          {page !== 'menu' && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              hitSlop={8}
              onPress={back}
              style={({ pressed }) => [styles.round, pressed && styles.pressed]}>
              <SkriinIcon name="back" size={14} />
            </Pressable>
          )}
          <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
            {page === 'menu' ? name : page === 'price' ? 'Subscription price' : 'Your own price'}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            hitSlop={8}
            onPress={onClose}
            style={({ pressed }) => [styles.round, pressed && styles.pressed]}>
            <SkriinIcon name="close" size={14} />
          </Pressable>
        </View>

        {page === 'menu' && (
          <>
            <Row
              label="Subscription price"
              value={price !== null ? `${formatPrice(price)}/mo` : loadFailed ? 'Try again' : null}
              // A failed load is retried from the row itself.
              onPress={() => {
                if (price !== null) return setPage('price');
                setLoadFailed(false);
                setAttempt((n) => n + 1);
              }}
              disabled={price === null && !loadFailed}
              retry={price === null && loadFailed}
            />
            {price === null && loadFailed && (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                Couldn’t load your price. Check your connection and tap to try again.
              </Text>
            )}
          </>
        )}

        {page === 'price' && price !== null && (
          <>
            <View style={styles.chips}>
              <Text style={styles.chipsLabel}>Monthly</Text>
              {PresetSubscriptionPricesCents.map((cents) => {
                const on = price === cents;
                return (
                  <Pressable
                    key={cents}
                    accessibilityRole="button"
                    accessibilityLabel={`${formatPrice(cents)} a month`}
                    accessibilityState={{ selected: on, disabled: saving }}
                    disabled={saving}
                    onPress={() => save(cents)}
                    style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.pressed]}>
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{formatPrice(cents)}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Row
              label="Your own price"
              value={isPreset ? 'Set any price' : `${formatPrice(price)}/mo`}
              highlighted={!isPreset}
              disabled={saving}
              onPress={() => {
                setError(null);
                setTyped(isPreset ? '' : (price / 100).toFixed(2));
                setPage('custom');
              }}
            />
          </>
        )}

        {page === 'custom' && (
          <View style={styles.customRow}>
            <View style={styles.inputBox}>
              <Text style={styles.dollar}>$</Text>
              <TextInput
                autoFocus
                value={typed}
                onChangeText={(t) => {
                  setError(null);
                  setTyped(t);
                }}
                placeholder="0.00"
                placeholderTextColor="rgba(255,255,255,0.3)"
                keyboardType="decimal-pad"
                returnKeyType="done"
                maxLength={7}
                accessibilityLabel="Monthly price in dollars"
                style={styles.input}
              />
              <Text style={styles.perMonth}>/mo</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Save price"
              accessibilityState={{ disabled: !typedCents || saving, busy: saving }}
              disabled={!typedCents || saving}
              onPress={async () => {
                if (typedCents && (await save(typedCents))) setPage('price');
              }}
              style={({ pressed }) => [
                styles.saveButton,
                (!typedCents || saving) && styles.saveOff,
                pressed && styles.pressed,
              ]}>
              {saving ? (
                <ActivityIndicator color="#000000" />
              ) : (
                <Text style={styles.saveText}>Save</Text>
              )}
            </Pressable>
          </View>
        )}

        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : page === 'price' ? (
          <Text style={styles.hint}>
            One monthly price for everything your subscribers get: your Subscribers videos, your
            Subscribers lives and a Subscribers only channel. Pick one and it changes everywhere.
          </Text>
        ) : page === 'custom' ? (
          <Text style={styles.hint}>Any price from $0.99 to $999.99 a month.</Text>
        ) : null}
      </View>
    </View>
  );
}

function Row({
  label,
  value,
  onPress,
  disabled,
  highlighted,
  retry,
}: {
  label: string;
  /** Null while it loads. */
  value: string | null;
  onPress: () => void;
  disabled?: boolean;
  highlighted?: boolean;
  /** It failed to load: tapping asks again. */
  retry?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      accessibilityHint={retry ? 'Loads your price again' : undefined}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.row, highlighted && styles.rowOn, pressed && styles.rowPressed]}>
      <Text style={styles.rowLabel}>{label}</Text>
      {value === null ? (
        <ActivityIndicator size="small" color={ProfileColors.secondary} />
      ) : (
        <Text style={styles.rowValue}>{value}</Text>
      )}
      <SymbolView
        name={
          retry
            ? { ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' }
            : { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }
        }
        tintColor={ProfileColors.secondary}
        size={13}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  backdropTop: {
    justifyContent: 'flex-start',
    paddingTop: 12,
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
    gap: 12,
  },
  title: {
    flex: 1,
    color: ProfileColors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  round: {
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
  row: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: ProfileColors.tile,
  },
  rowOn: {
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  rowPressed: {
    backgroundColor: '#3a3a40',
  },
  rowLabel: {
    flex: 1,
    color: ProfileColors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  rowValue: {
    color: ProfileColors.secondary,
    fontSize: 15,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  chips: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chipsLabel: {
    marginRight: 4,
    color: ProfileColors.secondary,
    fontSize: 13,
    fontWeight: '600',
  },
  chip: {
    flex: 1,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ProfileColors.tile,
  },
  chipOn: {
    backgroundColor: '#ffffff',
  },
  chipText: {
    color: ProfileColors.text,
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  chipTextOn: {
    color: '#000000',
  },
  customRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inputBox: {
    flex: 1,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ProfileColors.tile,
  },
  dollar: {
    color: ProfileColors.text,
    fontSize: 20,
    fontWeight: '700',
  },
  input: {
    flex: 1,
    marginLeft: 4,
    color: ProfileColors.text,
    fontSize: 20,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  perMonth: {
    color: ProfileColors.secondary,
    fontSize: 15,
    fontWeight: '500',
  },
  saveButton: {
    height: 48,
    minWidth: 80,
    paddingHorizontal: 18,
    borderRadius: 14,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  saveOff: {
    opacity: 0.4,
  },
  saveText: {
    color: '#000000',
    fontSize: 15,
    fontWeight: '700',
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
