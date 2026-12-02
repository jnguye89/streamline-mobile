import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useMemo } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { ProfileColors } from '@/components/profile/profile-colors';
import {
  AccentColor,
  ProfileButton,
  ProfileGrid,
  ProfileVideosWaiting,
} from '@/components/profile/profile-grid';
import { VideoCard } from '@/components/profile/video-card';
import { PanelScroll } from '@/components/profile/visibility-panel';
import { SkriinIcon } from '@/components/skriin-icon';
import { channelBlocker, type MyChannel, type MyChannelChange } from '@/data/channels';
import { chipLabel } from '@/data/video-visibility';
import type { Vod } from '@/data/videos';
import { useMyChannel } from '@/hooks/use-my-channel';
import { useProfileVideos } from '@/hooks/use-profile-videos';
import { readLengths, useTotalDuration, useVideoPreview, videoLength } from '@/hooks/use-video-preview';
import { formatClock, formatLength } from '@/lib/format-duration';

type MyChannelTabProps = {
  userId: string;
  left: number;
  right: number;
};

const isFree = (video: Vod) => video.visibility === 'free' || video.visibility === 'free_ads';

/**
 * Your channel: the videos not on it, to add with a tap, and beside them (under them in an
 * upright window) what's on it, in order, with its switches.
 */
export function MyChannelTab({ userId, left, right }: MyChannelTabProps) {
  const list = useProfileVideos(userId);
  const { channel, failed, retry, saving, save } = useMyChannel();
  const { videos } = list;

  const byId = useMemo(() => new Map((videos ?? []).map((v) => [v.id, v])), [videos]);
  const onIds = channel?.videoIds;
  const onChannel = useMemo(
    () => (onIds ?? []).flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])),
    [onIds, byId]
  );
  const notOn = useMemo(
    () => (videos ?? []).filter((v) => !onIds?.includes(v.id)),
    [videos, onIds]
  );
  const freeToAdd = useMemo(() => notOn.filter(isFree), [notOn]);
  const freeLength = useTotalDuration(freeToAdd);

  if (!videos) return <ProfileVideosWaiting list={list} own />;
  if (!channel) {
    return failed ? (
      <View style={styles.centered}>
        <Text style={styles.message}>Couldn’t load your channel.</Text>
        <ProfileButton label="Try again" onPress={retry} />
      </View>
    ) : (
      <View style={styles.centered}>
        <ActivityIndicator color="#ffffff" size="large" />
      </View>
    );
  }

  /** Saves a new list, with any lengths the phone has read that the API doesn't know. */
  const saveList = (ids: number[], extra: Omit<MyChannelChange, 'videoIds'> = {}) => {
    const durations = readLengths(ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])));
    return save({ ...extra, videoIds: ids, durations });
  };

  const add = (video: Vod) => {
    const blocker = channelBlocker(video, channel.subscribersOnly);
    if (blocker === 'private') {
      Alert.alert(
        'This video is private',
        'Private videos can’t be on your channel. Publish it on the Videos tab first.'
      );
      return;
    }
    if (blocker === 'rent_buy') {
      Alert.alert(
        'This video is for rent or sale',
        'Rent or buy videos can’t be on your channel. Make it free on the Videos tab to add it.'
      );
      return;
    }
    if (blocker === 'subscribers') {
      Alert.alert(
        'For subscribers',
        'Subscriber videos can only be on a channel that’s for subscribers only. Make your channel subscribers only?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Subscribers only',
            onPress: () => saveList([...channel.videoIds, video.id], { subscribersOnly: true }),
          },
        ]
      );
      return;
    }
    void saveList([...channel.videoIds, video.id]);
  };

  return (
    <ProfileGrid
      left={left}
      right={right}
      title="Not on the channel"
      videos={notOn}
      list={list}
      empty={videos.length ? 'All your videos are on your channel.' : 'You haven’t uploaded any videos yet.'}
      actions={
        freeToAdd.length > 0 && (
          <ProfileButton
            label={freeLength ? `Add all free videos · ${formatLength(freeLength)}` : 'Add all free videos'}
            accent
            busy={saving}
            onPress={() => saveList([...channel.videoIds, ...freeToAdd.map((v) => v.id)])}
          />
        )
      }
      renderCard={(video, width) => (
        <VideoCard
          video={video}
          width={width}
          adding={
            ['private', 'rent_buy'].includes(channelBlocker(video, channel.subscribersOnly) ?? '')
              ? 'blocked'
              : 'add'
          }
          onPress={() => (saving ? undefined : add(video))}
        />
      )}
      panelHeight={420}
      panel={
        <ChannelPanel
          channel={channel}
          videos={onChannel}
          saving={saving}
          onSave={save}
          onList={saveList}
        />
      }
    />
  );
}

