/**
 * Landing.jsx — Home Page (/)
 *
 * Explains the DualStream dual-tab workflow and provides
 * navigation buttons to the Transmitter (/client) and Monitor (/host) pages.
 */

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

// ─── Component ────────────────────────────────────────────────────────────────

const Landing = () => {
  const navigate = useNavigate();
  const [tick, setTick] = useState(0);

  // Animate the diagram line
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1200);
    return () => clearInterval(id);
  }, []);

  return (
    <div style={s.page}>

      {/* Background grid texture */}
      <div style={s.bgGrid} aria-hidden />

      {/* ── Header ────────────────────────────────────────────────────────── */}
      <header style={s.header}>
        <span style={s.wordmarkIcon}>◈</span>
        <span style={s.wordmarkText}>DUALSTREAM</span>
      </header>

      {/* ── Hero ──────────────────────────────────────────────────────────── */}
      <main style={s.main}>
        <div style={s.heroTag}>WebRTC · Dual-Feed · Signaling</div>

        <h1 style={s.title}>
          Stream two feeds.<br />
          <span style={s.titleAccent}>One connection.</span>
        </h1>

        <p style={s.subtitle}>
          Transmit live webcam and screen-share simultaneously over a
          peer-to-peer WebRTC channel — with a real-time timestamp overlay
          burned into the camera feed.
        </p>

        {/* ── Flow Diagram ──────────────────────────────────────────────── */}
        <div style={s.diagram}>
          <DiagramNode
            icon="📷"
            label="TRANSMITTER"
            sub="/client"
            color="var(--accent-amber)"
          />

          <div style={s.diagramFlow}>
            <FlowLine active={tick % 2 === 0} label="webcam" />
            <FlowLine active={tick % 2 === 1} label="screen" direction="down" />
          </div>

          <DiagramNode
            icon="🖥"
            label="MONITOR"
            sub="/host"
            color="var(--accent-green)"
          />
        </div>

        {/* ── CTA Buttons ───────────────────────────────────────────────── */}
        <div style={s.ctaRow}>
          <button style={s.btnHost} onClick={() => navigate('/host')}>
            <span style={s.btnIcon}>🖥</span>
            Open Monitor
            <span style={s.btnHint}>Step 1 — open first</span>
          </button>
          <button style={s.btnClient} onClick={() => navigate('/client')}>
            <span style={s.btnIcon}>📷</span>
            Open Transmitter
            <span style={s.btnHint}>Step 2 — start streaming</span>
          </button>
        </div>

        <p style={s.tipText}>
          💡 Open each page in a separate browser tab. Start the Monitor first,
          then the Transmitter.
        </p>
      </main>

      {/* ── Features ──────────────────────────────────────────────────────── */}
      <section style={s.features}>
        {FEATURES.map((f) => (
          <FeatureCard key={f.title} {...f} />
        ))}
      </section>

      {/* ── Footer ────────────────────────────────────────────────────────── */}
      <footer style={s.footer}>
        <span style={s.footerMono}>localhost:5173/host · localhost:5173/client</span>
        <span style={s.footerMuted}>Signaling server · localhost:3001</span>
      </footer>
    </div>
  );
};

// ─── Sub-components ───────────────────────────────────────────────────────────

const DiagramNode = ({ icon, label, sub, color }) => (
  <div style={{ ...s.diagNode, borderColor: color }}>
    <span style={s.diagNodeIcon}>{icon}</span>
    <span style={{ ...s.diagNodeLabel, color }}>{label}</span>
    <code style={s.diagNodeSub}>{sub}</code>
  </div>
);

const FlowLine = ({ active, label, direction }) => (
  <div style={s.flowLineWrap}>
    <div style={{
      ...s.flowDot,
      backgroundColor: active ? 'var(--accent-amber)' : 'var(--text-muted)',
      boxShadow: active ? '0 0 10px var(--accent-amber)' : 'none',
    }} />
    <div style={{
      ...s.flowTrack,
      background: active
        ? 'linear-gradient(90deg, var(--accent-amber), var(--accent-green))'
        : 'var(--border)',
    }} />
    <span style={{ ...s.flowLabel, color: active ? 'var(--text-secondary)' : 'var(--text-muted)' }}>
      {label}
    </span>
    <div style={{
      ...s.flowDot,
      backgroundColor: active ? 'var(--accent-green)' : 'var(--text-muted)',
      boxShadow: active ? '0 0 10px var(--accent-green)' : 'none',
    }} />
  </div>
);

