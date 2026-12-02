import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useAuth0 } from "react-native-auth0";

import { GoLiveButton } from "@/components/go-live-button";
import { ModeButton } from "@/components/mode-button";
import { ProfileButton } from "@/components/profile-button";
import { useIntroDone } from "@/components/rotate-intro";
import { ThemedText } from "@/components/themed-text";
import { StoreButton } from "@/components/watch/store-button";
import {
  BarsHiddenContext,
  useWatchStage,
} from "@/components/watch/watch-layout";
import { WatchPager } from "@/components/watch/watch-pager";
import { Spacing } from "@/constants/theme";
import { useWatchFeed } from "@/hooks/use-watch-feed";

export default function WatchScreen() {
  // Wait for Auth0 to restore a saved session first, so the very first feed request already
  // carries the viewer's token and comes back with their likes.
  const { isLoading: authLoading } = useAuth0();
  // Theater and stacked have their own controls (see stage-chrome); only phones keep the bars.
  const { layout } = useWatchStage();

  return (
    <BarsHiddenContext.Provider value={layout !== "bars"}>
      <View style={styles.screen}>
        <StatusBar hidden />

        {authLoading ? (
          <View style={styles.centered}>
            <ActivityIndicator color="#ffffff" size="large" />
          </View>
        ) : (
          <WatchFeed />
        )}

        <GoLiveButton />
        <ModeButton to="yap" />
        <ProfileButton />
        <StoreButton />
      </View>
    </BarsHiddenContext.Provider>
  );
}

function WatchFeed() {
  const feed = useWatchFeed();
  const { openVideo } = feed;

  // Set by a shared link to one video (see app/+native-intent.tsx). Cleared once handled, so
  // the same link opened again later still lands on its video.
  const { video } = useLocalSearchParams<{ video?: string }>();
  useEffect(() => {
    if (!video) return;
    if (/^\d+$/.test(video)) openVideo(Number(video));
    router.setParams({ video: undefined });
  }, [video, openVideo]);
  // The feed stays mounted under pushed screens; stop playback (and leave live channels) there.
  // It also waits behind the rotate-to-start intro, loading but silent.
  const introDone = useIntroDone();
  const focused = useIsFocused() && introDone;

  return (
    <>
      {feed.current ? (
        <WatchPager
          current={feed.current}
          previousItem={feed.previousItem}
          nextItem={feed.nextItem}
          onNext={feed.next}
          onPrevious={feed.previous}
          onUpdateVod={feed.updateCurrentVod}
          onSeekChannel={feed.seekChannel}
          onHideItem={feed.hideItem}
          onHideUser={feed.hideUser}
          focused={focused}
          upcoming={feed.upcoming}
          onPick={feed.goTo}
        />
      ) : (
        <View style={styles.centered}>
          {feed.status === "loading" && (
            <ActivityIndicator color="#ffffff" size="large" />
          )}
          {feed.status === "empty" && (
            <ThemedText style={styles.message}>
              Nothing to watch yet.
            </ThemedText>
          )}
          {feed.status === "error" && (
            <>
              <ThemedText style={styles.message}>
                Couldn&apos;t load videos.
              </ThemedText>
              <Pressable
                accessibilityRole="button"
                onPress={feed.retry}
                style={({ pressed }) => [
                  styles.retry,
                  pressed && styles.pressed,
                ]}
              >
                <ThemedText type="smallBold" style={styles.message}>
                  Try again
                </ThemedText>
              </Pressable>
            </>
          )}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#000000",
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.three,
  },
  message: {
    color: "#ffffff",
  },
  retry: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.five,
    backgroundColor: "rgba(255,255,255,0.15)",
  },
  pressed: {
    opacity: 0.7,
  },
});
