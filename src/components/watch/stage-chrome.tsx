import { Image } from 'expo-image';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import { FlatList, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth0 } from 'react-native-auth0';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProfileButtonSize } from '@/components/profile-button';
import { SkriinIcon, type SkriinIconName } from '@/components/skriin-icon';
import { OnVideoShadow, UserMark } from '@/components/user-mark';
import { useShareMenu } from '@/components/watch/content-menu-button';
import { LikeColor } from '@/components/watch/heart-burst';
import { type ItemShareProps, likeVod, LiveMark, shareProps } from '@/components/watch/item-bars';
import { BarPhoto } from '@/components/watch/owner-avatar';
import { BarFont } from '@/components/watch/side-bars';
import { HintPill } from '@/components/watch/swipe-hint';
import { useVideoFill } from '@/components/watch/video-fill';
import { StatsRowHeight, useStatsRowBottom, useWatchStage } from '@/components/watch/watch-layout';
import { StoreUrl } from '@/constants/legal';
import { Spacing } from '@/constants/theme';
import { isDefaultAuth0Avatar } from '@/data/users';
import type { Vod } from '@/data/videos';
import { useAuthActions } from '@/hooks/use-auth-actions';
import { useOpenProfile } from '@/hooks/use-open-profile';
import { useUsername, useUserProfile } from '@/hooks/use-user-profile';
import { type FeedItem, feedItemKey, feedItemOwner, feedItemVideo } from '@/hooks/use-watch-feed';
import { formatCount } from '@/lib/format-count';

/*
 * The watch screen's controls where there are no side bars (see watch-layout): a bar across
 * the top of the video, the stats along its bottom, and, stacked, the four functions and
 * "Up next" under it. Each does what its side-bar counterpart does.
 */

type Tab = 'podcast' | 'live' | 'watch' | 'yap';

const Tabs: { key: Tab; icon: SkriinIconName }[] = [
  { key: 'podcast', icon: 'mic' },
  { key: 'live', icon: 'go_live' },
  { key: 'watch', icon: 'play' },
  { key: 'yap', icon: 'yap' },
];

/** Go live needs an account, so signed out it opens login first (as the side-bar button). */
function useGoLive() {
  const { user, isLoading } = useAuth0();
  const { signIn } = useAuthActions();
  return { go: user ? () => router.push('/go-live') : signIn, disabled: isLoading, signedIn: !!user };
}

/**
 * The four functions, with watch (this screen) selected. Podcast and live both open the go-live
 * studio, where podcast guests are invited; yap opens Yap. `text` is the row of words across
 * the top in theater; `icons` the full-width bar under the video when stacked.
 */
