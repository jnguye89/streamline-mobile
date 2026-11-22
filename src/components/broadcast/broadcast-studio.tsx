import { useKeepAwake } from 'expo-keep-awake';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GuestTiles } from '@/components/broadcast/guest-tiles';
import { PeoplePicker } from '@/components/broadcast/people-picker';
import { PodcastStage } from '@/components/broadcast/podcast-stage';
import { ModeButton } from '@/components/mode-button';
import { SkriinIcon, type SkriinIconName } from '@/components/skriin-icon';
import { ThemedText } from '@/components/themed-text';
import { SideBarWidth } from '@/components/watch/side-bars';
import { OnVideoShadow } from '@/components/user-mark';
import { LikeColor } from '@/components/watch/heart-burst';
import { Spacing } from '@/constants/theme';
import {
  getRestreamChoices,
  setRestreamEnabled,
  processRecording,
  type RestreamPlatform,
  RestreamTargets,
} from '@/data/streams';
import type { UserSearchResult } from '@/data/users';
import { useBroadcast } from '@/hooks/use-broadcast';
import { usePodcastCalls } from '@/hooks/use-podcast-calls';

/**
 * Going live from the phone camera, like streamline-ui's stream page minus capture cards,
 * game audio and overlays. Native only (see broadcast-studio.web.tsx).
 */
