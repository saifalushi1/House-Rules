import type {Action,View} from '../shared/types';
type Handler=(msg:Record<string,any>)=>void;
/** One socket, one session. The server owns the game; this only carries intent and state. */
export class Net{
 room?:View;id='';connected=false;/** serverClock - localClock */offset=0;
 private ws?:WebSocket;private handlers=new Map<string,Handler[]>();private retry=600;private queue:Action[]=[];private closed=false;
 constructor(){this.open();}
 on(type:string,f:Handler){this.handlers.set(type,[...(this.handlers.get(type)||[]),f]);return this;}
 private emit(type:string,msg:Record<string,any>={}){this.handlers.get(type)?.forEach(f=>f(msg));}
 now(){return Date.now()+this.offset;}
 send(msg:Action){if(this.ws?.readyState===WebSocket.OPEN&&this.connected)this.ws.send(JSON.stringify(msg));else if(['create','join','watch'].includes(msg.type))this.queue=[msg];}
 private samples:number[]=[];/** Every sample is late by its travel time, so the largest recent one is the truest. */
 private clock(sample:number){if(Math.abs(sample-this.offset)>5000)this.samples=[];this.samples.push(sample);if(this.samples.length>16)this.samples.shift();this.offset=Math.max(...this.samples);}
 private lastGesture=0;
 /** Body language for the others. Never game state; dropped silently when too chatty. */
 gesture(kind:'emote'|'look'|'aim'|'type',data:unknown,every=0){const n=performance.now();if(every&&n-this.lastGesture<every)return;this.lastGesture=n;if(this.room&&this.room.players.length>1&&!this.room.spectating)this.send({type:'gesture',kind,data});}
 private open(){
  const ws=this.ws=new WebSocket(`${location.protocol==='https:'?'wss':'ws'}://${location.host}/ws`);
  ws.onopen=()=>{let token='',last='';try{token=sessionStorage.getItem('house-token')||'';last=token?'':localStorage.getItem('house-last')||'';}catch{}ws.send(JSON.stringify({type:'hello',token,last,room:new URLSearchParams(location.search).get('room')?.toUpperCase()}));};
  ws.onmessage=ev=>{const msg=JSON.parse(String(ev.data)) as Record<string,any>;
   if(msg.type==='session'){this.id=msg.id;this.connected=true;this.retry=600;try{sessionStorage.setItem('house-token',msg.token);}catch{}this.emit('online');const q=this.queue;this.queue=[];q.forEach(m=>this.send(m));return;}
   if(msg.type==='arcFrame'){
    if(this.room?.arcade&&this.room.gameInstance===msg.gameInstance&&this.room.arcade.serial===msg.arcade.serial)this.room.arcade=msg.arcade;
    return;
   }
   if(msg.type==='state'){const room=msg.room as View;if(room.serverNow)this.clock(room.serverNow-Date.now());const before=this.room;this.room=room;if(!before)try{localStorage.setItem('house-last',sessionStorage.getItem('house-token')||'');}catch{}this.emit('state',{room,before});return;}
   if(msg.type==='left'){this.room=undefined;this.emit('left');return;}
   this.emit(msg.type as string,msg);};
  ws.onclose=ev=>{const was=this.connected;this.connected=false;if(ev.code===4000){this.closed=true;this.emit('replaced');return;}if(was)this.emit('offline');if(!this.closed)setTimeout(()=>this.open(),this.retry=Math.min(8000,this.retry*1.6));};
 }
}
