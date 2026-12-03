import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AudienceIcon, type AudienceOption, LiveAudienceOptions } from '@/components/live-audience';
import { ProfileColors } from '@/components/profile/profile-colors';
import { AccentColor } from '@/components/profile/profile-grid';
import { PanelScroll } from '@/components/profile/visibility-panel';
import { SkriinIcon } from '@/components/skriin-icon';
import { LikeColor } from '@/components/watch/heart-burst';
import type { LiveAudience } from '@/data/live-settings';
import type { PlannedLive } from '@/data/planned-lives';
import { useLiveSettings } from '@/hooks/use-live-settings';
import { usePlannedLives } from '@/hooks/use-planned-lives';
import {
  firstPlannedSlot,
  formatHour,
  formatPlanned,
  PlannedHours,
  plannedDays,
  plannedStart,
} from '@/lib/live-times';

type LiveWhen = 'now' | 'later';

type MyLiveTabProps = {
  left: number;
  right: number;
};

/**
 * Your profile's Live tab: who can watch your next live and when, and what's coming up. Who can
 * watch is saved with your account as soon as it's chosen, and each live takes it as it starts.
 * Now opens the camera; Later puts the live on your profile for the day and time picked.
 */
export function MyLiveTab({ left, right }: MyLiveTabProps) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const stacked = height > width;
  const panelWidth = Math.min(Math.max(width * 0.33, 264), 400);
  const { audience, failed, retry, setAudience } = useLiveSettings();
  const lives = usePlannedLives();
  const loading = audience === null;
  const [when, setWhen] = useState<LiveWhen>('now');
  const later = when === 'later';
  // When the tab opened: what Today means, and which hours have passed.
  const [now] = useState(() => new Date());
  const days = plannedDays(now);
  const [slot, setSlot] = useState(() => firstPlannedSlot(now));
  const startsAt = plannedStart(days[slot.day].date, slot.hour);
  const slotLabel = formatPlanned(startsAt, now);
  const alreadyPlanned = !!lives.planned?.some((p) => p.startsAt.getTime() === startsAt.getTime());

  const choice = (option: AudienceOption<LiveAudience>) => {
    const on = audience === option.value;
    const color = on ? '#111111' : '#ffffff';
    return (
      <Pressable
        key={option.value}
        accessibilityRole="radio"
        accessibilityState={{ checked: on, disabled: loading }}
        accessibilityLabel={`${option.label}, ${option.sub}`}
        disabled={loading}
        onPress={() => setAudience(option.value)}
        style={({ pressed }) => [
          styles.choice,
          on && styles.choiceOn,
          (pressed || loading) && styles.pressed,
        ]}>
        <AudienceIcon option={option} color={color} />
        <View style={styles.choiceText}>
          <Text numberOfLines={1} style={[styles.choiceLabel, { color }]}>
            {option.label}
          </Text>
          <Text numberOfLines={1} style={[styles.choiceSub, on && styles.choiceSubOn]}>
            {option.sub}
          </Text>
        </View>
      </Pressable>
    );
  };

  const pill = (key: string, label: string, on: boolean, onPress: () => void, disabled = false) => (
    <Pressable
      key={key}
      accessibilityRole="radio"
      accessibilityState={{ checked: on, disabled }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.pill,
        on && styles.pillOn,
        (pressed || disabled) && styles.pressed,
      ]}>
      <Text numberOfLines={1} style={[styles.pillText, on && styles.pillTextOn]}>
        {label}
      </Text>
    </Pressable>
  );

  const pickDay = (day: number) => {
    // Moving to Today keeps the hour only if it's still ahead.
    const open = PlannedHours.filter((h) => plannedStart(days[day].date, h) > now);
    setSlot((s) => ({ day, hour: open.includes(s.hour) ? s.hour : (open[0] ?? s.hour) }));
  };

  const planIt = async () => {
    if (!audience) return;
    if (startsAt <= new Date()) {
      Alert.alert('That time has passed', 'Pick a later time.');
      return;
    }
    await lives.plan(startsAt, audience);
  };

  const confirmCancel = (live: PlannedLive) =>
    Alert.alert(`Take ${formatPlanned(live.startsAt, now)} off your profile?`, undefined, [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Take it off', style: 'destructive', onPress: () => void lives.cancel(live) },
    ]);

  return (
    <View
      style={[
        styles.page,
        { paddingLeft: left, paddingRight: right },
        stacked ? styles.stacked : styles.beside,
      ]}>
      <ScrollView
        style={styles.main}
        contentContainerStyle={[styles.mainContent, { paddingBottom: insets.bottom + 12 }]}
        alwaysBounceVertical={false}
        showsVerticalScrollIndicator={false}>
        <View style={styles.titleRow}>
          <Text style={styles.title} accessibilityRole="header">
            Your next live
          </Text>
          <Text numberOfLines={1} style={styles.heading}>
            Who can watch it
          </Text>
        </View>
        <View style={styles.choices} accessibilityRole="radiogroup">
          <View style={styles.pair}>{LiveAudienceOptions.slice(0, 2).map(choice)}</View>
          <View style={styles.pair}>{LiveAudienceOptions.slice(2).map(choice)}</View>
        </View>
        {failed && (
          <Pressable accessibilityRole="button" onPress={retry} hitSlop={8}>
            <Text style={styles.hint}>
              Couldn’t load who can watch your lives. <Text style={styles.retry}>Try again</Text>
            </Text>
          </Pressable>
        )}

        <View style={styles.whenRow} accessibilityRole="radiogroup" accessibilityLabel="When">
          <Text style={styles.whenLabel}>When</Text>
          {pill('now', 'Now', !later, () => setWhen('now'))}
          {pill('later', 'Later', later, () => setWhen('later'))}
        </View>
        {later && (
          <>
            <View style={styles.whenRow} accessibilityRole="radiogroup" accessibilityLabel="Day">
              <Text style={styles.whenLabel}>Day</Text>
              {days.map((day, i) =>
                pill(
                  `day-${i}`,
                  day.label,
                  slot.day === i,
                  () => pickDay(i),
                  // Today is out once its last hour has passed.
                  !PlannedHours.some((h) => plannedStart(day.date, h) > now)
                )
              )}
            </View>
            <View style={styles.whenRow} accessibilityRole="radiogroup" accessibilityLabel="Time">
              <Text style={styles.whenLabel}>Time</Text>
              {PlannedHours.map((hour) =>
                pill(
                  `hour-${hour}`,
                  formatHour(hour),
                  slot.hour === hour,
                  () => setSlot((s) => ({ ...s, hour })),
                  plannedStart(days[slot.day].date, hour) <= now
                )
              )}
            </View>
          </>
        )}

        {later ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              alreadyPlanned
                ? `${slotLabel} is on your profile`
                : `Put it on my profile, ${slotLabel}`
            }
            accessibilityState={{ disabled: loading || alreadyPlanned, busy: lives.saving }}
            disabled={loading || alreadyPlanned || lives.saving}
            onPress={planIt}
            style={({ pressed }) => [
              styles.action,
              styles.plan,
              (pressed || loading || alreadyPlanned || lives.saving) && styles.pressed,
            ]}>
            {lives.saving ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text numberOfLines={1} style={styles.actionText}>
                {alreadyPlanned
                  ? `On your profile · ${slotLabel}`
                  : `Put it on my profile · ${slotLabel}`}
              </Text>
            )}
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go live"
            onPress={() => router.push('/go-live')}
            style={({ pressed }) => [styles.action, styles.goLive, pressed && styles.pressed]}>
            <SymbolView
              name={{ ios: 'video.fill', android: 'videocam', web: 'videocam' }}
              tintColor="#ffffff"
              size={17}
            />
            <Text style={styles.actionText}>Go live</Text>
          </Pressable>
        )}
      </ScrollView>

      <View
        style={[
          { marginBottom: Math.max(insets.bottom - 8, 12) },
          stacked ? styles.panelStacked : [styles.panelBeside, { width: panelWidth }],
        ]}>
        <PanelScroll>
          <Text style={styles.panelTitle} accessibilityRole="header">
            Coming up
          </Text>
          {lives.planned === null ? (
            lives.failed ? (
              <Pressable accessibilityRole="button" onPress={lives.retry} hitSlop={8}>
                <Text style={styles.body}>
                  Couldn’t load your planned lives. <Text style={styles.retry}>Try again</Text>
                </Text>
              </Pressable>
            ) : (
              <ActivityIndicator color="#ffffff" style={styles.loading} />
            )
          ) : lives.planned.length === 0 ? (
            <Text style={styles.body}>
              Nothing planned. Choose Later and the live shows on your profile, so people can buy a
              ticket before it starts.
            </Text>
          ) : (
            <View style={styles.planned}>
              {lives.planned.map((live) => {
                const option = LiveAudienceOptions.find((o) => o.value === live.audience);
                const label = formatPlanned(live.startsAt, now);
                return (
                  <View key={live.id} style={styles.plannedRow}>
                    {option && <AudienceIcon option={option} color="#ffffff" />}
                    <View style={styles.choiceText}>
                      <Text numberOfLines={1} style={styles.plannedTitle}>
                        {label}
                      </Text>
                      <Text numberOfLines={1} style={styles.choiceSub}>
                        {option?.label ?? 'Free'}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Take ${label} off your profile`}
                      hitSlop={8}
                      onPress={() => confirmCancel(live)}
                      style={({ pressed }) => [styles.remove, pressed && styles.pressed]}>
                      <SkriinIcon name="close" size={12} />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )}
          <View style={styles.grow} />
          <Text style={styles.hint}>
            When a live ends it is saved to Videos. A ticketed live is saved as Private, so you
            decide what happens to it next.
          </Text>
        </PanelScroll>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    gap: 12,
  },
  beside: {
    flexDirection: 'row',
  },
  stacked: {
    flexDirection: 'column',
  },
  main: {
    flex: 1,
  },
  mainContent: {
    gap: 10,
  },
  grow: {
    flexGrow: 1,
  },
  pressed: {
    opacity: 0.6,
  },
  titleRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 10,
  },
  title: {
    color: ProfileColors.text,
    fontSize: 19,
    fontWeight: '700',
  },
  heading: {
    flexShrink: 1,
    color: ProfileColors.secondary,
    fontSize: 13,
    fontWeight: '600',
  },
  choices: {
    gap: 8,
  },
  pair: {
    flexDirection: 'row',
    gap: 8,
  },
  choice: {
    flex: 1,
    minHeight: 58,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: ProfileColors.tile,
  },
  choiceOn: {
    backgroundColor: '#ffffff',
  },
  choiceText: {
    flex: 1,
  },
  choiceLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  choiceSub: {
    color: ProfileColors.secondary,
    fontSize: 12.5,
    fontWeight: '500',
  },
  choiceSubOn: {
    color: 'rgba(0,0,0,0.6)',
  },
  whenRow: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  whenLabel: {
    width: 44,
    color: ProfileColors.secondary,
    fontSize: 14,
    fontWeight: '600',
  },
  pill: {
    minWidth: 82,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ProfileColors.tile,
  },
  pillOn: {
    backgroundColor: '#ffffff',
  },
  pillText: {
    color: ProfileColors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  pillTextOn: {
    color: '#111111',
  },
  action: {
    marginTop: 6,
    minWidth: 220,
    height: 50,
    paddingHorizontal: 26,
    borderRadius: 25,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  goLive: {
    backgroundColor: LikeColor,
  },
  plan: {
    backgroundColor: AccentColor,
  },
  actionText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  panelBeside: {
    marginTop: 5,
  },
  panelStacked: {
    height: 200,
  },
  panelTitle: {
    color: ProfileColors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  body: {
    color: ProfileColors.secondary,
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
  },
  loading: {
    marginTop: 12,
  },
  planned: {
    gap: 6,
  },
  plannedRow: {
    minHeight: 48,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ProfileColors.tile,
  },
  plannedTitle: {
    color: ProfileColors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  remove: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#3a3a40',
  },
  retry: {
    color: ProfileColors.text,
    fontWeight: '700',
  },
  hint: {
    color: ProfileColors.secondary,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
});
