import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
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

import { ProfileColors } from '@/components/profile/profile-colors';
import {
  AccentColor,
  ProfileButton,
  ProfileGrid,
  ProfileVideosWaiting,
} from '@/components/profile/profile-grid';
import { VideoCard } from '@/components/profile/video-card';
import { NewChannelModal } from '@/components/profile/channel-number-modal';
import { ChannelOptionsModal } from '@/components/profile/channel-options-modal';
import { PanelScroll } from '@/components/profile/visibility-panel';
import { SkriinIcon } from '@/components/skriin-icon';
import { channelBlocker, type MyChannel, type MyChannelChange } from '@/data/channels';
import { chipLabel } from '@/data/video-visibility';
import type { Vod } from '@/data/videos';
import { useMyChannels } from '@/hooks/use-my-channels';
import { useProfileVideos } from '@/hooks/use-profile-videos';
import {
  readLengths,
  useTotalDuration,
  useVideoPreview,
  videoLength,
} from '@/hooks/use-video-preview';
import { formatClock, formatLength } from '@/lib/format-duration';

type MyChannelTabProps = {
  userId: string;
  left: number;
  right: number;
};

const isFree = (video: Vod) => video.visibility === 'free' || video.visibility === 'free_ads';

/**
 * Your channels: the one you're on, its videos not on it to add with a tap, and beside them
 * (under them in an upright window) what's on it, in order, with its switches. You can have
 * several, each called by your name and a number ("Hashem 15").
 */
export function MyChannelTab({ userId, left, right }: MyChannelTabProps) {
  const list = useProfileVideos(userId);
  const mine = useMyChannels();
  const { channel, failed, retry, saving, save } = mine;
  const [creating, setCreating] = useState(false);
  const [options, setOptions] = useState(false);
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
  if (!mine.channels) {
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

  const newChannel = (
    <NewChannelModal
      visible={creating}
      name={mine.name}
      onClose={() => setCreating(false)}
      onCreate={mine.create}
    />
  );
  const openNew = () => {
    if (mine.channels && mine.channels.length >= mine.max) {
      Alert.alert(
        'That’s the most channels',
        `You can have up to ${mine.max}. Delete one to make another.`
      );
      return;
    }
    setCreating(true);
  };

  // None yet: your videos, and a way to make your first.
  if (!channel) {
    return (
      <>
        <ProfileGrid
          left={left}
          right={right}
          videos={videos}
          list={list}
          empty="You haven’t uploaded any videos yet."
          renderCard={(video, width) => <VideoCard video={video} width={width} onPress={openNew} />}
          panelHeight={220}
          panel={
            <PanelScroll>
              <View style={styles.titleRow}>
                <SkriinIcon name="loop" size={19} />
                <Text style={styles.title}>Channels</Text>
              </View>
              <Text style={styles.empty}>
                A channel plays your videos one after another on the watch page. Make as many as you
                like.
              </Text>
              <View style={styles.grow} />
              <ProfileButton label="New channel" accent onPress={openNew} />
            </PanelScroll>
          }
        />
        {newChannel}
      </>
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
            onPress: () =>
              saveList([...channel.videoIds, video.id], {
                subscribersOnly: true,
              }),
          },
        ]
      );
      return;
    }
    void saveList([...channel.videoIds, video.id]);
  };

  return (
    <>
      <ProfileGrid
        left={left}
        right={right}
        title={`Not on ${channel.title}`}
        videos={notOn}
        list={list}
        empty={
          videos.length
            ? `All your videos are on ${channel.title}.`
            : 'You haven’t uploaded any videos yet.'
        }
        actions={
          freeToAdd.length > 0 && (
            <ProfileButton
              label={freeLength ? `+  All free · ${formatLength(freeLength)}` : '+  All free'}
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
            channels={mine.channels}
            videos={onChannel}
            saving={saving}
            onSave={save}
            onList={saveList}
            onSelect={mine.select}
            onNew={openNew}
            onOptions={() => setOptions(true)}
          />
        }
      />
      {newChannel}
      <ChannelOptionsModal
        channel={options ? channel : null}
        name={mine.name}
        onClose={() => setOptions(false)}
        onNumber={mine.renumber}
        onDelete={() => void mine.remove(channel.id)}
      />
    </>
  );
}

