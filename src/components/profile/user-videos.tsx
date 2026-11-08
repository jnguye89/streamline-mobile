import { type ReactNode, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { VideoTile } from '@/components/profile/video-tile';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { getUserVideos, type Vod } from '@/data/videos';
import { useTheme } from '@/hooks/use-theme';

type UserVideosProps = {
  userId: string;
  /** Whose videos these are, for the empty and error messages. */
  own: boolean;
  /** Shown below the videos, and below the error message if they don't load. */
  footer?: ReactNode;
};

/**
 * A user's uploaded videos as a single row you swipe through sideways, snapping tile by tile.
 * Only one tile plays at a time, so a screenful of videos isn't all streaming at once.
 */
export function UserVideos({ userId, own, footer }: UserVideosProps) {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const [videos, setVideos] = useState<Vod[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [playingId, setPlayingId] = useState<number | null>(null);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getUserVideos(userId)
      .then((list) => {
        if (!cancelled) setVideos(list);
      })
      .catch((e) => {
        console.warn('Failed to load videos:', e);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, attempt]);

  const retry = () => {
    setFailed(false);
    setAttempt((n) => n + 1);
  };

  if (failed) {
    return (
      <View style={styles.centered}>
        <ThemedText themeColor="textSecondary">
          {own ? 'Couldn’t load your videos.' : 'Couldn’t load these videos.'}
        </ThemedText>
        <Pressable
          accessibilityRole="button"
          onPress={retry}
          style={({ pressed }) => [styles.retry, { backgroundColor: theme.backgroundElement }, pressed && styles.pressed]}>
          <ThemedText type="smallBold">Try again</ThemedText>
        </Pressable>
        {footer}
      </View>
    );
  }

  if (!videos) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={theme.textSecondary} size="large" />
      </View>
    );
  }

  // One row that scrolls sideways. About two and a half tiles show at once, so it's clear
  // there's more to swipe through.
  const paddingLeft = insets.left + Spacing.three;
  const paddingRight = insets.right + Spacing.three;
  const tileWidth = (width - paddingLeft - paddingRight - Spacing.three * 2) / 2.5;

  return (
    <ScrollView
      // The header floats over the page (see ProfileScreenOptions). iOS's automatic insets
      // don't account for it on iOS 26+, so start the content below it explicitly.
      contentInsetAdjustmentBehavior="never"
      // When everything fits, don't rubber-band: a downward swipe should close the profile.
      alwaysBounceVertical={false}
      contentContainerStyle={{
        flexGrow: 1,
        // The videos sit in the middle of the space below the header.
        justifyContent: 'center',
        paddingTop: headerHeight + Spacing.three,
        paddingBottom: insets.bottom + Spacing.four,
        gap: Spacing.three,
      }}>
      <ThemedText type="subtitle" style={{ paddingLeft, paddingRight }}>
        Videos
      </ThemedText>
      {videos.length ? (
        <FlatList
          data={videos}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyExtractor={(video) => String(video.id)}
          // Lands on a tile edge rather than stopping halfway through one.
          snapToInterval={tileWidth + Spacing.three}
          snapToAlignment="start"
          decelerationRate="fast"
          contentContainerStyle={{ paddingLeft, paddingRight, gap: Spacing.three }}
          renderItem={({ item }) => (
            <VideoTile
              video={item}
              width={tileWidth}
              playing={playingId === item.id}
              onToggle={() => setPlayingId((id) => (id === item.id ? null : item.id))}
            />
          )}
        />
      ) : (
        <ThemedText themeColor="textSecondary" style={{ paddingLeft, paddingRight }}>
          {own ? 'You haven’t uploaded any videos yet.' : 'No videos yet.'}
        </ThemedText>
      )}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  footer: {
    alignItems: 'center',
    paddingTop: Spacing.five,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
  },
  retry: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.five,
  },
  pressed: {
    opacity: 0.7,
  },
});
