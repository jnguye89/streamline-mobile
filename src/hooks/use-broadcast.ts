import { useEffect, useRef, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import {
  ChannelProfileType,
  ClientRoleType,
  type IRtcEngine,
  type IRtcEngineEventHandler,
  LocalVideoStreamState,
  OrientationMode,
} from 'react-native-agora';

import {
  prepareStream,
  publishStream,
  type RestreamPlatform,
  type RestreamStatus,
  sendHeartbeat,
  unpublishStream,
  updateStreamLayout,
} from '@/data/streams';
import { getAgoraEngine } from '@/lib/agora-engine';
import { announceLive, announceStopped, disconnectRoomEvents } from '@/lib/room-events';

const HEARTBEAT_MS = 10_000;
/** Joins and leaves within this window go to the restreams as one layout change. */
const LAYOUT_DEBOUNCE_MS = 500;

export type BroadcastPhase = 'preparing' | 'ready' | 'starting' | 'live' | 'ending' | 'failed';

/**
 * Broadcasting from the phone's camera — the mobile counterpart of streamline-ui's stream page
 * (StreamComponent + RtcStreamService). While mounted, the camera previews and the app sits in
 * its own channel as host without publishing; goLive() starts sending, end() stops. Leaving
 * the screen while live ends the stream. Native only.
 */
export function useBroadcast() {
  const [channelName] = useState(() => `host-${Math.random().toString(36).slice(2, 15)}`);
  const [phase, setPhase] = useState<BroadcastPhase>('preparing');
  const [error, setError] = useState<string | null>(null);
  const [liveSince, setLiveSince] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [restreams, setRestreams] = useState<
    { platform: RestreamPlatform; status: RestreamStatus; error?: string }[]
  >([]);
  const [attempt, setAttempt] = useState(0);
  // Podcast guests: who's in the channel with us, and our own ids for calling them in.
  const [session, setSession] = useState<{ appId: string; agoraUid: number } | null>(null);
  const [remoteUids, setRemoteUids] = useState<number[]>([]);

  const engine = useRef<IRtcEngine | null>(null);
  const live = useRef(false);
  const onCall = useRef(false);
  /** The guest line-up the restreams last heard about, to send only real changes. */
  const sentLayout = useRef<string | null>(null);
  const heartbeat = useRef<ReturnType<typeof setInterval> | null>(null);

  /**
   * Camera and mic go out while live or while guests are on a call (they need to see and hear
   * us before the stream starts); guests are only received during a call.
   */
  const applyMedia = (rtc: IRtcEngine) => {
    const send = live.current || onCall.current;
    rtc.updateChannelMediaOptions({
      publishCameraTrack: send,
      publishMicrophoneTrack: send,
      autoSubscribeAudio: onCall.current,
      autoSubscribeVideo: onCall.current,
    });
  };

  const stopHeartbeat = () => {
    if (heartbeat.current) clearInterval(heartbeat.current);
    heartbeat.current = null;
  };

  useEffect(() => {
    let cancelled = false;
    const handler: IRtcEngineEventHandler = {
      onJoinChannelSuccess: (connection) => {
        if (connection.channelId === channelName && !cancelled) setPhase('ready');
      },
      onUserJoined: (connection, remoteUid) => {
        if (connection.channelId !== channelName || cancelled) return;
        setRemoteUids((uids) => (uids.includes(remoteUid) ? uids : [...uids, remoteUid]));
      },
      onUserOffline: (connection, remoteUid) => {
        if (connection.channelId !== channelName || cancelled) return;
        setRemoteUids((uids) => uids.filter((uid) => uid !== remoteUid));
      },
      onError: (err, msg) => console.warn('Agora error:', err, msg),
      // Why our own preview might not draw: capture failing, permissions, the camera in use.
      // A black preview with this warning is the camera, not the screen: e.g. reason 8 (no
      // camera, as on the iOS Simulator), 3 (another app has it) or 2 (no permission).
      onLocalVideoStateChanged: (source, state, reason) => {
        if (state === LocalVideoStreamState.LocalVideoStreamStateFailed) {
          console.warn('Camera failed:', { source, reason });
        }
      },
    };

    (async () => {
      try {
        if (Platform.OS === 'android') {
          const granted = await PermissionsAndroid.requestMultiple([
            PermissionsAndroid.PERMISSIONS.CAMERA,
            PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          ]);
          if (Object.values(granted).some((g) => g !== PermissionsAndroid.RESULTS.GRANTED)) {
            throw new Error('Camera and microphone access are needed to go live.');
          }
        }

        const token = await prepareStream(channelName);
        if (cancelled) return;

        const rtc = getAgoraEngine(token.appId);
        engine.current = rtc;
        rtc.registerEventHandler(handler);
        // The app is landscape-only, so send landscape video at the web page's target size.
        rtc.setVideoEncoderConfiguration({
          dimensions: { width: 1920, height: 1080 },
          frameRate: 30,
          orientationMode: OrientationMode.OrientationModeFixedLandscape,
        });
        rtc.startPreview();
        // Only now can camera views draw: a RtcSurfaceView hands itself to the engine once, on
        // mount, and if the engine didn't exist yet (nothing watched live before coming here)
        // that's silently dropped for good. The stage waits for this before mounting them.
        setSession({ appId: token.appId, agoraUid: token.agoraUid });
        const result = rtc.joinChannel(token.rtcToken, channelName, token.agoraUid, {
          clientRoleType: ClientRoleType.ClientRoleBroadcaster,
          channelProfile: ChannelProfileType.ChannelProfileLiveBroadcasting,
          // Joined but silent until goLive(), like the web page's join-then-publish.
          publishCameraTrack: false,
          publishMicrophoneTrack: false,
          autoSubscribeAudio: false,
          autoSubscribeVideo: false,
        });
        if (result < 0) throw new Error(`joinChannel failed with ${result}`);
      } catch (e) {
        console.warn('Couldn’t prepare the stream:', e);
        if (!cancelled) {
          setError(
            e instanceof Error && e.message.includes('Camera')
              ? e.message
              : 'The stream couldn’t be prepared. Check your connection and try again.'
          );
          setPhase('failed');
        }
      }
    })();

    return () => {
      cancelled = true;
      stopHeartbeat();
      onCall.current = false;
      setRemoteUids([]);
      setSession(null);
      if (live.current) {
        live.current = false;
        unpublishStream(channelName).catch((e) => console.warn('Couldn’t end the stream:', e));
        // Give the notice a moment to go out before the socket closes.
        void announceStopped(channelName).then(() => setTimeout(disconnectRoomEvents, 2_000));
      } else {
        disconnectRoomEvents();
      }
      const rtc = engine.current;
      if (rtc) {
        rtc.unregisterEventHandler(handler);
        rtc.updateChannelMediaOptions({ publishCameraTrack: false, publishMicrophoneTrack: false });
        rtc.stopPreview();
        rtc.leaveChannel();
        rtc.muteLocalAudioStream(false);
      }
      engine.current = null;
    };
  }, [channelName, attempt]);

  // Guests coming and going while live: re-tile the restreams to match this screen.
  useEffect(() => {
    if (phase !== 'live') return;
    const lineup = remoteUids.join(',');
    if (lineup === sentLayout.current) return;
    const timer = setTimeout(() => {
      sentLayout.current = lineup;
      updateStreamLayout(channelName, remoteUids).catch((e) => {
        sentLayout.current = null; // Try again on the next change.
        console.warn('Couldn’t update the stream layout:', e);
      });
    }, LAYOUT_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [phase, remoteUids, channelName]);

  const retry = () => {
    setError(null);
    setPhase('preparing');
    setAttempt((n) => n + 1);
  };

  const goLive = async (platforms: RestreamPlatform[]) => {
    const rtc = engine.current;
    if (!rtc || phase !== 'ready') return;
    setPhase('starting');
    setError(null);
    try {
      live.current = true;
      applyMedia(rtc);
      const response = await publishStream(channelName, platforms, remoteUids);
      sentLayout.current = remoteUids.join(',');
      // Podcast guests (and anyone else on the call) see that they're now being streamed.
      void announceLive(channelName);
      setRestreams(response.multistream ?? []);
      setLiveSince(Date.now());
      setPhase('live');

      const beat = () =>
        sendHeartbeat(channelName).catch((e) => console.warn('Stream heartbeat failed:', e));
      void beat();
      heartbeat.current = setInterval(beat, HEARTBEAT_MS);
    } catch (e) {
      console.warn('Going live failed:', e);
      live.current = false;
      applyMedia(rtc);
      setError('Going live failed. Check your connection and try again.');
      setPhase('ready');
    }
  };

  /** Stops the stream. Resolves with the recording's file name, if one was made. */
  const end = async (): Promise<string | undefined> => {
    const rtc = engine.current;
    if (!live.current) return undefined;
    setPhase('ending');
    stopHeartbeat();
    live.current = false;
    sentLayout.current = null;
    if (rtc) applyMedia(rtc);
    void announceStopped(channelName);
    setLiveSince(null);
    setRestreams([]);
    try {
      const { filename } = await unpublishStream(channelName);
      return filename;
    } catch (e) {
      console.warn('Couldn’t end the stream cleanly:', e);
      setError('The stream stopped here, but the server didn’t confirm it ended.');
      return undefined;
    } finally {
      setPhase('ready');
    }
  };

  /** Turns call mode on while anyone is invited or in the channel, off once they've all gone. */
  const setCallActive = (active: boolean) => {
    if (onCall.current === active) return;
    onCall.current = active;
    if (engine.current) applyMedia(engine.current);
  };

  const switchCamera = () => engine.current?.switchCamera();

  const toggleMute = () => {
    const next = !muted;
    engine.current?.muteLocalAudioStream(next);
    setMuted(next);
  };

  return {
    channelName,
    session,
    remoteUids,
    setCallActive,
    phase,
    error,
    liveSince,
    muted,
    restreams,
    goLive,
    end,
    retry,
    switchCamera,
    toggleMute,
  };
}
