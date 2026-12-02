import { StyleSheet, Text, View } from 'react-native';

import { SkriinIcon } from '@/components/skriin-icon';
import { ShareButton, type ShareButtonProps } from '@/components/watch/content-menu-button';
import { LikeColor } from '@/components/watch/heart-burst';
import { OwnerAvatar } from '@/components/watch/owner-avatar';
import { BarButton, BarFont, BarIconSize } from '@/components/watch/side-bars';
import { WatchUrl } from '@/constants/legal';
import type { LiveStream } from '@/data/live-streams';
import { addLike, type Vod } from '@/data/videos';
import { type FeedItem, feedItemVideo } from '@/hooks/use-watch-feed';
import { formatCount } from '@/lib/format-count';

/** Likes a video once; already liked, it does nothing — it never unlikes or counts twice. */
export function likeVod(video: Vod, onUpdate: (patch: Partial<Vod>) => void) {
  if (video.liked) return;
  onUpdate({ liked: true, likeCount: video.likeCount + 1 });
  addLike(video.id).catch(() => {});
}

export type ItemShareProps = {
  /** The item on screen. */
  item: FeedItem;
  /** Reported: take this item out of the feed. */
  onReported: () => void;
  /** Blocked its owner: take everything of theirs out of the feed. */
  onBlocked: (userId: string) => void;
};

/**
 * Share (with report / block in its sheet) for the item on screen, third down the right bar.
 * Drawn over the pager rather than inside each page, so it stays still while videos swipe.
 */
export function ItemShare(props: ItemShareProps) {
  return <ShareButton {...shareProps(props)} />;
}

/** What the share sheet needs for the item on screen: its link, its owner and what it is. */
export function shareProps({ item, onReported, onBlocked }: ItemShareProps): ShareButtonProps {
  if (item.type === 'live') {
    return {
      target: { channelName: item.stream.channelName },
      url: WatchUrl,
      ownerId: item.stream.userId,
      noun: 'live stream',
      onReported,
      onBlocked,
    };
  }
  const video = feedItemVideo(item)!;
  // On a channel, it's the video playing now that's shared or reported.
  return {
    target: { videoId: video.id },
    url: `${WatchUrl}/${video.id}`,
    ownerId: video.user,
    noun: 'video',
    onReported,
    onBlocked,
  };
}

/**
 * A video's likes and views (left bar, rows 3 and 4) and its creator (right bar, row 4).
 * Drawn inside the video's page, so they slide in and out with it.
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
      <BarButton
        side="left"
        row={3}
        icon={
          <SkriinIcon
            name={video.liked ? 'heart_filled' : 'heart'}
            color={video.liked ? LikeColor : undefined}
            size={BarIconSize}
          />
        }
        label={formatCount(video.likeCount)}
        accessibilityLabel={
          video.liked ? `Liked, ${video.likeCount} likes` : `Like, ${video.likeCount} likes`
        }
        onPress={video.liked ? undefined : () => likeVod(video, onUpdate)}
      />
      <BarButton
        side="left"
        row={4}
        icon={<SkriinIcon name="eye" size={BarIconSize} />}
        label={formatCount(video.viewCount)}
        accessibilityLabel={`${video.viewCount} views`}
      />
      <OwnerAvatar ownerId={video.user} />
    </>
  );
}

/**
 * A live stream's LIVE mark (left bar, row 4, in place of the views) and its host (right bar,
 * row 4). Drawn inside the stream's page, so they slide with it.
 */
export function LiveStats({ stream }: { stream: LiveStream }) {
  return (
    <>
      <BarButton
        side="left"
        row={4}
        icon={<LiveMark />}
        // The API doesn't report how many people are watching yet. Once it does, the line
        // under the mark is the small eye (eye_small, 12 pt), a 3 pt gap and that number.
        label=""
        accessibilityLabel="Live now"
      />
      <OwnerAvatar ownerId={stream.userId} fallbackName={stream.username} />
    </>
  );
}

/** The pink LIVE mark. */
export function LiveMark() {
  return (
    <View style={styles.liveMark}>
      <Text style={styles.liveText}>LIVE</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  liveMark: {
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 5,
    justifyContent: 'center',
    backgroundColor: LikeColor,
  },
  liveText: {
    fontFamily: BarFont,
    fontSize: 12.5,
    lineHeight: 14,
    letterSpacing: 0.5,
    color: '#ffffff',
  },
});
