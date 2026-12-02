import type { RemotePlayerState } from '../game/types';

export interface VoiceSignalPayload {
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

interface PeerEntry {
  pc: RTCPeerConnection;
  audio: HTMLAudioElement;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export class NearbyVoiceManager {
  private localUid: string;
  private sendSignal: (toUid: string, signal: VoiceSignalPayload) => void;
  private onStatusChange?: (active: boolean, peerCount: number) => void;
  private localStream: MediaStream | null = null;
  private peers = new Map<string, PeerEntry>();
  private mutedUids = new Set<string>();
  private enabled = false;

  constructor(
    localUid: string,
    sendSignal: (toUid: string, signal: VoiceSignalPayload) => void,
    onStatusChange?: (active: boolean, peerCount: number) => void
  ) {
    this.localUid = localUid;
    this.sendSignal = sendSignal;
    this.onStatusChange = onStatusChange;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getPeerCount(): number {
    return this.peers.size;
  }

  public setMutedUids(uids: string[]) {
    this.mutedUids = new Set(uids);
    for (const [peerUid, entry] of this.peers.entries()) {
      entry.audio.muted = this.mutedUids.has(peerUid);
    }
  }

  public async enable(): Promise<{ ok: boolean; error?: string }> {
    if (this.enabled && this.localStream) {
      return { ok: true };
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      return { ok: false, error: 'Microphone or WebRTC voice chat is not supported in this browser.' };
    }
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      this.enabled = true;
      this.emitStatus();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Microphone permission denied. Enable mic access in browser settings.' };
    }
  }

  public disable() {
    this.enabled = false;
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    for (const peerUid of Array.from(this.peers.keys())) {
      this.closePeer(peerUid);
    }
    this.emitStatus();
  }

  public syncNearbyPeers(
    localX: number,
    localZ: number,
    remotePlayers: RemotePlayerState[],
    blockedUids: string[]
  ) {
    if (!this.enabled || !this.localStream) return;
    const blockedSet = new Set(blockedUids);
    const keepUids = new Set<string>();

    for (const p of remotePlayers) {
      if (p.uid === this.localUid || blockedSet.has(p.uid)) continue;
      const dist = Math.hypot(p.x - localX, p.z - localZ);
      if (dist <= 55) {
        keepUids.add(p.uid);
        if (!this.peers.has(p.uid) && this.localUid < p.uid) {
          void this.initiatePeer(p.uid);
        }
      } else if (dist <= 65 && this.peers.has(p.uid)) {
        keepUids.add(p.uid);
      }
    }

    for (const existingUid of Array.from(this.peers.keys())) {
      if (!keepUids.has(existingUid)) {
        this.closePeer(existingUid);
      }
    }
    this.emitStatus();
  }

  public async handleSignal(fromUid: string, signal: VoiceSignalPayload, blockedUids: string[]) {
    if (!this.enabled || !this.localStream || blockedUids.includes(fromUid)) return;
    let entry = this.peers.get(fromUid);
    if (!entry) {
      entry = this.createPeerConnection(fromUid);
    }
    const { pc } = entry;
    try {
      if (signal.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        if (signal.sdp.type === 'offer') {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          this.sendSignal(fromUid, { sdp: pc.localDescription || answer });
        }
      } else if (signal.candidate) {
        await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
      }
    } catch {
      // Ignore transient signaling mismatch
    }
  }

  private async initiatePeer(peerUid: string) {
    if (this.peers.has(peerUid) || !this.localStream) return;
    const entry = this.createPeerConnection(peerUid);
    try {
      const offer = await entry.pc.createOffer();
      await entry.pc.setLocalDescription(offer);
      this.sendSignal(peerUid, { sdp: entry.pc.localDescription || offer });
    } catch {
      this.closePeer(peerUid);
    }
  }

  private createPeerConnection(peerUid: string): PeerEntry {
    const pc = new RTCPeerConnection(RTC_CONFIG);
    const audio = document.createElement('audio');
    audio.autoplay = true;
    audio.muted = this.mutedUids.has(peerUid);

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        if (this.localStream) pc.addTrack(track, this.localStream);
      });
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendSignal(peerUid, { candidate: ev.candidate.toJSON() });
      }
    };

    pc.ontrack = (ev) => {
      if (ev.streams[0]) {
        audio.srcObject = ev.streams[0];
        audio.muted = this.mutedUids.has(peerUid);
        void audio.play().catch(() => {});
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.closePeer(peerUid);
      }
    };

    const entry: PeerEntry = { pc, audio };
    this.peers.set(peerUid, entry);
    this.emitStatus();
    return entry;
  }

  private closePeer(peerUid: string) {
    const entry = this.peers.get(peerUid);
    if (!entry) return;
    entry.pc.close();
    entry.audio.srcObject = null;
    this.peers.delete(peerUid);
    this.emitStatus();
  }

  private emitStatus() {
    this.onStatusChange?.(this.enabled, this.peers.size);
  }

  public dispose() {
    this.disable();
  }
}
