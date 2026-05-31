/**
 * server/index.js — DualStream Signaling Server
 *
 * Manages a single client↔host room and relays all WebRTC
 * signaling messages (offer, answer, ICE candidates) between them.
 *
 * Events relayed:
 *  client → server → host : stream-info, offer, ice-candidate
 *  host   → server → client: answer, ice-candidate
 */

const express = require('express');
const http    = require('http');
const { Server } = require('socket.io');
const cors    = require('cors');

const app    = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin : '*',
    methods: ['GET', 'POST'],
  },
  transports: ['websocket', 'polling'],
});

app.use(cors());
app.get('/health', (_req, res) => res.json({ status: 'ok', uptime: process.uptime() }));

// ── Peer Registry ────────────────────────────────────────────────────────────
// Simple single-room: one host socket, one client socket.

/** @type {{ host: string|null, client: string|null }} */
let peers = { host: null, client: null };

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Returns the live Socket instance for a role, or null if not connected. */
const getPeer = (role) => {
  const id = peers[role];
  return id ? (io.sockets.sockets.get(id) ?? null) : null;
};

/** Emits an event to the peer of a given role if they are online. */
const relayTo = (targetRole, event, data) => {
  const peer = getPeer(targetRole);
  if (peer) {
    peer.emit(event, data);
    return true;
  }
  return false;
};

// ── Connection Handler ───────────────────────────────────────────────────────

io.on('connection', (socket) => {
  console.log(`[connect]  ${socket.id}`);

  let myRole = null; // assigned after 'join'

  // ── join ─────────────────────────────────────────────────────────────────

  socket.on('join', (role) => {
    if (role !== 'host' && role !== 'client') {
      socket.emit('error', { message: `Unknown role "${role}". Use "host" or "client".` });
      return;
    }

    // If another socket already holds this role, kick it out
    const existing = getPeer(role);
    if (existing && existing.id !== socket.id) {
      existing.emit('error', { message: `A new ${role} connected. You have been replaced.` });
      existing.disconnect(true);
    }

    peers[role] = socket.id;
    myRole      = role;

    socket.emit('joined', { role });
    console.log(`[join]     ${socket.id} → ${role}`);

    // Notify each peer that the other is online
    const peerRole = role === 'host' ? 'client' : 'host';
    if (getPeer(peerRole)) {
      socket.emit('peer-connected');          // tell the new joiner
      relayTo(peerRole, 'peer-connected');   // tell the already-present peer
    }
  });

  // ── WebRTC signaling relay ───────────────────────────────────────────────

  // Client → Host: stream metadata (which stream ID is webcam vs screen)
  socket.on('stream-info', (data) => {
    console.log(`[relay]    stream-info → host`);
    relayTo('host', 'stream-info', data);
  });

  // Client → Host: SDP offer
  socket.on('offer', (sdp) => {
    console.log(`[relay]    offer → host`);
    relayTo('host', 'offer', sdp);
  });

  // Host → Client: SDP answer
  socket.on('answer', (sdp) => {
    console.log(`[relay]    answer → client`);
    relayTo('client', 'answer', sdp);
  });

  // Either → Other: ICE candidate (trickle ICE)
  socket.on('ice-candidate', (candidate) => {
    if (!myRole) return;
    const target = myRole === 'client' ? 'host' : 'client';
    relayTo(target, 'ice-candidate', candidate);
  });

  // ── disconnect ───────────────────────────────────────────────────────────

  socket.on('disconnect', (reason) => {
    console.log(`[disconnect] ${socket.id} (${myRole ?? 'unjoined'}) — ${reason}`);

    // Only clean up if this socket actually owns the role
    if (myRole && peers[myRole] === socket.id) {
      peers[myRole] = null;

      // Notify the remaining peer
      const peerRole = myRole === 'host' ? 'client' : 'host';
      relayTo(peerRole, 'peer-disconnected');
    }
  });
});

// ── Start ─────────────────────────────────────────────────────────────────────

const PORT = process.env.PORT ?? 3001;
server.listen(PORT, () => {
  console.log(`\n  DualStream signaling server`);
  console.log(`  Listening on http://localhost:${PORT}\n`);
});