type ChannelPanelProps = {
  channel: MyChannel;
  /** On it, in order. */
  videos: Vod[];
  saving: boolean;
  onSave: (change: MyChannelChange) => void;
  onList: (ids: number[], extra?: Omit<MyChannelChange, 'videoIds'>) => void;
};

function ChannelPanel({ channel, videos, saving, onSave, onList }: ChannelPanelProps) {
  const { width, height } = useWindowDimensions();
  const stacked = height > width;
  // Every length once they've all been read; until then, what the API already knows.
  const read = useTotalDuration(videos);
  const total = read ?? channel.totalSeconds;
  const min = channel.loopMinSeconds;
  const canLoop = total >= min;
  const looping = channel.loop && canLoop;
  // The bar runs a quarter past what Loop needs, so there's a mark to reach.
  const scale = min * 1.25;
  const ids = videos.map((v) => v.id);

  const move = (index: number, by: -1 | 1) => {
    const next = ids.slice();
    [next[index], next[index + by]] = [next[index + by], next[index]];
    onList(next);
  };

  const toggleLoop = () => {
    if (!canLoop) {
      Alert.alert(
        'Not long enough to loop yet',
        `A channel needs ${formatLength(min)} of video to loop. Add ${formatLength(min - total)} more.`
      );
      return;
    }
    // Lengths read on the phone go along, so the API can tell it's long enough.
    onList(ids, { loop: !channel.loop });
  };

  const toggleSubscribers = () => {
    if (!channel.subscribersOnly) {
      onSave({ subscribersOnly: true });
      return;
    }
    const subscriberVideos = videos.filter((v) => v.visibility === 'subscribers');
    if (!subscriberVideos.length) {
      onSave({ subscribersOnly: false });
      return;
    }
    const n = subscriberVideos.length;
    Alert.alert(
      'Open your channel to everyone?',
      `${n} subscriber ${n === 1 ? 'video comes' : 'videos come'} off it: they’re only for subscribers.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Open to everyone',
          onPress: () =>
            onList(
              ids.filter((id) => !subscriberVideos.some((v) => v.id === id)),
              { subscribersOnly: false }
            ),
        },
      ]
    );
  };

  return (
    <PanelScroll>
      <View style={styles.titleRow}>
        <SkriinIcon name="loop" size={19} />
        <Text style={styles.title}>Your channel</Text>
        <View style={[styles.state, channel.enabled && styles.stateOn]}>
          <Text style={[styles.stateText, channel.enabled && styles.stateTextOn]}>
            {channel.enabled ? 'On' : 'Off'}
          </Text>
        </View>
        <View style={styles.grow} />
        <Toggle
          label="Your channel on the watch page"
          on={channel.enabled}
          disabled={saving}
          onPress={() => onSave({ enabled: !channel.enabled })}
        />
      </View>

      <View style={styles.length} accessible accessibilityLabel={lengthLabel(total, min, looping)}>
        <Text style={styles.lengthText}>
          <Text style={styles.lengthBig}>{formatLength(total)}</Text>
          {canLoop
            ? looping
              ? '  · loops forever'
              : '  · long enough to loop'
            : `  of ${formatLength(min)} needed for Loop`}
        </Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.min(total / scale, 1) * 100}%` }]} />
          <View style={[styles.mark, { left: `${(min / scale) * 100}%` }]} />
        </View>
      </View>

      {videos.length ? (
        <View style={styles.rows}>
          {videos.map((video, i) => (
            <ChannelRow
              key={video.id}
              video={video}
              number={i + 1}
              disabled={saving}
              onUp={i > 0 ? () => move(i, -1) : undefined}
              onDown={i < videos.length - 1 ? () => move(i, 1) : undefined}
              onRemove={() => onList(ids.filter((id) => id !== video.id))}
            />
          ))}
        </View>
      ) : (
        <>
          <Text style={styles.empty}>Nothing on it yet.</Text>
          <View style={styles.grow} />
          <Text style={styles.hint}>
            Tap a video {stacked ? 'above' : 'on the left'} to add it, or add all your free videos at once.
          </Text>
        </>
      )}
      <View style={styles.grow} />

      <View style={styles.pair}>
        <Setting
          icon={canLoop ? undefined : 'lock'}
          label="Loop"
          sub={canLoop ? 'Starts over' : `${formatLength(min - total)} more`}
          on={looping}
          dim={!canLoop}
          disabled={saving}
          onPress={toggleLoop}
        />
        <Setting
          label="Ad breaks"
          sub="You earn"
          on={channel.adBreaks}
          disabled={saving}
          onPress={() => onSave({ adBreaks: !channel.adBreaks })}
        />
      </View>
      <Setting
        label="Add my new free videos by itself"
        on={channel.autoAddFree}
        disabled={saving}
        onPress={() => onSave({ autoAddFree: !channel.autoAddFree })}
      />
      <Setting
        label="Subscribers only"
        sub={channel.subscribersOnly ? 'Subscriber videos can be on it' : 'Everyone can watch the channel'}
        on={channel.subscribersOnly}
        disabled={saving}
        onPress={toggleSubscribers}
      />
    </PanelScroll>
  );
}

