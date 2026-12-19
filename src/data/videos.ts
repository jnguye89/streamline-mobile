/**
 * Video-on-demand client for the Streamline API — mirrors streamline-ui's VideoService.
 */

import { File, FileMode } from 'expo-file-system';

import { apiFetch } from '@/data/api-client';
import type { VideoVisibility, VideoVisibilityState } from '@/data/video-visibility';
import { stripVideoMetadata } from '@/lib/strip-video-metadata';

/** Raw record returned by `GET /video` (the API's VideoDto). */
export type VideoDto = {
  id?: number;
  user: string | null;
  videoPath: string;
  processedPath?: string | null;
  title?: string | null;
  thumbnailUrl?: string | null;
  viewCount?: number;
  likeCount?: number;
  liked?: boolean;
  source?: string;
  externalId?: string;
  visibility?: VideoVisibility;
  rentPriceCents?: number | null;
  buyPriceCents?: number | null;
  durationSeconds?: number | null;
  createdAt?: string;
  /** A Subscribers video you don't subscribe to: no links that play it. */
  locked?: boolean;
};

export type Vod = VideoVisibilityState & {
  id: number;
  title: string;
  user: string | null;
  src: string;
  thumbnail?: string;
  isProcessed: boolean;
  viewCount: number;
  likeCount: number;
  liked: boolean;
  /** When it was uploaded or recorded (ISO), if the API says. */
  createdAt: string | null;
  /** Seconds, when the API knows; otherwise read from the video (see useVideoPreview). */
  duration: number | null;
  /** A Subscribers video you don't subscribe to: shown, but src is empty and it can't play. */
  locked: boolean;
};

// YouTube entries only carry an iframe embed URL, which the native player can't play.
const YOUTUBE_SOURCE = 'YOUTUBE';

/**
 * The app's video from the API's, or null when it can't be shown. Locked ones (nothing to
 * play) only come through with `allowLocked`, for lists that show them as locked: anything
 * that plays videos never gets one.
 */
export function toVod(v: VideoDto, allowLocked = false): Vod | null {
  if (v.id === undefined || v.source === YOUTUBE_SOURCE) return null;
  const locked = v.locked === true;
  const src = locked ? '' : (v.processedPath ?? v.videoPath);
  if (locked ? !allowLocked : !src) return null;

  return {
    id: v.id,
    title: v.title ?? 'Video',
    user: v.user,
    src,
    thumbnail: v.thumbnailUrl ?? undefined,
    isProcessed: !!v.processedPath,
    viewCount: v.viewCount ?? 0,
    likeCount: v.likeCount ?? 0,
    liked: v.liked ?? false,
    createdAt: v.createdAt ?? null,
    duration: v.durationSeconds && v.durationSeconds > 0 ? v.durationSeconds : null,
    // Everything was free before types existed, and an older API doesn't send one.
    visibility: v.visibility ?? 'free',
    rentPriceCents: v.rentPriceCents ?? null,
    buyPriceCents: v.buyPriceCents ?? null,
    locked,
  };
}

/** One page of the server-randomized, no-repeat VOD feed. */
export async function getVideos(limit?: number): Promise<Vod[]> {
  const query = limit ? `?limit=${limit}` : '';
  const res = await apiFetch(`/video${query}`);
  if (!res.ok) throw new Error(`GET /video failed with ${res.status}`);

  const videos: VideoDto[] = await res.json();
  return videos.map((v) => toVod(v)).filter((v): v is Vod => v !== null);
}

/** One video by id, for a shared link. Null if it's gone or can't play here. */
export async function getVideo(id: number): Promise<Vod | null> {
  const res = await apiFetch(`/video/${id}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GET /video/${id} failed with ${res.status}`);
  return toVod(await res.json());
}

/**
 * Every video a user has uploaded, oldest first as the API returns them (and the web shows
 * them). Their Subscribers videos come locked when you don't subscribe to them.
 */
export async function getUserVideos(auth0UserId: string): Promise<Vod[]> {
  const res = await apiFetch(`/video/user/${encodeURIComponent(auth0UserId)}`);
  if (!res.ok) throw new Error(`GET /video/user failed with ${res.status}`);

  const videos: VideoDto[] = await res.json();
  return videos.map((v) => toVod(v, true)).filter((v): v is Vod => v !== null);
}

export async function addView(id: number): Promise<void> {
  await apiFetch(`/video/${id}/view`, { method: 'POST' });
}

export async function addLike(id: number): Promise<void> {
  await apiFetch(`/video/${id}/like`, { method: 'POST' });
}

/** Who can watch one of your own videos, and its rent/buy prices. Returns what was saved. */
export async function setVideoVisibility(
  id: number,
  change: VideoVisibilityState
): Promise<VideoVisibilityState> {
  const res = await apiFetch(`/video/${id}/visibility`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(change),
  });
  if (!res.ok) throw new Error(`PATCH /video/visibility failed (${res.status}): ${await res.text()}`);
  const { visibility, rentPriceCents, buyPriceCents }: VideoVisibilityState = await res.json();
  return { visibility, rentPriceCents, buyPriceCents };
}

/** Takes the location out of a picked video's copy (the picker's own, never the library's). */
async function removeLocation(file: File) {
  const handle = file.open(FileMode.ReadWrite);
  try {
    await stripVideoMetadata({
      // Number(): these can arrive as BigInts, like the upload's byte counts.
      size: Number(handle.size),
      read: (offset, length) => {
        handle.offset = offset;
        return handle.readBytes(length);
      },
      write: async (offset, bytes) => {
        handle.offset = offset;
        await handle.writeBytes(bytes);
      },
    });
  } finally {
    handle.close();
  }
}

/**
 * Uploads a video from the phone, without its location: straight from disk to storage with a presigned link, then
 * registered with the API, like the web. Returns the new video's id.
 */
export async function uploadVideo(
  { uri, name, mimeType }: { uri: string; name: string; mimeType: string },
  onProgress: (fraction: number) => void
): Promise<number | null> {
  // First, so a video that can't be cleaned is never sent.
  const file = new File(uri);
  await removeLocation(file);

  const json = { 'Content-Type': 'application/json' };
  const presign = await apiFetch('/video/presign', {
    method: 'POST',
    headers: json,
    body: JSON.stringify({ fileName: name, mimeType }),
  });
  if (!presign.ok) throw new Error(`POST /video/presign failed with ${presign.status}`);
  const { uploadUrl, key }: { uploadUrl: string; key: string } = await presign.json();

  const put = await file.upload(uploadUrl, {
    httpMethod: 'PUT',
    // The link is signed for this exact type.
    headers: { 'Content-Type': mimeType },
    // A background transfer retries for days when the network drops; failing says so now.
    sessionType: 'foreground',
    onProgress: ({ bytesSent, totalBytes }) => {
      // iOS hands these over as BigInts, whatever their type says.
      const total = Number(totalBytes);
      if (total > 0) onProgress(Number(bytesSent) / total);
    },
  });
  if (put.status < 200 || put.status >= 300) throw new Error(`Upload failed with ${put.status}`);

  const res = await apiFetch('/video', { method: 'POST', headers: json, body: JSON.stringify({ key }) });
  if (!res.ok) throw new Error(`POST /video failed with ${res.status}`);
  const saved: { id?: number } = await res.json();
  return saved.id ?? null;
}
