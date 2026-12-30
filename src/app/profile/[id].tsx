import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useAuth0 } from 'react-native-auth0';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChannelPlayer } from '@/components/profile/channel-player';
import { ProfileColors } from '@/components/profile/profile-colors';
import { ProfileGrid, ProfileVideosWaiting, useProfileMargins } from '@/components/profile/profile-grid';
import { ProfileHeader, type ProfileTab } from '@/components/profile/profile-header';
import { VideoCard } from '@/components/profile/video-card';
import { VideoOverlay } from '@/components/profile/video-overlay';
import { VisitorPanel } from '@/components/profile/visitor-panel';
import { blockUser, getBlockedUsers, unblockUser } from '@/data/moderation';
import { formatPrice } from '@/data/subscription';
import type { Vod } from '@/data/videos';
import { useCreatorSubscription } from '@/hooks/use-creator-subscription';
import { useFollow } from '@/hooks/use-follow';
import { useProfileVideos } from '@/hooks/use-profile-videos';
import { useUserProfile } from '@/hooks/use-user-profile';

/**
 * Another user's profile — their name, videos and channel (looping) — like streamline-ui's /profile/:id. Opened
 * from the video being watched. `id` is their Auth0 user id. Signed in, you can follow them,
 * subscribe to them (through Stripe), and block or unblock them; blocked, their videos stay hidden.
 */
export default function UserProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth0();
  if (user?.sub === id) return <Redirect href="/profile" />;
  return <VisitedProfile key={id} id={id} />;
}

function VisitedProfile({ id }: { id: string }) {
  const { user } = useAuth0();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { left, right } = useProfileMargins();
  const profile = useUserProfile(id);
  const username = profile?.username ?? null;
  const list = useProfileVideos(id, user?.sub ?? null);
  const [playing, setPlaying] = useState<Vod | null>(null);
  const [tab, setTab] = useState<ProfileTab>('videos');
  const follow = useFollow(id, user?.sub ?? null);
  const canBlock = !!user;
  // Bumped once you subscribe, so the channel loads again, unlocked.
  const [channelKey, setChannelKey] = useState(0);
  const subscription = useCreatorSubscription(id, !!user, () => {
    list.refresh();
    setChannelKey((n) => n + 1);
  });

  // Unknown until the block list loads; the Block button waits for it.
  const [blocked, setBlocked] = useState<boolean | null>(null);
  useEffect(() => {
    if (!canBlock) return;
    let cancelled = false;
    getBlockedUsers()
      .then((users) => {
        if (!cancelled) setBlocked(users.some((u) => u.auth0UserId === id));
      })
      .catch((e) => console.warn('Couldn’t load blocked users:', e));
    return () => {
      cancelled = true;
    };
  }, [canBlock, id]);

  const name = username ?? 'this user';
  const toggleBlock = () => {
    if (blocked) {
      unblockUser(id)
        .then(() => {
          setBlocked(false);
          // Blocking ended any following, so what's on screen may be out of date.
          follow.reload();
          list.refresh();
        })
        .catch((e) => {
          console.warn('Unblock failed:', e);
          Alert.alert('Couldn’t unblock', 'Please check your connection and try again.');
        });
      return;
    }
    Alert.alert(`Block ${name}?`, 'You won’t see their videos or live streams.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Block',
        style: 'destructive',
        onPress: () =>
          blockUser(id)
            .then(() => {
              setBlocked(true);
              // Their videos are on the screen underneath; the feed drops them on its next page.
              router.back();
            })
            .catch((e) => {
              console.warn('Block failed:', e);
              Alert.alert('Couldn’t block', 'Please check your connection and try again.');
            }),
      },
    ]);
  };

  const videos = blocked ? [] : list.videos;

  /** A locked video or channel was tapped: say why, and offer to subscribe when they can. */
  const askToSubscribe = () => {
    const title = 'Subscribers only';
    if (!user) return Alert.alert(title, `Sign in and subscribe to ${name} to watch this.`);
    const { state } = subscription;
    if (state.kind === 'failed') {
      subscription.reload();
      return Alert.alert(title, 'Couldn’t check your subscription. Try again in a moment.');
    }
    if (state.kind === 'gone') return Alert.alert(title, 'This account no longer exists.');
    if (state.kind !== 'ready') return Alert.alert(title, `Only ${name}’s subscribers can watch this.`);
    const { subscription: sub } = state;
    if (sub.subscribed) return list.refresh();
    if (!sub.available) return Alert.alert(title, `${name} isn’t taking subscribers yet.`);
    Alert.alert(title, `Subscribe to ${name} for ${formatPrice(sub.priceCents)}/mo to watch this.`, [
      { text: 'Not now', style: 'cancel' },
      { text: 'Subscribe', onPress: () => void subscription.subscribe() },
    ]);
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <ProfileHeader
        width={width - left - right}
        top={insets.top}
        left={left}
        right={right}
        userId={id}
        name={username}
        photo={profile?.picture ?? null}
        tab={tab}
        onTab={setTab}
      />
      {tab === 'channel' ? (
        blocked ? (
          <View style={styles.centered}>
            <Text style={styles.message}>You blocked {name}.</Text>
          </View>
        ) : (
          <ChannelPlayer
            // Loaded again once you subscribe, or once sign-in arrives after the app starts.
            key={`${channelKey}:${user?.sub ?? ''}`}
            userId={id}
            name={name}
            left={left}
            right={right}
            onSubscribe={askToSubscribe}
          />
        )
      ) : videos ? (
        <ProfileGrid
          left={left}
          right={right}
          videos={videos}
          list={list}
          empty={blocked ? `You blocked ${name}.` : 'No videos yet.'}
          renderCard={(video, cardWidth) => (
            <VideoCard
              video={video}
              width={cardWidth}
              viewer
              onPress={() => (video.locked ? askToSubscribe() : setPlaying(video))}
            />
          )}
          panelHeight={250}
          panel={
            <VisitorPanel
              userId={id}
              name={username}
              photo={profile?.picture ?? null}
              videoCount={videos.length}
              blocked={canBlock ? blocked : null}
              onToggleBlock={toggleBlock}
              signedIn={!!user}
              follow={follow.state}
              onToggleFollow={follow.toggle}
              onReloadFollow={follow.reload}
              subscription={user ? subscription.state : null}
              onSubscribe={subscription.subscribe}
              onManageSubscription={subscription.manage}
              onReloadSubscription={subscription.reload}
            />
          }
        />
      ) : (
        <ProfileVideosWaiting list={list} />
      )}
      {playing && <VideoOverlay video={playing} onClose={() => setPlaying(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: ProfileColors.background,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: {
    color: ProfileColors.secondary,
    fontSize: 15,
    fontWeight: '500',
  },
});