export function BroadcastStudio() {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const broadcast = useBroadcast();
  const { phase } = broadcast;
  const isLive = phase === 'live';

  // Restreams: everything with a saved key, on or off as saved on the account (shared with the TV).
  const [available, setAvailable] = useState<RestreamPlatform[]>([]);
  const [disabled, setDisabled] = useState<RestreamPlatform[]>([]);
  useEffect(() => {
    let cancelled = false;
    getRestreamChoices()
      .then(({ available, off }) => {
        if (cancelled) return;
        setAvailable(available);
        setDisabled(off);
      })
      .catch((e) => console.warn('Couldn’t load restream targets:', e));
    return () => {
      cancelled = true;
    };
  }, []);
  const selected = available.filter((p) => !disabled.includes(p));

  // Shown at once and saved on the account; put back if saving fails.
  const toggleRestream = (platform: RestreamPlatform) => {
    const on = disabled.includes(platform);
    const flip = (turnOn: boolean) =>
      setDisabled((current) => (turnOn ? current.filter((p) => p !== platform) : [...current, platform]));
    flip(on);
    setRestreamEnabled(platform, on).catch((e) => {
      console.warn('Couldn’t save the restream choice:', e);
      flip(!on);
      Alert.alert('Couldn’t switch that', 'Check your connection and try again.');
    });
  };

  const goLive = () => broadcast.goLive(selected);

  // Podcast guests: picked in the people search, then rung into this broadcast's channel.
  const [showPeople, setShowPeople] = useState(false);
  const [picked, setPicked] = useState<UserSearchResult[]>([]);
  const calls = usePodcastCalls({
    session: broadcast.session,
    channelName: broadcast.channelName,
    remoteUids: broadcast.remoteUids,
  });
  // Send and receive video while anyone's invited, from the first ring until the last leaves.
  const { setCallActive } = broadcast;
  const callActive = calls.guests.length > 0;
  useEffect(() => {
    setCallActive(callActive);
  }, [callActive, setCallActive]);

  // Labels for guests on the stage; guests still being rung wait in the tiles on the right.
  const guestNames = new Map(
    calls.guests.filter((g) => g.agoraUid !== null).map((g) => [g.agoraUid!, g.username])
  );
  const waitingGuests = calls.guests.filter((g) => g.status !== 'joined');

  const callPicked = () => {
    void calls.call(picked);
    setPicked([]);
    setShowPeople(false);
  };

  const end = async () => {
    const filename = await broadcast.end();
    if (!filename) return;
    Alert.alert('Nice work.', 'Your stream has been saved to your profile. Process the video?', [
      { text: 'No thanks', style: 'cancel' },
      {
        text: 'Process video',
        onPress: () => {
          processRecording(filename)
            .then(() =>
              Alert.alert(
                'Processing started',
                'This can take a few minutes. The video will show up in your profile when ready.'
              )
            )
            .catch((e) => {
              console.warn('Couldn’t start processing:', e);
              Alert.alert('Couldn’t start processing', 'Please try again later.');
            });
        },
      },
    ]);
  };

  // Leaving for Watch goes back to it; leaving for Yap swaps the camera for Yap, so going
  // back from Yap lands on Watch. Only offered while not live (see below).
  const leave = (to: 'watch' | 'yap') => (to === 'yap' ? router.replace('/yap') : router.back());

  const busy = phase === 'preparing' || phase === 'starting' || phase === 'ending';

  return (
    <View style={styles.screen}>
      {/* No swiping away mid-stream; the close button asks first. */}
      <Stack.Screen options={{ gestureEnabled: !isLive && phase !== 'starting' }} />
      <StatusBar hidden />

      {phase !== 'failed' && (
        <PodcastStage
          ready={broadcast.session !== null}
          guestUids={broadcast.remoteUids}
          names={guestNames}
        />
      )}

      <View
        pointerEvents="box-none"
        style={[
          styles.overlay,
          {
            paddingTop: insets.top + Spacing.three,
            paddingBottom: insets.bottom + Spacing.three,
            paddingLeft: insets.left + Spacing.three,
            paddingRight: insets.right + Spacing.three,
          },
        ]}>
        {/* Clear of the Watch and Yap buttons in the left bar. */}
        <View style={[styles.topRow, { paddingLeft: Math.max(0, SideBarWidth - insets.left - Spacing.three) }]} pointerEvents="box-none">
          {isLive && broadcast.liveSince && <LiveBadge since={broadcast.liveSince} />}
          <View style={styles.spacer} />
          {RestreamTargets.filter((t) => available.includes(t.platform)).map((target) => {
            const status = broadcast.restreams.find((r) => r.platform === target.platform)?.status;
            const on = isLive ? status === 'active' || status === 'starting' : !disabled.includes(target.platform);
            return (
              <Pressable
                key={target.platform}
                accessibilityRole="switch"
                accessibilityLabel={`Restream to ${target.label}`}
                accessibilityState={{ checked: on, disabled: isLive || busy }}
                disabled={isLive || busy}
                onPress={() => toggleRestream(target.platform)}
                style={[styles.chip, on ? styles.chipOn : styles.chipOff, status === 'error' && styles.chipError]}>
                <ThemedText type="smallBold" style={styles.onVideo}>
                  {target.label}
                  {status === 'error' ? ' — failed' : ''}
                </ThemedText>
              </Pressable>
            );
          })}
          {phase !== 'failed' && (
            <IconButton
              icon="person_add"
              inverted={showPeople}
              label="Invite people to a podcast"
              onPress={() => setShowPeople((open) => !open)}
            />
          )}
        </View>

        <View style={styles.center} pointerEvents="box-none">
          {phase === 'preparing' && <ActivityIndicator color="#ffffff" size="large" />}
          {broadcast.error && (
            <ThemedText style={[styles.onVideo, styles.error]}>{broadcast.error}</ThemedText>
          )}
          {phase === 'failed' && (
            <Pressable
              accessibilityRole="button"
              onPress={broadcast.retry}
              style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}>
              <ThemedText type="smallBold" style={styles.onVideo}>
                Try again
              </ThemedText>
            </Pressable>
          )}
        </View>

        <View style={styles.bottomRow} pointerEvents="box-none">
          <View style={styles.spacer} />
          {phase !== 'failed' && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isLive ? 'End stream' : 'Go live'}
              disabled={busy}
              onPress={isLive ? end : goLive}
              style={({ pressed }) => [
                styles.mainButton,
                isLive ? styles.endButton : styles.liveButton,
                busy && styles.disabled,
                pressed && styles.pressed,
              ]}>
              {phase === 'starting' || phase === 'ending' ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <ThemedText type="smallBold" style={styles.onVideo}>
                  {isLive ? 'End' : 'Go live'}
                </ThemedText>
              )}
            </Pressable>
          )}
          <View style={[styles.spacer, styles.sideControls]} pointerEvents="box-none">
            <IconButton
              icon={broadcast.muted ? 'mic_off' : 'mic'}
              // Muted: a white seat with a dark icon, so it reads at a glance.
              inverted={broadcast.muted}
              label={broadcast.muted ? 'Unmute microphone' : 'Mute microphone'}
              onPress={broadcast.toggleMute}
              disabled={phase === 'failed'}
            />
            <IconButton
              icon="flip_camera"
              label="Switch camera"
              onPress={broadcast.switchCamera}
              disabled={phase === 'failed'}
            />
          </View>
        </View>
      </View>

      {/* The camera screen has no close button: Watch does that job. Hidden while live (and
          while starting or ending), back once the stream has ended. */}
      {!isLive && phase !== 'starting' && phase !== 'ending' && (
        <>
          <ModeButton to="watch" row={1} onPress={() => leave('watch')} />
          <ModeButton to="yap" row={2} onPress={() => leave('yap')} />
        </>
      )}

      {waitingGuests.length > 0 && (
        <View
          pointerEvents="box-none"
          style={[
            styles.guests,
            { top: insets.top + Spacing.three + IconSeat + Spacing.two, right: insets.right + Spacing.three },
          ]}>
          <GuestTiles guests={waitingGuests} onCancel={calls.cancel} />
        </View>
      )}

      {showPeople && (
        <PeoplePicker
          top={insets.top + Spacing.three}
          right={insets.right + Spacing.three + IconSeat + Spacing.two}
          selected={picked}
          onChangeSelected={setPicked}
          inCall={calls.guests.map((g) => g.auth0UserId)}
          canCall={calls.ready}
          onCall={callPicked}
          onClose={() => setShowPeople(false)}
        />
      )}
    </View>
  );
}

