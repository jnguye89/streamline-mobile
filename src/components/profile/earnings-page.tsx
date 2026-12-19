import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ProfileColors } from '@/components/profile/profile-colors';
import { balanceCents, type Earning, type Earnings, getStripeDashboardUrl } from '@/data/earnings';
import { formatPrice } from '@/data/subscription';

const Day = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
/** Stripe gives the day money clears as midnight UTC: shown as that day wherever you are. */
const ClearsDay = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** "+$2.69" or "−$26.00". */
function signed(cents: number): string {
  return `${cents < 0 ? '−' : '+'}${formatPrice(Math.abs(cents))}`;
}

const KindLabel: Record<Earning['kind'], string> = {
  subscription: 'Subscription',
  refund: 'Refund',
  payout: 'Paid to your bank',
};

/**
 * Your earnings, inside the Subscription box: your balance, who pays you, what next month
 * brings, your latest payments, and a way into your Stripe dashboard.
 */
export function EarningsPage({ earnings }: { earnings: Earnings }) {
  const balance = balanceCents(earnings);
  const toGo = earnings.payoutMinimumCents - balance;
  const clearing = earnings.recent.filter((e) => e.pending && e.netCents > 0);
  const lastClears = clearing.length ? new Date(Math.max(...clearing.map((e) => e.availableOn.getTime()))) : null;

  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openDashboard = async () => {
    setOpening(true);
    setError(null);
    try {
      await WebBrowser.openBrowserAsync(await getStripeDashboardUrl());
    } catch (e) {
      console.warn('Opening the Stripe dashboard failed:', e);
      setError('Couldn’t open Stripe. Check your connection and try again.');
    } finally {
      setOpening(false);
    }
  };

  return (
    <>
      <View style={styles.stats}>
        <Stat label="Balance" value={formatPrice(balance)} />
        <Stat label="Subscribers" value={String(earnings.subscribers)} />
        <Stat label="Next month" value={formatPrice(earnings.monthlyCents)} />
      </View>
      <Text style={styles.hint}>
        {toGo > 0
          ? `Sent to your bank once a month when it’s ${formatPrice(earnings.payoutMinimumCents)} or more: ${formatPrice(toGo)} to go.`
          : 'Sent to your bank in the next monthly payout.'}
        {earnings.pendingCents > 0 && lastClears
          ? ` ${formatPrice(earnings.pendingCents)} is still clearing with Stripe, until ${ClearsDay.format(lastClears)}.`
          : ''}{' '}
        Amounts are after skriin’s {earnings.feePercent}%.
      </Text>

      {earnings.recent.length > 0 ? (
        <ScrollView style={styles.list} alwaysBounceVertical={false}>
          {earnings.recent.map((e) => (
            <View
              key={e.id}
              style={styles.item}
              accessible
              accessibilityLabel={`${Day.format(e.createdAt)}, ${KindLabel[e.kind]}, ${signed(e.netCents)}${e.pending ? ', clearing' : ''}`}>
              <Text style={styles.itemDate}>{Day.format(e.createdAt)}</Text>
              <Text style={styles.itemLabel} numberOfLines={1}>
                {KindLabel[e.kind]}
                {e.pending && <Text style={styles.itemPending}> · clears {ClearsDay.format(e.availableOn)}</Text>}
              </Text>
              <Text style={[styles.itemAmount, e.netCents > 0 && styles.itemIn]}>{signed(e.netCents)}</Text>
            </View>
          ))}
        </ScrollView>
      ) : (
        <Text style={styles.hint}>No payments yet. They show up here when someone subscribes.</Text>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityHint="Opens Stripe, for your bank details, tax forms and every payment"
        accessibilityState={{ busy: opening, disabled: opening }}
        disabled={opening}
        onPress={openDashboard}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        {opening ? (
          <ActivityIndicator color={ProfileColors.text} />
        ) : (
          <Text style={styles.buttonText}>Stripe dashboard</Text>
        )}
      </Pressable>
      {error && (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}, ${value}`}>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stats: {
    flexDirection: 'row',
    gap: 8,
  },
  stat: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 2,
    borderRadius: 14,
    borderCurve: 'continuous',
    backgroundColor: ProfileColors.tile,
  },
  statValue: {
    color: ProfileColors.text,
    fontSize: 20,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    color: ProfileColors.secondary,
    fontSize: 12,
    fontWeight: '600',
  },
  hint: {
    color: ProfileColors.secondary,
    fontSize: 13,
    lineHeight: 18,
  },
  list: {
    maxHeight: 112,
    borderRadius: 14,
    borderCurve: 'continuous',
    backgroundColor: ProfileColors.tile,
  },
  item: {
    minHeight: 36,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  itemDate: {
    width: 48,
    color: ProfileColors.secondary,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  itemLabel: {
    flex: 1,
    color: ProfileColors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  itemPending: {
    color: ProfileColors.secondary,
    fontWeight: '400',
  },
  itemAmount: {
    color: ProfileColors.text,
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  itemIn: {
    color: '#7ee2a8',
  },
  button: {
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ProfileColors.tile,
  },
  buttonText: {
    color: ProfileColors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.6,
  },
  error: {
    color: '#ff8a8a',
    fontSize: 13,
  },
});