function lengthLabel(total: number, min: number, looping: boolean) {
  if (total >= min) return `${formatLength(total)} of video${looping ? ', loops' : ', long enough to loop'}`;
  return `${formatLength(total)} of ${formatLength(min)} needed for Loop`;
}

type ChannelRowProps = {
  video: Vod;
  number: number;
  disabled: boolean;
  onUp?: () => void;
  onDown?: () => void;
  onRemove: () => void;
};

/** One video on the channel: its place, still and length, with move and take off. */
function ChannelRow({ video, number, disabled, onUp, onDown, onRemove }: ChannelRowProps) {
  const preview = useVideoPreview(video);
  const still = video.thumbnail ?? preview?.thumbnail;
  const seconds = videoLength(video) ?? preview?.duration ?? null;

  return (
    <View style={styles.row}>
      <Text style={styles.number}>{number}</Text>
      <View style={styles.thumb}>
        {still ? <Image source={still} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      </View>
      <View style={styles.rowText}>
        <Text numberOfLines={1} style={styles.rowTitle}>
          {seconds ? formatClock(seconds) : '–:––'}
        </Text>
        <Text numberOfLines={1} style={styles.rowSub}>
          {chipLabel(video)}
        </Text>
      </View>
      <RowButton symbol="chevron.up" android="keyboard_arrow_up" label="Move up" disabled={disabled} onPress={onUp} />
      <RowButton
        symbol="chevron.down"
        android="keyboard_arrow_down"
        label="Move down"
        disabled={disabled}
        onPress={onDown}
      />
      <RowButton symbol="xmark" android="close" label="Take off the channel" disabled={disabled} onPress={onRemove} />
    </View>
  );
}

type RowButtonProps = {
  symbol: 'chevron.up' | 'chevron.down' | 'xmark';
  android: 'keyboard_arrow_up' | 'keyboard_arrow_down' | 'close';
  label: string;
  disabled: boolean;
  /** Left out: there's nowhere to go, and it's hidden. */
  onPress?: () => void;
};

function RowButton({ symbol, android, label, disabled, onPress }: RowButtonProps) {
  if (!onPress) return <View style={styles.rowButton} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [styles.rowButton, (pressed || disabled) && styles.pressed]}>
      <SymbolView
        name={{ ios: symbol, android, web: android }}
        tintColor={ProfileColors.text}
        size={13}
      />
    </Pressable>
  );
}

type SettingProps = {
  label: string;
  sub?: string;
  icon?: 'lock';
  on: boolean;
  /** Can't be on yet: greyed, though tapping says why. */
  dim?: boolean;
  disabled: boolean;
  onPress: () => void;
};

