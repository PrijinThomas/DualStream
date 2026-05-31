/**
 * Host.jsx — Receiver / Monitor Page (/host)
 *
 * Responsibilities:
 *  1. Connect to signaling server as "host"
 *  2. Receive stream-info metadata (maps stream IDs to webcam / screen roles)
 *  3. Process incoming WebRTC offer → create answer → exchange ICE candidates
 *  4. Route each received track to the correct <video> element
 *  5. Display live connection status
 *
 * Layout (stacked):
 *  ─────────────────────
 *  │ Webcam Feed        │
 *  ─────────────────────
 *  │ Screen Share Feed  │
 *  ─────────────────────
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { getSocket }           from '../services/socket';
import {
  createPeerConnection,
  createAnswer,
  addIceCandidate,
} from '../services/webrtc';

// ─── Component ────────────────────────────────────────────────────────────────

const Host = () => {
  // DOM refs for the two video players
  const webcamVidRef = useRef(null);
  const screenVidRef = useRef(null);

  // Service refs
  const pcRef                = useRef(null);
  const socketRef            = useRef(null);
  const streamInfoRef        = useRef(null);  // { webcamStreamId, screenStreamId }
  const pendingStreamsRef     = useRef([]);    // Tracks that arrived before stream-info
  const pendingCandidatesRef = useRef([]);    // ICE buffer before remote desc is set

  // UI state
  const [connectionState, setConnectionState] = useState('new');
  const [clientConnected, setClientConnected] = useState(false);
  const [webcamActive,    setWebcamActive]    = useState(false);
  const [screenActive,    setScreenActive]    = useState(false);
  const [status,          setStatus]          = useState('Waiting for client to connect…');

  // ── Stream Routing ──────────────────────────────────────────────────────────

  /**
   * Routes a MediaStream to the correct <video> element based on the
   * stream ID metadata received from the client.
   *
   * If stream-info hasn't arrived yet, the stream is queued in
   * pendingStreamsRef and re-processed when stream-info arrives.
   */
  const assignStream = useCallback((stream) => {
    const info = streamInfoRef.current;

    if (!info) {
      // stream-info not yet received — buffer this stream
      pendingStreamsRef.current.push(stream);
      return;
    }

    if (stream.id === info.webcamStreamId) {
      console.log('[Host] Routing stream → webcam');
      if (webcamVidRef.current) {
        webcamVidRef.current.srcObject = stream;
        webcamVidRef.current.play().catch(() => {/* Autoplay policy: needs user gesture */});
      }
      setWebcamActive(true);
    } else if (stream.id === info.screenStreamId) {
      console.log('[Host] Routing stream → screen share');
      if (screenVidRef.current) {
        screenVidRef.current.srcObject = stream;
        screenVidRef.current.play().catch(() => {});
      }
      setScreenActive(true);
    } else {
      console.warn('[Host] Received unknown stream id:', stream.id);
    }
  }, []);

  // ── Socket + WebRTC Setup ────────────────────────────────────────────────────

  useEffect(() => {
    const socket = getSocket();
    socketRef.current = socket;

    socket.emit('join', 'host');

    // ── joined ───────────────────────────────────────────────────────────────
    socket.on('joined', ({ role }) => {
      setStatus(`Connected as ${role} — waiting for client to stream…`);
    });

    // ── peer-connected ───────────────────────────────────────────────────────
    socket.on('peer-connected', () => {
      setClientConnected(true);
      setStatus('Client online — awaiting stream offer…');
    });

    // ── peer-disconnected ────────────────────────────────────────────────────
    socket.on('peer-disconnected', () => {
      setClientConnected(false);
      setWebcamActive(false);
      setScreenActive(false);
      setConnectionState('new');
      setStatus('Client disconnected — waiting for reconnect…');

      // Tear down peer connection
      if (pcRef.current) {
        pcRef.current.close();
        pcRef.current = null;
      }

      // Clear video players
      if (webcamVidRef.current) webcamVidRef.current.srcObject = null;
      if (screenVidRef.current) screenVidRef.current.srcObject = null;

      // Reset buffers
      streamInfoRef.current    = null;
      pendingStreamsRef.current = [];
    });

    // ── stream-info ──────────────────────────────────────────────────────────
    socket.on('stream-info', (info) => {
      console.log('[Host] stream-info received:', info);
      streamInfoRef.current = info;

      // Flush any streams that arrived before this metadata
      const pending = [...pendingStreamsRef.current];
      pendingStreamsRef.current = [];
      pending.forEach(assignStream);
    });

    // ── offer ────────────────────────────────────────────────────────────────
    socket.on('offer', async (offerSdp) => {
      console.log('[Host] Offer received — creating answer…');
      setStatus('Offer received — establishing WebRTC connection…');

      const pc = createPeerConnection(
        // ICE candidate: relay to client
        (candidate) => socket.emit('ice-candidate', candidate),

        // Incoming track: route to the correct video element
        (event) => {
          if (event.streams?.[0]) {
            assignStream(event.streams[0]);
          }
        },

        // Connection state changes
        (state) => {
          setConnectionState(state);
          if (state === 'connected') {
            setStatus('● Receiving live streams');
          } else if (state === 'failed') {
            setStatus('Connection failed — check STUN configuration');
          } else if (state === 'disconnected') {
            setStatus('Connection interrupted…');
          }
        }
      );
      pcRef.current = pc;

      try {
        // Process offer (sets remote description) and create answer
        const answer = await createAnswer(pc, offerSdp);

        // Flush ICE candidates buffered before remote desc was ready
        for (const c of pendingCandidatesRef.current) {
          await addIceCandidate(pc, c);
        }
        pendingCandidatesRef.current = [];

        // Send answer to client
        socket.emit('answer', answer);
        setStatus('Answer sent — finalising connection…');
      } catch (err) {
        console.error('[Host] createAnswer failed:', err);
        setStatus('Error: failed to process offer. Try reloading.');
      }
    });

    // ── ice-candidate ────────────────────────────────────────────────────────
    socket.on('ice-candidate', async (candidate) => {
      if (!pcRef.current?.remoteDescription) {
        pendingCandidatesRef.current.push(candidate);
        return;
      }
      await addIceCandidate(pcRef.current, candidate);
    });

    // ── error ────────────────────────────────────────────────────────────────
    socket.on('error', ({ message }) => {
      console.error('[Host] Server error:', message);
      setStatus(`Error: ${message}`);
    });

    return () => {
      socket.off('joined');
      socket.off('peer-connected');
      socket.off('peer-disconnected');
      socket.off('stream-info');
      socket.off('offer');
      socket.off('ice-candidate');
      socket.off('error');
    };
  }, [assignStream]);

  // ── Cleanup on unmount ──────────────────────────────────────────────────────

  useEffect(() => () => {
    pcRef.current?.close();
  }, []);

  // ── Render ──────────────────────────────────────────────────────────────────

  const rtcColor = {
    connected   : 'var(--accent-green)',
    failed      : 'var(--accent-red)',
    disconnected: 'var(--accent-amber)',
  }[connectionState] ?? 'var(--text-muted)';

  return (
    <div style={s.page}>

      {/* ── Top Bar ──────────────────────────────────────────────────────── */}
      <header style={s.topBar}>
        <div style={s.wordmark}>
          <span style={s.wordmarkIcon}>◈</span>
          <span style={s.wordmarkText}>DUALSTREAM</span>
          <span style={s.wordmarkRole}>/ MONITOR</span>
        </div>

        <div style={s.badges}>
          <Badge color={clientConnected ? 'var(--accent-green)' : 'var(--accent-red)'}>
            {clientConnected ? 'CLIENT ONLINE' : 'CLIENT OFFLINE'}
          </Badge>
          <Badge color={rtcColor} mono>
            RTC:{connectionState.toUpperCase()}
          </Badge>
          {webcamActive  && <Badge color="var(--accent-green)" pulse>● CAM</Badge>}
          {screenActive  && <Badge color="var(--accent-green)" pulse>● SCR</Badge>}
        </div>
      </header>

      {/* ── Status Panel ─────────────────────────────────────────────────── */}
      <div style={s.statusPanel}>
        <span style={s.statusDot(connectionState === 'connected')} />
        <span style={s.statusText}>{status}</span>
      </div>

      {/* ── Feed Stack ───────────────────────────────────────────────────── */}
      <div style={s.feedStack}>

        {/* Webcam feed */}
        <FeedCard
          title="WEBCAM FEED"
          sub="with timestamp overlay"
          isLive={webcamActive}
          icon="📷"
          placeholder="Waiting for webcam stream from client…"
        >
          <video
            ref={webcamVidRef}
            autoPlay
            muted
            playsInline
            style={{
              ...s.video,
              display: webcamActive ? 'block' : 'none',
            }}
          />
        </FeedCard>

        {/* Screen share feed */}
        <FeedCard
          title="SCREEN SHARE FEED"
          sub="remote display capture"
          isLive={screenActive}
          icon="🖥"
          placeholder="Waiting for screen share stream from client…"
        >
          <video
            ref={screenVidRef}
            autoPlay
            muted
            playsInline
            style={{
              ...s.video,
              display: screenActive ? 'block' : 'none',
            }}
          />
        </FeedCard>

      </div>
    </div>
  );
};

