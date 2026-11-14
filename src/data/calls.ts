/**
 * Call tokens from the Streamline API — mirrors streamline-ui's AgoraService.createTokens.
 */

import { apiFetch } from '@/data/api-client';

export type CallTokens = {
  appId: string;
  rtcToken: string;
  /** Signs in to Agora RTM, which carries call invites. */
  rtmToken: string;
};

/** Tokens for `uid` (the signed-in user's Agora id) in `channel`. */
export async function getCallTokens(uid: number, channel: string): Promise<CallTokens> {
  const res = await apiFetch('/call/agora/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid, channel }),
  });
  if (!res.ok) throw new Error(`POST /call/agora/token failed (${res.status}): ${await res.text()}`);
  return res.json();
}
