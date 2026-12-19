import { SymbolView } from 'expo-symbols';
import * as WebBrowser from 'expo-web-browser';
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
import { EarningsPage } from '@/components/profile/earnings-page';
import { ProfileColors } from '@/components/profile/profile-colors';
import { SkriinIcon } from '@/components/skriin-icon';
import { balanceCents, type Earnings, getEarnings } from '@/data/earnings';
import {
  getPayoutStatus,
  PayoutSignupError,
  type PayoutStatus,
  startPayoutSignup,
  StripeReturnUrl,
} from '@/data/payouts';
import {
  formatPrice,
  getSubscriptionSettings,
  MaxSubscriptionPriceCents,
  MinSubscriptionPriceCents,
  parsePrice,
  PresetSubscriptionPricesCents,
  updateSubscriptionSettings,
} from '@/data/subscription';

type Page = 'menu' | 'price' | 'custom' | 'earnings';

/**
 * Your subscription, in its own box over your profile: your name, your monthly price, and
 * getting paid. Tapping the price opens the picker: a few prices a tap away, or your own. Each
 * pick is saved straight away and changes it everywhere. Getting paid opens Stripe's signup.
 */
export function SubscriptionModal({ visible, name, onClose }: { visible: boolean; name: string; onClose: () => void }) {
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

  // Getting paid: null while it loads.
  const [payout, setPayout] = useState<PayoutStatus | 'failed' | null>(null);
  const [payoutAttempt, setPayoutAttempt] = useState(0);
  const [openingSignup, setOpeningSignup] = useState(false);
  const [payoutError, setPayoutError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getPayoutStatus()
      .then((s) => !cancelled && setPayout(s))
      .catch((e) => {
        console.warn('Failed to load payout status:', e);
        if (!cancelled) setPayout('failed');
      });
    return () => {
      cancelled = true;
    };
  }, [payoutAttempt]);

  // Earnings, once Stripe can pay you: null while it loads.
  const [earnings, setEarnings] = useState<Earnings | 'failed' | null>(null);
  const [earningsAttempt, setEarningsAttempt] = useState(0);

  useEffect(() => {
    if (payout !== 'ready') return;
    let cancelled = false;
    getEarnings()
      .then((e) => !cancelled && setEarnings(e))
      .catch((e) => {
        console.warn('Failed to load earnings:', e);
        if (!cancelled) setEarnings('failed');
      });
    return () => {
      cancelled = true;
    };
  }, [payout, earningsAttempt]);

  const reloadPayout = () => {
    setPayout(null);
    setPayoutAttempt((n) => n + 1);
  };

  // Stripe's signup in the phone's browser; back in the app, its status is asked again.
  const openSignup = async () => {
    if (payout === 'failed') return reloadPayout();
    setOpeningSignup(true);
    setPayoutError(null);
    try {
      const url = await startPayoutSignup();
      await WebBrowser.openAuthSessionAsync(url, StripeReturnUrl);
      reloadPayout();
    } catch (e) {
      if (e instanceof PayoutSignupError) setPayoutError(e.message);
      else {
        console.warn('Opening Stripe signup failed:', e);
        setPayoutError('Couldn’t open Stripe. Check your connection and try again.');
      }
    } finally {
      setOpeningSignup(false);
    }
  };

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
            {
              {
                menu: name,
                price: 'Subscription price',
                custom: 'Your own price',
                earnings: 'Earnings',
              }[page]
            }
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
            <Row
              label="Get paid"
              value={
                openingSignup || payout === null
                  ? null
                  : {
                      not_started: 'Set up with Stripe',
                      pending: 'Finish signup',
                      ready: 'Ready',
                      failed: 'Try again',
                    }[payout]
              }
              onPress={openSignup}
              // Nothing to do once Stripe can pay you (the Stripe dashboard comes with earnings).
              disabled={openingSignup || payout === null || payout === 'ready'}
              retry={payout === 'failed'}
              done={payout === 'ready'}
            />
            {payout === 'ready' && (
              <Row
                label="Earnings"
                value={
                  earnings === null ? null : earnings === 'failed' ? 'Try again' : formatPrice(balanceCents(earnings))
                }
                onPress={() => {
                  if (earnings !== 'failed') return setPage('earnings');
                  setEarnings(null);
                  setEarningsAttempt((n) => n + 1);
                }}
                disabled={earnings === null}
                retry={earnings === 'failed'}
              />
            )}
            {payoutError ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {payoutError}
              </Text>
            ) : payout === 'not_started' || payout === 'pending' ? (
              <Text style={styles.hint}>
                Subscribers pay you through Stripe. It asks for your details and bank once, on its own page.
              </Text>
            ) : null}
          </>
        )}

        {page === 'earnings' && earnings !== null && earnings !== 'failed' && <EarningsPage earnings={earnings} />}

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
              accessibilityState={{
                disabled: !typedCents || saving,
                busy: saving,
              }}
              disabled={!typedCents || saving}
              onPress={async () => {
                if (typedCents && (await save(typedCents))) setPage('price');
              }}
              style={({ pressed }) => [
                styles.saveButton,
                (!typedCents || saving) && styles.saveOff,
                pressed && styles.pressed,
              ]}>
              {saving ? <ActivityIndicator color="#000000" /> : <Text style={styles.saveText}>Save</Text>}
            </Pressable>
          </View>
        )}

        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : page === 'price' ? (
          <Text style={styles.hint}>
            One monthly price for everything your subscribers get: your Subscribers videos, your Subscribers lives and a
            Subscribers only channel. Lower it and current subscribers pay less from their next renewal; raise it and
            only new subscribers pay more.
          </Text>
        ) : page === 'custom' ? (
          <Text style={styles.hint}>
            Any price from {formatPrice(MinSubscriptionPriceCents)} to {formatPrice(MaxSubscriptionPriceCents)} a month.
          </Text>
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
  done,
}: {
  label: string;
  /** Null while it loads. */
  value: string | null;
  onPress: () => void;
  disabled?: boolean;
  highlighted?: boolean;
  /** It failed to load: tapping asks again. */
  retry?: boolean;
  /** Nothing left to do: a check instead of the arrow. */
  done?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      accessibilityHint={retry ? 'Loads it again' : undefined}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.row, highlighted && styles.rowOn, pressed && styles.rowPressed]}>
      <Text style={styles.rowLabel}>{label}</Text>
      {value === null ? (
        <ActivityIndicator size="small" color={ProfileColors.secondary} />
      ) : (
        <Text style={[styles.rowValue, done && styles.rowValueDone]}>{value}</Text>
      )}
      <SymbolView
        name={
          done
            ? {
                ios: 'checkmark.circle.fill',
                android: 'check_circle',
                web: 'check_circle',
              }
            : retry
              ? { ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' }
              : {
                  ios: 'chevron.right',
                  android: 'chevron_right',
                  web: 'chevron_right',
                }
        }
        tintColor={done ? DoneColor : ProfileColors.secondary}
        size={done ? 16 : 13}
      />
    </Pressable>
  );
}

/** Green, for done. */
const DoneColor = '#7ee2a8';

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
  rowValueDone: {
    color: DoneColor,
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
