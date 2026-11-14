import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { OnVideoShadow } from '@/components/user-mark';
import { ContentMenuButton } from '@/components/watch/content-menu-button';
import { LikeColor } from '@/components/watch/heart-burst';
import { OwnerAvatar } from '@/components/watch/owner-avatar';
import { BarPosition, BarSlot } from '@/components/watch/side-bars';
import { Spacing } from '@/constants/theme';
import { addLike, type Vod } from '@/data/videos';
import type { FeedItem } from '@/hooks/use-watch-feed';
import { formatCount } from '@/lib/format-count';

/** Likes a video once; already liked, it does nothing — it never unlikes or counts twice. */
export function likeVod(video: Vod, onUpdate: (patch: Partial<Vod>) => void) {
  if (video.liked) return;
  onUpdate({ liked: true, likeCount: video.likeCount + 1 });
  addLike(video.id).catch(() => {});
}

type ItemMenuProps = {
  /** The item on screen. */
  item: FeedItem;
  /** Reported: take this item out of the feed. */
  onReported: () => void;
  /** Blocked its owner: take everything of theirs out of the feed. */
  onBlocked: (userId: string) => void;
};

/**
 * The ⋯ (report / block) for the item on screen, second down the right bar. Drawn over the
 * pager rather than inside each page, so it stays still while videos swipe.
 */
export function ItemMenu({ item, onReported, onBlocked }: ItemMenuProps) {
  return (
    <BarSlot side="right" top={BarPosition.second}>
      {item.type === 'live' ? (
        <ContentMenuButton
          target={{ channelName: item.stream.channelName }}
          ownerId={item.stream.userId}
          noun="live stream"
          onReported={onReported}
          onBlocked={onBlocked}
        />
      ) : (
        <ContentMenuButton
          target={{ videoId: item.video.id }}
          ownerId={item.video.user}
          noun="video"
          onReported={onReported}
          onBlocked={onBlocked}
        />
      )}
    </BarSlot>
  );
}

/**
 * A video's views (left bar), owner and likes (right bar). Drawn inside the video's page, so
 * they slide in and out with it.
 */
export function VodStats({
  video,
  onUpdate,
}: {
  video: Vod;
  onUpdate: (patch: Partial<Vod>) => void;
}) {
  return (
    <>
      <BarSlot side="left" bottom={BarPosition.statFromBottom}>
        <Stat
          icon={{ ios: 'eye', android: 'visibility', web: 'visibility' }}
          label={formatCount(video.viewCount)}
          accessibilityLabel={`${video.viewCount} views`}
        />
      </BarSlot>

      <BarSlot side="right" bottom={BarPosition.ownerFromBottom}>
        <OwnerAvatar ownerId={video.user} />
      </BarSlot>
      <BarSlot side="right" bottom={BarPosition.statFromBottom}>
        <Stat
          icon={
            video.liked
              ? { ios: 'heart.fill', android: 'favorite', web: 'favorite' }
              : { ios: 'heart', android: 'favorite_border', web: 'favorite_border' }
          }
          iconColor={video.liked ? LikeColor : undefined}
          label={formatCount(video.likeCount)}
          accessibilityLabel={video.liked ? 'Already liked' : 'Like'}
          onPress={video.liked ? undefined : () => likeVod(video, onUpdate)}
        />
      </BarSlot>
    </>
  );
}

type StatProps = {
  icon: SymbolViewProps['name'];
  iconColor?: string;
  label: string;
  accessibilityLabel: string;
  onPress?: () => void;
};

/** An icon over its count, centred across the bar. */
function Stat({ icon, iconColor = '#ffffff', label, accessibilityLabel, onPress }: StatProps) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={accessibilityLabel}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.stat, pressed && styles.pressed]}>
      <SymbolView name={icon} tintColor={iconColor} size={22} />
      <ThemedText type="smallBold" style={styles.label}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stat: {
    alignItems: 'center',
    gap: Spacing.half,
    minWidth: 44,
    paddingVertical: Spacing.one,
    ...OnVideoShadow,
  },
  label: {
    color: '#ffffff',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 4,
  },
  pressed: {
    opacity: 0.7,
  },
});
