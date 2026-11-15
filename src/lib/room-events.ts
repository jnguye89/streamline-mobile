/**
 * Tells everyone on a podcast call that the host started or stopped streaming, over the API's
 * Socket.IO namespace (`/ws`) — the same `recording:started` / `recording:stopped` events
 * streamline-ui's RecordingSocketService sends, so web guests get their "Recording has
 * started!" notice and LIVE badge. The API relays them to the call's room (named after the
 * channel), which guests join when they join the call. Sending needs a signed-in socket, not
 * membership of the room.
 */

import { io, type Socket } from 'socket.io-client';

import { ApiBaseUrl } from '@/constants/api';
import { getApiAccessToken } from '@/data/api-client';

let socket: Socket | null = null;

async function connect(): Promise<Socket> {
  if (socket) return socket;
  // The handshake carries the token once, at connect time — so connect only when there's
  // something to say, after sign-in, rather than on app start.
  const token = await getApiAccessToken();
  socket = io(`${ApiBaseUrl}/ws`, { auth: { token }, transports: ['websocket'] });
  socket.on('connect_error', (e) => console.warn('Room events couldn’t connect:', e.message));
  return socket;
}

/** Emits an event to a call's room; the socket queues it until it's connected. */
async function emit(event: 'recording:started' | 'recording:stopped', roomId: string) {
  try {
    const s = await connect();
    s.timeout(10_000).emit(event, { roomId }, (err: Error | null) => {
      if (err) console.warn(`No acknowledgement for ${event}:`, err.message);
    });
  } catch (e) {
    console.warn(`Couldn’t send ${event}:`, e);
  }
}

/** The host went live: guests on the call see that they're being streamed. */
export const announceLive = (channelName: string) => emit('recording:started', channelName);

/** The host stopped streaming. */
export const announceStopped = (channelName: string) => emit('recording:stopped', channelName);

/** Drops the connection, e.g. when leaving the camera screen. */
export function disconnectRoomEvents() {
  socket?.disconnect();
  socket = null;
}
