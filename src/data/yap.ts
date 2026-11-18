/**
 * Yap's voice session — the mobile counterpart of streamline-ui's ElevenLabsService. The web
 * uses a WebSocket signed URL; the React Native SDK only does WebRTC, so it asks for a
 * conversation token instead.
 */

import { apiFetch } from '@/data/api-client';

export async function getYapConversationToken(): Promise<string> {
  const res = await apiFetch('/elevenlabs/token');
  if (!res.ok) throw new Error(`GET /elevenlabs/token failed (${res.status}): ${await res.text()}`);
  const { token } = (await res.json()) as { token: string };
  return token;
}
