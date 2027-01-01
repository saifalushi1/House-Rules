import {Connection} from '../media/call-peer';
import type {Action,View} from '../../shared/types';
import {el,type Hud} from './hud';
import {icon} from './icons';
type Member={id:string;mic:boolean;camera:boolean};
interface Seat{video:HTMLVideoElement;audio:HTMLAudioElement;peer?:Connection;meter?:AnalyserNode;source?:MediaStreamAudioSourceNode}
const minCam=38,maxCam=300;
export function readCamSize(saved:string){
 const legacy=new Map([['xs',46],['s',72],['m',104],['l',150]]);
 const px=legacy.get(saved)??Number(saved);
 return Number.isFinite(px)&&px>0?Math.max(minCam,Math.min(maxCam,Math.round(px))):72;
}
export function camSlider(size:number,change:(px:number)=>void){
 const input=el('input','cam-size');
 input.type='range';input.min=String(minCam);input.max=String(maxCam);input.step='1';
 input.setAttribute('aria-label','Camera size');
 const show=(px:number)=>{input.value=String(px);input.title=px+' px';input.setAttribute('aria-valuetext',input.title);};
 show(size);input.oninput=()=>{show(input.valueAsNumber);change(input.valueAsNumber);};
 return {input,show};
}
/** Table call. Faces float above each player's head and their character talks when they do. */
export class Call{
 bar=el('div','bar glass call-bar');private buttons:HTMLButtonElement[]=[];private seats=new Map<string,Seat>();private tracks:(MediaStreamTrack|null)[]=[null,null];private local=new MediaStream();private self='';private joined=false;private generation=0;private members:Member[]=[];private config:RTCConfiguration={};private quiet=false;private context?:AudioContext;private mine?:AnalyserNode;private prev='';
 /** Your own face waits in the corner: above your own head it would cover your cards. */
 private mirror=el('div','plate-video mirror');private sizer=camSlider(72,px=>this.resized(px));
 constructor(private hud:Hud,private send:(a:Action)=>void,private talk:(id:string)=>void,private resized:(size:number)=>void){
  this.sizer.input.hidden=true;this.bar.append(this.sizer.input);
  for(let i=0;i<3;i++){const b=el('button','round');b.onclick=()=>i<2?void this.toggle(i):this.leaveOrListen();this.buttons.push(b);if(i===1){const spot=el('div','cam-spot');spot.append(b,this.mirror);this.bar.append(spot);}else this.bar.append(b);}this.paint();
  addEventListener('pagehide',()=>{if(this.joined){this.stop();this.publish();}});const data=new Uint8Array(64);
  setInterval(()=>{const loud=(a?:AnalyserNode)=>{if(!a)return false;a.getByteTimeDomainData(data);let m=0;for(const v of data)m=Math.max(m,Math.abs(v-128));return m>9;};if(this.mine&&this.tracks[0]&&loud(this.mine))this.talk(this.self);for(const [id,s] of this.seats)if(s.meter&&loud(s.meter))this.talk(id);},140);
 }
 /** How big the faces are on this screen. */
 resize(size:number){this.hud.root.style.setProperty('--face-size',size+'px');this.sizer.show(size);}
 get active(){return this.joined;}
 private publish(){this.send({type:'call',join:this.joined,mic:!!this.tracks[0],camera:!!this.tracks[1]});}
 private paint(){this.bar.classList.toggle('in',this.joined);this.buttons.forEach((b,i)=>{const on=i===2?this.joined:!!this.tracks[i],label=i===2?this.joined?'Leave the call':'Join and listen':(on?'Turn off ':'Turn on ')+(i?'camera':'microphone');b.className='round '+(i===2?on?'bad':'ghost':on?'on':'ghost');b.innerHTML=icon(i===2?on?'hangup':'phone':i?on?'camera':'cameraOff':on?'mic':'micOff',20);b.title=label;b.setAttribute('aria-label',label);b.disabled=this.quiet;});}
 private detach(s:Seat){const p=s.peer;s.peer=undefined;p?.close();s.source?.disconnect();s.source=undefined;s.meter=undefined;s.audio.srcObject=s.video.srcObject=null;}
 private stop(){this.generation++;this.joined=false;this.tracks.forEach((t,i)=>{t?.stop();if(t)this.local.removeTrack(t);this.tracks[i]=null;});this.mine=undefined;for(const s of this.seats.values())this.detach(s);this.draw();}
 private meter(stream:MediaStream){try{this.context??=new AudioContext();void this.context.resume();const source=this.context.createMediaStreamSource(stream),a=this.context.createAnalyser();a.fftSize=64;source.connect(a);return{source,a};}catch{return undefined;}}
 private play(a:HTMLAudioElement){void a.play().catch(()=>{if(a.srcObject&&a.paused){this.hud.toast('Click anywhere to hear the call.');addEventListener('pointerdown',()=>void a.play().catch(()=>{}),{once:true});}});}
 private connect(id:string,s:Seat){const host=this.self<id,peer:Connection=new Connection({connected:true,emit:(event:string,data:unknown)=>{if(s.peer===peer)this.send({type:'callSignal',to:id,event,data});}} as ConstructorParameters<typeof Connection>[0],this.config,host,streams=>{if(s.peer!==peer)return;if(s.video.srcObject!==streams.camera)s.video.srcObject=streams.camera;if(streams.voice.getTracks().length&&s.audio.srcObject!==streams.voice){s.audio.srcObject=streams.voice;this.play(s.audio);const m=this.meter(streams.voice);if(m){s.source=m.source;s.meter=m.a;}}},state=>{s.video.dataset.state=state;},text=>this.hud.toast(text));s.peer=peer;peer.tracks=this.tracks.slice();if(host)void peer.offer();}
 private draw(){
  let faces=0;
  for(const [id,s] of this.seats){const me=id===this.self,member=this.members.find(m=>m.id===id);if(!me&&this.joined&&member&&!s.peer)this.connect(id,s);if(s.peer&&(!member||!this.joined))this.detach(s);if(me&&s.video.srcObject!==this.local)s.video.srcObject=this.local;const show=!!(me?this.tracks[1]:this.joined&&member?.camera),slot=me?this.mirror:this.hud.plateVideo(id);if(show)faces++;s.audio.muted=!member?.mic;if(slot){if(show&&s.video.parentElement!==slot)slot.replaceChildren(s.video);else if(!show&&s.video.parentElement===slot)s.video.remove();slot.classList.toggle('on',show);if(show)void s.video.play().catch(()=>{});if(!me){slot.parentElement?.classList.toggle('in-call',!!member);slot.parentElement?.classList.toggle('muted',!!member&&!member.mic);}}}
  this.sizer.input.hidden=!faces;this.bar.classList.toggle('mirrored',!!this.tracks[1]);this.paint();
 }
 private async toggle(i:number){
  if(!window.RTCPeerConnection){this.hud.toast('This browser does not support calls.','bad');return;}const version=this.generation,old=this.tracks[i];this.buttons[i].disabled=true;
  try{if(old){old.stop();this.local.removeTrack(old);this.tracks[i]=null;if(!i)this.mine=undefined;}else{if(!navigator.mediaDevices?.getUserMedia){this.hud.toast('Open the game over HTTPS or localhost to use your microphone and camera.','bad');return;}
   const stream=await navigator.mediaDevices.getUserMedia(i?{video:{width:{ideal:360},height:{ideal:360},frameRate:{ideal:18,max:24}}}:{audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}}),track=stream.getTracks()[0];if(version!==this.generation){track.stop();return;}track.onended=()=>{if(this.tracks[i]===track)void this.toggle(i);};this.tracks[i]=track;if(i)this.local.addTrack(track);else this.mine=this.meter(stream)?.a;}
   this.joined=true;this.publish();this.draw();for(const s of this.seats.values())void s.peer?.replace(i,this.tracks[i]).catch(()=>s.peer?.recover(true));
  }catch{if(version===this.generation)this.hud.toast(`Could not reach your ${i?'camera':'microphone'}. Check the browser's permission.`,'bad');}finally{if(version===this.generation)this.paint();}
 }
 private leaveOrListen(){if(this.joined)this.stop();else this.joined=true;this.publish();this.draw();}
 clear(){this.prev='';if(this.joined)this.stop();for(const s of this.seats.values()){this.detach(s);s.audio.remove();s.video.remove();}this.seats.clear();this.members=[];this.bar.hidden=true;}
 roster(list:Member[],iceServers:RTCIceServer[]){this.members=list;this.config={iceServers};this.draw();}
 signal(from:string,event:string,data:Parameters<Connection['receive']>[0]){const peer=this.seats.get(from)?.peer;if(!peer)return;if(event==='signal')void peer.receive(data);else if(peer.host)void peer.recover(event==='retry');}
 update(room:View,id:string){
  this.self=id;if(room.spectating){if(!this.bar.hidden)this.clear();return;}this.bar.hidden=false;const w=room.werewolf,quiet=!!(room.phase==='playing'&&w&&(w.phase==='night'||!w.alive.includes(id))),players=room.players.filter(p=>p.connected),key=JSON.stringify([quiet,players.map(p=>p.id)]);
  if(key!==this.prev){this.prev=key;if(quiet!==this.quiet){this.quiet=quiet;if(quiet&&this.joined){this.stop();this.publish();this.hud.toast('The call is paused while the village sleeps.');}}
   for(const [k,s] of this.seats)if(!players.some(p=>p.id===k)){this.detach(s);s.audio.remove();s.video.remove();this.seats.delete(k);}
   for(const p of players)if(!this.seats.has(p.id)){const video=el('video'),audio=el('audio');video.autoplay=video.playsInline=video.muted=true;audio.autoplay=true;audio.hidden=true;document.body.append(audio);if(p.id===id)video.classList.add('self');this.seats.set(p.id,{video,audio});}}
  this.draw();
 }
}
