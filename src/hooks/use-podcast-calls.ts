import {
  createAgoraRtmClient,
  type MessageEvent,
  PresenceOptions,
  type RTMClient,
  RtmChannelType,
  RtmConfig,
  RtmMessageType,
} from 'agora-react-native-rtm';
import { useEffect, useRef, useState } from 'react';

import { getCallTokens } from '@/data/calls';
import {
  getAgoraUserId,
  getUsersByAgoraIds,
  type OnlinePerson,
  type UserSearchResult,
} from '@/data/users';

/** How long an unanswered invite rings before it's called off. */
const RingMs = 30_000;
/** How long a declined, missed or failed guest stays on screen before clearing. */
const ClearAfterMs = 4_000;
/**
 * The lobby the TV app signs in to, whose members are the people on skriin right now. We only
 * look at who's there (we don't join it), so the phone doesn't show as someone to call.
 */
const Lobby = 'skriin-lobby';
/** How often the online list is checked while the camera screen is open. */
const OnlinePollMs = 10_000;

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
  /** Not on right now: rung as soon as they are, while this screen is open. */
  | 'invited'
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
  /** People on skriin right now (the TV app's lobby), soonest seen first; null until checked. */
  const [online, setOnline] = useState<OnlinePerson[] | null>(null);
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

  const onlineRef = useRef(online);
  useEffect(() => {
    onlineRef.current = online;
  }, [online]);

  /** Who's in the lobby now, as people (in the order they're listed). */
  const checkOnline = async (rtm: RTMClient) => {
    try {
      const { occupants } = await rtm.presence.getOnlineUsers(
        Lobby,
        RtmChannelType.message,
        new PresenceOptions({ includeUserId: true, includeState: false })
      );
      const ids = occupants.flatMap((o) => {
        const id = Number(o.userId);
        return Number.isInteger(id) && id > 0 ? [id] : [];
      });
      const people = await getUsersByAgoraIds(ids.slice(0, 200));
      setOnline(people);
    } catch (e) {
      console.warn('Couldn’t check who’s online:', e);
      setOnline((current) => current ?? []);
    }
  };

  /** Rings one person who's been looked up, for RingMs, then calls it off. */
  const ring = async (guest: Pick<Guest, 'auth0UserId' | 'username'>, agoraUid: number) => {
    const rtm = client.current;
    if (!rtm || !myUid) return;
    update(guest.auth0UserId, { agoraUid, status: 'ringing' });
    const sent = await send(rtm, agoraUid, {
      type: 'CALL_INVITE',
      channel: channelName,
      from: String(myUid),
      media: 'video',
    });
    if (!sent) {
      finish(guest.auth0UserId, 'failed');
      return;
    }
    later(guest.auth0UserId, RingMs, () => {
      send(rtm, agoraUid, { type: 'CALL_CANCEL', channel: channelName, from: String(myUid) });
      finish(guest.auth0UserId, 'missed');
    });
  };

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
        void checkOnline(rtm);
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

  // The online list, kept fresh while the screen is open.
  useEffect(() => {
    if (!ready) return;
    const timer = setInterval(() => {
      if (client.current) void checkOnline(client.current);
    }, OnlinePollMs);
    return () => clearInterval(timer);
  }, [ready]);

  // Invited people who've just come on get rung.
  useEffect(() => {
    if (!online) return;
    for (const g of guestsRef.current) {
      if (g.status === 'invited' && g.agoraUid !== null && online.some((p) => p.agoraUserId === g.agoraUid)) {
        void ring(g, g.agoraUid);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ring reads refs only
  }, [online]);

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

  /**
   * Rings each of these people into the broadcast's channel. Anyone not on right now is
   * invited instead, and rung as soon as they come on (while this screen is open).
   */
  const call = async (people: UserSearchResult[]) => {
    if (!client.current || !myUid) return;
    // Someone who declined, missed or failed can be called again.
    const again = (g: Guest) => g.status === 'declined' || g.status === 'missed' || g.status === 'failed';
    const fresh = people.filter((p) => {
      const g = guestsRef.current.find((x) => x.auth0UserId === p.auth0UserId);
      return !g || again(g);
    });
    fresh.forEach((p) => clearTimer(p.auth0UserId));
    setGuests((current) => [
      ...current.filter((g) => !fresh.some((p) => p.auth0UserId === g.auth0UserId)),
      ...fresh.map((p) => ({ ...p, agoraUid: null, status: 'dialing' as const })),
    ]);

    await Promise.all(
      fresh.map(async (p) => {
        try {
          const agoraUid =
            onlineRef.current?.find((o) => o.auth0UserId === p.auth0UserId)?.agoraUserId ??
            (await getAgoraUserId(p.auth0UserId));
          if (!agoraUid) throw new Error(`${p.username} has no Agora user id`);
          const isOnline = !!onlineRef.current?.some((o) => o.agoraUserId === agoraUid);
          if (isOnline) await ring(p, agoraUid);
          else update(p.auth0UserId, { agoraUid, status: 'invited' });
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
    if (
      client.current &&
      myUid &&
      guest.agoraUid !== null &&
      (guest.status === 'ringing' || guest.status === 'connecting')
    ) {
      send(client.current, guest.agoraUid, { type: 'CALL_CANCEL', channel: channelName, from: String(myUid) });
    }
    setGuests((current) => current.filter((g) => g.auth0UserId !== auth0UserId));
  };

  return { ready, online, guests, call, cancel };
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
