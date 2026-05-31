# ◈ DualStream

> **Dual-feed WebRTC streaming** — webcam + screen share over a single peer connection, with a live HH:MM:SS timestamp overlay burned into the camera feed.

---

## Architecture

```
┌────────────────────┐      Socket.IO signaling     ┌──────────────────────┐
│  TRANSMITTER       │ ◄──────────────────────────► │  Signaling Server    │
│  /client           │                               │  Node.js + Socket.IO │
│                    │ ◄──────────────────────────► │  localhost:3001      │
│  • getUserMedia()  │      WebRTC (P2P)             └──────────────────────┘
│  • getDisplayMedia │ ══════════════════════════════════════════════╗
│  • Canvas overlay  │                                               ▼
│  • RTCPeerConn     │                               ┌──────────────────────┐
└────────────────────┘                               │  MONITOR             │
                                                     │  /host               │
                                                     │                      │
                                                     │  • Receives 2 tracks │
                                                     │  • Routes by streamId│
                                                     │  • Displays both     │
                                                     └──────────────────────┘
```

### Data flow

1. **Monitor** opens → joins as `host` via Socket.IO
2. **Transmitter** opens → joins as `client` via Socket.IO
3. Both tabs are notified `peer-connected`
4. Transmitter clicks **START STREAM**:
   - Acquires webcam → draws to canvas (with timestamp overlay) → `captureStream(30)`
   - Acquires screen share via `getDisplayMedia`
   - Creates `RTCPeerConnection` with two distinct `MediaStream` wrappers
   - Emits `stream-info` (maps each `stream.id` to its role)
   - Emits SDP **offer**
5. Monitor receives offer → creates **answer** → returns via Socket.IO
6. ICE candidates trickle via signaling server until P2P path is found
7. Monitor routes each incoming `MediaStream` to the correct `<video>` by `stream.id`

---

## Project Structure

```
dualstream/
├── package.json          ← root: convenience dev script (concurrently)
│
├── server/
│   ├── package.json
│   └── index.js          ← Socket.IO signaling server
│
└── client/
    ├── package.json
    ├── vite.config.js    ← dev proxy: /socket.io → localhost:3001
    ├── index.html
    ├── .env.example
    └── src/
        ├── main.jsx
        ├── App.jsx       ← React Router: /, /host, /client
        ├── index.css     ← design tokens + global styles
        ├── pages/
        │   ├── Landing.jsx   ← home page — explains workflow
        │   ├── Host.jsx      ← monitor / receiver
        │   └── Client.jsx    ← transmitter / streamer
        └── services/
            ├── socket.js     ← singleton Socket.IO client
            └── webrtc.js     ← RTCPeerConnection helpers
```

---

## Quick Start

### Prerequisites

- **Node.js** ≥ 18
- A browser with WebRTC support (Chrome / Edge recommended for `getDisplayMedia`)
- A webcam

### 1. Install dependencies

```bash
# From the project root
npm install          # installs concurrently
npm run install:all  # installs server + client deps
```

Or manually:

```bash
cd server && npm install
cd ../client && npm install
```

### 2. Start both servers

```bash
# From the project root — starts server on :3001 and Vite on :5173
npm run dev
```

Or in two separate terminals:

```bash
# Terminal 1
cd server && npm run dev

# Terminal 2
cd client && npm run dev
```

### 3. Use the app

| Step | Action |
|------|--------|
| 1 | Open **`http://localhost:5173/host`** — Monitor page |
| 2 | Open **`http://localhost:5173/client`** — Transmitter page |
| 3 | Click **▶ START STREAM** on the Transmitter |
| 4 | Allow camera + screen share permissions |
| 5 | Watch both feeds appear on the Monitor |



---

## Configuration

### Environment variables (client)

Copy `.env.example` to `.env.local` in the `client/` directory:

| Variable | Default | Description |
|----------|---------|-------------|
| `VITE_SERVER_URL` | `''` (same origin via proxy) | Signaling server URL |
| `VITE_STUN_URL` | Google public STUN servers | Comma-separated STUN URLs |
| `VITE_TURN_URL` | *(none)* | TURN server URL |
| `VITE_TURN_USER` | *(none)* | TURN username |
| `VITE_TURN_PASS` | *(none)* | TURN credential |

### TURN server (cross-network / NAT traversal)

The app works on the same machine or LAN without TURN. For cross-network use (e.g. different ISPs), a TURN relay is required. Free options include [Metered](https://www.metered.ca/tools/openrelay/) and [Xirsys](https://xirsys.com).

---

## Timestamp Overlay

The webcam feed is not sent directly — it is drawn frame-by-frame onto a `<canvas>` element, with a red `HH:MM:SS` timestamp overlaid in the top-left corner. The canvas's `captureStream(30)` produces the video track that is sent over WebRTC.

- **Font:** Arial Bold 30px
- **Color:** `#ff2020` (red)
- **Background:** `rgba(0,0,0,0.55)` (semi-transparent black pill)
- **Position:** 10px from top-left

---

## Browser Permissions

| Permission | Page | Notes |
|------------|------|-------|
| Camera | Transmitter | Required — stream won't start without it |
| Screen share | Transmitter | Required — user must select a window or screen |
| Autoplay | Monitor | Videos are muted; autoplay generally allowed |

---

## Known Limitations

- **Single room:** The signaling server supports exactly one host and one client at a time. Multiple simultaneous sessions would require room IDs.
- **No audio:** Audio tracks are omitted from both captures (`audio: false`).
- **Same-browser TURN:** On the same machine, ICE always finds a local path; TURN is not exercised.
- **Screen-share UI:** The browser's built-in "Stop sharing" button will also end the WebRTC stream.

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend framework | React 18 + Vite |
| Routing | React Router v6 |
| Real-time signaling | Socket.IO v4 |
| P2P video | WebRTC (`RTCPeerConnection`) |
| Canvas overlay | `Canvas 2D API` + `requestAnimationFrame` |
| Server | Node.js + Express + Socket.IO |
| Fonts | Rajdhani (display) · JetBrains Mono · DM Sans |
