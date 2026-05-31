/**
 * services/socket.js
 *
 * Returns a singleton Socket.IO client instance.
 * When running through the Vite dev server, the proxy defined in
 * vite.config.js forwards /socket.io/* to localhost:3001 so no
 * explicit URL is needed here.
 *
 * For production, set VITE_SERVER_URL to the signaling server origin.
 */

import { io } from 'socket.io-client';

let socket = null;

export const getSocket = () => {
  if (!socket) {
    const url = import.meta.env.VITE_SERVER_URL ?? '';   // '' = same origin (proxy)
    socket = io(url, {
      transports  : ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay   : 1000,
      reconnectionDelayMax: 5000,
    });

    socket.on('connect',         () => console.log('[socket] connected:', socket.id));
    socket.on('disconnect',      (r) => console.log('[socket] disconnected:', r));
    socket.on('connect_error',   (e) => console.error('[socket] error:', e.message));
    socket.on('reconnect',       (n) => console.log('[socket] reconnected after', n, 'attempts'));
  }
  return socket;
};

/** Destroys the singleton (call on hard logout / full teardown). */
export const destroySocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};