export function WatchTabs({ variant }: { variant: 'text' | 'icons' }) {
  const goLive = useGoLive();
  const open = (tab: Tab) => {
    if (tab === 'yap') router.push('/yap');
    else if (tab !== 'watch') goLive.go();
  };

  return (
    <View style={variant === 'text' ? styles.textTabs : styles.iconTabs}>
      {Tabs.map(({ key, icon }) => {
        const selected = key === 'watch';
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={
              key === 'watch' || key === 'yap' || goLive.signedIn ? key : `Log in to go live`
            }
            disabled={key !== 'watch' && key !== 'yap' && goLive.disabled}
            onPress={() => open(key)}
            style={({ pressed }) => [
              variant === 'text' ? styles.textTab : styles.iconTab,
              selected && (variant === 'text' ? styles.textTabSelected : styles.iconTabSelected),
              pressed && styles.pressed,
            ]}>
            {variant === 'icons' && (
              <SkriinIcon name={icon} size={22} color={selected ? '#ffffff' : MutedColor} />
            )}
            <Text
              style={[
                variant === 'text' ? styles.textTabLabel : styles.iconTabLabel,
                !selected && styles.unselectedLabel,
              ]}>
              {key}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * The bar across the top of the video: go live (theater only) on the left, the four functions
 * in the middle (theater only; stacked, they're under the video), and on the right fill / fit,
 * "…" (share, report, block and Get a TV) and your account. Keyed by item by the caller, so the
 * share sheet always works on the item on screen.
 */
export function StageTopBar(props: ItemShareProps) {
  const insets = useSafeAreaInsets();
  const { layout } = useWatchStage();
  const goLive = useGoLive();
  const { open, copied } = useShareMenu(shareProps(props));
  const theater = layout === 'theater';

  return (
    <>
      <View
        pointerEvents="box-none"
        style={[
          styles.topBar,
          {
            top: insets.top + Spacing.two,
            left: insets.left + Spacing.three,
            right: insets.right + Spacing.three,
          },
        ]}>
        {theater && (
          <View pointerEvents="box-none" style={styles.topCenter}>
            <WatchTabs variant="text" />
          </View>
        )}
        <View style={styles.topSide}>
          {theater && (
            <IconButton
              label={goLive.signedIn ? 'Go live' : 'Log in to go live'}
              disabled={goLive.disabled}
              onPress={goLive.go}>
              <SkriinIcon name="go_live" size={26} />
            </IconButton>
          )}
        </View>
        <View style={styles.topSide}>
          <FillToggle />
          <IconButton
            label="More"
            onPress={() => open([{ label: 'Get a TV', onPress: () => Linking.openURL(StoreUrl) }])}>
            <SkriinIcon name="more" size={24} />
          </IconButton>
          <AccountButton />
        </View>
      </View>
      {copied && <HintPill text="Link copied" />}
    </>
  );
}

/** Fill the stage (cropping the sides) or show the whole picture; same as pinching. */
function FillToggle() {
  const { fill, setFill } = useVideoFill();
  return (
    <IconButton
      label={fill ? 'Show the whole picture' : 'Fill the screen'}
      onPress={() => setFill(!fill)}>
      <SymbolView
        name={
          fill
            ? { ios: 'arrow.down.right.and.arrow.up.left', android: 'close_fullscreen', web: 'close_fullscreen' }
            : { ios: 'arrow.up.left.and.arrow.down.right', android: 'open_in_full', web: 'open_in_full' }
        }
        tintColor="#ffffff"
        size={20}
      />
    </IconButton>
  );
}

/**
 * Your account, top right: your photo or initial in a circle, opening your profile; signed out,
 * the person icon, opening login (as the side-bar profile button).
 */
function AccountButton() {
  const { user, isLoading } = useAuth0();
  const { signIn } = useAuthActions();
  const username = useUsername(user?.sub ?? null);
  const name = username ?? user?.nickname ?? user?.name;
  const photo = user?.picture && !isDefaultAuth0Avatar(user.picture) ? user.picture : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={user ? 'Your profile' : 'Log in or sign up'}
      disabled={isLoading}
      onPress={user ? () => router.push('/profile') : signIn}
      style={({ pressed }) => [styles.account, pressed && styles.pressed]}>
      {user && photo ? (
        <Image source={photo} style={styles.accountPhoto} contentFit="cover" />
      ) : user && name ? (
        <View style={[styles.accountPhoto, styles.accountInitial]}>
          <Text style={styles.accountLetter}>{name.charAt(0).toUpperCase()}</Text>
        </View>
      ) : (
        <BarPhoto userId={null} photo={null} name={null} />
      )}
    </Pressable>
  );
}

function IconButton({
  label,
  onPress,
  disabled,
  children,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
      {children}
    </Pressable>
  );
}

/**
 * Along the bottom of the video: its views (or the LIVE mark), its creator in the middle
 * (opening their profile) and its likes (tap to like). It stays put while videos swipe.
 */
export function StageStats({
  item,
  onUpdateVod,
}: {
  item: FeedItem;
  onUpdateVod: (patch: Partial<Vod>) => void;
}) {
  const insets = useSafeAreaInsets();
  const bottom = useStatsRowBottom();
  const ownerId = feedItemOwner(item);
  const profile = useUserProfile(ownerId);
  const name = profile?.username ?? (item.type === 'live' ? item.stream.username : null);
  const openProfile = useOpenProfile();
  const video = feedItemVideo(item);

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.stats,
        { bottom, left: insets.left + Spacing.three, right: insets.right + Spacing.three },
      ]}>
      <View style={styles.statsSide}>
        {video ? (
          <View
            style={styles.stat}
            accessible
            accessibilityLabel={`${video.viewCount} views`}>
            <SkriinIcon name="eye" size={18} />
            <Text style={styles.statText}>{formatCount(video.viewCount)}</Text>
          </View>
        ) : (
          <LiveMark />
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name ? `${name}'s profile` : 'Creator’s profile'}
        disabled={!ownerId}
        onPress={() => openProfile(ownerId)}
        style={({ pressed }) => [styles.creator, pressed && styles.pressed]}>
        <UserMark name={name} />
      </Pressable>
      <View style={[styles.statsSide, styles.statsRight]}>
        {video && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              video.liked ? `Liked, ${video.likeCount} likes` : `Like, ${video.likeCount} likes`
            }
            disabled={video.liked}
            onPress={() => likeVod(video, onUpdateVod)}
            style={({ pressed }) => [styles.stat, pressed && styles.pressed]}>
            <SkriinIcon
              name={video.liked ? 'heart_filled' : 'heart'}
              color={video.liked ? LikeColor : undefined}
              size={18}
            />
            <Text style={styles.statText}>{formatCount(video.likeCount)}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/**
 * Under the video when stacked: the four functions, then what's coming up in the feed.
 * Tapping one plays it.
 */
export function UpNext({ items, onPick }: { items: FeedItem[]; onPick: (key: string) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <FlatList
      style={styles.below}
      data={items}
      keyExtractor={feedItemKey}
      renderItem={({ item }) => <UpNextRow item={item} onPick={onPick} />}
      ListHeaderComponent={
        <View style={styles.belowHeader}>
          <WatchTabs variant="icons" />
          <Text style={styles.upNextTitle}>Up next</Text>
        </View>
      }
      contentContainerStyle={{
        paddingLeft: insets.left + Spacing.three,
        paddingRight: insets.right + Spacing.three,
        paddingBottom: insets.bottom + Spacing.three,
        gap: Spacing.three,
      }}
    />
  );
}

function UpNextRow({ item, onPick }: { item: FeedItem; onPick: (key: string) => void }) {
  const profile = useUserProfile(feedItemOwner(item));
  const name = profile?.username ?? (item.type === 'live' ? item.stream.username : null) ?? '';
  const video = feedItemVideo(item);
  const detail =
    item.type === 'channel'
      ? channelDetail(item.channel.videos.length, item.channel.loop)
      : video
        ? `${formatCount(video.viewCount)} views · ${formatCount(video.likeCount)} likes`
        : 'Live now';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name ? `${name}, ${detail}` : detail}
      onPress={() => onPick(feedItemKey(item))}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.thumb}>
        {video?.thumbnail ? (
          <Image source={video.thumbnail} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : item.type === 'live' ? (
          <LiveMark />
        ) : null}
      </View>
      <View style={styles.rowText}>
        <Text numberOfLines={1} style={styles.rowName}>
          {name}
        </Text>
        <Text numberOfLines={1} style={styles.rowDetail}>
          {detail}
        </Text>
      </View>
    </Pressable>
  );
}

/** "Channel · 12 videos · loops" */
export function channelDetail(count: number, loop: boolean) {
  return ['Channel', `${count} ${count === 1 ? 'video' : 'videos'}`, loop && 'loops']
    .filter(Boolean)
    .join(' · ');
}

const MutedColor = 'rgba(255,255,255,0.6)';
const ThumbWidth = 112;

const textShadow = {
  textShadowColor: 'rgba(0,0,0,0.6)',
  textShadowRadius: 4,
} as const;

const styles = StyleSheet.create({
  pressed: {
    opacity: 0.7,
  },
  topBar: {
    position: 'absolute',
    height: ProfileButtonSize + Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topSide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  topCenter: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButton: {
    width: ProfileButtonSize,
    height: ProfileButtonSize,
    alignItems: 'center',
    justifyContent: 'center',
    ...OnVideoShadow,
  },
  account: {
    width: ProfileButtonSize,
    height: ProfileButtonSize,
    alignItems: 'center',
    justifyContent: 'center',
    ...OnVideoShadow,
  },
  accountPhoto: {
    width: ProfileButtonSize,
    height: ProfileButtonSize,
    borderRadius: ProfileButtonSize / 2,
  },
  accountInitial: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4F46E5',
  },
  accountLetter: {
    fontFamily: BarFont,
    fontSize: 17,
    color: '#ffffff',
  },
  textTabs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  textTab: {
    paddingHorizontal: Spacing.three,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
  },
  textTabSelected: {
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  textTabLabel: {
    fontFamily: BarFont,
    fontSize: 16,
    color: '#ffffff',
    ...textShadow,
  },
  unselectedLabel: {
    color: MutedColor,
  },
  iconTabs: {
    flexDirection: 'row',
    padding: Spacing.one,
    borderRadius: 16,
    backgroundColor: '#18181c',
  },
  iconTab: {
    flex: 1,
    height: 64,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  iconTabSelected: {
    backgroundColor: '#2a2a33',
  },
  iconTabLabel: {
    fontFamily: BarFont,
    fontSize: 12.5,
    color: '#ffffff',
  },
  stats: {
    position: 'absolute',
    height: StatsRowHeight,
    flexDirection: 'row',
    alignItems: 'center',
  },
  statsSide: {
    flex: 1,
    flexDirection: 'row',
  },
  statsRight: {
    justifyContent: 'flex-end',
  },
  stat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    ...OnVideoShadow,
  },
  statText: {
    fontFamily: BarFont,
    fontSize: 15,
    color: '#ffffff',
    ...textShadow,
  },
  creator: {
    minWidth: 44,
    alignItems: 'center',
    ...OnVideoShadow,
  },
  below: {
    flex: 1,
    backgroundColor: '#0b0b0d',
  },
  belowHeader: {
    paddingTop: Spacing.three,
    gap: Spacing.three,
  },
  upNextTitle: {
    fontFamily: BarFont,
    fontSize: 20,
    color: '#ffffff',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  thumb: {
    width: ThumbWidth,
    height: (ThumbWidth * 9) / 16,
    borderRadius: 10,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1f1f24',
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowName: {
    fontFamily: BarFont,
    fontSize: 16,
    color: '#ffffff',
  },
  rowDetail: {
    fontSize: 14,
    color: MutedColor,
  },
});
