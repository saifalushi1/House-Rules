import * as THREE from 'three';
import type {Card,GameEvent,View} from '../../shared/types';
import {CardMesh,CH,CT,CW,flat,fly} from '../core/cards';
import {box,damp,hash,Label,model,torus,type V3} from '../core/kit';
import {halo} from '../core/props';
import type {Shot} from './base';
import {CardView,TOP} from './cardbase';

const DECK:V3=[-.27,TOP,-.02],PILE:V3=[.24,TOP,-.02],BIG=1.35,SHOWN=16;
/** The open table: a deck, a pile and no rules but your own. */
export class CardsView extends CardView{
 private deck:CardMesh[]=[];private deckG=new THREE.Group();private deckLift=0;private deckHover=false;private pile:{id:string;mesh:CardMesh;to:V3;turn:number}[]=[];private pileHover=false;private spread=0;private sent?:Map<string,{p:THREE.Vector3;q:THREE.Quaternion;s:number}>;private by?:string;private first=true;private deckLabel?:Label;private pileLabel?:Label;private ring=halo(.15,'#ffd98a');private waited=0;private source?:V3;
 protected felt(){return'#7b3a46';}
 shot():Shot{return this.t.e.portrait?{pos:[0,4.9,3.5],look:[0,.7,.62],fov:50}:{pos:[0,2.98,2.5],look:[0,.7,.05],fov:43};}
 build(){
  super.build();
  this.add(model(b=>{for(const [x,z] of[[DECK[0],DECK[2]],[PILE[0],PILE[2]]]){const w=CW*BIG+.05,h=CH*BIG+.05;b.add(box(w,.004,h,.0015),'#8f4a56',{at:[x,TOP-.001,z]});for(const s of[-1,1]){b.add(box(w+.012,.005,.006,.001),'#e6bd6e',{at:[x,TOP,z+s*h/2],kind:'metal'});b.add(box(.006,.005,h+.012,.001),'#e6bd6e',{at:[x+s*w/2,TOP,z],kind:'metal'});}}
   b.add(torus(.72,.0045,4,60),'#e6bd6e',{at:[0,TOP,0],rot:[Math.PI/2,0,0],kind:'metal'});}));
  this.deckG.position.set(DECK[0],TOP,DECK[2]);this.add(this.deckG);
  // A real stack: its height is the number of cards left.
  for(let i=0;i<30;i++){const c=new CardMesh();c.rotation.set(...flat((hash('d'+i)%100/100-.5)*.07,false));c.scale.setScalar(BIG);c.castShadow=i%3===0;this.deck.push(c);this.deckG.add(c);}
  this.deckG.userData.pick={enabled:()=>this.free()&&this.r.deckCount>0,hover:(on:boolean)=>{this.deckHover=on;},click:()=>this.draw(),tip:'Draw a card'};
  this.ring.visible=false;this.ring.position.set(DECK[0],TOP+.002,DECK[2]);this.ring.scale.setScalar(1.25);this.add(this.ring);
  const label=(x:number)=>{const l=new Label('',{width:.36,height:.075,size:.055,weight:700,color:'#f3dfb4',px:700});l.rotation.x=-Math.PI/2;l.position.set(x,TOP+.002,DECK[2]+CH*BIG/2+.07);this.add(l);return l;};this.deckLabel=label(DECK[0]);this.pileLabel=label(PILE[0]);
  if(this.live){this.hand.onClick=c=>this.pick(c);this.hand.onDrop=c=>{if(!this.free())return this.pick(c);if(!this.hand.selected.has(c.id)&&this.hand.selected.size>=4)this.hand.selected.clear();this.hand.selected.add(c.id);this.play();};}
  else{this.height(40);const s=['♠','♥','♦','♣'] as const;[[7,2],[12,1],[1,0],[9,3],[13,2]].forEach(([rank,k])=>this.lay({id:'x'+rank,rank,suit:s[k]},false));this.deckLabel.set('40 cards');this.pileLabel.set('5 played');}
 }
 private height(n:number){const shown=Math.min(30,n),step=n?n*CT/shown:0;this.deck.forEach((c,i)=>{c.visible=i<shown;c.position.y=step*(i+.5);});this.deckLift=n*CT;}
 private free(){const r=this.r;return this.live&&this.myTurn&&r.phase==='playing'&&r.busyUntil<=this.t.net.now()&&!this.isDealing();}
 private draw(){if(this.free()&&this.r.deckCount)this.act('draw');}
 private pick(c:Card){const s=this.hand.selected;if(s.has(c.id))s.delete(c.id);else if(s.size>=4){this.t.hud.toast('Four cards at most.');return;}else s.add(c.id);this.t.sfx.play('card',{gain:.6});this.controls();}
 private play(){const ids=[...this.hand.selected];if(!ids.length||!this.free())return;this.sent=new Map(ids.map(id=>[id,this.hand.take(id)!]));this.act('play',{cards:ids});}
 /** Each card keeps the same careless angle wherever and whenever you look at it. */
 private rest(id:string,i:number):[V3,number]{const h=hash(id);return[[PILE[0]+((h%97)/97-.5)*.06,TOP+.004+i*CT*1.1,PILE[2]+((h%89)/89-.5)*.05],((h%83)/83-.5)*.62];}
 private lay(card:Card,animate:boolean,k=0){
  const i=this.pile.length,[to,turn]=this.rest(card.id,i),rot=flat(turn,true);let mesh:CardMesh;
  if(animate&&this.by){const mine=this.sent?.get(card.id);mesh=this.throwFrom(this.by,card,to,rot,{from:mine,delay:(mine?0:200)+k*90,ms:430,lift:.18,scale:BIG,done:()=>{this.t.sfx.play('card');}});}
  else{mesh=new CardMesh(card);mesh.position.set(...to);mesh.rotation.set(...rot);mesh.scale.setScalar(BIG);this.add(mesh);}
  mesh.userData.pick={enabled:()=>this.live&&!this.isDealing(),hover:(on:boolean)=>{this.pileHover=on;},click:(_h:unknown,ev:PointerEvent)=>this.offer(ev),tip:'The pile'};this.pile.push({id:card.id,mesh,to,turn});
 }
 private offer(ev:PointerEvent){if(!this.free()){this.t.hud.toast('You can take the pile on your turn.');return;}const n=this.r.pile.length;this.t.hud.radial({x:ev.clientX,y:ev.clientY},[{label:n===1?'Take the card':`Take all ${n}`,icon:'hand',tone:'main',onClick:()=>this.act('collect')},{label:'Pass',icon:'pass',onClick:()=>this.act('pass')}],{title:'The pile'});}
 sync(r:View){
  if(!this.live)return;const src=this.source??DECK;this.syncHands(r,{game:'cards',from:new THREE.Vector3(src[0],TOP+.1,src[2])});this.source=undefined;
  if(!this.isDealing())this.height(r.deckCount);
  // Only the last few cards need bodies; older ones are buried.
  const want=r.pile.slice(-SHOWN),ids=new Set(want.map(c=>c.id));for(const p of this.pile.filter(p=>!ids.has(p.id)))p.mesh.removeFromParent();this.pile=this.pile.filter(p=>ids.has(p.id));let k=0;
  for(const c of want)if(!this.pile.some(p=>p.id===c.id))this.lay(c,!this.first,k++);this.sent=undefined;this.by=undefined;this.first=false;
  this.pile.forEach((p,i)=>{const [to]=this.rest(p.id,i);p.to=to;});
  this.deckLabel?.set(r.deckCount?`${r.deckCount} card${r.deckCount===1?'':'s'}`:'Empty');this.pileLabel?.set(r.pile.length?`${r.pile.length} played`:'Play here');this.controls();
  if(r.busyUntil>this.t.net.now()&&this.waited!==r.busyUntil){this.waited=r.busyUntil;this.t.e.after(r.busyUntil-this.t.net.now()+40,()=>{if(this.t.net.room?.phase==='playing')this.controls();});}
 }
 private controls(){
  const r=this.r,{hud}=this.t,mine=this.myTurn,sel=this.hand.selected.size,free=this.free(),who=this.name(this.current?.id);this.ring.visible=free&&r.deckCount>0;this.hand.lowered=mine||this.isDealing()?0:.3;
  if(r.phase!=='playing')return;
  if(this.isDealing()){hud.status({title:'Dealing'});hud.actions([]);hud.hint();return;}
  hud.status({title:mine?'Your turn':`${who} ${this.current?.id===this.id?'are':'is'} playing`,sub:mine?'Draw as many as you like, then play or pass':'Your own rules',tone:mine?'main':'plain'});
  hud.actions(!free?[]:[...(sel?[{id:'play',label:`Play ${sel} card${sel===1?'':'s'}`,icon:'cards',tone:'main' as const,key:'Enter',onClick:()=>this.play()}]:[]),{id:'draw',label:'Draw',icon:'plus',disabled:!r.deckCount,key:'d',onClick:()=>this.draw()},...(r.pile.length?[{id:'collect',label:'Take the pile',icon:'hand',onClick:()=>this.act('collect')}]:[]),{id:'pass',label:'Pass',icon:'pass',key:'p',onClick:()=>this.act('pass')}]);
  hud.hint(free&&!sel?'Click the deck to draw. Click cards to pick them, or drag them onto the pile':undefined);
 }
 event(e:GameEvent){
  const {sfx,hud,fx}=this.t,E=this.t.e,id=e.actor;
  if(e.kind==='deal'){this.pile.forEach(p=>p.mesh.removeFromParent());this.pile=[];this.height(0);this.deal(this.r.rules.handSize,this.r.players.map(p=>p.id),{then:()=>{if(this.r)this.height(this.r.deckCount);}});}
  if(e.kind==='play'&&id){this.by=id;this.hand.selected.clear();void this.char(id)?.play('placeCard');this.t.stage.gazeAll(()=>new THREE.Vector3(...PILE),undefined);E.after(1800,()=>this.t.stage.gazeAll(undefined));}
  if(e.kind==='draw'&&id){const n=Math.max(1,Math.min(6,Number(e.data.count)||1));void this.char(id)?.play('drawCard');for(let i=0;i<n;i++){const c=new CardMesh();c.scale.setScalar(BIG);c.position.set(DECK[0],TOP+this.deckLift+.01,DECK[2]);c.rotation.set(...flat(0,false));this.add(c);const to=this.fanPos(id);E.after(200+i*90,()=>{sfx.play('slide');E.tween(420,t=>c.scale.setScalar(BIG+(.72-BIG)*t));fly(E,c,[to.x,to.y,to.z],flat(this.yawOf(id),false),{ms:430,lift:.16,done:()=>c.removeFromParent()});});}}
  if(e.kind==='collect'&&id){this.source=PILE;const n=Number(e.data.count)||0,to=this.fanPos(id),cards=this.pile;this.pile=[];hud.say(id,n===1?'I’ll take it':`I’ll take all ${n}`,{ms:1700});void this.char(id)?.play('rake');sfx.play('shuffle');cards.forEach((c,i)=>{c.mesh.userData.pick=undefined;fly(E,c.mesh,[to.x,to.y,to.z],flat(this.yawOf(id),false),{ms:460,delay:120+i*22,lift:.2,done:()=>c.mesh.removeFromParent()});});this.pileHover=false;}
  if(e.kind==='pass'&&id){hud.say(id,'Pass',{ms:1500});sfx.play('knock');void this.char(id)?.play('knock');const b=this.before(id,.3);E.after(260,()=>fx.ring([b[0],TOP+.01,b[2]],'#ffe1a6',.2,420));}
 }
 frame(dt:number){
  // Rest the pointer on the pile and it fans out so you can read what was played.
  this.spread+=((this.pileHover&&this.pile.length>1?1:0)-this.spread)*damp(9,dt);const n=this.pile.length,s=this.spread;if(n&&s>.002||this.pile.some(p=>p.mesh.userData.spread)){const gap=Math.min(.085,.62/Math.max(1,n));this.pile.forEach((p,i)=>{if(p.mesh.userData.stopFly)return;p.mesh.userData.spread=s>.002;p.mesh.position.set(p.to[0]+s*((i-(n-1)/2)*gap-(p.to[0]-PILE[0])),p.to[1]+s*(.05+i*.001),p.to[2]+s*.02);p.mesh.rotation.set(-Math.PI/2+s*.3,0,p.turn*(1-s));});}
  const y=this.deckHover?.006:0;this.deckG.position.y+=(TOP+y-this.deckG.position.y)*damp(12,dt);const top=this.deck.filter(c=>c.visible).at(-1);if(top)top.position.z+=((this.deckHover?.02:0)-top.position.z)*damp(12,dt);
 }
}
