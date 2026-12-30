import { useKeepAwake } from 'expo-keep-awake';
import { router, Stack } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { StatusBar } from 'expo-status-bar';
import { type ComponentProps, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GuestTiles } from '@/components/broadcast/guest-tiles';
import { CallSheet } from '@/components/broadcast/call-sheet';
import { PodcastStage } from '@/components/broadcast/podcast-stage';
import { AudienceIcon, StreamAudienceOptions } from '@/components/live-audience';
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
import type { StreamAudience } from '@/data/live-settings';
import { useBroadcast } from '@/hooks/use-broadcast';
import { useLiveSettings } from '@/hooks/use-live-settings';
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
  // Who can watch this live: your profile's Live tab choice to start with, changed here for this
  // live only. Until it loads, nothing is sent and the API uses the saved choice anyway.
  const { audience: saved } = useLiveSettings();
  const [chosen, setChosen] = useState<StreamAudience | null>(null);
  const audience: StreamAudience | null = chosen ?? saved;
  const shownAudience = StreamAudienceOptions.find((o) => o.value === (audience ?? 'free'))!;
  const isPrivate = audience === 'private';

  // A private live goes nowhere else.
  const selected = isPrivate ? [] : available.filter((p) => !disabled.includes(p));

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

  // Recording is a private live: nothing listed or restreamed, saved to your Videos as Private.
  const [recording, setRecording] = useState(false);
  const goLive = () => {
    setRecording(false);
    void broadcast.goLive(selected, audience ?? undefined);
  };
  const record = () => {
    setRecording(true);
    void broadcast.goLive([], 'private');
  };
  const isRecording = isLive && recording;

  // Podcast guests: called from the call sheet, then rung into this broadcast's channel.
  const [showPeople, setShowPeople] = useState<'call' | 'invite' | null>(null);
  const calls = usePodcastCalls({
    session: broadcast.session,
    channelName: broadcast.channelName,
    remoteUids: broadcast.remoteUids,
  });
  // Send and receive video from the first ring until the last guest leaves (not for an invite
  // that's waiting for someone to come on).
  const { setCallActive } = broadcast;
  const callActive = calls.guests.some((g) => g.status !== 'invited');
  useEffect(() => {
    setCallActive(callActive);
  }, [callActive, setCallActive]);

  // Labels for guests on the stage; guests still being rung wait in the tiles on the right.
  const guestNames = new Map(
    calls.guests.filter((g) => g.agoraUid !== null).map((g) => [g.agoraUid!, g.username])
  );
  const waitingGuests = calls.guests.filter((g) => g.status !== 'joined');

  const end = async () => {
    const wasRecording = recording;
    setRecording(false);
    const filename = await broadcast.end();
    if (!filename) return;
    Alert.alert(
      'Nice work.',
      wasRecording
        ? 'Your recording has been saved to your profile as Private. Enhance it for clearer sound and a steadier picture?'
        : 'Your stream has been saved to your profile. Enhance it for clearer sound and a steadier picture?',
      [
        { text: 'No thanks', style: 'cancel' },
        {
          text: 'Enhance video',
          onPress: () => {
            processRecording(filename)
              .then(() =>
                Alert.alert(
                  'Enhancing started',
                  'This can take a few minutes. The enhanced video will be on your profile when it’s ready.'
                )
              )
              .catch((e) => {
                console.warn('Couldn’t start enhancing:', e);
                Alert.alert('Couldn’t start enhancing', 'Please try again later.');
              });
          },
        },
      ]
    );
  };

  // Leaving for Watch goes back to it; leaving for Yap swaps the camera for Yap, so going
  // back from Yap lands on Watch. Only offered while not live (see below).
  const leave = (to: 'watch' | 'yap') => (to === 'yap' ? router.replace('/yap') : router.back());

  const busy = phase === 'preparing' || phase === 'starting' || phase === 'ending';

  const togglePip = () => {
    if (broadcast.togglePip()) return;
    Alert.alert(
      'Picture in picture isn’t available',
      Platform.OS === 'ios'
        ? 'It needs an iPhone that can use both cameras at once (iPhone XR, XS or later).'
        : 'It isn’t available on this phone yet.'
    );
  };
  // Which camera fills the frame (in picture in picture, the other is in the corner).
  const mainFront = broadcast.pip && broadcast.pipSwapped ? !broadcast.frontCamera : broadcast.frontCamera;
  const cameraLabel = mainFront ? 'Front camera' : 'Back camera';

  return (
    <View style={styles.screen}>
      {/* No swiping away mid-stream; the close button asks first. */}
      <Stack.Screen options={{ gestureEnabled: !isLive && phase !== 'starting' }} />
      <StatusBar hidden />

      {/* The video, between the left bar (Watch, Yap) and the right bar (people, cameras, mic). */}
      <View style={styles.frame}>
        {phase !== 'failed' && (
          <PodcastStage
            ready={broadcast.session !== null}
            guestUids={broadcast.remoteUids}
            names={guestNames}
            pip={broadcast.pip}
          />
        )}

        <View
          pointerEvents="box-none"
          style={[
            styles.overlay,
            {
              paddingTop: insets.top + Spacing.three,
              paddingBottom: insets.bottom + Spacing.three,
            },
          ]}>
          <View style={styles.topRow} pointerEvents="box-none">
            {isLive && broadcast.liveSince && (
              <LiveBadge since={broadcast.liveSince} recording={isRecording} />
            )}
            <View style={styles.spacer} />
            {RestreamTargets.filter((t) => available.includes(t.platform)).map((target) => {
              const status = broadcast.restreams.find((r) => r.platform === target.platform)?.status;
              const on = isLive
                ? status === 'active' || status === 'starting'
                : !isPrivate && !disabled.includes(target.platform);
              const locked = isLive || busy || isPrivate;
              return (
                <Pressable
                  key={target.platform}
                  accessibilityRole="switch"
                  accessibilityLabel={`Restream to ${target.label}`}
                  accessibilityState={{ checked: on, disabled: locked }}
                  disabled={locked}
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
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${cameraLabel}. Swap cameras`}
                onPress={broadcast.switchCamera}
                style={({ pressed }) => [styles.cameraLabel, pressed && styles.pressed]}>
                <ThemedText type="smallBold" style={styles.onVideo}>
                  {cameraLabel}
                </ThemedText>
              </Pressable>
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

          {phase !== 'failed' && !isLive && phase !== 'ending' && (
            <View style={styles.audience} pointerEvents="box-none">
              <View style={styles.caption}>
                <ThemedText type="smallBold" style={styles.captionText}>
                  <ThemedText type="smallBold" style={styles.captionLead}>
                    {shownAudience.caption[0]}
                  </ThemedText>
                  {'  '}
                  {shownAudience.caption[1]}
                </ThemedText>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.audienceScroll}
                contentContainerStyle={styles.audienceChips}
                accessibilityRole="radiogroup"
                accessibilityLabel="Who can watch">
                {StreamAudienceOptions.map((option) => {
                  const on = option.value === shownAudience.value;
                  const color = on ? '#111111' : '#ffffff';
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="radio"
                      accessibilityLabel={option.price ? `${option.label}, ${option.price}` : option.label}
                      accessibilityState={{ checked: on, disabled: busy }}
                      disabled={busy}
                      onPress={() => setChosen(option.value)}
                      style={({ pressed }) => [
                        styles.audienceChip,
                        on && styles.audienceChipOn,
                        pressed && styles.pressed,
                      ]}>
                      <AudienceIcon option={option} color={color} size={18} />
                      <ThemedText type="smallBold" style={{ color }}>
                        {option.label}
                      </ThemedText>
                      {option.price && (
                        <ThemedText type="small" style={on ? styles.priceOn : styles.price}>
                          {option.price}
                        </ThemedText>
                      )}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {phase !== 'failed' && (
            <View style={styles.actions} pointerEvents="box-none">
              {!isLive && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Record. Saved to your profile as Private, without going live"
                  disabled={busy}
                  onPress={record}
                  style={({ pressed }) => [
                    styles.mainButton,
                    styles.sideButton,
                    busy && styles.disabled,
                    pressed && styles.pressed,
                  ]}>
                  {phase === 'starting' && recording ? (
                    <ActivityIndicator color="#ffffff" />
                  ) : (
                    <>
                      <View style={styles.recordDot} />
                      <ThemedText type="smallBold" style={styles.onVideo}>
                        Record
                      </ThemedText>
                    </>
                  )}
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isRecording ? 'Stop recording' : isLive ? 'End stream' : 'Go live'}
                disabled={busy}
                onPress={isLive ? end : goLive}
                style={({ pressed }) => [
                  styles.mainButton,
                  isLive ? styles.endButton : styles.liveButton,
                  busy && styles.disabled,
                  pressed && styles.pressed,
                ]}>
                {(phase === 'starting' && !recording) || phase === 'ending' ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <ThemedText type="smallBold" style={styles.onVideo}>
                    {isRecording ? 'Stop' : isLive ? 'End' : 'Go live'}
                  </ThemedText>
                )}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Call someone"
                onPress={() => setShowPeople('call')}
                style={({ pressed }) => [styles.mainButton, styles.sideButton, pressed && styles.pressed]}>
                <SymbolView name={{ ios: 'phone', android: 'call', web: 'call' }} tintColor="#ffffff" size={18} />
                <ThemedText type="smallBold" style={styles.onVideo}>
                  Call
                </ThemedText>
              </Pressable>
            </View>
          )}
        </View>

        {waitingGuests.length > 0 && (
          <View
            pointerEvents="box-none"
            style={[styles.guests, { top: insets.top + Spacing.three + 40, right: Spacing.three }]}>
            <GuestTiles guests={waitingGuests} onCancel={calls.cancel} />
          </View>
        )}
      </View>

      {/* The camera screen has no close button: Watch does that job. Hidden while live (and
          while starting or ending), back once the stream has ended. */}
      {!isLive && phase !== 'starting' && phase !== 'ending' && (
        <>
          <ModeButton to="watch" row={1} onPress={() => leave('watch')} />
          <ModeButton to="yap" row={2} onPress={() => leave('yap')} />
        </>
      )}

      {/* The right bar, outside the video: people and picture in picture at the top, the mic
          and swapping cameras at the bottom. */}
      <View
        pointerEvents="box-none"
        style={[
          styles.rightBar,
          { paddingTop: insets.top + Spacing.three, paddingBottom: insets.bottom + Spacing.three },
        ]}>
        <View style={styles.barGroup}>
          <IconButton
            icon="person_add"
            label="Invite people"
            onPress={() => setShowPeople('invite')}
            disabled={phase === 'failed'}
          />
          <SymbolButton
            symbol={{ ios: 'pip', android: 'picture_in_picture', web: 'picture_in_picture' }}
            label={broadcast.pip ? 'Turn off picture in picture' : 'Picture in picture: front and back cameras'}
            inverted={broadcast.pip}
            onPress={togglePip}
            disabled={phase === 'failed' || phase === 'preparing'}
          />
        </View>
        <View style={styles.barGroup}>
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
            label={broadcast.pip ? 'Swap cameras: which one is big' : 'Swap cameras'}
            onPress={broadcast.switchCamera}
            disabled={phase === 'failed'}
          />
        </View>
      </View>

      {showPeople && (
        <CallSheet
          mode={showPeople}
          online={calls.online}
          guests={calls.guests}
          canCall={calls.ready}
          live={isLive}
          onCall={(person) => void calls.call([person])}
          onCancel={calls.cancel}
          onClose={() => setShowPeople(null)}
        />
      )}
    </View>
  );
}

function LiveBadge({ since, recording }: { since: number; recording: boolean }) {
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
        {recording ? 'REC' : 'LIVE'} · {elapsed}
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

const IconSeat = 52;

/** A 26 pt icon on a 48 pt round seat. */
type SymbolButtonProps = Omit<IconButtonProps, 'icon'> & {
  symbol: ComponentProps<typeof SymbolView>['name'];
};

/** A round seat with an SF Symbol, where skriin has no icon of its own yet. */
function SymbolButton({ symbol, label, onPress, disabled, inverted }: SymbolButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: inverted, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconButton,
        inverted && styles.iconButtonInverted,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}>
      <SymbolView
        name={symbol}
        tintColor={inverted ? '#17181C' : '#ffffff'}
        size={24}
      />
    </Pressable>
  );
}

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
  frame: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: SideBarWidth,
    right: SideBarWidth,
    overflow: 'hidden',
    backgroundColor: '#17181C',
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    paddingHorizontal: Spacing.three,
    justifyContent: 'space-between',
  },
  rightBar: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: SideBarWidth,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  barGroup: {
    gap: Spacing.three,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  audience: {
    marginTop: 'auto',
    marginBottom: Spacing.three,
    alignItems: 'center',
    gap: Spacing.two,
  },
  caption: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + Spacing.half,
    borderRadius: Spacing.five,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  captionText: {
    color: 'rgba(255,255,255,0.85)',
    fontWeight: '500',
  },
  captionLead: {
    color: '#F5C451',
  },
  audienceScroll: {
    flexGrow: 0,
    alignSelf: 'stretch',
  },
  audienceChips: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: Spacing.two,
  },
  audienceChip: {
    height: 40,
    paddingHorizontal: Spacing.three,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  audienceChipOn: {
    borderColor: '#ffffff',
    backgroundColor: '#ffffff',
  },
  price: {
    color: 'rgba(255,255,255,0.65)',
  },
  priceOn: {
    color: 'rgba(0,0,0,0.6)',
  },
  spacer: {
    flex: 1,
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
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: '#1c1c1f',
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
  actions: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  sideButton: {
    flexDirection: 'row',
    gap: Spacing.two,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  sideButtonOn: {
    borderColor: '#ffffff',
    backgroundColor: '#ffffff',
  },
  recordDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: LikeColor,
  },
  onWhite: {
    color: '#111111',
  },
  cameraLabel: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + Spacing.half,
    borderRadius: Spacing.five,
    backgroundColor: 'rgba(0,0,0,0.55)',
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
