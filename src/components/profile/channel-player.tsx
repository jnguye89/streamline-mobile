import { useEventListener } from 'expo';
import { useIsFocused } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProfileColors } from '@/components/profile/profile-colors';
import { ProfileButton } from '@/components/profile/profile-grid';
import { SkriinIcon } from '@/components/skriin-icon';
import { type Channel, getUserChannel } from '@/data/channels';
import type { Vod } from '@/data/videos';

type ChannelPlayerProps = {
  userId: string;
  /** Their name, for when there's nothing to play. */
  name: string;
  left: number;
  right: number;
  /** A subscribers-only channel you don't subscribe to was tapped. */
  onSubscribe: () => void;
};

/**
 * Someone's channel on their profile: its videos back to back, starting over after the last one
 * however long it is. Nothing plays while another screen covers the profile.
 */
export function ChannelPlayer({ userId, name, left, right, onSubscribe }: ChannelPlayerProps) {
  const insets = useSafeAreaInsets();
  // undefined while loading, null when they have no channel on.
  const [channel, setChannel] = useState<Channel | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [position, setPosition] = useState(0);
  // Videos in a row that wouldn't play; once every one has failed, stop trying.
  const failures = useRef(0);
  const [broken, setBroken] = useState(false);
  const focused = useIsFocused();

  useEffect(() => {
    let cancelled = false;
    getUserChannel(userId)
      .then((loaded) => {
        if (!cancelled) setChannel(loaded);
      })
      .catch((e) => {
        console.warn('Failed to load channel:', e);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, attempt]);

  const frame = [styles.page, { paddingLeft: left, paddingRight: right, paddingBottom: Math.max(insets.bottom, 12) }];

  if (failed) {
    return (
      <View style={[frame, styles.centered]}>
        <Text style={styles.message}>Couldn’t load this channel.</Text>
        <ProfileButton
          label="Try again"
          onPress={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        />
      </View>
    );
  }
  if (channel === undefined) {
    return (
      <View style={[frame, styles.centered]}>
        <ActivityIndicator color="#ffffff" size="large" />
      </View>
    );
  }
  if (channel === null) {
    return (
      <View style={[frame, styles.centered]}>
        <Text style={styles.message}>{name} doesn’t have a channel on yet.</Text>
      </View>
    );
  }
  if (channel.locked) {
    return (
      <View style={[frame, styles.centered]}>
        <SkriinIcon name="lock" size={28} />
        <Text style={styles.message}>{name}’s channel is for subscribers.</Text>
        <ProfileButton label="Subscribe to watch" onPress={onSubscribe} />
      </View>
    );
  }

  const count = channel.videos.length;
  const at = position % count;
  const next = () => setPosition((p) => (p + 1) % count);
  const onError = () => {
    failures.current += 1;
    if (failures.current >= count) setBroken(true);
    else next();
  };

  return (
    <View style={frame}>
      <View style={styles.stage}>
        {broken ? (
          <View style={styles.centered}>
            <Text style={styles.message}>This channel couldn’t be played.</Text>
          </View>
        ) : (
          // Keyed by video, so each one gets a fresh player.
          <ChannelVideo
            key={`${channel.videos[at].id}`}
            video={channel.videos[at]}
            alone={count === 1}
            playing={focused}
            onEnded={next}
            onPlaying={() => {
              failures.current = 0;
            }}
            onError={onError}
          />
        )}
      </View>
      <View
        style={styles.caption}
        accessible
        accessibilityLabel={`${name}'s channel, video ${at + 1} of ${count}, loops`}>
        <SkriinIcon name="loop" size={15} />
        <Text style={styles.captionText}>Channel</Text>
        <Text style={styles.captionSub}>
          {at + 1} of {count}
        </Text>
      </View>
    </View>
  );
}

type ChannelVideoProps = {
  video: Vod;
  /** The only video: it just loops on its own. */
  alone: boolean;
  playing: boolean;
  onEnded: () => void;
  onPlaying: () => void;
  onError: () => void;
};

function ChannelVideo({ video, alone, playing, onEnded, onPlaying, onError }: ChannelVideoProps) {
  const player = useVideoPlayer(video.src, (p) => {
    p.loop = alone;
  });

  useEffect(() => {
    if (playing) player.play();
    else player.pause();
  }, [player, playing]);

  useEventListener(player, 'playToEnd', onEnded);
  useEventListener(player, 'playingChange', ({ isPlaying }) => {
    if (isPlaying) onPlaying();
  });
  useEventListener(player, 'statusChange', ({ status, error }) => {
    if (status !== 'error') return;
    console.warn('Failed to play channel video:', error?.message);
    onError();
  });

  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="contain"
      fullscreenOptions={{ enable: false }}
    />
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    gap: 10,
  },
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
    textAlign: 'center',
  },
  stage: {
    flex: 1,
    borderRadius: 14,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  caption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  captionText: {
    color: ProfileColors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  captionSub: {
    color: ProfileColors.secondary,
    fontSize: 13,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
});
