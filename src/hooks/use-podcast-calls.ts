import {
  createAgoraRtmClient,
  type MessageEvent,
  type RTMClient,
  RtmConfig,
  RtmMessageType,
} from 'agora-react-native-rtm';
import { useEffect, useRef, useState } from 'react';

import { getCallTokens } from '@/data/calls';
import { getAgoraUserId, type UserSearchResult } from '@/data/users';

/** How long an unanswered invite rings before it's called off. */
const RingMs = 30_000;
/** How long a declined, missed or failed guest stays on screen before clearing. */
const ClearAfterMs = 4_000;

/**
 * Call signaling, as streamline-ui's RtmService sends it: JSON strings published to each
 * person's own `user:<agoraUserId>` RTM channel. Kept identical so web and mobile can ring
 * each other.
 */
type Signal =
  | { type: 'CALL_INVITE'; channel: string; from: string; media: 'audio' | 'video' }
  | { type: 'CALL_CANCEL'; channel: string; from: string }
  | { type: 'CALL_ACCEPT'; channel: string; from: string; media: 'audio' | 'video' }
  | { type: 'CALL_DECLINE'; channel: string; from: string; reason?: string };

export type GuestStatus =
  /** Looking up who to ring. */
  | 'dialing'
  | 'ringing'
  /** Said yes; joining the channel. */
  | 'connecting'
  | 'joined'
  | 'declined'
  | 'missed'
  | 'failed';

export type Guest = {
  auth0UserId: string;
  username: string;
  agoraUid: number | null;
  status: GuestStatus;
};

type Options = {
  /** The broadcast's Agora app and our own Agora uid, once the channel is set up. */
  session: { appId: string; agoraUid: number } | null;
  /** The broadcast's channel, which guests are invited into. */
  channelName: string;
  /** Agora uids currently in the channel with us. */
  remoteUids: number[];
};

/**
 * Ringing people into the broadcast as podcast guests — the caller side of streamline-ui's
 * podcast page (CallOrchestratorService + RtmService). Signs in to Agora RTM while mounted.
 * Native only.
 */
