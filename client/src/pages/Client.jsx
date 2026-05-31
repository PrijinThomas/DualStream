/**
 * Client.jsx — Streamer Page (/client)
 *
 * Responsibilities:
 *  1. Capture webcam via getUserMedia()
 *  2. Render webcam frames onto a Canvas with a live HH:MM:SS timestamp overlay
 *  3. Capture screen via getDisplayMedia()
 *  4. Establish one RTCPeerConnection carrying both video tracks
 *  5. Identify each track's stream so the host can route them correctly
 */

import React, {
  useEffect, useRef, useState, useCallback,
} from 'react';
import { getSocket }           from '../services/socket';
import {
  createPeerConnection,
  createOffer,
  addIceCandidate,
} from '../services/webrtc';

// ─── Timestamp Overlay Config ─────────────────────────────────────────────────

const TS = {
  font   : 'bold 30px Arial',   // per spec: Arial 30px
  color  : '#ff2020',           // red
  bgColor: 'rgba(0,0,0,0.55)', // semi-transparent black
  padX   : 12,
  padY   : 8,
  x      : 10,
  y      : 10,
};

// ─── Component ────────────────────────────────────────────────────────────────

const Client = () => {
  // DOM refs
  const canvasRef     = useRef(null); // Canvas element shown as webcam preview
  const hiddenVidRef  = useRef(null); // Hidden <video> that receives raw webcam
  const screenVidRef  = useRef(null); // Screen-share preview element

  // Service refs (don't trigger re-renders)
  const pcRef                = useRef(null);
  const socketRef            = useRef(null);
  const webcamStreamRef      = useRef(null);
  const screenStreamRef      = useRef(null);
  const rafRef               = useRef(null);  // requestAnimationFrame handle
  const pendingCandidatesRef = useRef([]);    // ICE buffer before remote desc is set

  // UI state
  const [isStreaming,       setIsStreaming]       = useState(false);
  const [status,            setStatus]            = useState('Awaiting host connection…');
  const [connectionState,   setConnectionState]   = useState('new');
  const [hostConnected,     setHostConnected]      = useState(false);
  const [error,             setError]             = useState('');

  // ── Canvas Render Loop ──────────────────────────────────────────────────────

  /**
   * Draws one webcam frame onto the canvas, then overlays the current time.
   * Loops indefinitely via requestAnimationFrame until cancelled.
   */
  const renderFrame = useCallback(() => {
    const canvas = canvasRef.current;
    const video  = hiddenVidRef.current;
    if (!canvas || !video) return;

    const ctx = canvas.getContext('2d');

    // Only paint when the video has real pixel data
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      // 1. Draw webcam frame
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      // 2. Build timestamp string HH:MM:SS
      const now = new Date();
      const h   = String(now.getHours()  ).padStart(2, '0');
      const m   = String(now.getMinutes()).padStart(2, '0');
      const s   = String(now.getSeconds()).padStart(2, '0');
      const ts  = `${h}:${m}:${s}`;

      // 3. Measure text for background box
      ctx.font = TS.font;
      const tw = ctx.measureText(ts).width;
      const bw = tw + TS.padX * 2;
      const bh = 30 + TS.padY * 2;   // 30px font height

      // 4. Draw semi-transparent background
      ctx.fillStyle = TS.bgColor;
      ctx.fillRect(TS.x, TS.y, bw, bh);

      // 5. Draw red timestamp text
      ctx.fillStyle = TS.color;
      ctx.fillText(ts, TS.x + TS.padX, TS.y + TS.padY + 26);
    }

    rafRef.current = requestAnimationFrame(renderFrame);
  }, []);

  // ── Socket Setup ────────────────────────────────────────────────────────────

  useEffect(() => {
    const socket = getSocket();
    socketRef.current = socket;

    socket.emit('join', 'client');

    socket.on('joined', ({ role }) => {
      setStatus(`Connected to server as ${role}`);
    });

    socket.on('peer-connected', () => {
      setHostConnected(true);
      setStatus('Host is online — ready to stream');
    });

    socket.on('peer-disconnected', () => {
      setHostConnected(false);
      setStatus('Host disconnected');
      stopStreaming();
    });

    socket.on('answer', async (answerSdp) => {
      if (!pcRef.current) return;
      try {
        await pcRef.current.setRemoteDescription(
          new RTCSessionDescription(answerSdp)
        );
        console.log('[Client] Remote description set (answer)');
        // Flush any ICE candidates buffered while we waited for the answer
        for (const c of pendingCandidatesRef.current) {
          await addIceCandidate(pcRef.current, c);
        }
        pendingCandidatesRef.current = [];
      } catch (err) {
        console.error('[Client] setRemoteDescription failed:', err);
      }
    });

    socket.on('ice-candidate', async (candidate) => {
      if (!pcRef.current?.remoteDescription) {
        // Buffer until remote description is ready
        pendingCandidatesRef.current.push(candidate);
        return;
      }
      await addIceCandidate(pcRef.current, candidate);
    });

    socket.on('error', ({ message }) => setError(message));

    return () => {
      socket.off('joined');
      socket.off('peer-connected');
      socket.off('peer-disconnected');
      socket.off('answer');
      socket.off('ice-candidate');
      socket.off('error');
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Stop Streaming ──────────────────────────────────────────────────────────

  const stopStreaming = useCallback(() => {
    // Cancel canvas render loop
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    // Stop all media tracks
    webcamStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    webcamStreamRef.current = null;
    screenStreamRef.current = null;

    // Close RTCPeerConnection
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }

    // Clear video elements
    if (hiddenVidRef.current)  hiddenVidRef.current.srcObject  = null;
    if (screenVidRef.current)  screenVidRef.current.srcObject  = null;

    // Clear canvas
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    pendingCandidatesRef.current = [];
    setIsStreaming(false);
    setConnectionState('new');
    setStatus('Stopped — click Start to stream again');
  }, []);

  // ── Start Streaming ─────────────────────────────────────────────────────────

  const startStreaming = useCallback(async () => {
    setError('');
    setStatus('Requesting webcam access…');

    try {
      // ── Step 1: Webcam ─────────────────────────────────────────────────────
      let webcamStream;
      try {
        webcamStream = await navigator.mediaDevices.getUserMedia({
          video: {
            width    : { ideal: 1280 },
            height   : { ideal: 720  },
            frameRate: { ideal: 30   },
          },
          audio: false,
        });
      } catch (err) {
        if (err.name === 'NotAllowedError') {
          throw new Error('Webcam access was denied. Please allow camera permissions and try again.');
        }
        if (err.name === 'NotFoundError') {
          throw new Error('No webcam found. Please connect a camera and try again.');
        }
        throw err;
      }
      webcamStreamRef.current = webcamStream;

      // ── Step 2: Canvas timestamp overlay setup ─────────────────────────────
      const hiddenVideo = hiddenVidRef.current;
      hiddenVideo.srcObject = webcamStream;
      hiddenVideo.muted     = true;
      hiddenVideo.playsInline = true;

      // Wait for video metadata (we need videoWidth/videoHeight)
      await new Promise((resolve, reject) => {
        if (hiddenVideo.readyState >= 1) return resolve();
        hiddenVideo.onloadedmetadata = resolve;
        hiddenVideo.onerror          = () => reject(new Error('Webcam video failed to load'));
      });
      await hiddenVideo.play();

      // Size the canvas to match webcam resolution
      const canvas = canvasRef.current;
      canvas.width  = hiddenVideo.videoWidth  || 1280;
      canvas.height = hiddenVideo.videoHeight || 720;

      // Kick off the render loop (draws frames + timestamp)
      rafRef.current = requestAnimationFrame(renderFrame);

      // ── Step 3: Screen share ───────────────────────────────────────────────
      setStatus('Requesting screen share…');
      let screenStream;
      try {
        screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 30 } },
          audio: false,
        });
      } catch (err) {
        if (err.name === 'NotAllowedError') {
          throw new Error('Screen share was cancelled or denied. Please try again and allow screen sharing.');
        }
        throw err;
      }
      screenStreamRef.current = screenStream;
      screenVidRef.current.srcObject = screenStream;

      // Handle user stopping screen share from the browser's built-in UI
      screenStream.getVideoTracks()[0].addEventListener('ended', () => {
        setStatus('Screen share ended by user');
        stopStreaming();
      });

      // ── Step 4: RTCPeerConnection ──────────────────────────────────────────
      setStatus('Establishing WebRTC connection…');

      const pc = createPeerConnection(
        // ICE candidate handler → relay to host via socket
        (candidate) => socketRef.current?.emit('ice-candidate', candidate),

        // No incoming tracks expected on the client side
        () => {},

        // Connection state changes
        (state) => {
          setConnectionState(state);
          if (state === 'connected')    setStatus('● Streaming live to host');
          if (state === 'failed')       setError('WebRTC connection failed. Check STUN/TURN config.');
          if (state === 'disconnected') setStatus('Connection interrupted…');
          if (state === 'closed')       setStatus('Connection closed');
        }
      );
      pcRef.current = pc;

      // ── Step 5: Add tracks with distinct MediaStreams ──────────────────────
      //
      // Each track is packaged in its own MediaStream so the host can identify
      // it by stream.id. We send both stream IDs to the host via socket before
      // the offer so it can map them correctly on arrival.

      const canvasStream = canvas.captureStream(30);

      const webcamSendStream = new MediaStream([canvasStream.getVideoTracks()[0]]);
      const screenSendStream = new MediaStream([screenStream.getVideoTracks()[0]]);

      pc.addTrack(canvasStream.getVideoTracks()[0], webcamSendStream);
      pc.addTrack(screenStream.getVideoTracks()[0],  screenSendStream);

      // Tell the host which stream ID is which feed
      socketRef.current?.emit('stream-info', {
        webcamStreamId: webcamSendStream.id,
        screenStreamId: screenSendStream.id,
      });

      // ── Step 6: Create and send offer ─────────────────────────────────────
      const offer = await createOffer(pc);
      socketRef.current?.emit('offer', offer);

      setIsStreaming(true);
      setStatus('Offer sent — waiting for host to answer…');

    } catch (err) {
      console.error('[Client] startStreaming error:', err);
      setError(err.message ?? 'An unexpected error occurred. Please try again.');
      setStatus('Error — see message above');
      stopStreaming();
    }
  }, [renderFrame, stopStreaming]);

  // ── Cleanup on unmount ──────────────────────────────────────────────────────

  useEffect(() => () => stopStreaming(), [stopStreaming]);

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
          <span style={s.wordmarkRole}>/ TRANSMITTER</span>
        </div>

        <div style={s.badges}>
          <Badge color={hostConnected ? 'var(--accent-green)' : 'var(--accent-red)'}>
            {hostConnected ? 'HOST ONLINE' : 'HOST OFFLINE'}
          </Badge>
          <Badge color={rtcColor} mono>
            RTC:{connectionState.toUpperCase()}
          </Badge>
          {isStreaming && <Badge color="var(--accent-amber)" pulse>● LIVE</Badge>}
        </div>
      </header>

      {/* ── Error Banner ─────────────────────────────────────────────────── */}
      {error && (
        <div style={s.errorBanner}>
          <span style={s.errorIcon}>⚠</span> {error}
        </div>
      )}

      {/* ── Control Panel ────────────────────────────────────────────────── */}
      <div style={s.controlPanel}>
        <div style={s.statusLine}>
          <span style={s.statusDot(isStreaming)} />
          <span style={s.statusText}>{status}</span>
        </div>

        <button
          style={{
            ...s.btn,
            ...(isStreaming
              ? s.btnStop
              : hostConnected ? s.btnStart : s.btnDisabled),
          }}
          onClick={isStreaming ? stopStreaming : startStreaming}
          disabled={!hostConnected && !isStreaming}
        >
          {isStreaming ? '◼  STOP STREAM' : '▶  START STREAM'}
        </button>

        {!hostConnected && !isStreaming && (
          <p style={s.hint}>
            Open <code style={s.code}>localhost:5173/host</code> in another tab first.
          </p>
        )}
      </div>

      {/* ── Preview Grid ─────────────────────────────────────────────────── */}
      <div style={s.previewGrid}>

        {/* Webcam with timestamp */}
        <div style={s.feedCard}>
          <div style={s.feedHeader}>
            <span style={s.feedLabel}>WEBCAM · TIMESTAMP OVERLAY</span>
            <span style={s.feedSub}>Canvas capture stream</span>
          </div>
          <div style={s.videoWrap}>
            <canvas
              ref={canvasRef}
              style={{
                ...s.canvas,
                opacity: isStreaming ? 1 : 0.3,
              }}
            />
            {!isStreaming && (
              <div style={s.placeholder}>
                <span style={s.placeholderIcon}>📷</span>
                <span>Webcam preview will appear here</span>
              </div>
            )}
          </div>
        </div>

        {/* Screen share */}
        <div style={s.feedCard}>
          <div style={s.feedHeader}>
            <span style={s.feedLabel}>SCREEN SHARE</span>
            <span style={s.feedSub}>getDisplayMedia stream</span>
          </div>
          <div style={s.videoWrap}>
            <video
              ref={screenVidRef}
              autoPlay
              muted
              playsInline
              style={{
                ...s.video,
                opacity: isStreaming ? 1 : 0,
              }}
            />
            {!isStreaming && (
              <div style={s.placeholder}>
                <span style={s.placeholderIcon}>🖥</span>
                <span>Screen preview will appear here</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Hidden raw webcam feed — fed into canvas */}
      <video ref={hiddenVidRef} muted playsInline style={{ display: 'none' }} />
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

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = {
  page: {
    minHeight      : '100vh',
    backgroundColor: 'var(--bg-base)',
    display        : 'flex',
    flexDirection  : 'column',
    gap            : '0',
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
    fontSize  : '20px',
    color     : 'var(--accent-amber)',
    lineHeight: 1,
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
  errorBanner: {
    display        : 'flex',
    alignItems     : 'center',
    gap            : '10px',
    padding        : '12px 24px',
    backgroundColor: 'rgba(239,68,68,0.1)',
    borderBottom   : '1px solid rgba(239,68,68,0.3)',
    color          : '#fca5a5',
    fontFamily     : 'var(--font-body)',
    fontSize       : '14px',
  },
  errorIcon: { fontSize: '18px' },
  controlPanel: {
    display       : 'flex',
    alignItems    : 'center',
    flexWrap      : 'wrap',
    gap           : '16px',
    padding       : '18px 24px',
    borderBottom  : '1px solid var(--border)',
    backgroundColor: 'var(--bg-surface)',
  },
  statusLine: {
    display   : 'flex',
    alignItems: 'center',
    gap       : '10px',
    flex      : '1 1 220px',
  },
  statusDot: (active) => ({
    width          : '8px',
    height         : '8px',
    borderRadius   : '50%',
    backgroundColor: active ? 'var(--accent-amber)' : 'var(--text-muted)',
    flexShrink     : 0,
    boxShadow      : active ? '0 0 6px var(--accent-amber)' : 'none',
  }),
  statusText: {
    fontFamily: 'var(--font-mono)',
    fontSize  : '13px',
    color     : 'var(--text-secondary)',
  },
  btn: {
    fontFamily   : 'var(--font-display)',
    fontSize     : '15px',
    fontWeight   : 700,
    letterSpacing: '0.08em',
    padding      : '10px 28px',
    border       : 'none',
    borderRadius : 'var(--radius-sm)',
    cursor       : 'pointer',
    transition   : 'transform 0.12s, opacity 0.12s',
    outline      : 'none',
    whiteSpace   : 'nowrap',
  },
  btnStart: {
    backgroundColor: 'var(--accent-amber)',
    color          : '#0b0c0e',
  },
  btnStop: {
    backgroundColor: 'var(--accent-red)',
    color          : '#fff',
  },
  btnDisabled: {
    backgroundColor: 'var(--bg-elevated)',
    color          : 'var(--text-muted)',
    cursor         : 'not-allowed',
  },
  hint: {
    fontFamily: 'var(--font-body)',
    fontSize  : '13px',
    color     : 'var(--text-muted)',
  },
  code: {
    fontFamily     : 'var(--font-mono)',
    fontSize       : '12px',
    backgroundColor: 'var(--bg-elevated)',
    padding        : '2px 6px',
    borderRadius   : 'var(--radius-sm)',
    color          : 'var(--accent-amber)',
  },
  previewGrid: {
    flex              : 1,
    display           : 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
    gap               : '1px',
    backgroundColor   : 'var(--border)',
    border            : '1px solid var(--border)',
    margin            : '24px',
    borderRadius      : 'var(--radius-lg)',
    overflow          : 'hidden',
  },
  feedCard: {
    backgroundColor: 'var(--bg-surface)',
    display        : 'flex',
    flexDirection  : 'column',
  },
  feedHeader: {
    display       : 'flex',
    alignItems    : 'center',
    justifyContent: 'space-between',
    padding       : '10px 16px',
    borderBottom  : '1px solid var(--border)',
  },
  feedLabel: {
    fontFamily   : 'var(--font-display)',
    fontSize     : '13px',
    fontWeight   : 700,
    letterSpacing: '0.08em',
    color        : 'var(--text-secondary)',
  },
  feedSub: {
    fontFamily: 'var(--font-mono)',
    fontSize  : '11px',
    color     : 'var(--text-muted)',
  },
  videoWrap: {
    position: 'relative',
    flex    : 1,
    minHeight: '220px',
    backgroundColor: 'var(--bg-base)',
  },
  canvas: {
    width     : '100%',
    height    : '100%',
    objectFit : 'contain',
    display   : 'block',
    transition: 'opacity 0.3s',
  },
  video: {
    width     : '100%',
    height    : '100%',
    objectFit : 'contain',
    display   : 'block',
    transition: 'opacity 0.3s',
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
    fontSize      : '14px',
    fontWeight    : 600,
    letterSpacing : '0.06em',
    color         : 'var(--text-muted)',
  },
  placeholderIcon: {
    fontSize: '32px',
    opacity : 0.4,
  },
};

// Inject pulse animation
const styleEl = document.createElement('style');
styleEl.textContent = `
  @keyframes pulseFade {
    0%, 100% { opacity: 1; }
    50%       { opacity: 0.4; }
  }
`;
document.head.appendChild(styleEl);

export default Client;
