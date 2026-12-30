import { apiFetch } from '@/data/api-client';

/** Following someone is free, and separate from subscribing. `following` is false signed out. */
export type FollowStatus = { following: boolean; followers: number };

export type FollowedUser = { auth0UserId: string; username: string; picture: string | null };

/** Why you can't follow them, in words for the person. */
export class FollowError extends Error {}

const pathFor = (userId: string) => `/follows/${encodeURIComponent(userId)}`;

async function readStatus(res: Response, what: string): Promise<FollowStatus> {
  if (res.status === 404) throw new FollowError('This account no longer exists.');
  if (res.status === 403) throw new FollowError('You can’t follow this person.');
  if (!res.ok) throw new Error(`${what} failed (${res.status}): ${await res.text()}`);
  return res.json();
}

/** Public: signed out, it's just how many followers they have. */
export async function getFollowStatus(userId: string): Promise<FollowStatus> {
  return readStatus(await apiFetch(pathFor(userId)), 'GET /follows');
}

export async function followUser(userId: string): Promise<FollowStatus> {
  return readStatus(await apiFetch(pathFor(userId), { method: 'POST' }), 'Follow');
}

export async function unfollowUser(userId: string): Promise<FollowStatus> {
  return readStatus(await apiFetch(pathFor(userId), { method: 'DELETE' }), 'Unfollow');
}

/** Who you follow, newest first. */
export async function getFollowedUsers(): Promise<FollowedUser[]> {
  const res = await apiFetch('/follows');
  if (!res.ok) throw new Error(`GET /follows failed (${res.status}): ${await res.text()}`);
  return res.json();
}
