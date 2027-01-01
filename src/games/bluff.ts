import * as THREE from 'three';
import type {Card,GameEvent,View} from '../../shared/types';
import {CardMesh,CT,flat,fly,rankName} from '../core/cards';
import {box,cyl,glow,Label,model,rng,TAU,torus,type V3} from '../core/kit';
import {halo} from '../core/props';
import {CardView,TOP} from './cardbase';

const plural=(n:number)=>({1:'Aces',11:'Jacks',12:'Queens',13:'Kings'} as Record<number,string>)[n]??rankName(n)+'s';
const single=(n:number)=>({1:'Ace',11:'Jack',12:'Queen',13:'King'} as Record<number,string>)[n]??rankName(n);
/**
 * Bullshit. Cards physically leave your hand and land face down. While they lie
 * there anyone can slam the table; then the lie is turned over in front of everybody.
 */
const COUNT=['no','one','two','three','four'],cap=(t:string)=>t[0].toUpperCase()+t.slice(1);
export class BluffView extends CardView{
 private pile:CardMesh[]=[];private fresh:CardMesh[]=[];private marks:{g:THREE.Group;lit:THREE.Mesh}[]=[];private needle=new THREE.Group();private needleAt=0;private sent?:Map<string,{p:THREE.Vector3;q:THREE.Quaternion;s:number}>;private ring=halo(.24,'#ff8a80');private revealUntil=0;private waiting=false;private rand=rng(44);
 protected felt(){return'#2f5a55';}
 build(){
  super.build();const R=.56;
  // The claim dial: thirteen ranks inlaid around the pile. The game walks round it.
  this.add(model(b=>{b.add(cyl(R+.075,R+.075,.006,52,.001),'#24443f',{at:[0,TOP-.002,0]});b.add(torus(R+.075,.005,4,52),'#e6bd6e',{at:[0,TOP,0],rot:[Math.PI/2,0,0],kind:'metal'});b.add(torus(R-.075,.005,4,52),'#e6bd6e',{at:[0,TOP,0],rot:[Math.PI/2,0,0],kind:'metal'});}));
  for(let i=0;i<13;i++){const a=i/13*TAU,g=new THREE.Group();g.position.set(Math.sin(a)*R,TOP+.004,-Math.cos(a)*R);g.rotation.y=-a;const l=new Label(rankName(i+1),{width:.13,height:.11,size:.07,weight:800,color:'#f1e3c2',px:700});l.rotation.x=-Math.PI/2;l.position.y=.002;const lit=new THREE.Mesh(new THREE.CircleGeometry(.066,24),new THREE.MeshBasicMaterial({color:glow('#f0a83c',1.25),transparent:true,opacity:0,depthWrite:false}));lit.rotation.x=-Math.PI/2;g.add(lit,l);this.add(g);this.marks.push({g,lit});}
  this.needle.add(model(b=>{b.add(box(.02,.008,.12,.003),'#ffd37a',{at:[0,TOP+.012,-.41],kind:'metal'});b.add(new THREE.ConeGeometry(.024,.05,4),glow('#ffcf6b',1.5),{at:[0,TOP+.012,-.485],rot:[-Math.PI/2,0,0],kind:'glow'});},{cast:false}));this.add(this.needle);
  this.ring.position.set(0,TOP+.006,0);this.ring.visible=false;this.add(this.ring);
  this.hand.onClick=c=>this.pick(c);this.hand.onDrop=c=>{if(!this.canPlay())return this.pick(c);if(!this.hand.selected.has(c.id)&&this.hand.selected.size>=4){this.t.hud.toast('Four cards at most.');return;}this.hand.selected.add(c.id);this.play();};
  if(!this.live)this.preview();
 }
 shot(){const s=super.shot();if(performance.now()<this.revealUntil-800)return{...s,pos:[0,1.95,2.05] as V3,look:[0,.84,-.1] as V3,k:4.2};return s;}
 private preview(){for(let i=0;i<9;i++){const c=new CardMesh();c.position.set(...this.pilePos(i));c.rotation.set(...flat(this.rand()*6,false));this.add(c);this.pile.push(c);}}
 private pilePos(i:number):V3{return[(this.rand()-.5)*.2,TOP+.004+i*CT*1.15,(this.rand()-.5)*.2];}
 private canPlay(){return this.live&&this.myTurn&&!this.r.lastPlay&&this.r.busyUntil<=this.t.net.now()&&!this.isDealing();}
 private pick(c:Card){const s=this.hand.selected;if(s.has(c.id))s.delete(c.id);else if(s.size>=4){this.t.hud.toast('Four cards at most.');return;}else s.add(c.id);this.t.sfx.play('card',{gain:.6});this.controls();}
 private play(){const ids=[...this.hand.selected];if(!ids.length||!this.canPlay())return;this.sent=new Map(ids.map(id=>[id,this.hand.take(id)!]));this.act('play',{cards:ids,claim:this.r.claim});}
 sync(r:View){
  if(!this.live)return;if(performance.now()>this.revealUntil-900)this.syncHands(r,{game:'bluff'});else if(!this.waiting){this.waiting=true;this.t.e.after(this.revealUntil-900-performance.now(),()=>{this.waiting=false;if(this.live&&this.r)this.sync(this.r);});}
  // Reconcile the pile if we joined midway or missed an animation.
  if(performance.now()>this.revealUntil&&!this.isDealing()){const want=r.pileCount;while(this.pile.length+this.fresh.length>want)(this.pile.pop()??this.fresh.pop())?.removeFromParent();while(this.pile.length+this.fresh.length<want){const c=new CardMesh();c.position.set(...this.pilePos(this.pile.length));c.rotation.set(...flat(this.rand()*6,false));this.add(c);this.pile.push(c);}if(!r.lastPlay&&this.fresh.length)this.settle();}
  this.controls();
 }
 /** Uncalled cards sink into the pile. */
 private settle(){this.fresh.forEach(c=>{const p=this.pilePos(this.pile.length);fly(this.t.e,c,p,flat(this.rand()*6,false),{ms:260,lift:.02});this.pile.push(c);});this.fresh=[];}
 private controls(){
  const r=this.r,{hud}=this.t,last=r.lastPlay,mine=last?.player===this.id,sel=this.hand.selected.size,claim=plural(r.claim),wait=r.busyUntil>this.t.net.now()||this.isDealing();
  this.hand.lowered=this.myTurn||wait?0:.35;this.ring.visible=!!last;
  if(r.phase!=='playing')return;
  if(last){hud.status({title:last.hidden?'Somebody played in the dark':`${this.name(last.player)} played ${COUNT[last.count]??last.count} ${last.count>1?plural(last.claim):single(last.claim)}`,sub:mine?'Keep a straight face.':this.me?'Believe it?':undefined,ends:last.expires,total:r.rules.challengeSeconds,tone:mine||!this.me?'plain':'main'});
   hud.actions(this.me&&!mine?[{id:'bs',label:'Bullshit!',icon:'fist',tone:'bad',key:' ',onClick:()=>this.act('challenge')}]:[]);hud.hint(mine?'':this.me?'Let the clock run out to accept it':undefined);return;}
  hud.status({title:this.myTurn?`Your turn: play ${claim}`:`${this.name(this.current?.id)} ${this.current?.id===this.id?'are':'is'} choosing`,sub:this.myTurn?'Or lie about it.':`Next up: ${claim}`,tone:this.myTurn?'main':'plain'});
  hud.actions(this.myTurn&&!wait?[{id:'play',label:sel?`Play ${COUNT[sel]??sel} as ${sel>1?claim:single(r.claim)}`:`Choose 1–4 cards`,icon:'cards',tone:sel?'main':'plain',disabled:!sel,key:'Enter',onClick:()=>this.play()}]:[]);
  hud.hint(this.myTurn&&!sel?'Click cards to pick them, or drag one onto the table':undefined);
 }
 event(e:GameEvent){
  const {sfx,fx,hud,stage}=this.t,d=e.data as any,yaw=e.actor?this.yawOf(e.actor):0;
  if(e.kind==='deal'){this.clearPile();const n=this.r.players.length;this.deal(Math.ceil(52*this.r.rules.decks/n),this.r.players.map(p=>p.id));}
  if(e.kind==='play'&&e.actor){
   this.settle();const n=Number(d.count)||1,from=e.actor===this.id&&this.sent?[...this.sent.values()]:[];this.sent=undefined;this.hand.selected.clear();void this.char(e.actor)?.play('placeCard');
   for(let i=0;i<n;i++){const x=(i-(n-1)/2)*.075,to:V3=[Math.cos(yaw)*x,TOP+.012+(this.pile.length+i)*CT*1.15,-Math.sin(yaw)*x];const c=this.throwFrom(e.actor,undefined,to,flat(yaw-(i-(n-1)/2)*.16,false),{delay:180+i*85,ms:430,from:from[i],done:()=>{sfx.play('card');if(i===n-1)fx.ring([0,TOP+.01,0],'#ffe1a6',.38,480);}});c.userData.pick={enabled:()=>!!this.r.lastPlay&&this.r.lastPlay.player!==this.id&&!!this.me,click:()=>this.act('challenge'),tip:'Call bullshit'};this.fresh.push(c);}
   const p=stage.above(e.actor);stage.gazeAll(()=>stage.char(e.actor)?.top(new THREE.Vector3()).setY(1.1),e.actor);this.t.e.after(3200,()=>stage.gazeAll(undefined));if(p)hud.say(e.actor,`${cap(COUNT[n]??String(n))} ${n>1?plural(this.r.lastPlay?.claim??1):single(this.r.lastPlay?.claim??1)}`,{ms:2600});
  }
  if(e.kind==='challenge')this.reveal(e);
 }
 private reveal(e:GameEvent){
  const {sfx,fx,hud,stage}=this.t,E=this.t.e,d=e.data as {player:string;liar:boolean;cards:Card[];loser:string;count:number},caller=e.actor!;this.revealUntil=performance.now()+3300;
  while(this.fresh.length<d.cards.length)this.fresh.push(this.pile.pop()??(()=>{const c=new CardMesh();c.position.set(0,TOP+.02,0);c.rotation.set(...flat(0,false));this.add(c);return c;})());
  const cards=this.fresh,all=this.pile;this.fresh=[];this.pile=[];void this.char(caller)?.play('slam');hud.say(caller,'BULLSHIT!',{tone:'bad',big:true,ms:1700});
  E.after(360,()=>{sfx.play('slam');E.shake(.09);const b=this.before(caller,.28);fx.puff([b[0],TOP+.03,b[2]],'#f2e6cf',9);for(const c of all)c.position.y+=.012;});
  // Turn the claimed cards over one at a time, standing up for everyone to read.
  const cam=E.camera.position.clone().setY(0).normalize(),yaw=Math.atan2(cam.x,cam.z);
  d.cards.forEach((card,i)=>{const c=cards[i];if(!c)return;const x=(i-(d.cards.length-1)/2)*.235,to:V3=[Math.cos(yaw)*x+Math.sin(yaw)*.1,TOP+.27,-Math.sin(yaw)*x+Math.cos(yaw)*.1];E.after(620+i*190,()=>{sfx.play('flip');c.set(card);c.rotation.set(Math.PI/2,0,0);fly(E,c,to,[-.42,yaw,0],{ms:380,lift:.1});E.tween(380,t=>c.scale.setScalar(1+.55*t));E.after(300,()=>{const lie=card.rank!==this.claimOf(e);fx.burst([to[0],to[1]+.03,to[2]],{n:7,color:lie?'#ff6d6d':'#8df0b0',speed:.55,up:.7,size:.011,life:.5,glow:2.4});});});});
  E.after(1050+d.cards.length*190,()=>{const loser=d.loser,win=loser===caller?d.player:caller;sfx.play(d.liar?'wrong':'correct');hud.banner(d.liar?'Caught!':'It was true!',{sub:`${this.name(loser)} ${loser===this.id?'pick':'picks'} up ${d.count} card${d.count===1?'':'s'}`,tone:d.liar?'bad':'good',ms:1700});void this.char(loser)?.play(d.liar?'facepalm':'gasp');this.char(loser)?.express(-1,.4,3);void this.char(win)?.play(Math.random()<.5?'laugh':'cheer');for(const p of this.r.players)if(p.id!==loser&&p.id!==win&&Math.random()<.6)void this.char(p.id)?.play('laugh');
   E.after(650,()=>{const to=this.before(loser,.12);[...all,...cards].forEach((c,i)=>fly(E,c,[to[0],TOP+.05+i*.001,to[2]],flat(this.rand()*3,false),{ms:420,delay:Math.min(i*12,360),lift:.13,done:()=>c.removeFromParent()}));sfx.play('shuffle');void this.char(loser)?.play('rake');});});
 }
 private claimOf(_e:GameEvent){const c=this.r.claim-1;return c<1?13:c;}
 private clearPile(){[...this.pile,...this.fresh].forEach(c=>c.removeFromParent());this.pile=[];this.fresh=[];}
 frame(dt:number,t:number){
  const claim=this.live?(this.r?.lastPlay?.claim||this.r?.claim||1):1+Math.floor(t*.7)%13,a=-(claim-1)/13*TAU;let d=a-this.needleAt;d=Math.atan2(Math.sin(d),Math.cos(d));this.needleAt+=d*Math.min(1,dt*7);this.needle.rotation.y=this.needleAt;
  this.marks.forEach((m,i)=>{const on=i===claim-1,o=(m.lit.material as THREE.MeshBasicMaterial);o.opacity+=((on?.95:0)-o.opacity)*Math.min(1,dt*9);const s=on?1.16+Math.sin(t*4)*.04:1;m.g.scale.setScalar(m.g.scale.x+(s-m.g.scale.x)*Math.min(1,dt*9));});
  if(this.fresh.length&&this.r?.lastPlay&&this.r.lastPlay.player!==this.id)this.fresh.forEach((c,i)=>{if(!c.userData.stopFly)c.rotation.z+=Math.sin(t*9+i)*.0006;});
 }
 close(){this.clearPile();super.close();}
}
