# METHODOLOGY

## Problem Statement

The objective of this project was to design and implement a real-time video streaming application capable of simultaneously transmitting both webcam and screen-sharing feeds from a client interface to a separate host dashboard.

Additionally, the application was required to embed a live digital timestamp (HH:MM:SS) into the webcam feed before transmission, ensuring that the receiving host continuously observes the timestamped stream.

The solution needed to achieve low latency, maintain stream quality, and provide reliable communication between peers.

---

# Architecture Choice

## Why WebRTC?

WebRTC was selected because it is specifically designed for real-time peer-to-peer communication.

Advantages:

* Extremely low latency
* Direct browser-to-browser media transmission
* Built-in support for audio/video streaming
* Native browser support
* Reduced server bandwidth usage

Since the assignment required real-time video delivery, WebRTC was the most appropriate protocol.

---

## Why Socket.IO?

WebRTC requires a signaling mechanism to exchange:

* SDP Offers
* SDP Answers
* ICE Candidates

Socket.IO was selected because it provides:

* Persistent real-time communication
* Event-driven architecture
* Automatic reconnection
* Cross-browser compatibility

The signaling server handles connection negotiation while media traffic remains peer-to-peer.

---

## Why React?

React was selected because it provides:

* Component-based architecture
* Efficient state management
* Reusable UI components
* Fast development workflow

The separation between Client and Host pages was easily managed through React routing.

---

## Why HTML5 Canvas?

The assignment required embedding a live timestamp directly into the transmitted video stream.

HTML5 Canvas provided an efficient solution:

1. Capture webcam frames.
2. Render frames onto a canvas.
3. Draw timestamp overlay.
4. Capture canvas output as a MediaStream.
5. Send resulting stream via WebRTC.

This ensured the timestamp became part of the transmitted video itself.

---

# System Architecture

```text
Client Browser
    |
    | SDP / ICE Exchange
    |
Socket.IO Signaling Server
    |
    |
Host Browser

Actual Media Flow:

Client Browser
       |
       |
WebRTC Peer Connection
       |
       |
Host Browser
```

Media never passes through the backend server.

The backend is used exclusively for signaling.

---

# Challenges Faced

## 1. Simultaneous Transmission of Multiple Streams

The application needed to transmit both webcam and screen-share feeds concurrently.

Challenge:

Managing multiple media tracks within a single peer connection.

---

## 2. Timestamp Embedding

The timestamp had to be permanently visible on the transmitted webcam feed rather than simply displayed in the browser UI.

Challenge:

Embedding visual information directly into the outgoing video stream.

---

## 3. ICE Candidate Handling

WebRTC requires successful exchange of ICE candidates to establish connectivity between peers.

Challenge:

Ensuring reliable candidate exchange and connection establishment.

---

## 4. Browser Permission Management

The application requires access to:

* Webcam
* Screen Sharing

Challenge:

Handling user denial and unexpected permission failures gracefully.

---

## 5. Stream Identification

The host dashboard must distinguish between:

* Webcam stream
* Screen-share stream

Challenge:

Correctly mapping incoming tracks to their corresponding display elements.

---

# Solutions

## Multiple Media Tracks

Both webcam and screen-share tracks were added to a single RTCPeerConnection using addTrack().

This simplified connection management and reduced signaling complexity.

---

## Canvas-Based Timestamp Rendering

A rendering loop continuously draws:

* Webcam frame
* Timestamp overlay

onto a canvas.

The canvas output stream is captured and transmitted instead of the original webcam stream.

---

## Socket.IO Signaling

Dedicated signaling events were implemented for:

* Offer exchange
* Answer exchange
* ICE candidate exchange

This ensured reliable WebRTC session negotiation.

---

## Error Handling

User-friendly error handling was implemented for:

* Webcam permission denial
* Screen-share cancellation
* WebRTC failures
* ICE failures
* Peer disconnections

---

## Connection Monitoring

WebRTC connection state changes are monitored to provide real-time connection status updates to users.

---

# Future Improvements

## TURN Server Integration

Current implementation uses STUN servers.

TURN servers would improve connectivity in restrictive network environments.

---

## Multi-User Support

Allow multiple clients to connect simultaneously to a single host dashboard.

---

## Authentication

Implement secure login and access control mechanisms.

---

## Recording Support

Allow hosts to record incoming streams for auditing and playback purposes.

---

## Adaptive Bitrate Streaming

Improve video quality under varying network conditions.

---

## Production Deployment

Deploy signaling services and monitoring infrastructure using cloud platforms such as AWS, Azure, or GCP.

---

# Conclusion

The implemented solution successfully fulfills all assignment requirements by enabling simultaneous webcam and screen-share transmission using WebRTC while embedding a live timestamp into the outgoing webcam stream. The architecture minimizes latency through peer-to-peer communication and maintains scalability through a lightweight signaling server design.