function Setting({ label, sub, icon, on, dim, disabled, onPress }: SettingProps) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={sub ? `${label}, ${sub}` : label}
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.setting, pressed && styles.pressed]}>
      <View style={styles.settingText}>
        <View style={styles.settingLabelRow}>
          {icon && <SkriinIcon name={icon} size={13} color={ProfileColors.secondary} />}
          <Text numberOfLines={2} style={[styles.settingLabel, dim && styles.dimText]}>
            {label}
          </Text>
        </View>
        {sub && (
          <Text numberOfLines={1} style={styles.settingSub}>
            {sub}
          </Text>
        )}
      </View>
      <Switch on={on} dim={dim} />
    </Pressable>
  );
}

function Toggle({ label, on, disabled, onPress }: { label: string; on: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => pressed && styles.pressed}>
      <Switch on={on} />
    </Pressable>
  );
}

function Switch({ on, dim }: { on: boolean; dim?: boolean }) {
  return (
    <View style={[styles.switch, on && styles.switchOn, dim && styles.switchDim]}>
      <View style={[styles.knob, on && styles.knobOn, dim && styles.knobDim]} />
    </View>
  );
}

const SWITCH_W = 42;
const SWITCH_H = 25;

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  message: {
    color: ProfileColors.secondary,
    fontSize: 15,
    fontWeight: '500',
  },
  grow: {
    flexGrow: 1,
  },
  pressed: {
    opacity: 0.6,
  },
  titleRow: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    color: ProfileColors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  state: {
    height: 20,
    paddingHorizontal: 7,
    borderRadius: 10,
    justifyContent: 'center',
    backgroundColor: ProfileColors.tile,
  },
  stateOn: {
    backgroundColor: AccentColor,
  },
  stateText: {
    color: ProfileColors.secondary,
    fontSize: 11,
    fontWeight: '600',
  },
  stateTextOn: {
    color: '#ffffff',
  },
  length: {
    gap: 8,
    paddingVertical: 2,
  },
  lengthText: {
    color: ProfileColors.secondary,
    fontSize: 12,
    fontWeight: '500',
  },
  lengthBig: {
    color: ProfileColors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  track: {
    height: 5,
    borderRadius: 3,
    backgroundColor: ProfileColors.tile,
  },
  fill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: AccentColor,
  },
  mark: {
    position: 'absolute',
    top: -4,
    width: 2,
    height: 13,
    marginLeft: -1,
    borderRadius: 1,
    backgroundColor: '#ffffff',
  },
  empty: {
    color: ProfileColors.secondary,
    fontSize: 13,
    fontWeight: '500',
  },
  hint: {
    color: ProfileColors.secondary,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
  rows: {
    gap: 4,
  },
  row: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  number: {
    width: 16,
    color: ProfileColors.secondary,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  thumb: {
    width: 54,
    aspectRatio: 16 / 9,
    borderRadius: 5,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  rowText: {
    flex: 1,
  },
  rowTitle: {
    color: ProfileColors.text,
    fontSize: 12.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  rowSub: {
    color: ProfileColors.secondary,
    fontSize: 11,
    fontWeight: '500',
  },
  rowButton: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ProfileColors.tile,
  },
  pair: {
    flexDirection: 'row',
    gap: 10,
  },
  setting: {
    flex: 1,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  settingText: {
    flex: 1,
  },
  settingLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  settingLabel: {
    flexShrink: 1,
    color: ProfileColors.text,
    fontSize: 13.5,
    fontWeight: '600',
  },
  dimText: {
    color: ProfileColors.secondary,
  },
  settingSub: {
    color: ProfileColors.secondary,
    fontSize: 11.5,
    fontWeight: '500',
  },
  switch: {
    width: SWITCH_W,
    height: SWITCH_H,
    padding: 2,
    borderRadius: SWITCH_H / 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  switchOn: {
    backgroundColor: AccentColor,
  },
  switchDim: {
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  knob: {
    width: SWITCH_H - 4,
    height: SWITCH_H - 4,
    borderRadius: (SWITCH_H - 4) / 2,
    backgroundColor: '#ffffff',
  },
  knobOn: {
    alignSelf: 'flex-end',
  },
  knobDim: {
    backgroundColor: 'rgba(255,255,255,0.4)',
  },
});
