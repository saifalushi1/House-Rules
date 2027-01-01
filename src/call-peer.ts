// Adapted from Cue Us In. Each pair negotiates one microphone and one camera.
type Socket = { connected:boolean; emit(event:string,data?:unknown):void };
export type Streams = { voice: MediaStream; camera: MediaStream };
type Signal = { epoch:string; description?:RTCSessionDescriptionInit; candidate?:RTCIceCandidateInit };

export class Connection {
  pc:RTCPeerConnection|null=null;
  tracks:(MediaStreamTrack|null)[]=[null,null];
  remote:Streams={voice:new MediaStream(),camera:new MediaStream()};
  epoch='';
  pending=new Map<string,RTCIceCandidateInit[]>();
  recoveryAttempts=0;
  private recoveryTimer:ReturnType<typeof setTimeout>|null=null;
  private disconnectTimer:ReturnType<typeof setTimeout>|null=null;
  private recoveryExhausted=false;
  private signalQueue:Promise<void>=Promise.resolve();
  private lifetime=0;
  constructor(public socket:Socket,public config:RTCConfiguration,public host:boolean,public onStreams:(s:Streams)=>void,public onState:(s:string)=>void,public onError:(message:string)=>void) {}
  reset() {
    this.clearRecovery();this.recoveryAttempts=0;this.recoveryExhausted=false;
    if(this.pc){this.pc.onconnectionstatechange=null;this.pc.oniceconnectionstatechange=null;this.pc.onicecandidate=null;this.pc.close();}
    this.pc=null;this.remote={voice:new MediaStream(),camera:new MediaStream()};this.onStreams(this.remote);
  }
  async build(epoch:string) {
    this.reset();this.epoch=epoch;
    const pc=new RTCPeerConnection(this.config);this.pc=pc;
    if(this.host)['audio','video'].forEach((kind,i)=>{
      const t=pc.addTransceiver(this.tracks[i]||kind as 'audio'|'video',{direction:'sendrecv',streams:[new MediaStream()]});
      if(kind==='video'){
        const caps=RTCRtpSender.getCapabilities('video');
        if(caps&&t.setCodecPreferences){const codecs=[...caps.codecs].sort((a,b)=>(a.mimeType.toLowerCase()==='video/vp9'?-1:0)-(b.mimeType.toLowerCase()==='video/vp9'?-1:0));t.setCodecPreferences(codecs);}
      }
    });
    pc.onicecandidate=e=>{if(e.candidate)this.socket.emit('signal',{epoch,candidate:e.candidate.toJSON()});};
    pc.onconnectionstatechange=()=>this.connectionChanged(pc);
    pc.oniceconnectionstatechange=()=>this.connectionChanged(pc);
    pc.ontrack=e=>{
      if(this.pc!==pc)return;
      const index=pc.getTransceivers().indexOf(e.transceiver);
      const stream=index===0?this.remote.voice:this.remote.camera;
      if(!stream.getTrackById(e.track.id))stream.addTrack(e.track);
      this.onStreams({...this.remote});
    };
    this.onState('connecting');this.scheduleRecovery(15000);return pc;
  }
  private clearRecovery(){
    if(this.recoveryTimer!==null)clearTimeout(this.recoveryTimer);
    if(this.disconnectTimer!==null)clearTimeout(this.disconnectTimer);
    this.recoveryTimer=null;this.disconnectTimer=null;
  }
  private scheduleRecovery(delay:number){
    if(this.recoveryTimer!==null)clearTimeout(this.recoveryTimer);
    this.recoveryTimer=setTimeout(()=>{this.recoveryTimer=null;void this.recover();},delay);
  }
  private connectionChanged(pc:RTCPeerConnection){
    if(pc!==this.pc)return;
    if(pc.connectionState==='connected'&&['connected','completed'].includes(pc.iceConnectionState)){
      this.clearRecovery();this.recoveryAttempts=0;this.recoveryExhausted=false;this.onState('connected');return;
    }
    if(pc.connectionState==='failed'||pc.iceConnectionState==='failed'){if(this.recoveryAttempts===0)this.clearRecovery();void this.recover();return;}
    if(pc.connectionState==='disconnected'||pc.iceConnectionState==='disconnected'){
      this.onState('reconnecting');
      if(this.disconnectTimer===null&&this.recoveryTimer===null)this.disconnectTimer=setTimeout(()=>{this.disconnectTimer=null;void this.recover();},4000);
      // The initial connection watchdog must not delay recovery after a mid-call disconnect.
      if(this.recoveryAttempts===0&&this.recoveryTimer!==null){clearTimeout(this.recoveryTimer);this.recoveryTimer=null;if(this.disconnectTimer===null)this.disconnectTimer=setTimeout(()=>{this.disconnectTimer=null;void this.recover();},4000);}
      return;
    }
    if(pc.connectionState==='connecting'||pc.iceConnectionState==='checking')this.onState(this.recoveryAttempts?'reconnecting':'connecting');
  }
  async recover(manual=false){
    if(manual){this.clearRecovery();this.recoveryAttempts=0;this.recoveryExhausted=false;}
    if(this.recoveryTimer!==null||this.recoveryExhausted)return;
    if(this.disconnectTimer!==null){clearTimeout(this.disconnectTimer);this.disconnectTimer=null;}
    const pc=this.pc;
    if(!pc||pc.connectionState==='closed'){if(manual){if(this.host)await this.offer();else this.socket.emit('retry');}return;}
    if(!this.socket.connected){this.onState('reconnecting');this.scheduleRecovery(1000);return;}
    if(this.recoveryAttempts>=3){
      this.recoveryExhausted=true;this.onState('failed');
      const relay=this.config.iceServers?.some(server=>(Array.isArray(server.urls)?server.urls:[server.urls]).some(url=>/^turns?:/.test(url)));
      this.onError(`Media connection could not be restored after 3 attempts. ${relay?'Check both internet connections and the TURN relay.':'No TURN relay is configured; one may be required on these networks.'} Leave and rejoin the call to retry.`);return;
    }
    // Only the host creates recovery offers, so the peers cannot collide with simultaneous offers.
    this.recoveryAttempts++;this.onState('reconnecting');this.scheduleRecovery(12000);
    if(!this.host){this.socket.emit(manual?'retry':'recover');return;}
    try{
      // An unanswered offer must not strand retries forever in have-local-offer.
      if(pc.signalingState==='have-local-offer')await pc.setLocalDescription({type:'rollback'});
      if(this.pc!==pc||pc.signalingState!=='stable')return;
      const description=await pc.createOffer({iceRestart:true});if(this.pc!==pc)return;
      await pc.setLocalDescription(description);if(this.pc!==pc)return;
      this.socket.emit('signal',{epoch:this.epoch,description:pc.localDescription});
    }catch{if(this.pc===pc)this.onState('reconnecting');}
  }
  async offer() {
    const lifetime=this.lifetime;let pc:RTCPeerConnection|null=null;
    try{pc=await this.build(crypto.randomUUID());if(this.pc!==pc||this.lifetime!==lifetime)return;await pc.setLocalDescription(await pc.createOffer());if(this.pc!==pc||this.lifetime!==lifetime)return;this.socket.emit('signal',{epoch:this.epoch,description:pc.localDescription});await this.tune();}catch(e){if(this.lifetime===lifetime&&this.pc===pc)this.fail(e);}
  }
  receive(signal:Signal){
    const lifetime=this.lifetime;
    const next=this.signalQueue.then(()=>{if(this.lifetime===lifetime)return this.handleSignal(signal);});
    this.signalQueue=next.catch(()=>{});return next;
  }
  private matchesRemote(candidate:RTCIceCandidateInit){return !candidate.usernameFragment||this.pc?.remoteDescription?.sdp?.includes(`a=ice-ufrag:${candidate.usernameFragment}`);}
  private async handleSignal(signal:Signal) {
    const lifetime=this.lifetime;
    try {
      if(signal.description){
        if(signal.description.type==='offer'){
          if(this.host)return;
          const reuse=this.pc&&signal.epoch===this.epoch&&this.pc.signalingState==='stable';
          const pc=reuse?this.pc!:await this.build(signal.epoch);if(this.pc!==pc||this.lifetime!==lifetime)return;await pc.setRemoteDescription(signal.description);if(this.pc!==pc||this.lifetime!==lifetime)return;
          if(!reuse)for(const t of pc.getTransceivers()){const index=pc.getTransceivers().indexOf(t);if(index>1)continue;t.direction='sendrecv';await t.sender.replaceTrack(this.tracks[index]);}
          await pc.setLocalDescription(await pc.createAnswer());if(this.pc!==pc||this.lifetime!==lifetime)return;this.socket.emit('signal',{epoch:this.epoch,description:pc.localDescription});await this.tune();
        }else if(this.pc&&signal.epoch===this.epoch&&this.pc.signalingState==='have-local-offer'){await this.pc.setRemoteDescription(signal.description);}else return;
        for(const c of this.pending.get(signal.epoch)||[])if(this.matchesRemote(c))await this.pc?.addIceCandidate(c);this.pending.delete(signal.epoch);
        // A successful ICE restart can leave connectionState continuously connected.
        if(this.pc)this.connectionChanged(this.pc);
      }else if(signal.candidate){
        if(this.pc?.remoteDescription&&signal.epoch===this.epoch&&this.matchesRemote(signal.candidate))await this.pc.addIceCandidate(signal.candidate);
        else {if(this.pending.size>5)this.pending.clear();const list=this.pending.get(signal.epoch)||[];if(list.length<100)list.push(signal.candidate);this.pending.set(signal.epoch,list);}
      }
    }catch(e){if(this.lifetime===lifetime&&!this.recoveryAttempts)this.fail(e);}
  }
  async replace(index:number,track:MediaStreamTrack|null) {
    this.tracks[index]=track;
    const sender=this.pc?.getTransceivers()[index]?.sender;
    if(sender)await sender.replaceTrack(track);
  }
  async tune(){
    const sender=this.pc?.getTransceivers()[1]?.sender;
    if(!sender)return;
    const p=sender.getParameters();
    if(!p.encodings?.length)return;
    p.encodings[0].maxBitrate=350_000;
    await sender.setParameters(p);
  }
  fail(error:unknown){this.onError(error instanceof Error?error.message:'Unable to establish a video connection.');}
  close(){this.lifetime++;this.reset();this.pending.clear();this.onState('waiting');}
}
