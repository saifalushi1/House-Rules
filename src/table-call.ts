import {Connection} from './call-peer';
import type {Action,View} from '../shared/types';

type Member={id:string;mic:boolean;camera:boolean};
const icons={
 mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M9 22h6"/>',
 camera:'<rect x="2" y="5" width="13" height="14" rx="3"/><path d="M15 10l7-4v12l-7-4"/>',
 listen:'<path d="M3 16v-4a9 9 0 0 1 18 0v4"/><rect x="3" y="13" width="5" height="8" rx="2"/><rect x="16" y="13" width="5" height="8" rx="2"/>',
 leave:'<path d="M2 15c0-8 20-8 20 0v2h-5l-1-4q-4-1-8 0l-1 4H2z"/>'
};
function icon(key:keyof typeof icons,off=false){
 return `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[key]}${off?'<path d="M2 2l20 20"/>':''}</svg>`;
}
function tile(){
 const el=document.createElement('div');
 el.className='call-seat';
 el.innerHTML='<b></b><video autoplay playsinline muted></video><audio autoplay></audio><span><i></i><strong></strong></span>';
 return {el,video:el.querySelector('video')!,audio:el.querySelector('audio')!,peer:undefined as Connection|undefined};
}

export function tableCall(root:HTMLElement,send:(action:Action)=>void,toast:(s:string)=>void){
 root.innerHTML=`<div class="call-title"><strong>Table call</strong><small></small></div>
 <div class="call-grid"></div><div class="call-tools"><button></button><button></button><button></button></div>
 <button class="call-resume" hidden>Enable audio</button><p></p>`;
 const grid=root.querySelector<HTMLElement>('.call-grid')!;
 const controls=Array.from(root.querySelectorAll<HTMLButtonElement>('.call-tools button'));
 const resume=root.querySelector<HTMLButtonElement>('.call-resume')!;
 const seats=new Map<string,ReturnType<typeof tile>>();
 const tracks:(MediaStreamTrack|null)[]=[null,null];
 let previous='';
 let self='',joined=false,generation=0,members:Member[]=[],config:RTCConfiguration={};
 const local=new MediaStream();
 const publish=()=>send({type:'call',join:joined,mic:!!tracks[0],camera:!!tracks[1]});
 function buttons(){
   controls.forEach((b,i)=>{
     const on=!!tracks[i];
     const label=i===2?(joined?'Leave call':'Listen only'):(on?'Turn off ':'Turn on ')+(i?'camera':'microphone');
     b.title=label;b.setAttribute('aria-label',label);
     b.className=i===2?(joined?'hangup':''):on?'enabled':'';
     b.innerHTML=icon(i===2?(joined?'leave':'listen'):i?'camera':'mic',i<2&&!on)+
       '<span>'+(i===2?(joined?'Leave':'Listen'):(i?'Cam':'Mic')+(on?' on':' off'))+'</span>';
   });
 }
 function detach(seat:ReturnType<typeof tile>){
   const peer=seat.peer;seat.peer=undefined;peer?.close();delete seat.el.dataset.state;
   seat.audio.srcObject=seat.video.srcObject=null;
 }
 function stop(){
   generation++;joined=false;
   tracks.forEach((t,i)=>{t?.stop();if(t)local.removeTrack(t);tracks[i]=null});
   for(const seat of seats.values())detach(seat);
   resume.hidden=true;controls.forEach(b=>b.disabled=false);buttons();
 }
 function play(a:HTMLAudioElement){
   void a.play().catch(()=>{if(a.srcObject && a.paused)resume.hidden=false});
 }
 resume.onclick=()=>{resume.hidden=true;for(const {audio} of seats.values())if(audio.srcObject)play(audio)};
 function connect(id:string,seat:ReturnType<typeof tile>){
   const host=self<id;
   const peer=new Connection({connected:true,emit(event,data){
     if(seat.peer===peer)send({type:'callSignal',to:id,event,data});
   }},config,host,streams=>{
     if(seat.peer!==peer)return;
     if(seat.video.srcObject!==streams.camera)seat.video.srcObject=streams.camera;
     if(streams.voice.getTracks().length && seat.audio.srcObject!==streams.voice){
       seat.audio.srcObject=streams.voice;play(seat.audio);
     }
   },state=>{seat.el.dataset.state=state},toast);
   seat.peer=peer;peer.tracks=tracks.slice();
   if(host)void peer.offer();
 }
 function draw(){
   const count=members.length;
   root.querySelector('small')!.textContent=count?count+' in call':'Off';
   for(const [id,seat] of seats){
     const me=id===self;
     const member=members.find(m=>m.id===id);
     if(!me && joined && member && !seat.peer)connect(id,seat);
     if(seat.peer && (!member||!joined))detach(seat);
     if(me && seat.video.srcObject!==local)seat.video.srcObject=local;
     seat.video.hidden=!(me?tracks[1]:joined&&member?.camera);
     seat.audio.muted=!member?.mic;
     seat.el.querySelector('i')!.innerHTML=icon('mic',!(me?tracks[0]:member?.mic));
     seat.el.classList.toggle('in-call',me?joined:!!member);
   }
   buttons();
 }
 async function toggle(i:number){
   if(!window.RTCPeerConnection){toast('Your browser does not support calls.');return}
   const version=generation;
   const old=tracks[i];
   controls[i].disabled=true;
   try{
     if(old){old.stop();local.removeTrack(old);tracks[i]=null}
     else{
       if(!navigator.mediaDevices?.getUserMedia){toast('Use HTTPS or localhost to enable your microphone and camera.');return}
       const stream=await navigator.mediaDevices.getUserMedia(i?
         {video:{width:{ideal:360},height:{ideal:360},frameRate:{ideal:18,max:24}}}:
         {audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
       const track=stream.getTracks()[0];
       if(version!==generation){track.stop();return}
       track.onended=()=>{if(tracks[i]===track)void toggle(i)};
       tracks[i]=track;if(i)local.addTrack(track);
     }
     joined=true;publish();draw();
     for(const seat of seats.values())void seat.peer?.replace(i,tracks[i]).catch(()=>seat.peer?.recover(true));
   }catch{if(version===generation)toast('Could not access your '+(i?'camera':'microphone')+'. Check the device and browser permissions.')}
   finally{if(version===generation)controls[i].disabled=false}
 }
 controls[0].onclick=()=>void toggle(0);
 controls[1].onclick=()=>void toggle(1);
 controls[2].onclick=()=>{
   if(joined)stop();
   else if(!window.RTCPeerConnection){toast('Your browser does not support calls.');return}
   else joined=true;
   publish();draw();
 };
 function clear(){
   previous='';stop();seats.clear();grid.replaceChildren();members=[];root.hidden=true;
 }
 window.addEventListener('pagehide',()=>{if(joined){stop();publish()}});
 return {clear,
   roster(list:Member[],iceServers:RTCIceServer[]){
     members=list;config={iceServers};
     draw();
   },
   signal(from:string,event:string,data:Parameters<Connection['receive']>[0]){
     const peer=seats.get(from)?.peer;
     if(!peer)return;
     if(event==='signal')void peer.receive(data);
     else if(peer.host)void peer.recover(event==='retry');
   },
   update(room:View,id:string){
     self=id;
     if(room.spectating){if(!root.hidden)clear();return}
     root.hidden=false;
     const quiet=room.phase==='playing'&&room.werewolf&&(room.werewolf.phase==='night'||!room.werewolf.alive.includes(id));
     const players=room.players.filter(p=>p.connected);
     const snapshot=JSON.stringify([quiet,players.map(p=>p.id)]);
     if(previous===snapshot)return;
     previous=snapshot;
     root.classList.toggle('quiet',!!quiet);
     root.querySelector('p')!.textContent=quiet?'Call paused during quiet play.':'';
     if(quiet){stop();return}
     for(const [key,seat] of seats)if(!players.some(p=>p.id===key)){
       detach(seat);seat.el.remove();seats.delete(key);
     }
     for(const p of players){
       if(seats.has(p.id))continue;
       const seat=tile();seats.set(p.id,seat);
       seat.el.classList.toggle('self',p.id===id);
       seat.el.querySelector('b')!.textContent=Array.from(p.name)[0]?.toUpperCase();
       seat.el.querySelector('strong')!.textContent=p.id===id?'You':p.name;
       grid.append(seat.el);
     }
     draw();
   }
 };
}