function LiveBadge({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((now - since) / 1000));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, '0');
  const elapsed = h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;

  return (
    <View style={styles.liveBadge}>
      <ThemedText type="smallBold" style={styles.onVideo}>
        LIVE · {elapsed}
      </ThemedText>
    </View>
  );
}

type IconButtonProps = {
  icon: SkriinIconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** White seat, dark icon. */
  inverted?: boolean;
};

const IconSeat = 48;

/** A 26 pt icon on a 48 pt round seat. */
function IconButton({ icon, label, onPress, disabled, inverted }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconButton,
        inverted && styles.iconButtonInverted,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}>
      <SkriinIcon name={icon} size={26} color={inverted ? '#17181C' : '#ffffff'} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#000000',
  },
  guests: {
    position: 'absolute',
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'space-between',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  spacer: {
    flex: 1,
  },
  sideControls: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.two,
  },
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.six,
  },
  error: {
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 4,
  },
  iconButton: {
    width: IconSeat,
    height: IconSeat,
    borderRadius: IconSeat / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  iconButtonInverted: {
    backgroundColor: '#ffffff',
  },
  liveBadge: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderRadius: Spacing.one,
    backgroundColor: LikeColor,
  },
  chip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + Spacing.half,
    borderRadius: Spacing.five,
    borderWidth: 1,
    ...OnVideoShadow,
  },
  chipOn: {
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderColor: '#ffffff',
  },
  chipOff: {
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderColor: 'rgba(255,255,255,0.35)',
  },
  chipError: {
    borderColor: LikeColor,
  },
  mainButton: {
    minWidth: 140,
    height: 52,
    paddingHorizontal: Spacing.four,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveButton: {
    backgroundColor: LikeColor,
  },
  endButton: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  secondaryButton: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.five,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  onVideo: {
    color: '#ffffff',
  },
  disabled: {
    opacity: 0.4,
  },
  pressed: {
    opacity: 0.7,
  },
});