export function usePodcastCalls({ session, channelName, remoteUids }: Options) {
  const [guests, setGuests] = useState<Guest[]>([]);
  const [ready, setReady] = useState(false);
  const client = useRef<RTMClient | null>(null);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const update = (auth0UserId: string, change: Partial<Guest>) =>
    setGuests((current) => current.map((g) => (g.auth0UserId === auth0UserId ? { ...g, ...change } : g)));

  const clearTimer = (auth0UserId: string) => {
    const timer = timers.current.get(auth0UserId);
    if (timer) clearTimeout(timer);
    timers.current.delete(auth0UserId);
  };

  const later = (auth0UserId: string, ms: number, run: () => void) => {
    clearTimer(auth0UserId);
    timers.current.set(
      auth0UserId,
      setTimeout(() => {
        timers.current.delete(auth0UserId);
        run();
      }, ms)
    );
  };

  /** Shows a final status for a moment, then takes them off the list. */
  const finish = (auth0UserId: string, status: GuestStatus) => {
    update(auth0UserId, { status });
    later(auth0UserId, ClearAfterMs, () =>
      setGuests((current) => current.filter((g) => g.auth0UserId !== auth0UserId))
    );
  };

  // Latest guests for the RTM listener, which is set up once.
  const guestsRef = useRef(guests);
  useEffect(() => {
    guestsRef.current = guests;
  }, [guests]);

  const appId = session?.appId;
  const myUid = session?.agoraUid;

  // RTM sign-in: our own user channel is where accepts and declines come back.
  useEffect(() => {
    if (!appId || !myUid) return;
    let cancelled = false;
    const rtm = createAgoraRtmClient(new RtmConfig({ appId, userId: String(myUid) }));
    const inbox = `user:${myUid}`;

    const onMessage = (event: MessageEvent) => {
      if (event.channelName !== inbox || typeof event.message !== 'string') return;
      let signal: Signal;
      try {
        signal = JSON.parse(event.message);
      } catch {
        return; // Not call signaling.
      }
      if (signal.channel !== channelName) return;
      const guest = guestsRef.current.find((g) => g.agoraUid !== null && String(g.agoraUid) === signal.from);
      if (!guest) return;
      if (signal.type === 'CALL_ACCEPT') {
        clearTimer(guest.auth0UserId);
        // Checked against the latest state, not guestsRef: if they've already turned up in
        // the channel, a late accept mustn't put them back to "joining".
        setGuests((current) =>
          current.map((g) =>
            g.auth0UserId === guest.auth0UserId && (g.status === 'dialing' || g.status === 'ringing')
              ? { ...g, status: 'connecting' }
              : g
          )
        );
      } else if (signal.type === 'CALL_DECLINE') {
        clearTimer(guest.auth0UserId);
        finish(guest.auth0UserId, 'declined');
      }
    };

    (async () => {
      try {
        const { rtmToken } = await getCallTokens(myUid, 'presence');
        if (cancelled) return;
        rtm.addEventListener('message', onMessage);
        await rtm.login({ token: rtmToken });
        await rtm.subscribe(inbox, { withMessage: true, withPresence: false });
        if (cancelled) return;
        client.current = rtm;
        setReady(true);
      } catch (e) {
        console.warn('Couldn’t connect for calls:', e);
      }
    })();

    const pending = timers.current;
    return () => {
      cancelled = true;
      client.current = null;
      setReady(false);
      pending.forEach(clearTimeout);
      pending.clear();
      // Call off anyone still ringing: leaving the screen ends the call.
      for (const g of guestsRef.current) {
        if (g.agoraUid !== null && (g.status === 'ringing' || g.status === 'connecting')) {
          send(rtm, g.agoraUid, { type: 'CALL_CANCEL', channel: channelName, from: String(myUid) });
        }
      }
      rtm.removeEventListener('message', onMessage);
      rtm
        .logout()
        .catch(() => {})
        .finally(() => rtm.release());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one sign-in per session
  }, [appId, myUid, channelName]);

  // Who's actually in the channel decides "joined"; dropping out after joining clears them.
  useEffect(() => {
    for (const g of guestsRef.current) {
      if (g.agoraUid === null) continue;
      const here = remoteUids.includes(g.agoraUid);
      if (here && g.status !== 'joined') {
        clearTimer(g.auth0UserId);
        update(g.auth0UserId, { status: 'joined' });
      } else if (!here && g.status === 'joined') {
        setGuests((current) => current.filter((x) => x.auth0UserId !== g.auth0UserId));
      }
    }
  }, [remoteUids]);

  /** Rings each of these people into the broadcast's channel. */
  const call = async (people: UserSearchResult[]) => {
    const rtm = client.current;
    if (!rtm || !myUid) return;
    const fresh = people.filter((p) => !guestsRef.current.some((g) => g.auth0UserId === p.auth0UserId));
    setGuests((current) => [
      ...current,
      ...fresh.map((p) => ({ ...p, agoraUid: null, status: 'dialing' as const })),
    ]);

    await Promise.all(
      fresh.map(async (p) => {
        try {
          const agoraUid = await getAgoraUserId(p.auth0UserId);
          if (!agoraUid) throw new Error(`${p.username} has no Agora user id`);
          update(p.auth0UserId, { agoraUid, status: 'ringing' });
          const sent = await send(rtm, agoraUid, {
            type: 'CALL_INVITE',
            channel: channelName,
            from: String(myUid),
            media: 'video',
          });
          if (!sent) throw new Error('The invite didn’t go through');
          later(p.auth0UserId, RingMs, () => {
            send(rtm, agoraUid, { type: 'CALL_CANCEL', channel: channelName, from: String(myUid) });
            finish(p.auth0UserId, 'missed');
          });
        } catch (e) {
          console.warn(`Couldn’t call ${p.username}:`, e);
          finish(p.auth0UserId, 'failed');
        }
      })
    );
  };

  /** Stops ringing someone, or takes a finished guest off the list. */
  const cancel = (auth0UserId: string) => {
    const guest = guestsRef.current.find((g) => g.auth0UserId === auth0UserId);
    if (!guest) return;
    clearTimer(auth0UserId);
    if (client.current && myUid && guest.agoraUid !== null && guest.status !== 'joined') {
      send(client.current, guest.agoraUid, { type: 'CALL_CANCEL', channel: channelName, from: String(myUid) });
    }
    setGuests((current) => current.filter((g) => g.auth0UserId !== auth0UserId));
  };

  return { ready, guests, call, cancel };
}

/**
 * Publishes a signal to someone's user channel, as a string message: the web ignores binary
 * ones (RTM's default). Resolves with whether it went out.
 */
function send(rtm: RTMClient, agoraUid: number, signal: Signal): Promise<boolean> {
  return rtm
    .publish(`user:${agoraUid}`, JSON.stringify(signal), { messageType: RtmMessageType.string })
    .then(() => true)
    .catch((e) => {
      console.warn(`Couldn’t send ${signal.type}:`, e);
      return false;
    });
}