// ─── Sub-Components ───────────────────────────────────────────────────────────

const Badge = ({ color, mono, pulse, children }) => (
  <span style={{
    fontFamily    : mono ? 'var(--font-mono)' : 'var(--font-display)',
    fontSize      : '11px',
    fontWeight    : 600,
    letterSpacing : '0.06em',
    padding       : '4px 10px',
    borderRadius  : '3px',
    border        : `1px solid ${color}`,
    color,
    backgroundColor: `${color}18`,
    animation     : pulse ? 'pulseFade 1.4s ease-in-out infinite' : 'none',
  }}>
    {children}
  </span>
);

const FeedCard = ({ title, sub, isLive, icon, placeholder, children }) => (
  <div style={s.feedCard}>
    <div style={s.feedHeader}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
        <span style={s.feedTitle}>{title}</span>
        <span style={s.feedSub}>{sub}</span>
      </div>
      {isLive && (
        <span style={s.liveTag}>● LIVE</span>
      )}
    </div>

    <div style={s.feedBody}>
      {children}
      {!isLive && (
        <div style={s.placeholder}>
          <span style={s.placeholderIcon}>{icon}</span>
          <span>{placeholder}</span>
        </div>
      )}
    </div>
  </div>
);

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = {
  page: {
    minHeight      : '100vh',
    backgroundColor: 'var(--bg-base)',
    display        : 'flex',
    flexDirection  : 'column',
  },
  topBar: {
    display       : 'flex',
    alignItems    : 'center',
    justifyContent: 'space-between',
    flexWrap      : 'wrap',
    gap           : '12px',
    padding       : '14px 24px',
    borderBottom  : '1px solid var(--border)',
    backgroundColor: 'var(--bg-surface)',
  },
  wordmark: {
    display   : 'flex',
    alignItems: 'baseline',
    gap       : '10px',
  },
  wordmarkIcon: {
    fontSize: '20px',
    color   : 'var(--accent-amber)',
  },
  wordmarkText: {
    fontFamily   : 'var(--font-display)',
    fontSize     : '22px',
    fontWeight   : 800,
    letterSpacing: '0.12em',
    color        : 'var(--text-primary)',
  },
  wordmarkRole: {
    fontFamily   : 'var(--font-display)',
    fontSize     : '14px',
    fontWeight   : 600,
    letterSpacing: '0.1em',
    color        : 'var(--text-muted)',
  },
  badges: {
    display   : 'flex',
    gap       : '8px',
    alignItems: 'center',
    flexWrap  : 'wrap',
  },
  statusPanel: {
    display        : 'flex',
    alignItems     : 'center',
    gap            : '10px',
    padding        : '10px 24px',
    borderBottom   : '1px solid var(--border)',
    backgroundColor: 'var(--bg-surface)',
  },
  statusDot: (active) => ({
    width          : '8px',
    height         : '8px',
    borderRadius   : '50%',
    flexShrink     : 0,
    backgroundColor: active ? 'var(--accent-green)' : 'var(--text-muted)',
    boxShadow      : active ? '0 0 6px var(--accent-green)' : 'none',
    transition     : 'background-color 0.3s, box-shadow 0.3s',
  }),
  statusText: {
    fontFamily: 'var(--font-mono)',
    fontSize  : '13px',
    color     : 'var(--text-secondary)',
  },
  feedStack: {
    flex         : 1,
    display      : 'flex',
    flexDirection: 'column',
    gap          : '20px',
    backgroundColor: 'var(--bg-base)',
    padding      : '24px',
  },
  feedCard: {
    backgroundColor: 'var(--bg-surface)',
    borderRadius   : 'var(--radius-lg)',
    overflow       : 'hidden',
    border         : '1px solid var(--border)',
  },
  feedHeader: {
    display        : 'flex',
    alignItems     : 'center',
    justifyContent : 'space-between',
    padding        : '12px 18px',
    borderBottom   : '1px solid var(--border)',
    backgroundColor: 'var(--bg-elevated)',
  },
  feedTitle: {
    fontFamily   : 'var(--font-display)',
    fontSize     : '14px',
    fontWeight   : 700,
    letterSpacing: '0.09em',
    color        : 'var(--text-primary)',
  },
  feedSub: {
    fontFamily: 'var(--font-mono)',
    fontSize  : '11px',
    color     : 'var(--text-muted)',
  },
  liveTag: {
    fontFamily     : 'var(--font-display)',
    fontSize       : '12px',
    fontWeight     : 700,
    letterSpacing  : '0.1em',
    color          : 'var(--accent-green)',
    backgroundColor: 'rgba(34,197,94,0.1)',
    border         : '1px solid rgba(34,197,94,0.35)',
    padding        : '4px 10px',
    borderRadius   : '3px',
    animation      : 'pulseFade 1.4s ease-in-out infinite',
  },
  feedBody: {
    position       : 'relative',
    minHeight      : '240px',
    backgroundColor: 'var(--bg-base)',
  },
  video: {
    width    : '100%',
    maxHeight: '65vh',
    objectFit: 'contain',
  },
  placeholder: {
    position      : 'absolute',
    inset         : '0',
    display       : 'flex',
    flexDirection : 'column',
    alignItems    : 'center',
    justifyContent: 'center',
    gap           : '12px',
    fontFamily    : 'var(--font-display)',
    fontSize      : '13px',
    fontWeight    : 600,
    letterSpacing : '0.06em',
    color         : 'var(--text-muted)',
    background    : 'repeating-linear-gradient(45deg, transparent, transparent 12px, rgba(255,255,255,0.01) 12px, rgba(255,255,255,0.01) 24px)',
  },
  placeholderIcon: {
    fontSize: '36px',
    opacity : 0.3,
  },
};

export default Host;
