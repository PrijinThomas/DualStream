/**
 * services/webrtc.js
 *
 * Thin wrappers around the browser's RTCPeerConnection API.
 *
 * All ICE servers can be overridden via environment variables:
 *   VITE_STUN_URL  — comma-separated STUN URL(s)
 *   VITE_TURN_URL  — TURN server URL
 *   VITE_TURN_USER — TURN username
 *   VITE_TURN_PASS — TURN credential
 */

// ── ICE Server Configuration ──────────────────────────────────────────────────

const buildIceServers = () => {
  const stun = import.meta.env.VITE_STUN_URL
    ? import.meta.env.VITE_STUN_URL.split(',').map((u) => ({ urls: u.trim() }))
    : [
        { urls: 'stun:stun.l.google.com:19302'  },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
      ];

  const turn = import.meta.env.VITE_TURN_URL
    ? [
        {
          urls      : import.meta.env.VITE_TURN_URL,
          username  : import.meta.env.VITE_TURN_USER ?? '',
          credential: import.meta.env.VITE_TURN_PASS ?? '',
        },
      ]
    : [];

  return [...stun, ...turn];
};

const RTC_CONFIG = {
  iceServers       : buildIceServers(),
  iceTransportPolicy: 'all',
  bundlePolicy      : 'max-bundle',
  rtcpMuxPolicy     : 'require',
};

// ── Factory ───────────────────────────────────────────────────────────────────

/**
 * Creates and configures an RTCPeerConnection.
 *
 * @param {(candidate: RTCIceCandidate) => void} onIceCandidate
 *   Called with each trickle ICE candidate — relay to the remote peer.
 *
 * @param {(event: RTCTrackEvent) => void} onTrack
 *   Called when a remote track arrives (host side).
 *
 * @param {(state: RTCPeerConnectionState) => void} onConnectionStateChange
 *   Called on each connection state transition.
 *
 * @returns {RTCPeerConnection}
 */
export const createPeerConnection = (
  onIceCandidate,
  onTrack,
  onConnectionStateChange,
) => {
  const pc = new RTCPeerConnection(RTC_CONFIG);

  pc.onicecandidate = ({ candidate }) => {
    if (candidate) onIceCandidate(candidate);
  };

  pc.ontrack = onTrack;

  pc.onconnectionstatechange = () => {
    console.log('[webrtc] connection state:', pc.connectionState);
    onConnectionStateChange(pc.connectionState);
  };

  pc.oniceconnectionstatechange = () => {
    console.log('[webrtc] ICE state:', pc.iceConnectionState);
  };

  pc.onicegatheringstatechange = () => {
    console.log('[webrtc] ICE gathering:', pc.iceGatheringState);
  };

  return pc;
};

// ── Offer / Answer ────────────────────────────────────────────────────────────

/**
 * Creates an SDP offer, sets it as the local description, and returns it.
 *
 * @param {RTCPeerConnection} pc
 * @returns {Promise<RTCSessionDescriptionInit>}
 */
export const createOffer = async (pc) => {
  const offer = await pc.createOffer({
    offerToReceiveAudio: false,
    offerToReceiveVideo: false,
  });
  await pc.setLocalDescription(offer);
  console.log('[webrtc] offer created');
  return pc.localDescription;
};

/**
 * Sets the remote description (offer) and creates + returns an SDP answer.
 *
 * @param {RTCPeerConnection} pc
 * @param {RTCSessionDescriptionInit} offerSdp
 * @returns {Promise<RTCSessionDescriptionInit>}
 */
export const createAnswer = async (pc, offerSdp) => {
  await pc.setRemoteDescription(new RTCSessionDescription(offerSdp));
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  console.log('[webrtc] answer created');
  return pc.localDescription;
};

// ── ICE ───────────────────────────────────────────────────────────────────────

/**
 * Safely adds a trickled ICE candidate.
 *
 * @param {RTCPeerConnection} pc
 * @param {RTCIceCandidateInit} candidate
 */
export const addIceCandidate = async (pc, candidate) => {
  try {
    await pc.addIceCandidate(new RTCIceCandidate(candidate));
  } catch (err) {
    // Benign when a null end-of-candidates signal is received
    if (candidate) console.warn('[webrtc] addIceCandidate failed:', err);
  }
};
