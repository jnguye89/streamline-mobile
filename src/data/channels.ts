/**
 * Channels: some of a user's videos, played back to back on the watch page — and, once they
 * add up to long enough, over and over.
 */

import { apiFetch } from '@/data/api-client';
import { toVod, type VideoDto, type Vod } from '@/data/videos';

/** One of your channels, as you set it up (the API's MyChannelDto). */
export type MyChannel = {
  id: number;
  /** The name before the number: "Hashem". */
  name: string;
  number: number | null;
  /** What people find it as: "Hashem 15". */
  title: string;
  enabled: boolean;
  /** What you chose. */
  loop: boolean;
  /** Whether it actually loops: chosen, and long enough. */
  loopActive: boolean;
  adBreaks: boolean;
  autoAddFree: boolean;
  subscribersOnly: boolean;
  /** In play order. */
  videoIds: number[];
  /** Of the videos on it, counting only lengths the API knows. */
  totalSeconds: number;
  missingDurations: number;
  /** How long it has to be before it can loop. */
  loopMinSeconds: number;
};

export type MyChannelChange = Partial<
  Pick<MyChannel, 'enabled' | 'loop' | 'adBreaks' | 'autoAddFree' | 'subscribersOnly' | 'videoIds'>
> & {
  /** Lengths read on the phone for videos the API doesn't know the length of, by id. */
  durations?: Record<string, number>;
  /** A new number; the name stays. A taken one is a ChannelError that says which is free. */
  number?: number;
};

/** All your channels, and what they're called. */
export type MyChannels = {
  /** The name every one of them starts with: "Hashem". */
  name: string;
  /** In number order. */
  channels: MyChannel[];
  /** How many you can have. */
  max: number;
};

/** Numbers a new channel of yours could have now. */
export type FreeChannelNumbers = { name: string; free: number[] };

/** A channel on the watch page. */
export type Channel = {
  id: number;
  user: string;
  /** "Hashem 15"; empty for a channel its owner hasn't opened since channels got numbers. */
  title?: string;
  /** Start over after the last video, instead of moving on. */
  loop: boolean;
  subscribersOnly: boolean;
  totalSeconds: number;
  /** Subscribers only and you don't subscribe: then there are no videos. */
  locked: boolean;
  /** In play order; at least one unless locked. */
  videos: Vod[];
};

type ChannelDto = Omit<Channel, 'videos' | 'locked'> & { videos: VideoDto[]; locked?: boolean };

/** Why the API turned a change down, in words for the person who made it. */
export class ChannelError extends Error {}

/** A 400 or 409 from the API becomes a ChannelError carrying its reason; anything else, an Error. */
async function readChannel<T>(res: Response, what: string, fallback: string): Promise<T> {
  if (res.status === 400 || res.status === 409) {
    const body: { message?: string | string[] } = await res.json().catch(() => ({}));
    const message = Array.isArray(body.message) ? body.message[0] : body.message;
    throw new ChannelError(message ?? fallback);
  }
  if (!res.ok) throw new Error(`${what} failed (${res.status}): ${await res.text()}`);
  return res.json();
}

export async function getMyChannels(): Promise<MyChannels> {
  const res = await apiFetch('/channel/mine');
  if (!res.ok) throw new Error(`GET /channel/mine failed with ${res.status}`);
  return res.json();
}

export async function getFreeChannelNumbers(): Promise<FreeChannelNumbers> {
  const res = await apiFetch('/channel/mine/numbers');
  if (!res.ok) throw new Error(`GET /channel/mine/numbers failed with ${res.status}`);
  return res.json();
}

/** A new channel, off and empty. A taken number is a ChannelError that says which is free. */
export async function createChannel(number: number): Promise<MyChannel> {
  const res = await apiFetch('/channel/mine', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ number }),
  });
  return readChannel(res, 'POST /channel/mine', 'That channel can’t be made.');
}

/** Saves a change to one of your channels; returns all of it as saved. */
export async function updateChannel(id: number, change: MyChannelChange): Promise<MyChannel> {
  const res = await apiFetch(`/channel/mine/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(change),
  });
  return readChannel(res, 'PATCH /channel/mine', 'That change can’t be made.');
}

/** Deletes one of your channels; its videos stay on your profile. */
export async function deleteChannel(id: number): Promise<void> {
  const res = await apiFetch(`/channel/mine/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`DELETE /channel/mine failed with ${res.status}`);
}

function toChannel(dto: ChannelDto): Channel | null {
  if (dto.locked) return { ...dto, locked: true, videos: [] };
  const videos = dto.videos.map((v) => toVod(v)).filter((v): v is Vod => v !== null);
  return videos.length ? { ...dto, locked: false, videos } : null;
}

/** A few channels that are on, for the watch feed. */
export async function getChannels(limit?: number): Promise<Channel[]> {
  const res = await apiFetch(`/channel${limit ? `?limit=${limit}` : ''}`);
  if (!res.ok) throw new Error(`GET /channel failed with ${res.status}`);
  const channels: ChannelDto[] = await res.json();
  return channels.map(toChannel).filter((c): c is Channel => c !== null);
}

/**
 * What can go on a channel: never private or rent/buy; subscribers only on a subscribers-only
 * channel.
 */
export function channelBlocker(
  video: Vod,
  subscribersOnly: boolean
): 'private' | 'rent_buy' | 'subscribers' | null {
  if (video.visibility === 'private') return 'private';
  if (video.visibility === 'rent_buy') return 'rent_buy';
  if (video.visibility === 'subscribers' && !subscribersOnly) return 'subscribers';
  return null;
}

/** One user's channel, or null when they don't have one on (or nothing on it can play). */
export async function getUserChannel(userId: string): Promise<Channel | null> {
  const res = await apiFetch(`/channel/user/${encodeURIComponent(userId)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GET /channel/user failed with ${res.status}`);
  return toChannel(await res.json());
}
