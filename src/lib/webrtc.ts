import { RealtimeChannel } from '@supabase/supabase-js';

/**
 * Canal de transporte Hibrido (Host-Authoritative para 2 a 6 jogadores):
 * - Tenta abrir DataChannels WebRTC P2P entre Host e Guests via Supabase Signaling (zero cota de msg).
 * - Caso CGNAT/4G/firewall bloqueie P2P sem TURN, faz fallback automatico para Supabase Realtime Broadcast.
 */
export type GamePacket =
  | { type: 'state'; payload: any }
  | { type: 'shot'; from: string; aimX: number; aimY: number; ts: number }
  | { type: 'aim'; from: string; aimX: number; aimY: number }
  | {
      type: 'input';
      from: string;
      moveX: number;
      moveY: number;
      actionA: boolean;
      actionB: boolean;
      seq?: number;
    }
  | { type: 'pick'; from: string; value: number }
  | {
      type: 'beat_hit';
      from: string;
      noteId: number;
      lane: number;
      offsetMs: number;
      clientElapsedMs: number;
    };

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export class HybridGameTransport {
  private channel: RealtimeChannel;
  private userId: string;
  private hostId: string;
  private isHost: boolean;
  private peers = new Map<string, RTCPeerConnection>();
  private dataChannels = new Map<string, RTCDataChannel>();
  private onPacket: (packet: GamePacket) => void;
  private disposed = false;

  constructor(
    channel: RealtimeChannel,
    userId: string,
    hostId: string,
    onPacket: (packet: GamePacket) => void
  ) {
    this.channel = channel;
    this.userId = userId;
    this.hostId = hostId;
    this.isHost = userId === hostId;
    this.onPacket = onPacket;
    this.bindSignaling();
  }

  private bindSignaling() {
    this.channel.on('broadcast', { event: 'rtc_signal' }, async ({ payload }) => {
      if (this.disposed || !payload || payload.to !== this.userId) return;
      const from = payload.from as string;

      try {
        if (payload.kind === 'offer' && this.isHost) {
          const pc = this.createPeer(from);
          pc.ondatachannel = (ev) => this.setupDataChannel(from, ev.channel);
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          this.channel.send({
            type: 'broadcast',
            event: 'rtc_signal',
            payload: { from: this.userId, to: from, kind: 'answer', sdp: answer },
          });
        } else if (payload.kind === 'answer' && !this.isHost) {
          const pc = this.peers.get(from);
          if (pc) {
            await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          }
        } else if (payload.kind === 'ice') {
          const pc = this.peers.get(from);
          if (pc && payload.candidate) {
            await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
          }
        }
      } catch {
        // Fallback para Broadcast continua funcional se WebRTC falhar
      }
    });

    // Fallback automatico via Broadcast
    this.channel.on('broadcast', { event: 'game_pkt' }, ({ payload }) => {
      if (this.disposed || !payload) return;
      if (payload.sender === this.userId) return;
      this.onPacket(payload.packet as GamePacket);
    });
  }

  private createPeer(remoteId: string): RTCPeerConnection {
    const existing = this.peers.get(remoteId);
    if (existing) existing.close();

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.channel.send({
          type: 'broadcast',
          event: 'rtc_signal',
          payload: {
            from: this.userId,
            to: remoteId,
            kind: 'ice',
            candidate: ev.candidate.toJSON(),
          },
        });
      }
    };
    this.peers.set(remoteId, pc);
    return pc;
  }

  private setupDataChannel(remoteId: string, dc: RTCDataChannel) {
    dc.onmessage = (ev) => {
      try {
        const pkt = JSON.parse(ev.data) as GamePacket;
        this.onPacket(pkt);
      } catch {
        // ignora pacote malformado
      }
    };
    dc.onclose = () => {
      this.dataChannels.delete(remoteId);
    };
    this.dataChannels.set(remoteId, dc);
  }

  async connectToHost() {
    if (this.isHost || typeof RTCPeerConnection === 'undefined') return;
    try {
      const pc = this.createPeer(this.hostId);
      const dc = pc.createDataChannel('game', { ordered: false, maxRetransmits: 0 });
      this.setupDataChannel(this.hostId, dc);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.channel.send({
        type: 'broadcast',
        event: 'rtc_signal',
        payload: { from: this.userId, to: this.hostId, kind: 'offer', sdp: offer },
      });
    } catch {
      // Usa Broadcast automaticamente
    }
  }

  sendToHost(packet: GamePacket) {
    if (this.isHost) {
      this.onPacket(packet);
      return;
    }
    const dc = this.dataChannels.get(this.hostId);
    if (dc && dc.readyState === 'open') {
      dc.send(JSON.stringify(packet));
    } else {
      this.channel.send({
        type: 'broadcast',
        event: 'game_pkt',
        payload: { sender: this.userId, packet },
      });
    }
  }

  broadcastFromHost(packet: GamePacket) {
    if (!this.isHost) return;
    const raw = JSON.stringify(packet);
    let sentP2P = 0;

    this.dataChannels.forEach((dc) => {
      if (dc.readyState === 'open') {
        dc.send(raw);
        sentP2P++;
      }
    });

    if (sentP2P === 0 || sentP2P < this.peers.size) {
      this.channel.send({
        type: 'broadcast',
        event: 'game_pkt',
        payload: { sender: this.userId, packet },
      });
    }
  }

  dispose() {
    this.disposed = true;
    this.dataChannels.forEach((dc) => dc.close());
    this.peers.forEach((pc) => pc.close());
    this.dataChannels.clear();
    this.peers.clear();
  }
}