type ChannelPanelProps = {
  channel: MyChannel;
  /** All of yours, in number order: the one you're on is among them. */
  channels: MyChannel[];
  /** On it, in order. */
  videos: Vod[];
  saving: boolean;
  onSave: (change: MyChannelChange) => void;
  onList: (ids: number[], extra?: Omit<MyChannelChange, 'videoIds'>) => void;
  onSelect: (id: number) => void;
  onNew: () => void;
  /** The ▾ on the channel's name: its number, and deleting it. */
  onOptions: () => void;
};

/** Rows are this far apart: 40 tall, 4 between. Dragging moves a row one place per step. */
const ROW_STEP = 44;

function ChannelPanel({
  channel,
  channels,
  videos,
  saving,
  onSave,
  onList,
  onSelect,
  onNew,
  onOptions,
}: ChannelPanelProps) {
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

  // A row being dragged by its handle: where it started and how far the finger has gone. Kept
  // in a ref as well, so the gesture's callbacks never change mid-drag (changing them makes the
  // gesture handler set itself up again) and the drop always sees the latest position.
  const [drag, setDrag] = useState<Drag | null>(null);
  // A finger is down on a handle. The panel stops scrolling from then, not from when the drag
  // starts: otherwise the scroll view takes the swipe a few points in and cancels the drag.
  const [holding, setHolding] = useState(false);
  const dragRef = useRef<Drag | null>(null);
  const latest = useRef({ ids, onList });
  useEffect(() => {
    latest.current = { ids, onList };
  }, [ids, onList]);
  const dragTo = drag ? landing(drag, ids.length) : null;

  const moveTo = useCallback((from: number, to: number) => {
    const { ids: current, onList: save } = latest.current;
    if (from === to || to < 0 || to >= current.length) return;
    const next = current.slice();
    const [id] = next.splice(from, 1);
    next.splice(to, 0, id);
    save(next);
  }, []);

  const hold = useCallback(() => setHolding(true), []);
  const startDrag = useCallback((id: number) => {
    const from = latest.current.ids.indexOf(id);
    if (from < 0) return;
    dragRef.current = { id, from, dy: 0 };
    setDrag(dragRef.current);
  }, []);
  const moveDrag = useCallback((dy: number) => {
    if (!dragRef.current) return;
    dragRef.current = { ...dragRef.current, dy };
    setDrag(dragRef.current);
  }, []);
  const dropDrag = useCallback(() => {
    const current = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    setHolding(false);
    if (current) moveTo(current.from, landing(current, latest.current.ids.length));
  }, [moveTo]);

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
    <PanelScroll scrollEnabled={!drag && !holding}>
      <View style={styles.titleRow}>
        <SkriinIcon name="loop" size={19} />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.switcher}
          contentContainerStyle={styles.switcherContent}>
          {channels.map((c) =>
            c.id === channel.id ? (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                accessibilityLabel={`${c.title}, ${c.enabled ? 'on' : 'off'}. Channel options`}
                disabled={saving}
                onPress={onOptions}
                style={({ pressed }) => [styles.current, pressed && styles.pressed]}>
                <Text numberOfLines={1} style={styles.currentText}>
                  {c.title}
                </Text>
                <SymbolView
                  name={{
                    ios: 'chevron.down',
                    android: 'keyboard_arrow_down',
                    web: 'keyboard_arrow_down',
                  }}
                  tintColor="#000000"
                  size={10}
                />
                {c.enabled && <View style={styles.onDot} />}
              </Pressable>
            ) : (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                accessibilityLabel={`Switch to ${c.title}, ${c.enabled ? 'on' : 'off'}`}
                disabled={saving}
                onPress={() => onSelect(c.id)}
                style={({ pressed }) => [styles.other, pressed && styles.pressed]}>
                <Text style={styles.otherText}>{c.number ?? '–'}</Text>
                {c.enabled && <View style={styles.onDot} />}
              </Pressable>
            )
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="New channel"
            disabled={saving}
            onPress={onNew}
            style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
            <SymbolView
              name={{ ios: 'plus', android: 'add', web: 'add' }}
              tintColor="#ffffff"
              size={13}
            />
          </Pressable>
        </ScrollView>
        <Toggle
          label={`${channel.title} on the watch page`}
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
        // Not collapsable, and nor are the rows: React Native leaves a plain layout view out of the
        // native tree, then puts it back the moment it gets a style like opacity or a transform,
        // moving what's inside. Moving the handle under a finger cancels its drag.
        <View collapsable={false} style={styles.rows}>
          {/* While dragging, the held row stays put, hidden, and keeps the gesture; a copy drawn
              last follows the finger; the others slide aside. */}
          {videos.map((video, from) => {
            const dragging = drag?.id === video.id;
            let shift = 0;
            let place = from;
            if (drag && dragTo !== null && !dragging) {
              if (from > drag.from && from <= dragTo) place = from - 1;
              else if (from < drag.from && from >= dragTo) place = from + 1;
              shift = (place - from) * ROW_STEP;
            }
            return (
              <ChannelRow
                key={video.id}
                video={video}
                number={place + 1}
                disabled={saving || (!!drag && !dragging)}
                hidden={dragging}
                shift={shift}
                onHold={hold}
                onDragStart={startDrag}
                onDrag={moveDrag}
                onDrop={dropDrag}
                onUp={from > 0 ? () => moveTo(from, from - 1) : undefined}
                onDown={from < ids.length - 1 ? () => moveTo(from, from + 1) : undefined}
                onRemove={() => onList(ids.filter((id) => id !== video.id))}
              />
            );
          })}
          {drag && dragTo !== null && videos[drag.from] && (
            <View
              pointerEvents="none"
              style={[
                styles.row,
                styles.rowLifted,
                {
                  top: Math.min(
                    Math.max(drag.from * ROW_STEP + drag.dy, 0),
                    (videos.length - 1) * ROW_STEP
                  ),
                },
              ]}>
              <View style={styles.handle}>
                <HandleIcon />
              </View>
              <RowBody video={videos[drag.from]} number={dragTo + 1} />
              <View style={styles.rowButton} />
            </View>
          )}
        </View>
      ) : (
        <>
          <Text style={styles.empty}>Nothing on {channel.title} yet.</Text>
          <View style={styles.grow} />
          <Text style={styles.hint}>
            Tap a video {stacked ? 'above' : 'on the left'} to add it, or add all your free videos
            at once.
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
        sub={
          channel.subscribersOnly
            ? 'Subscriber videos can be on it'
            : 'Everyone can watch the channel'
        }
        on={channel.subscribersOnly}
        disabled={saving}
        onPress={toggleSubscribers}
      />
    </PanelScroll>
  );
}

