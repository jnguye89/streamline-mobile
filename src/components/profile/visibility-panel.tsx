import { Image } from 'expo-image';
import type { ComponentProps, ReactNode } from 'react';
import { ScrollView } from 'react-native-gesture-handler';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ProfileColors } from '@/components/profile/profile-colors';
import { SkriinIcon } from '@/components/skriin-icon';
import {
  BuyPrices,
  formatPrice,
  formatPrices,
  type PriceKind,
  priceChange,
  RentPrices,
  type VideoVisibility,
  visibilityChange,
  VisibilityOptions,
  type VideoVisibilityOption,
  type VideoVisibilityState,
} from '@/data/video-visibility';
import type { Vod } from '@/data/videos';
import { useTotalDuration, useVideoPreview } from '@/hooks/use-video-preview';
import { formatCount } from '@/lib/format-count';
import { formatDay, formatLength } from '@/lib/format-duration';

/** How many of your videos are each type. Tapping a line shows only those. */
export function VisibilitySummary({
  videos,
  filter,
  selecting,
  onFilter,
}: {
  videos: Vod[];
  filter: VideoVisibility | null;
  selecting: boolean;
  onFilter: (filter: VideoVisibility | null) => void;
}) {
  return (
    <PanelScroll>
      <Text style={styles.heading}>Who can watch your videos</Text>
      <View>
        {VisibilityOptions.map(({ value, label, summary, icon }) => {
          const count = videos.filter((v) => v.visibility === value).length;
          const on = filter === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${label}, ${summary}, ${count}`}
              onPress={() => onFilter(on ? null : value)}
              style={({ pressed }) => [styles.line, on && styles.lineOn, pressed && styles.pressed]}>
              <SkriinIcon name={icon} size={17} />
              <Text style={styles.lineLabel}>{label}</Text>
              <Text numberOfLines={1} style={styles.lineSub}>
                {summary}
              </Text>
              <Text style={styles.lineCount}>{count}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.grow} />
      <Text style={styles.hint}>
        {selecting
          ? 'Tap the videos you want, then who can watch them.'
          : filter
            ? 'Tap the line again to see all your videos.'
            : 'Tap a video, then who can watch it. Tap a line above to see only those videos.'}
      </Text>
    </PanelScroll>
  );
}

type Changes = (change: (video: Vod) => VideoVisibilityState | null) => void;

/** Who can watch one video, or several at once. */
export function VisibilityPanel({
  videos,
  busy,
  bulk,
  onChange,
  onPlay,
  onClose,
}: {
  /** At least one. */
  videos: Vod[];
  /** A change is being saved; the choices wait for it. */
  busy: boolean;
  /** Picked in Select, even when it's only one. */
  bulk: boolean;
  /** Called with what each video should become; null leaves that one alone. */
  onChange: Changes;
  onPlay: (video: Vod) => void;
  onClose: () => void;
}) {
  const first = videos[0];
  const same = videos.every((v) => v.visibility === first.visibility);
  const current = same ? first.visibility : null;
  const [everyone, ...others] = VisibilityOptions;

  const choose = (visibility: VideoVisibility) =>
    onChange((v) => (v.visibility === visibility ? null : visibilityChange(v, visibility)));

  const sub = (option: VideoVisibilityOption) => {
    // What choosing it here saves, or already did.
    if (option.value !== 'rent_buy' || bulk) return option.sub;
    return formatPrices(visibilityChange(first, 'rent_buy'));
  };

  const choice = (option: VideoVisibilityOption, wide?: boolean) => {
    const on = current === option.value;
    const color = on ? '#111111' : '#ffffff';
    return (
      <Pressable
        key={option.value}
        accessibilityRole="radio"
        accessibilityState={{ checked: on, disabled: busy }}
        accessibilityLabel={`${option.label}, ${sub(option)}`}
        disabled={busy}
        onPress={() => choose(option.value)}
        style={({ pressed }) => [
          styles.choice,
          wide ? styles.wide : styles.half,
          on && styles.choiceOn,
          (pressed || (busy && !on)) && styles.pressed,
        ]}>
        <SkriinIcon name={option.icon} size={17} color={color} />
        <View style={styles.choiceText}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.choiceLabel, { color }]}>
            {option.label}
          </Text>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.choiceSub, on && styles.choiceSubOn]}>
            {sub(option)}
          </Text>
        </View>
      </Pressable>
    );
  };

  return (
    <PanelScroll>
      {bulk ? (
        <BulkHeader videos={videos} onClose={onClose} />
      ) : (
        <VideoHeader key={first.id} video={first} onPlay={onPlay} onClose={onClose} />
      )}
      <Text style={styles.heading}>Who can watch</Text>
      <View style={styles.choices} accessibilityRole="radiogroup">
        {choice(everyone, true)}
        <View style={styles.pair}>{others.slice(0, 2).map((o) => choice(o))}</View>
        <View style={styles.pair}>{others.slice(2).map((o) => choice(o))}</View>
      </View>
      {current === 'rent_buy' && <Prices videos={videos} busy={busy} onChange={onChange} />}
      <Text style={styles.hint}>
        {current === null
          ? 'These videos differ. Pick one to set them all.'
          : bulk && current === 'private'
            ? 'Only you can see them. Pick one of the four above to publish.'
            : VisibilityOptions.find((o) => o.value === current)?.hint}
      </Text>
      <View style={styles.grow} />
      <ChannelRow
        title={bulk ? 'Add to my channel' : 'On my channel'}
        // Set up in the Channel tab, where videos are added and ordered.
        sub={!bulk && current === 'private' ? 'Publish it first' : 'In the Channel tab'}
        bulk={bulk}
      />
    </PanelScroll>
  );
}

/** The rent and buy prices. Tapping the picked one turns it off, unless it's the only one left. */
function Prices({ videos, busy, onChange }: { videos: Vod[]; busy: boolean; onChange: Changes }) {
  const row = (title: string, kind: PriceKind, prices: readonly number[]) => (
    <View style={styles.priceRow}>
      <Text style={styles.priceTitle}>{title}</Text>
      {prices.map((cents) => {
        const on = videos.every((v) => v[kind] === cents);
        return (
          <Pressable
            key={cents}
            accessibilityRole="button"
            accessibilityState={{ selected: on, disabled: busy }}
            accessibilityLabel={`${title} for ${formatPrice(cents)}`}
            disabled={busy}
            hitSlop={{ top: 3, bottom: 3 }}
            onPress={() => onChange((v) => priceChange(v, kind, on ? null : cents))}
            style={({ pressed }) => [styles.price, on && styles.choiceOn, pressed && styles.pressed]}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.priceText, on && styles.priceTextOn]}>
              {formatPrice(cents)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
  return (
    <View style={styles.prices}>
      {row('Rent', 'rentPriceCents', RentPrices)}
      {row('Buy', 'buyPriceCents', BuyPrices)}
    </View>
  );
}

type VideoHeaderProps = {
  video: Vod;
  onPlay: (video: Vod) => void;
  onClose: () => void;
};

function VideoHeader({ video, onPlay, onClose }: VideoHeaderProps) {
  const preview = useVideoPreview(video);
  const length = preview?.duration ? formatLength(preview.duration) : null;
  const details = [
    video.createdAt && formatDay(video.createdAt),
    `${formatCount(video.viewCount)} ${video.viewCount === 1 ? 'view' : 'views'}`,
    `${formatCount(video.likeCount)} ${video.likeCount === 1 ? 'like' : 'likes'}`,
  ].filter(Boolean);

  return (
    <View style={styles.header}>
      <PlayThumb still={video.thumbnail ?? preview?.thumbnail ?? null} onPress={() => onPlay(video)} />
      <View style={styles.headerText}>
        <Text numberOfLines={1} style={styles.title}>
          {length ? `Video · ${length}` : 'Video'}
        </Text>
        <Text numberOfLines={1} style={styles.details}>
          {details.join(' · ')}
        </Text>
      </View>
      <CloseButton onPress={onClose} />
    </View>
  );
}

function BulkHeader({ videos, onClose }: { videos: Vod[]; onClose: () => void }) {
  const total = useTotalDuration(videos);
  return (
    <View style={styles.header}>
      <View style={styles.headerText}>
        <Text style={styles.title}>
          {videos.length} {videos.length === 1 ? 'video' : 'videos'}
        </Text>
        {total !== null && <Text style={styles.details}>{formatLength(total)} in all</Text>}
      </View>
      <CloseButton onPress={onClose} />
    </View>
  );
}

/** The video's still; tapping it plays the video. */
function PlayThumb({ still, onPress }: { still: ComponentProps<typeof Image>['source']; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Play video"
      onPress={onPress}
      style={({ pressed }) => [styles.thumb, pressed && styles.pressed]}>
      {still ? <Image source={still} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      <View style={styles.playBadge}>
        <SkriinIcon name="play" size={11} />
      </View>
    </Pressable>
  );
}

function CloseButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Close"
      hitSlop={10}
      onPress={onPress}
      style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
      <SkriinIcon name="close" size={14} />
    </Pressable>
  );
}

function ChannelRow({ title, sub, bulk }: { title: string; sub: string; bulk: boolean }) {
  return (
    <View
      accessible
      accessibilityState={{ disabled: true }}
      accessibilityLabel={`${title}, ${sub}`}
      style={[styles.choice, styles.channel]}>
      <SkriinIcon name="loop" size={17} />
      <View style={styles.choiceText}>
        <Text style={styles.choiceLabel}>{title}</Text>
        <Text style={styles.choiceSub}>{sub}</Text>
      </View>
      {bulk ? (
        <Text style={styles.plus}>+</Text>
      ) : (
        <View style={styles.switch}>
          <View style={styles.knob} />
        </View>
      )}
    </View>
  );
}

/** The panel beside (or under) a profile's videos. */
/** A panel's contents, scrolling when they don't fit. `scrollEnabled` false holds it still (say, while dragging). */
// Gesture handler's scroll view, so a drag inside (reordering a channel) and scrolling settle
// between them which one a vertical swipe is.
export function PanelScroll({ children, scrollEnabled = true }: { children: ReactNode; scrollEnabled?: boolean }) {
  return (
    <ScrollView
      scrollEnabled={scrollEnabled}
      style={styles.panel}
      contentContainerStyle={styles.content}
      alwaysBounceVertical={false}
      showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  panel: {
    flex: 1,
    borderRadius: 18,
    borderCurve: 'continuous',
    backgroundColor: ProfileColors.panel,
  },
  content: {
    flexGrow: 1,
    padding: 12,
    gap: 7,
  },
  grow: {
    flexGrow: 1,
  },
  pressed: {
    opacity: 0.6,
  },
  heading: {
    color: ProfileColors.secondary,
    fontSize: 12.5,
    fontWeight: '600',
  },
  hint: {
    color: ProfileColors.secondary,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
  line: {
    minHeight: 40,
    paddingHorizontal: 8,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  lineOn: {
    backgroundColor: ProfileColors.tile,
  },
  lineLabel: {
    color: ProfileColors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  lineSub: {
    flex: 1,
    color: ProfileColors.secondary,
    fontSize: 11.5,
    fontWeight: '500',
  },
  lineCount: {
    color: ProfileColors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  header: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerText: {
    flex: 1,
  },
  title: {
    color: ProfileColors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  details: {
    color: ProfileColors.secondary,
    fontSize: 11.5,
    fontWeight: '500',
  },
  thumb: {
    width: 70,
    aspectRatio: 16 / 9,
    borderRadius: 7,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000000',
  },
  playBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  close: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ProfileColors.tile,
  },
  choices: {
    gap: 6,
  },
  pair: {
    flexDirection: 'row',
    gap: 6,
  },
  choice: {
    minHeight: 42,
    paddingHorizontal: 8,
    borderRadius: 11,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: ProfileColors.tile,
  },
  choiceOn: {
    backgroundColor: '#ffffff',
  },
  wide: {
    alignSelf: 'stretch',
  },
  half: {
    flex: 1,
  },
  choiceText: {
    flex: 1,
  },
  choiceLabel: {
    color: ProfileColors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  choiceSub: {
    color: ProfileColors.secondary,
    fontSize: 11.5,
    fontWeight: '500',
  },
  choiceSubOn: {
    color: 'rgba(0,0,0,0.6)',
  },
  channel: {
    opacity: 0.45,
  },
  switch: {
    width: 37,
    height: 22,
    padding: 2,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  knob: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#ffffff',
  },
  plus: {
    color: ProfileColors.text,
    fontSize: 22,
    fontWeight: '300',
    paddingRight: 4,
  },
  prices: {
    gap: 6,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  priceTitle: {
    width: 34,
    color: ProfileColors.text,
    fontSize: 12.5,
    fontWeight: '600',
  },
  price: {
    flex: 1,
    height: 32,
    paddingHorizontal: 4,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ProfileColors.tile,
  },
  priceText: {
    color: ProfileColors.text,
    fontSize: 12,
    fontWeight: '600',
  },
  priceTextOn: {
    color: '#111111',
  },
});
