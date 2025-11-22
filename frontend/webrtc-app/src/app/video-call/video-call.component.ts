// video-call.component.ts
import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { WebrtcService } from '../webrtc.service';

@Component({
  selector: 'app-video-call',
  templateUrl: './video-call.component.html',
  styleUrls: ['./video-call.component.css']
})
export class VideoCallComponent implements OnInit, OnDestroy {
  @ViewChild('localVideo') localVideo!: ElementRef<HTMLVideoElement>;
  @ViewChild('remoteVideo') remoteVideo!: ElementRef<HTMLVideoElement>;

  roomId = 'room1'; // simple fixed room; you can wire up input to change
  wsUrl = 'ws://localhost:8080/ws'; // change to wss:// in prod

  constructor(public rtc: WebrtcService) {}

  async ngOnInit() {
    // subscribe to remote stream updates
    this.rtc.remoteStream.subscribe(stream => {
      if (this.remoteVideo && this.remoteVideo.nativeElement) {
        this.remoteVideo.nativeElement.srcObject = stream;
        if (stream) this.remoteVideo.nativeElement.play().catch(()=>{});
      }
    });
  }

  async startLocal() {
    await this.rtc.initLocalVideo(this.localVideo.nativeElement);
  }

  connect() {
    this.rtc.connectSignaling(this.wsUrl, this.roomId);
    this.rtc.createPeerConnection();
  }

  async call() {
    await this.rtc.makeOffer();
  }

  hangup() {
    this.rtc.hangUp();
  }

  ngOnDestroy() {
    this.rtc.hangUp();
  }
}
