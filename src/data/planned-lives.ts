import { apiFetch } from '@/data/api-client';
import type { LiveAudience } from '@/data/live-settings';

/** A live you've put on your profile for later, from the Live tab. */
export type PlannedLive = {
  id: number;
  startsAt: Date;
  audience: LiveAudience;
};

/** Why the API turned a planned live down (a passed time, too many planned), to show as is. */
export class PlannedLiveError extends Error {}

type PlannedLiveBody = { id: number; startsAt: string; audience: LiveAudience };

const read = (body: PlannedLiveBody): PlannedLive => ({
  id: body.id,
  startsAt: new Date(body.startsAt),
  audience: body.audience,
});

/** Yours still to come (or just due), soonest first. */
export async function getPlannedLives(): Promise<PlannedLive[]> {
  const res = await apiFetch('/live/planned/mine');
  if (!res.ok) {
    throw new Error(`GET /live/planned/mine failed (${res.status}): ${await res.text()}`);
  }
  const body: PlannedLiveBody[] = await res.json();
  return body.map(read);
}

export async function createPlannedLive(
  startsAt: Date,
  audience: LiveAudience
): Promise<PlannedLive> {
  const res = await apiFetch('/live/planned/mine', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ startsAt: startsAt.toISOString(), audience }),
  });
  if (res.status === 400) {
    const body: { message?: string | string[] } = await res.json().catch(() => ({}));
    const message = Array.isArray(body.message) ? body.message[0] : body.message;
    throw new PlannedLiveError(message ?? 'That time can’t be used. Pick another.');
  }
  if (!res.ok) {
    throw new Error(`POST /live/planned/mine failed (${res.status}): ${await res.text()}`);
  }
  return read(await res.json());
}

export async function deletePlannedLive(id: number): Promise<void> {
  const res = await apiFetch(`/live/planned/mine/${id}`, { method: 'DELETE' });
  // Already gone is what was wanted.
  if (!res.ok && res.status !== 404) {
    throw new Error(`DELETE /live/planned/mine/${id} failed (${res.status}): ${await res.text()}`);
  }
}
