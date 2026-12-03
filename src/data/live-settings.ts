import { apiFetch } from '@/data/api-client';

/**
 * Who can watch your lives, chosen on your profile's Live tab. Saved with your account; each
 * live takes it as it starts. A ticketed live's recording is saved as Private. None of it is
 * enforced yet: every live is open to everyone for now.
 */
export type LiveAudience = 'free' | 'free_ads' | 'subscribers' | 'ticket';

/**
 * Who can watch one live, chosen on the camera screen: the same, or Private (only you: not
 * listed or restreamed, and saved as Private). Never saved as your account's choice.
 */
export type StreamAudience = LiveAudience | 'private';

export type LiveSettings = { audience: LiveAudience };

const Audiences: readonly LiveAudience[] = ['free', 'free_ads', 'subscribers', 'ticket'];

function readSettings(body: Partial<LiveSettings>): LiveSettings {
  return { audience: Audiences.includes(body.audience as LiveAudience) ? body.audience! : 'free' };
}

export async function getLiveSettings(): Promise<LiveSettings> {
  const res = await apiFetch('/user/me/live');
  if (!res.ok) throw new Error(`GET /user/me/live failed (${res.status}): ${await res.text()}`);
  return readSettings(await res.json());
}

export async function updateLiveSettings(settings: LiveSettings): Promise<LiveSettings> {
  const res = await apiFetch('/user/me/live', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  });
  if (!res.ok) throw new Error(`PUT /user/me/live failed (${res.status}): ${await res.text()}`);
  return readSettings(await res.json());
}