function lengthLabel(total: number, min: number, looping: boolean) {
  if (total >= min)
    return `${formatLength(total)} of video${looping ? ', loops' : ', long enough to loop'}`;
  return `${formatLength(total)} of ${formatLength(min)} needed for Loop`;
}

type Drag = { id: number; from: number; dy: number };

/** Where a dragged row would land: one place per row's height moved, within the list. */
function landing(drag: Drag, count: number) {
  return Math.min(Math.max(drag.from + Math.round(drag.dy / ROW_STEP), 0), count - 1);
}

type ChannelRowProps = {
  video: Vod;
  number: number;
  disabled: boolean;
  /** Being dragged by its handle: a copy follows the finger, and this one keeps the touch. */
  hidden: boolean;
  /** How far it sits from its place, making room for the one being dragged. */
  shift: number;
  /** These four must keep the same identity across renders (see ChannelPanel). */
  onHold: () => void;
  onDragStart: (id: number) => void;
  onDrag: (dy: number) => void;
  onDrop: () => void;
  /** For VoiceOver, which can't drag: one place at a time. */
  onUp?: () => void;
  onDown?: () => void;
  onRemove: () => void;
};

/** One video on the channel: a handle to drag it to another place, its place, still and length, and take off. */
function ChannelRow({
  video,
  number,
  disabled,
  hidden,
  shift,
  onHold,
  onDragStart,
  onDrag,
  onDrop,
  onUp,
  onDown,
  onRemove,
}: ChannelRowProps) {
  // The same config object for as long as nothing it uses changes: a new one each render would
  // set the gesture handler up again on every move of the finger.
  const id = video.id;
  const panConfig = useMemo(
    () => ({
      enabled: !disabled,
      minDistance: 2,
      // The handle is narrow: reach past it a little, but not onto the place number.
      hitSlop: { top: 2, bottom: 2, left: 10, right: 4 },
      runOnJS: true,
      onBegin: () => onHold(),
      onActivate: () => onDragStart(id),
      onUpdate: ({ translationY }: { translationY: number }) => onDrag(translationY),
      onFinalize: () => onDrop(),
    }),
    [disabled, id, onHold, onDragStart, onDrag, onDrop]
  );
  const pan = usePanGesture(panConfig);

  const actions = [
    ...(onUp ? [{ name: 'up', label: 'Move up' }] : []),
    ...(onDown ? [{ name: 'down', label: 'Move down' }] : []),
  ];

  return (
    <View
      collapsable={false}
      style={[
        styles.row,
        shift !== 0 && { transform: [{ translateY: shift }] },
        hidden && styles.rowHidden,
      ]}>
      <GestureDetector gesture={pan}>
        <View
          style={styles.handle}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={`Place ${number}. Swipe up or down to move it`}
          accessibilityActions={actions.map(({ name, label }) => ({
            name: name === 'up' ? 'decrement' : 'increment',
            label,
          }))}
          onAccessibilityAction={({ nativeEvent }) => {
            if (nativeEvent.actionName === 'decrement') onUp?.();
            if (nativeEvent.actionName === 'increment') onDown?.();
          }}>
          <HandleIcon />
        </View>
      </GestureDetector>
      <RowBody video={video} number={number} />
      <RowButton
        symbol="xmark"
        android="close"
        label="Take off the channel"
        disabled={disabled}
        onPress={onRemove}
      />
    </View>
  );
}

