// webrtc.service.ts
import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class WebrtcService {
  localStream?: MediaStream;
  remoteStream = new BehaviorSubject<MediaStream | null>(null);
  pc?: RTCPeerConnection;
  ws?: WebSocket;
  roomId?: string;

  // Use Google STUN server
  pcConfig: RTCConfiguration = {
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
  };

  async initLocalVideo(videoElement: HTMLVideoElement) {
    this.localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    videoElement.srcObject = this.localStream;
    await videoElement.play();
  }

  connectSignaling(wsUrl: string, roomId: string) {
    this.roomId = roomId;
    this.ws = new WebSocket(wsUrl);
    this.ws.onopen = () => {
      this.send({ type: 'join', room: roomId });
    };
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      this.handleSignalMessage(msg);
    };
  }

  send(obj: any) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify(obj));
  }

  async createPeerConnection() {
    this.pc = new RTCPeerConnection(this.pcConfig);

    // remote stream
    const remoteStream = new MediaStream();
    this.pc.ontrack = (ev) => {
      ev.streams[0].getTracks().forEach(t => remoteStream.addTrack(t));
      this.remoteStream.next(remoteStream);
    };

    // local tracks
    if (this.localStream) {
      this.localStream.getTracks().forEach(track => this.pc!.addTrack(track, this.localStream!));
    }

    // ICE candidates -> send via signaling
    this.pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.send({ type: 'ice', room: this.roomId, payload: ev.candidate });
      }
    };
  }

  async makeOffer() {
    if (!this.pc) await this.createPeerConnection();
    const offer = await this.pc!.createOffer();
    await this.pc!.setLocalDescription(offer);
    this.send({ type: 'offer', room: this.roomId, payload: offer });
  }

  async handleSignalMessage(msg: any) {
    switch (msg.type) {
      case 'offer':
        if (!this.pc) await this.createPeerConnection();
        await this.pc!.setRemoteDescription(new RTCSessionDescription(msg.payload));
        const answer = await this.pc!.createAnswer();
        await this.pc!.setLocalDescription(answer);
        this.send({ type: 'answer', room: this.roomId, payload: answer });
        break;
      case 'answer':
        if (this.pc) {
          await this.pc.setRemoteDescription(new RTCSessionDescription(msg.payload));
        }
        break;
      case 'ice':
        if (this.pc && msg.payload) {
          try {
            await this.pc.addIceCandidate(new RTCIceCandidate(msg.payload));
          } catch (e) {
            console.warn('addIceCandidate error', e);
          }
        }
        break;
    }
  }

  hangUp() {
    if (this.pc) {
      this.pc.close();
      this.pc = undefined;
    }
    if (this.ws && this.roomId) {
      this.send({ type: 'leave', room: this.roomId });
    }
    this.ws?.close();
    this.ws = undefined;
    this.remoteStream.next(null);
    this.localStream?.getTracks().forEach(t => t.stop());
  }
}
