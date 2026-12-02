/**
 * Channels: some of a user's videos, played back to back on the watch page — and, once they
 * add up to long enough, over and over.
 */

import { apiFetch } from '@/data/api-client';
import { toVod, type VideoDto, type Vod } from '@/data/videos';

/** Your own channel, as you set it up (the API's MyChannelDto). */
export type MyChannel = {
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
};

/** A channel on the watch page. */
export type Channel = {
  id: number;
  user: string;
  /** Start over after the last video, instead of moving on. */
  loop: boolean;
  subscribersOnly: boolean;
  totalSeconds: number;
  /** In play order; at least one. */
  videos: Vod[];
};

type ChannelDto = Omit<Channel, 'videos'> & { videos: VideoDto[] };

/** Why the API turned a change down, in words for the person who made it. */
export class ChannelError extends Error {}

export async function getMyChannel(): Promise<MyChannel> {
  const res = await apiFetch('/channel/me');
  if (!res.ok) throw new Error(`GET /channel/me failed with ${res.status}`);
  return res.json();
}

/** Saves a change to your channel; returns all of it as saved. */
export async function updateMyChannel(change: MyChannelChange): Promise<MyChannel> {
  const res = await apiFetch('/channel/me', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(change),
  });
  if (res.status === 400) {
    const body: { message?: string | string[] } = await res.json().catch(() => ({}));
    const message = Array.isArray(body.message) ? body.message[0] : body.message;
    throw new ChannelError(message ?? 'That change can’t be made.');
  }
  if (!res.ok) throw new Error(`PATCH /channel/me failed (${res.status}): ${await res.text()}`);
  return res.json();
}

function toChannel(dto: ChannelDto): Channel | null {
  const videos = dto.videos.map(toVod).filter((v): v is Vod => v !== null);
  return videos.length ? { ...dto, videos } : null;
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