function HandleIcon() {
  return (
    <SymbolView
      name={{ ios: 'line.3.horizontal', android: 'drag_indicator', web: 'drag_indicator' }}
      tintColor={ProfileColors.secondary}
      size={14}
    />
  );
}

/** A row's place, still, length and kind: on the list, and on the copy that's being dragged. */
function RowBody({ video, number }: { video: Vod; number: number }) {
  const preview = useVideoPreview(video);
  const still = video.thumbnail ?? preview?.thumbnail;
  const seconds = videoLength(video) ?? preview?.duration ?? null;
  return (
    <>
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
    </>
  );
}

type RowButtonProps = {
  symbol: 'xmark';
  android: 'close';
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

function Toggle({
  label,
  on,
  disabled,
  onPress,
}: {
  label: string;
  on: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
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
  switcher: {
    flex: 1,
  },
  switcherContent: {
    alignItems: 'center',
    gap: 6,
    // Room for the on dots, which sit over the corners.
    paddingVertical: 4,
    paddingRight: 4,
  },
  current: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ffffff',
  },
  currentText: {
    maxWidth: 120,
    color: '#000000',
    fontSize: 13,
    fontWeight: '700',
  },
  other: {
    minWidth: 30,
    height: 30,
    paddingHorizontal: 8,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ProfileColors.tile,
  },
  otherText: {
    color: ProfileColors.text,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  onDot: {
    position: 'absolute',
    top: -3,
    right: -2,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    borderWidth: 1.5,
    borderColor: ProfileColors.panel,
    backgroundColor: '#22c55e',
  },
  add: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.5)',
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
    height: ROW_STEP - 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 8,
  },
  rowHidden: {
    opacity: 0,
  },
  /** The copy that follows the finger: over the rows (it's drawn last), so no zIndex. */
  rowLifted: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: ProfileColors.tile,
    shadowColor: '#000000',
    shadowOpacity: 0.5,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  handle: {
    width: 22,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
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
