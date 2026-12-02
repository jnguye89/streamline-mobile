import { useCallback, useEffect, useReducer, useRef } from 'react';

import { type Channel, getChannels } from '@/data/channels';
import { getLiveStreams, type LiveStream } from '@/data/live-streams';
import { getVideo, getVideos, type Vod } from '@/data/videos';

const PAGE_SIZE = 20;
// Fetch the next page once the viewer is this close to the end of what's loaded.
const PREFETCH_THRESHOLD = 5;
// Same cadence as streamline-ui; the API drops a stream 15s after its last heartbeat.
const LIVE_POLL_MS = 15_000;
// How many items "Up next" lists.
const UP_NEXT_COUNT = 10;
// Channels go in among the videos: one after the 2nd video of each run of this many.
const CHANNEL_EVERY = 6;
const CHANNEL_AFTER = 2;

export type FeedItem =
  | { type: 'vod'; video: Vod }
  | { type: 'live'; stream: LiveStream }
  /** A channel, playing the video at `position`. */
  | { type: 'channel'; channel: Channel; position: number };

type FeedStatus = 'loading' | 'ready' | 'empty' | 'error';

/** Stable identity across polls and pages; VOD and live ids come from different tables. */
export function feedItemKey(item: FeedItem): string {
  switch (item.type) {
    case 'vod':
      return `vod:${item.video.id}`;
    case 'live':
      return `live:${item.stream.id}`;
    case 'channel':
      return `channel:${item.channel.id}`;
  }
}

/** The video on screen for this item: the video, or the one the channel is on; null for live. */
export function feedItemVideo(item: FeedItem): Vod | null {
  if (item.type === 'vod') return item.video;
  if (item.type === 'channel') return item.channel.videos[item.position] ?? item.channel.videos[0];
  return null;
}

type State = {
  items: FeedItem[];
  index: number;
  vodState: 'loading' | 'loaded' | 'error';
  // The feed is held back until the first VOD page and the first live check have both come
  // back, so a stream that's already live can be the first thing on screen.
  pendingVods: Vod[] | null;
  pendingLives: LiveStream[] | null;
  // Channels still to place among the videos; null until the first check comes back.
  channels: Channel[] | null;
  // How many videos have gone in, to space the channels out.
  vodCount: number;
  started: boolean;
  // A shared link's video being fetched; the first screen waits for it, so it's what opens.
  linkLoading: boolean;
  pendingLink: Vod | null;
};

type Action =
  | { type: 'vodsLoaded'; vods: Vod[] }
  | { type: 'vodsFailed' }
  | { type: 'vodsRetry' }
  | { type: 'livesPolled'; lives: LiveStream[] }
  | { type: 'channelsLoaded'; channels: Channel[] }
  | { type: 'channelSeek'; key: string; position: number }
  | { type: 'linkRequested' }
  | { type: 'linkLoaded'; video: Vod | null }
  | { type: 'next' }
  | { type: 'previous' }
  | { type: 'goTo'; key: string }
  | { type: 'updateCurrentVod'; patch: Partial<Vod> }
  | { type: 'hide'; matches: (item: FeedItem) => boolean };

const initialState: State = {
  items: [],
  index: 0,
  vodState: 'loading',
  pendingVods: null,
  pendingLives: null,
  channels: null,
  vodCount: 0,
  started: false,
  linkLoading: false,
  pendingLink: null,
};

const vodItem = (video: Vod): FeedItem => ({ type: 'vod', video });
const liveItem = (stream: LiveStream): FeedItem => ({ type: 'live', stream });
const channelItem = (channel: Channel): FeedItem => ({ type: 'channel', channel, position: 0 });

/** Videos as feed items, with the waiting channels spaced out among them. */
function withChannels(state: State, vods: Vod[]): { items: FeedItem[]; channels: Channel[]; vodCount: number } {
  const channels = (state.channels ?? []).slice();
  let vodCount = state.vodCount;
  const items: FeedItem[] = [];
  for (const vod of vods) {
    items.push(vodItem(vod));
    vodCount++;
    if (vodCount % CHANNEL_EVERY === CHANNEL_AFTER && channels.length) {
      items.push(channelItem(channels.shift()!));
    }
  }
  return { items, channels, vodCount };
}

function maybeStart(state: State): State {
  if (state.started || state.linkLoading) return state;
  if (state.vodState === 'loading' || state.pendingLives === null || state.channels === null) {
    return state;
  }
  const link = state.pendingLink;
  const vods = withChannels(
    state,
    (state.pendingVods ?? []).filter((v) => v.id !== link?.id)
  );
  return {
    ...state,
    started: true,
    items: [...(link ? [vodItem(link)] : []), ...state.pendingLives.map(liveItem), ...vods.items],
    channels: vods.channels,
    vodCount: vods.vodCount,
    index: 0,
    pendingVods: null,
    pendingLives: null,
    pendingLink: null,
  };
}

