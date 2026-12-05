/**
 * Posters: your own pictures (or short videos), shown one at a time on your TV or full screen on
 * your phone, like a presentation you run from the app. You can have several ("Menu",
 * "Happy hour"); at most one is on your TV at a time.
 */

import { File } from 'expo-file-system';

import { apiFetch } from '@/data/api-client';

export type PosterItem = { id: string; kind: 'image' | 'video'; url: string };

export type Poster = {
  id: number;
  name: string;
  /** In the order they're shown. */
  items: PosterItem[];
  /** The one showing now; null when there are none. */
  currentItemId: string | null;
  secondsPerPicture: number;
  /** On the TV, take turns with your other posters. */
  alternate: boolean;
  /** After the last picture, start over. */
  loop: boolean;
  onTv: boolean;
};

export type MyPosters = { posters: Poster[]; max: number; maxItems: number };

export type PosterChange = Partial<
  Pick<Poster, 'name' | 'secondsPerPicture' | 'alternate' | 'loop' | 'onTv' | 'currentItemId'>
> & {
  /** The pictures in their new order; one left out is deleted. */
  itemIds?: string[];
};

export const PosterSeconds = [5, 10, 15, 30, 60] as const;

/** Something the API turned down, with its reason (say, "You can have up to 10 posters"). */
export class PosterError extends Error {}

async function read<T>(res: Response, what: string, fallback: string): Promise<T> {
  if (res.status === 400 || res.status === 409 || res.status === 413) {
    const body: { message?: string | string[] } = await res.json().catch(() => ({}));
    const message = Array.isArray(body.message) ? body.message[0] : body.message;
    throw new PosterError(res.status === 413 ? 'That file is too big.' : (message ?? fallback));
  }
  if (!res.ok) throw new Error(`${what} failed (${res.status}): ${await res.text()}`);
  return res.json();
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export async function getMyPosters(): Promise<MyPosters> {
  return read(await apiFetch('/poster/mine'), 'GET /poster/mine', 'Couldn’t load your posters.');
}

export async function createPoster(name: string): Promise<Poster> {
  return read(
    await apiFetch('/poster/mine', json('POST', { name })),
    'POST /poster/mine',
    'That poster can’t be made.'
  );
}

export async function updatePoster(id: number, change: PosterChange): Promise<Poster> {
  return read(
    await apiFetch(`/poster/mine/${id}`, json('PATCH', change)),
    'PATCH /poster/mine',
    'That change can’t be saved.'
  );
}

export async function deletePoster(id: number): Promise<void> {
  const res = await apiFetch(`/poster/mine/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`DELETE /poster/mine failed (${res.status})`);
}

/** Uploads a picture or video from the phone onto the end of a poster. */
export async function addPosterItem(id: number, uri: string): Promise<Poster> {
  const form = new FormData();
  // Expo's fetch needs a real Blob; expo-file-system's File is one (see uploadProfilePicture).
  form.append('file', new File(uri));
  return read(
    await apiFetch(`/poster/mine/${id}/items`, { method: 'POST', body: form }),
    'POST /poster/mine/items',
    'That file can’t go on a poster.'
  );
}
