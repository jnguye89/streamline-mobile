/**
 * Sending a simulcast stream key to the TV with the code it shows (skriin.com/link).
 * The TV makes the code for one platform; this side looks it up and sends the key.
 * Both have to be signed in to the same account: the API answers "not found" otherwise.
 */

import { apiFetch } from '@/data/api-client';

export type LinkPlatform = 'youtube' | 'twitch' | 'kick' | 'rumble';

export type LinkCode = {
  code: string;
  platform: LinkPlatform;
  /** Kick (and Rumble) need their own ingest URL as well as the key. */
  requiresUrl: boolean;
  status: 'waiting' | 'done';
};

/** Letters and digits the TV uses for codes: no 0/O or 1/I, so they can't be misread. */
export const LinkCodeAlphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const LinkCodeLength = 4;

/** The code as the API wants it: upper case, no spaces, only characters codes use. */
export function cleanCode(typed: string): string {
  return [...typed.toUpperCase()].filter((c) => LinkCodeAlphabet.includes(c)).join('').slice(0, LinkCodeLength);
}

export const PlatformNames: Record<LinkPlatform, string> = {
  youtube: 'YouTube',
  twitch: 'Twitch',
  kick: 'Kick',
  rumble: 'Rumble',
};

/** Where each platform shows your stream key, for the "Open …" link. */
export const PlatformKeyPages: Record<LinkPlatform, { url: string; where: string }> = {
  youtube: { url: 'https://studio.youtube.com', where: 'YouTube Studio, Go live, Stream' },
  twitch: { url: 'https://dashboard.twitch.tv/settings/stream', where: 'Twitch Creator Dashboard, Settings, Stream' },
  kick: { url: 'https://kick.com/dashboard/settings/stream', where: 'Kick, Settings, Stream' },
  rumble: { url: 'https://rumble.com/account/livestreaming', where: 'Rumble, Account, Live streaming' },
};

export class LinkCodeError extends Error {
  constructor(
    message: string,
    /** "notFound": expired, mistyped, or made by another account. */
    readonly kind: 'notFound' | 'rejected' | 'failed'
  ) {
    super(message);
  }
}

/** What a code is for. Throws LinkCodeError("notFound") for an expired or someone else's code. */
export async function lookupLinkCode(code: string): Promise<LinkCode> {
  const res = await apiFetch(`/user/stream-keys/link/${encodeURIComponent(cleanCode(code))}`);
  if (res.status === 404) throw new LinkCodeError('That code has expired or is for another account.', 'notFound');
  if (!res.ok) throw new LinkCodeError(`Looking up the code failed (${res.status}).`, 'failed');
  return res.json();
}

/** Saves the key on the account and tells the TV it has arrived. */
export async function sendLinkedKey(code: string, streamKey: string, streamUrl?: string): Promise<void> {
  const res = await apiFetch(`/user/stream-keys/link/${encodeURIComponent(cleanCode(code))}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ streamKey: streamKey.trim(), streamUrl: streamUrl?.trim() || undefined }),
  });
  if (res.status === 404) throw new LinkCodeError('That code has expired. Get a new one on your TV.', 'notFound');
  // The API's 400 text is for developers ("streamUrl is required for kick"); say it plainly.
  if (res.status === 400) throw new LinkCodeError('That key wasn’t accepted. Check it and try again.', 'rejected');
  if (!res.ok) throw new LinkCodeError(`Sending the key failed (${res.status}).`, 'failed');
}