/** Puts a shared link's video on screen now; what was playing comes next. */
function openLinked(state: State, video: Vod): State {
  const key = feedItemKey(vodItem(video));
  const { items: kept, index } = hideItems(state, (item) => feedItemKey(item) === key);
  return {
    ...state,
    items: [...kept.slice(0, index), vodItem(video), ...kept.slice(index)],
    index,
  };
}

/** The user whose video or stream this is. */
export function feedItemOwner(item: FeedItem): string | null {
  switch (item.type) {
    case 'vod':
      return item.video.user;
    case 'live':
      return item.stream.userId;
    case 'channel':
      return item.channel.user;
  }
}

/**
 * Removes matching items. If the current one goes, whatever followed it takes its place.
 */
function hideItems(state: State, matches: (item: FeedItem) => boolean): State {
  const removedBefore = state.items.slice(0, state.index).filter(matches).length;
  const kept = state.items.filter((item) => !matches(item));
  if (kept.length === state.items.length) return state;
  let index = Math.max(0, state.index - removedBefore);
  if (index >= kept.length) index = 0;
  return { ...state, items: kept, index };
}

/**
 * Drops streams that have ended and slots newly live ones in right after the current item,
 * so the very next swipe lands on them.
 */
function mergeLives(state: State, lives: LiveStream[]): State {
  const liveKeys = new Set(lives.map((s) => feedItemKey(liveItem(s))));
  const isEnded = (item: FeedItem) => item.type === 'live' && !liveKeys.has(feedItemKey(item));

  const { items: kept, index } = hideItems(state, isEnded);

  const present = new Set(kept.map(feedItemKey));
  const fresh = lives.filter((s) => !present.has(feedItemKey(liveItem(s)))).map(liveItem);
  if (fresh.length === 0 && kept.length === state.items.length) return state;

  const insertAt = kept.length ? index + 1 : 0;
  return {
    ...state,
    items: [...kept.slice(0, insertAt), ...fresh, ...kept.slice(insertAt)],
    index,
  };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'vodsLoaded': {
      if (!state.started) {
        return maybeStart({
          ...state,
          vodState: 'loaded',
          pendingVods: [...(state.pendingVods ?? []), ...action.vods],
        });
      }
      const vods = withChannels(state, action.vods);
      return {
        ...state,
        vodState: 'loaded',
        items: [...state.items, ...vods.items],
        channels: vods.channels,
        vodCount: vods.vodCount,
      };
    }
    case 'vodsFailed':
      return maybeStart({ ...state, vodState: state.vodState === 'loaded' ? 'loaded' : 'error' });
    case 'vodsRetry':
      return { ...state, vodState: state.vodState === 'error' ? 'loading' : state.vodState };
    case 'livesPolled':
      if (!state.started) return maybeStart({ ...state, pendingLives: action.lives });
      return mergeLives(state, action.lives);
    case 'channelsLoaded':
      return maybeStart({ ...state, channels: action.channels });
    case 'channelSeek': {
      const at = state.items.findIndex((item) => feedItemKey(item) === action.key);
      const item = state.items[at];
      if (item?.type !== 'channel' || item.position === action.position) return state;
      const items = state.items.slice();
      items[at] = { ...item, position: action.position };
      return { ...state, items };
    }
    case 'linkRequested':
      return { ...state, linkLoading: true };
    case 'linkLoaded': {
      const loaded = { ...state, linkLoading: false };
      if (!state.started) return maybeStart({ ...loaded, pendingLink: action.video });
      return action.video ? openLinked(loaded, action.video) : loaded;
    }
    case 'next':
      if (!state.items.length) return state;
      return { ...state, index: (state.index + 1) % state.items.length };
    case 'previous':
      return { ...state, index: Math.max(0, state.index - 1) };
    case 'goTo': {
      const index = state.items.findIndex((item) => feedItemKey(item) === action.key);
      return index < 0 ? state : { ...state, index };
    }
    case 'hide':
      return hideItems(state, action.matches);
    case 'updateCurrentVod': {
      const current = state.items[state.index];
      const items = state.items.slice();
      if (current?.type === 'vod') {
        items[state.index] = vodItem({ ...current.video, ...action.patch });
      } else if (current?.type === 'channel') {
        const videos = current.channel.videos.slice();
        const at = Math.min(current.position, videos.length - 1);
        videos[at] = { ...videos[at], ...action.patch };
        items[state.index] = { ...current, channel: { ...current.channel, videos } };
      } else {
        return state;
      }
      return { ...state, items };
    }
  }
}