const FeatureCard = ({ icon, title, body }) => (
  <div style={s.featureCard}>
    <span style={s.featureIcon}>{icon}</span>
    <div>
      <div style={s.featureTitle}>{title}</div>
      <div style={s.featureBody}>{body}</div>
    </div>
  </div>
);

// ─── Feature data ─────────────────────────────────────────────────────────────

const FEATURES = [
  {
    icon : '⏱',
    title: 'Timestamp Overlay',
    body : 'HH:MM:SS burned into the canvas stream in real time — no post-processing needed.',
  },
  {
    icon : '📡',
    title: 'Peer-to-Peer WebRTC',
    body : 'Direct browser-to-browser video — minimal latency, no media relay server required.',
  },
  {
    icon : '🔀',
    title: 'Dual Track Routing',
    body : 'Webcam and screen-share travel on the same RTCPeerConnection, identified by stream ID.',
  },
  {
    icon : '⚡',
    title: 'Socket.IO Signaling',
    body : 'Lightweight Node.js server relays SDP and ICE candidates — nothing else touches your streams.',
  },
];

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = {
  page: {
    minHeight      : '100vh',
    backgroundColor: 'var(--bg-base)',
    display        : 'flex',
    flexDirection  : 'column',
    position       : 'relative',
    overflow       : 'hidden',
  },
  bgGrid: {
    position  : 'absolute',
    inset     : 0,
    background: `
      linear-gradient(var(--border) 1px, transparent 1px),
      linear-gradient(90deg, var(--border) 1px, transparent 1px)
    `,
    backgroundSize: '48px 48px',
    opacity   : 0.4,
    pointerEvents: 'none',
  },
  header: {
    display    : 'flex',
    alignItems : 'center',
    gap        : '12px',
    padding    : '18px 32px',
    borderBottom: '1px solid var(--border)',
    backgroundColor: 'rgba(8,10,14,0.85)',
    backdropFilter : 'blur(8px)',
    position   : 'relative',
    zIndex     : 1,
  },
  wordmarkIcon: {
    fontSize: '22px',
    color   : 'var(--accent-amber)',
  },
  wordmarkText: {
    fontFamily   : 'var(--font-display)',
    fontSize     : '24px',
    fontWeight   : 800,
    letterSpacing: '0.14em',
    color        : 'var(--text-primary)',
  },
  main: {
    flex           : 1,
    display        : 'flex',
    flexDirection  : 'column',
    alignItems     : 'center',
    textAlign      : 'center',
    padding        : '64px 24px 40px',
    position       : 'relative',
    zIndex         : 1,
  },
  heroTag: {
    fontFamily   : 'var(--font-mono)',
    fontSize     : '11px',
    fontWeight   : 600,
    letterSpacing: '0.2em',
    color        : 'var(--accent-amber)',
    border       : '1px solid rgba(255,194,51,0.3)',
    padding      : '4px 14px',
    borderRadius : '2px',
    backgroundColor: 'rgba(255,194,51,0.06)',
    marginBottom : '28px',
  },
  title: {
    fontFamily   : 'var(--font-display)',
    fontSize     : 'clamp(38px, 7vw, 72px)',
    fontWeight   : 800,
    letterSpacing: '0.04em',
    lineHeight   : 1.05,
    color        : 'var(--text-primary)',
    marginBottom : '24px',
  },
  titleAccent: {
    color: 'var(--accent-amber)',
  },
  subtitle: {
    fontFamily : 'var(--font-body)',
    fontSize   : '16px',
    fontWeight : 300,
    color      : 'var(--text-secondary)',
    maxWidth   : '560px',
    lineHeight : 1.7,
    marginBottom: '48px',
  },
  diagram: {
    display      : 'flex',
    alignItems   : 'center',
    marginBottom : '48px',
    flexWrap     : 'wrap',
    justifyContent: 'center',
    gap          : '0',
  },
  diagNode: {
    display        : 'flex',
    flexDirection  : 'column',
    alignItems     : 'center',
    gap            : '6px',
    padding        : '16px 24px',
    border         : '1px solid',
    borderRadius   : 'var(--radius-md)',
    backgroundColor: 'var(--bg-surface)',
    minWidth       : '130px',
  },
  diagNodeIcon : { fontSize: '24px' },
  diagNodeLabel: {
    fontFamily   : 'var(--font-display)',
    fontSize     : '13px',
    fontWeight   : 700,
    letterSpacing: '0.1em',
  },
  diagNodeSub: {
    fontFamily: 'var(--font-mono)',
    fontSize  : '11px',
    color     : 'var(--text-muted)',
  },
  diagramFlow: {
    display      : 'flex',
    flexDirection: 'column',
    gap          : '8px',
    padding      : '0 16px',
  },
  flowLineWrap: {
    display    : 'flex',
    alignItems : 'center',
    gap        : '6px',
    transition : 'all 0.4s ease',
  },
  flowDot: {
    width        : '8px',
    height       : '8px',
    borderRadius : '50%',
    flexShrink   : 0,
    transition   : 'all 0.4s ease',
  },
  flowTrack: {
    width : '80px',
    height: '2px',
    borderRadius: '1px',
    transition  : 'all 0.4s ease',
  },
  flowLabel: {
    fontFamily   : 'var(--font-mono)',
    fontSize     : '10px',
    letterSpacing: '0.06em',
    position     : 'absolute',
    transition   : 'color 0.4s ease',
    // inline positioning handled by flex gap
  },
  ctaRow: {
    display  : 'flex',
    gap      : '16px',
    flexWrap : 'wrap',
    justifyContent: 'center',
    marginBottom  : '20px',
  },
  btnHost: {
    display      : 'flex',
    flexDirection: 'column',
    alignItems   : 'flex-start',
    gap          : '2px',
    padding      : '16px 28px',
    border       : '1px solid var(--accent-green)',
    borderRadius : 'var(--radius-md)',
    backgroundColor: 'rgba(0,230,118,0.06)',
    color        : 'var(--accent-green)',
    fontFamily   : 'var(--font-display)',
    fontSize     : '18px',
    fontWeight   : 700,
    letterSpacing: '0.08em',
    cursor       : 'pointer',
    transition   : 'background 0.2s, box-shadow 0.2s',
    minWidth     : '200px',
  },
  btnClient: {
    display      : 'flex',
    flexDirection: 'column',
    alignItems   : 'flex-start',
    gap          : '2px',
    padding      : '16px 28px',
    border       : '1px solid var(--accent-amber)',
    borderRadius : 'var(--radius-md)',
    backgroundColor: 'rgba(255,194,51,0.06)',
    color        : 'var(--accent-amber)',
    fontFamily   : 'var(--font-display)',
    fontSize     : '18px',
    fontWeight   : 700,
    letterSpacing: '0.08em',
    cursor       : 'pointer',
    transition   : 'background 0.2s, box-shadow 0.2s',
    minWidth     : '200px',
  },
  btnIcon: { fontSize: '20px', marginBottom: '2px' },
  btnHint: {
    fontFamily   : 'var(--font-mono)',
    fontSize     : '10px',
    fontWeight   : 400,
    letterSpacing: '0.05em',
    opacity      : 0.65,
  },
  tipText: {
    fontFamily: 'var(--font-body)',
    fontSize  : '13px',
    color     : 'var(--text-muted)',
    maxWidth  : '420px',
  },
  features: {
    display              : 'grid',
    gridTemplateColumns  : 'repeat(auto-fit, minmax(220px, 1fr))',
    gap                  : '1px',
    backgroundColor      : 'var(--border)',
    borderTop            : '1px solid var(--border)',
    borderBottom         : '1px solid var(--border)',
    position             : 'relative',
    zIndex               : 1,
  },
  featureCard: {
    display        : 'flex',
    alignItems     : 'flex-start',
    gap            : '14px',
    padding        : '24px',
    backgroundColor: 'var(--bg-surface)',
  },
  featureIcon : { fontSize: '22px', flexShrink: 0, marginTop: '1px' },
  featureTitle: {
    fontFamily   : 'var(--font-display)',
    fontSize     : '14px',
    fontWeight   : 700,
    letterSpacing: '0.07em',
    color        : 'var(--text-primary)',
    marginBottom : '6px',
  },
  featureBody: {
    fontFamily: 'var(--font-body)',
    fontSize  : '13px',
    color     : 'var(--text-secondary)',
    lineHeight: 1.6,
  },
  footer: {
    display        : 'flex',
    justifyContent : 'space-between',
    flexWrap       : 'wrap',
    gap            : '8px',
    padding        : '12px 32px',
    borderTop      : '1px solid var(--border)',
    backgroundColor: 'var(--bg-surface)',
    position       : 'relative',
    zIndex         : 1,
  },
  footerMono: {
    fontFamily: 'var(--font-mono)',
    fontSize  : '11px',
    color     : 'var(--text-muted)',
  },
  footerMuted: {
    fontFamily: 'var(--font-mono)',
    fontSize  : '11px',
    color     : 'var(--text-muted)',
    opacity   : 0.5,
  },
};

export default Landing;
