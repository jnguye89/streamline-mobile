import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useAuth0 } from 'react-native-auth0';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountMenu } from '@/components/profile/account-menu';
import { MyVideos } from '@/components/profile/my-videos';
import { ProfileColors } from '@/components/profile/profile-colors';
import { MyChannelTab } from '@/components/profile/my-channel';
import { MyLiveTab } from '@/components/profile/my-live';
import { MyPosterTab } from '@/components/profile/my-poster';
import {
  backWidth,
  ProfileHeader,
  ProfileHeaderHeight,
  type ProfileTab,
} from '@/components/profile/profile-header';
import { useProfileMargins } from '@/components/profile/profile-grid';
import { SubscriptionModal } from '@/components/profile/subscription-modal';
import { FollowingModal } from '@/components/profile/following-modal';
import { BlockedUsersModal } from '@/components/profile/blocked-users-modal';
import { VideoOverlay } from '@/components/profile/video-overlay';
import { isDefaultAuth0Avatar } from '@/data/users';
import type { Vod } from '@/data/videos';
import { useChangePhoto } from '@/hooks/use-change-photo';
import { useUsername } from '@/hooks/use-user-profile';

/**
 * The signed-in user's own profile: their videos and who can watch each, their channel, with
 * their account behind their name. The phone's version of streamline-ui's /profile.
 */
export default function MyProfileScreen() {
  const { user } = useAuth0();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { left, right } = useProfileMargins();
  // Your Streamline username — what everyone else sees — falling back to Auth0's profile.
  const username = useUsername(user?.sub ?? null);
  const name = username ?? user?.nickname ?? user?.name ?? null;
  const { changePhoto, uploading, uploaded } = useChangePhoto(user?.sub ?? null);
  const [playing, setPlaying] = useState<Vod | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [subscriptionOpen, setSubscriptionOpen] = useState(false);
  const [followingOpen, setFollowingOpen] = useState(false);
  const [blockedOpen, setBlockedOpen] = useState(false);
  const [tab, setTab] = useState<ProfileTab>('videos');

  if (!user) {
    return (
      <View style={[styles.screen, styles.centered]}>
        <StatusBar style="light" />
        <Text style={styles.message}>Sign in to see your videos.</Text>
        <Pressable accessibilityRole="button" onPress={() => router.replace('/')} hitSlop={12}>
          <Text style={styles.link}>Back to Watch</Text>
        </Pressable>
      </View>
    );
  }

  const photo = uploaded ?? (user.picture && !isDefaultAuth0Avatar(user.picture) ? user.picture : null);
  const menuTop = insets.top + ProfileHeaderHeight;

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <ProfileHeader
        width={width - left - right}
        top={insets.top}
        left={left}
        right={right}
        userId={user.sub}
        name={name}
        photo={photo}
        tab={tab}
        onTab={setTab}
        own={{ uploadingPhoto: uploading, menuOpen, onMenu: () => setMenuOpen(true) }}
      />
      {tab === 'videos' ? (
        <MyVideos userId={user.sub} left={left} right={right} onPlay={setPlaying} />
      ) : tab === 'channel' ? (
        <MyChannelTab userId={user.sub} left={left} right={right} />
      ) : tab === 'poster' ? (
        <MyPosterTab left={left} right={right} />
      ) : (
        <MyLiveTab left={left} right={right} />
      )}
      {menuOpen && (
        <AccountMenu
          userId={user.sub}
          top={menuTop}
          left={left + backWidth(width - left - right)}
          maxHeight={height - menuTop - Math.max(insets.bottom, 8)}
          onChangePhoto={changePhoto}
          onSubscription={() => setSubscriptionOpen(true)}
          onFollowing={() => setFollowingOpen(true)}
          onBlockedUsers={() => setBlockedOpen(true)}
          onClose={() => setMenuOpen(false)}
        />
      )}
      <SubscriptionModal
        visible={subscriptionOpen}
        name={name ?? 'Subscription'}
        onClose={() => setSubscriptionOpen(false)}
      />
      <FollowingModal visible={followingOpen} onClose={() => setFollowingOpen(false)} />
      <BlockedUsersModal visible={blockedOpen} onClose={() => setBlockedOpen(false)} />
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
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  message: {
    color: ProfileColors.secondary,
    fontSize: 16,
  },
  link: {
    color: ProfileColors.text,
    fontSize: 15,
    fontWeight: '600',
  },
});