/**
 * Endlessly-advancing watch feed of live streams and paged VODs — the mobile counterpart of
 * streamline-ui's WatchComponent playlist (live$ + loadMoreVods / next / previous), plus
 * `openVideo` for shared links.
 */
export function useWatchFeed() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const { items, index } = state;

  const loading = useRef(false);
  const exhausted = useRef(false);
  const seenVodIds = useRef(new Set<number>());

  const loadMore = useCallback(async () => {
    if (loading.current || exhausted.current) return;
    loading.current = true;
    try {
      const page = await getVideos(PAGE_SIZE);
      const fresh = page.filter((v) => !seenVodIds.current.has(v.id));
      // The feed is server-randomized and recycles once it runs dry, so a page with
      // nothing new means everything has been loaded.
      if (fresh.length === 0) exhausted.current = true;
      fresh.forEach((v) => seenVodIds.current.add(v.id));
      dispatch({ type: 'vodsLoaded', vods: fresh });
    } catch (e) {
      console.warn('Failed to load videos:', e);
      dispatch({ type: 'vodsFailed' });
    } finally {
      loading.current = false;
    }
  }, []);

  useEffect(() => {
    void loadMore();
  }, [loadMore]);

  /** A shared link (see app/+native-intent.tsx): fetch that one video and put it on screen. */
  const openVideo = useCallback((id: number) => {
    dispatch({ type: 'linkRequested' });
    getVideo(id)
      .catch((e) => {
        console.warn('Failed to load the linked video:', e);
        return null;
      })
      .then((video) => {
        if (video) seenVodIds.current.add(video.id);
        dispatch({ type: 'linkLoaded', video });
      });
  }, []);

  // Channels to put among the videos. A failure only means none this time.
  useEffect(() => {
    let cancelled = false;
    getChannels()
      .catch((e) => {
        console.warn('Failed to load channels:', e);
        return [];
      })
      .then((channels) => {
        if (!cancelled) dispatch({ type: 'channelsLoaded', channels });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let checkedOnce = false;
    const poll = async () => {
      try {
        const lives = await getLiveStreams();
        if (!cancelled) dispatch({ type: 'livesPolled', lives });
      } catch (e) {
        console.warn('Failed to check for live streams:', e);
        // Don't hold the first screen hostage to the live check, but don't treat a blip
        // later on as every stream having ended either.
        if (!cancelled && !checkedOnce) dispatch({ type: 'livesPolled', lives: [] });
      }
      checkedOnce = true;
    };
    void poll();
    const timer = setInterval(poll, LIVE_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const next = useCallback(() => {
    if (index >= items.length - PREFETCH_THRESHOLD) void loadMore();
    dispatch({ type: 'next' });
  }, [index, items.length, loadMore]);

  const previous = useCallback(() => dispatch({ type: 'previous' }), []);

  /** Jumps straight to an item further along (picked from "Up next"). */
  const goTo = useCallback(
    (key: string) => {
      const target = items.findIndex((item) => feedItemKey(item) === key);
      if (target >= items.length - PREFETCH_THRESHOLD) void loadMore();
      dispatch({ type: 'goTo', key });
    },
    [items, loadMore]
  );

  const retry = useCallback(() => {
    exhausted.current = false;
    dispatch({ type: 'vodsRetry' });
    void loadMore();
  }, [loadMore]);

  const updateCurrentVod = useCallback(
    (patch: Partial<Vod>) => dispatch({ type: 'updateCurrentVod', patch }),
    []
  );

  /** Moves a channel on to another of its videos. */
  const seekChannel = useCallback(
    (key: string, position: number) => dispatch({ type: 'channelSeek', key, position }),
    []
  );

  /** Takes a reported video or stream out of the feed. */
  const hideItem = useCallback(
    (key: string) => dispatch({ type: 'hide', matches: (item) => feedItemKey(item) === key }),
    []
  );

  /** Takes everything from a blocked user out of the feed. */
  const hideUser = useCallback(
    (userId: string) => dispatch({ type: 'hide', matches: (item) => feedItemOwner(item) === userId }),
    []
  );

  const status: FeedStatus = items.length
    ? 'ready'
    : !state.started || state.vodState === 'loading'
      ? 'loading'
      : state.vodState === 'error'
        ? 'error'
        : 'empty';

  return {
    status,
    current: items[index] ?? null,
    // The neighbors on either side, mounted ahead of time so a swipe can reveal them.
    previousItem: index > 0 ? items[index - 1] : null,
    nextItem: items.length > 1 ? items[(index + 1) % items.length] : null,
    // What's coming after the current item, for "Up next".
    upcoming: items.slice(index + 1, index + 1 + UP_NEXT_COUNT),
    next,
    previous,
    goTo,
    retry,
    updateCurrentVod,
    seekChannel,
    hideItem,
    hideUser,
    openVideo,
  };
}
