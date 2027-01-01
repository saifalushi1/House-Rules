import * as THREE from 'three';
import type {Card,GameEvent,PublicPlayer,View} from '../../shared/types';
import type {Drag} from '../core/engine';
import {CardMesh,CH,CT,CW,flat,fly} from '../core/cards';
import {box,canvas,clamp,damp,ease,glow,hash,lerp,model,roundedRect,type V3} from '../core/kit';
import {slabTable,TABLE_Y} from '../core/props';
import {GameView,type Shot,type Spot} from './base';

const TOP=TABLE_Y+.004,S=1.22,GAP=.205,ROW=-.5,TAB=-.225,W=1.72,D=1.5,red=(c:Card)=>c.suit==='♥'||c.suit==='♦';
const X=(i:number)=>(i-3)*GAP;
type From={from:'waste'|'tableau'|'foundation';source:number;index:number};type To={to:'tableau'|'foundation';target:number};
interface Piece{key:string;mesh:CardMesh;card?:Card;at:V3;up:boolean;where?:From;home:boolean}
interface Loose{mesh:CardMesh;v:THREE.Vector3;spin:THREE.Vector3;life:number}
/** Klondike, played by picking real cards up and putting them down. */
export class SolitaireView extends GameView{
 private pieces=new Map<string,Piece>();private stock:CardMesh[]=[];private seen:Card[]=[];private frames:THREE.Mesh[]=[];private recycle?:THREE.Mesh;private held?:{pieces:Piece[];from:From;at:THREE.Vector3;last:THREE.Vector3;tilt:number;moved:boolean;grip:THREE.Vector3};private first=true;private dealing=0;private waste=0;private loose:Loose[]=[];private won=false;private auto=false;private stockHover=false;private waited=0;private wasStock=-1;private waiting=0;
 /** One plays; before the start the others stand around the far side of the table and watch. */
 spot(i:number,n:number,_p:PublicPlayer):Spot{
  if(!i)return{at:[0,0,D/2+.33],yaw:Math.PI,pose:'sit'};const k=i-1,m=n-1,open=Math.min(1.75,.42*(m-1)),a=Math.PI+(m>1?(k/(m-1)*2-1)*open:.55),r=1.5+(k%2)*.16+(m>5?.12:0),x=Math.sin(a)*r,z=Math.cos(a)*r;
  return{at:[x,0,z],yaw:Math.atan2(-x,.1-z),pose:'stand'};
 }
 shot():Shot{return this.t.e.portrait?{pos:[0,3.95,.86],look:[0,TOP,.06],fov:38,free:.4}:{pos:[0,2.5,.9],look:[0,TOP,.0],fov:40.5,free:.45};}
 wide():Shot{return{pos:[1.5,2.4,2.2],look:[0,.72,.1],fov:40};}
 portrait():Shot{return{pos:[1.15,2.5,2.05],look:[0,.68,.02],fov:33};}
 build(){
  this.add(slabTable(W,D,this.t.world.palette,{felt:'#2f6b52',round:.16}));
  const w=CW*S+.018,h=CH*S+.018;this.add(model(b=>{for(let i=0;i<7;i++){if(i!==2)b.add(this.outline(w,h),'#d9b46a',{at:[X(i),TOP+.001,ROW],rot:[-Math.PI/2,0,0],kind:'metal'});b.add(this.outline(w,h),'#4a8a6d',{at:[X(i),TOP+.0006,TAB],rot:[-Math.PI/2,0,0]});}},{cast:false}));
  const ace=canvas(128,128,c=>{c.fillStyle='rgba(233,203,140,.75)';c.font='800 92px Georgia,serif';c.textAlign='center';c.textBaseline='middle';c.fillText('A',64,70);});for(let i=3;i<7;i++)this.add(this.decal(ace,X(i),ROW,.11));
  this.recycle=this.decal(canvas(128,128,c=>{c.strokeStyle='rgba(255,226,160,.95)';c.lineWidth=11;c.lineCap='round';c.beginPath();c.arc(64,64,36,-1.1,4.1);c.stroke();c.fillStyle='rgba(255,226,160,.95)';c.beginPath();c.moveTo(66,8);c.lineTo(98,30);c.lineTo(64,50);c.fill();}),X(0),ROW,.13);this.add(this.recycle);
  // Targets that light up while a card is in the air.
  for(let i=0;i<11;i++){const m=new THREE.Mesh(this.outline(w+.012,h+.012,.01),new THREE.MeshBasicMaterial({color:glow('#ffd77a',1.5),transparent:true,opacity:0,depthWrite:false}));m.rotation.x=-Math.PI/2;m.raycast=()=>{};this.frames.push(m);this.add(m);}
  // The stock and its empty slot share one button.
  const g=new THREE.Group();g.position.set(X(0),TOP,ROW);const pad=new THREE.Mesh(new THREE.BoxGeometry(w,.012,h),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));g.add(pad);
  for(let i=0;i<24;i++){const c=new CardMesh();c.scale.setScalar(S);c.position.y=(i+.7)*CT;c.rotation.set(...flat((hash('s'+i)%50/50-.5)*.02,false));c.castShadow=i%4===0;this.stock.push(c);g.add(c);}
  g.userData.pick={enabled:()=>this.ready(),hover:(on:boolean)=>{this.stockHover=on;},click:()=>this.draw(),tip:'Turn a card'};this.add(g);
  if(!this.live)this.preview();
 }
 private outline(w:number,h:number,t=.006){const s=roundedRect(w,h,.014);s.holes.push(roundedRect(w-t*2,h-t*2,.009));return new THREE.ShapeGeometry(s,3);}
 private decal(map:THREE.Texture,x:number,z:number,s:number){const m=new THREE.Mesh(new THREE.PlaneGeometry(s,s),new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.set(x,TOP+.002,z);m.raycast=()=>{};return m;}
 private preview(){
  const c=(rank:number,suit:Card['suit']):Card=>({id:suit+rank,rank,suit}),face=[[c(13,'♠'),c(12,'♥'),c(11,'♣')],[c(7,'♦')],[c(9,'♣'),c(8,'♥'),c(7,'♠'),c(6,'♦')],[c(3,'♥')],[c(10,'♦'),c(9,'♠')],[c(5,'♣')],[c(12,'♦'),c(11,'♠')]];
  face.forEach((f,i)=>{for(let j=0;j<i+f.length;j++){const card=f[j-i],m=new CardMesh(card);m.scale.setScalar(S);m.position.set(X(i),TOP+(j+1)*CT*1.2,TAB+Math.min(j,i)*.024+Math.max(0,j-i)*.05);m.rotation.set(...flat(0,!!card));this.add(m);}});
  [c(2,'♥'),c(1,'♠'),c(4,'♣')].forEach((card,i)=>{const m=new CardMesh(card);m.scale.setScalar(S);m.position.set(X(3+i),TOP+.004,ROW);m.rotation.set(...flat(0,true));this.add(m);});const m=new CardMesh(c(10,'♠'));m.scale.setScalar(S);m.position.set(X(1),TOP+.004,ROW);m.rotation.set(...flat(.03,true));this.add(m);this.recycle!.visible=false;
 }
 // --- rules, mirrored only to light up targets; the server decides -----------------------
 private get mine(){return !!this.me&&this.r.players[0]?.id===this.id;}
 private ready(){return this.live&&this.mine&&this.r.phase==='playing'&&!!this.r.solitaire&&this.r.busyUntil<=this.t.net.now()&&performance.now()>this.dealing&&performance.now()>this.waiting;}
 private fits(card:Card,count:number,t:To,from:From){const s=this.r.solitaire!;if(t.to==='foundation'){if(count!==1||from.from==='foundation')return false;const f=s.foundations[t.target],top=f.at(-1);return top?top.suit===card.suit&&top.rank+1===card.rank:card.rank===1;}
  if(from.from==='tableau'&&from.source===t.target)return false;const col=s.tableau[t.target].cards,top=col.at(-1);return col.length?!!top&&top.rank===card.rank+1&&red(top)!==red(card):card.rank===13;}
 private targets():To[]{return[...[0,1,2,3].map(target=>({to:'foundation' as const,target})),...[0,1,2,3,4,5,6].map(target=>({to:'tableau' as const,target}))];}
 private draw(){if(!this.ready())return;const s=this.r.solitaire!;if(!s.stockCount&&!s.waste.length){this.t.sfx.play('wrong',{gain:.3});return;}this.waiting=performance.now()+400;this.act('solitaireDraw');}
 private move(from:From,t:To){this.waiting=performance.now()+400;this.act('solitaireMove',{from:from.from,...(from.from==='waste'?{}:{source:from.source}),...(from.from==='tableau'?{index:from.index}:{}),to:t.to,target:t.target});}
 // --- layout ---------------------------------------------------------------------------
 private zAt(col:{cards:(Card|null)[];hidden:number},j:number){const shown=Math.max(0,col.cards.length-1-col.hidden),full=col.hidden*.022+shown*.059,k=Math.min(1,.6/Math.max(.001,full));return TAB+(Math.min(j,col.hidden)*.022+Math.max(0,j-col.hidden)*.059)*k;}
 sync(r:View){
  if(!this.live||!r.solitaire)return;const s=r.solitaire,E=this.t.e,now=performance.now(),want=new Map<string,{card?:Card;at:V3;where?:From;delay?:number}>(),wasteCount=52-s.stockCount-s.tableau.reduce((n,t)=>n+t.cards.length,0)-s.foundations.reduce((n,f)=>n+f.length,0);
  s.tableau.forEach((t,i)=>t.cards.forEach((c,j)=>want.set(c?.id??`h${i}-${j}`,{card:c??undefined,at:[X(i),TOP+(j+1)*CT*1.25,this.zAt(t,j)],where:c?{from:'tableau',source:i,index:j}:undefined})));
  s.foundations.forEach((f,i)=>f.forEach((c,k,l)=>want.set(c.id,{card:c,at:[X(3+i),TOP+(k+1)*CT,ROW],where:k===l.length-1?{from:'foundation',source:i,index:0}:undefined})));
  // The server only tells us the top of the waste; remember what we saw go under it.
  const top=s.waste.at(-1);if(!top)this.seen=[];else{const k=this.seen.findIndex(c=>c.id===top.id);if(k>=0)this.seen.length=k+1;else this.seen.push(top);}
  this.seen.forEach((c,k,l)=>want.set(c.id,{card:c,at:[X(1),TOP+(k+1)*CT,ROW],where:k===l.length-1?{from:'waste',source:0,index:0}:undefined}));
  // Cards turned over keep their body: the hidden one at that place becomes the known one.
  for(const [key,w] of want)if(!this.pieces.has(key)&&w.where?.from==='tableau'){const old=this.pieces.get(`h${w.where.source}-${w.where.index}`);if(old&&!want.has(old.key)){this.pieces.delete(old.key);old.key=key;old.card=w.card;this.pieces.set(key,old);}}
  for(const [key,p] of [...this.pieces])if(!want.has(key)){this.pieces.delete(key);const recycled=this.wasStock>=0&&s.stockCount>this.wasStock&&Math.abs(p.at[0]-X(1))<.01;if(recycled)fly(E,p.mesh,[X(0),TOP+.05,ROW],flat(0,false),{ms:360,lift:.1,done:()=>p.mesh.removeFromParent()});else if(this.first||!E.dragging)E.after(this.first?0:380,()=>p.mesh.removeFromParent());else p.mesh.removeFromParent();}
  const deal=this.dealing>now;let n=0;
  for(const [key,w] of want){let p=this.pieces.get(key);const up=!!w.card;
   if(!p){const mesh=new CardMesh(w.card);mesh.scale.setScalar(S);this.add(mesh);p={key,mesh,card:w.card,at:w.at,up:false,home:false};this.pieces.set(key,p);const drawn=w.where?.from==='waste'&&!this.first&&this.wasStock===s.stockCount+1;if(deal||drawn){mesh.position.set(X(0),TOP+(s.stockCount+2)*CT,ROW);mesh.rotation.set(...flat(0,false));}else{mesh.position.set(...w.at);mesh.rotation.set(...flat(0,up));p.home=true;p.up=up;}this.touch(p);}
   p.where=w.where;const moved=!p.home||p.up!==up||p.at[0]!==w.at[0]||p.at[1]!==w.at[1]||p.at[2]!==w.at[2];p.at=w.at;
   if(!moved)continue;if(p.mesh.card?.id!==w.card?.id)p.mesh.set(w.card);const flip=up&&!p.up;p.up=up;p.home=true;const q=p,order=deal?this.dealOrder(key,w.where,s):0,delay=deal?620+order*62:flip&&w.where?.from==='tableau'?150:n++*24;
   fly(E,p.mesh,w.at,flat(0,up),{ms:deal?300:flip?330:260,lift:flip&&!deal?.13:.05,delay,ease:ease.out});if(deal)E.after(delay,()=>this.t.sfx.play('slide',{gain:.5}));else if(flip)E.after(delay+60,()=>{if(q.mesh.parent)this.t.sfx.play('flip');});}
  this.stock.forEach((c,i)=>c.visible=i<s.stockCount);if(this.recycle)this.recycle.visible=!s.stockCount&&wasteCount>0;this.wasStock=s.stockCount;this.first=false;this.waiting=0;this.controls();
  if(r.busyUntil>this.t.net.now()&&this.waited!==r.busyUntil){this.waited=r.busyUntil;E.after(r.busyUntil-this.t.net.now()+40,()=>{if(this.t.net.room?.solitaire)this.controls();});}
  if(this.auto)E.after(110,()=>this.step());
 }
 private dealOrder(key:string,w:From|undefined,s:NonNullable<View['solitaire']>){const m=/^h(\d)-(\d+)$/.exec(key),i=m?Number(m[1]):w?.source??0,j=m?Number(m[2]):w?.index??0;let k=0;for(let row=0;row<7;row++)for(let col=row;col<7;col++){if(row===j&&col===i)return k;k++;}return Math.min(k,s.tableau.length*4);}
 private controls(){
  const r=this.r,s=r.solitaire,{hud}=this.t;if(!s||r.phase!=='playing')return;const done=s.foundations.reduce((n,f)=>n+f.length,0),mine=this.mine,open=mine&&this.ready()&&s.tableau.every(t=>!t.hidden)&&!s.stockCount&&(52-done-s.tableau.reduce((n,t)=>n+t.cards.length,0))<=1;
  hud.status({title:mine?'Solitaire':`${r.players[0]?.name} is playing solitaire`,sub:`${s.moves} move${s.moves===1?'':'s'} · ${done} of 52 home`});
  hud.actions(open&&!this.auto?[{id:'finish',label:'Send them all home',icon:'spark',tone:'main',key:'Enter',onClick:()=>{this.auto=true;this.step();}}]:[]);
  hud.hint(mine&&s.moves<4?'Drag cards where they belong, or click one to send it there':undefined);
 }
 /** Play out a solved game one card at a time. */
 private step(){if(!this.auto||!this.r?.solitaire||this.r.phase!=='playing'){this.auto=false;return;}for(const p of this.pieces.values()){if(!p.card||!p.where||p.where.from==='foundation')continue;const last=p.where.from==='waste'||p.where.index===this.r.solitaire.tableau[p.where.source].cards.length-1;if(!last)continue;const t=this.targets().slice(0,4).find(t=>this.fits(p.card!,1,t,p.where!));if(t){this.move(p.where,t);return;}}this.auto=false;this.controls();}
 // --- hands on -------------------------------------------------------------------------
 private touch(p:Piece){p.mesh.userData.pick={enabled:()=>!!p.where&&this.ready(),grab:(_h:unknown,ev:PointerEvent)=>this.lift(p,ev),cursor:'grab'};}
 private lift(p:Piece,ev:PointerEvent):Drag|undefined{
  if(!p.where||!p.card)return;const from=p.where,E=this.t.e,run=from.from==='tableau'?[...this.pieces.values()].filter(q=>q.where?.from==='tableau'&&q.where.source===from.source&&q.where.index>=from.index).sort((a,b)=>a.where!.index-b.where!.index):[p],at=E.onPlane(TOP+.06)??new THREE.Vector3(...p.at),sx=ev.clientX,sy=ev.clientY;
  this.held={pieces:run,from,at:at.clone(),last:at.clone(),tilt:0,moved:false,grip:new THREE.Vector3(p.at[0]-at.x,0,p.at[2]-at.z)};
  const end=(drop:boolean)=>{const h=this.held;this.held=undefined;this.glow();if(!h)return;if(!h.moved){if(drop)this.click(p,run.length,from);return;}const t=drop?this.nearest(h,p.card!,run.length):undefined;if(t){this.t.sfx.play('card');this.move(from,t);const tx=t.to==='foundation'?[X(3+t.target),ROW]:[X(t.target),this.endZ(t.target)];run.forEach((q,i)=>{q.home=false;fly(E,q.mesh,[tx[0],TOP+.03+i*CT*1.25,tx[1]+i*.059],flat(0,true),{ms:130,lift:0,ease:ease.out});});
     // If the server says no, the cards go back where they were.
     E.after(900,()=>{if(run.some(q=>!q.home)&&this.r?.solitaire)this.back(run);});}else{this.back(run);if(drop)this.t.sfx.play('slide',{gain:.5});}};
  return{move:e=>{const h=this.held;if(!h)return;if(!h.moved&&Math.hypot(e.clientX-sx,e.clientY-sy)>7){h.moved=true;this.t.sfx.play('card',{gain:.5});run.forEach(q=>(q.mesh.userData.stopFly as (()=>void)|undefined)?.());this.glow(p.card,run.length,from);}const g=E.onPlane(TOP+.06);if(g)h.at.copy(g);},up:()=>end(true),cancel:()=>end(false)};
 }
 private back(run:Piece[]){run.forEach((q,i)=>{q.home=true;fly(this.t.e,q.mesh,q.at,flat(0,q.up),{ms:300,lift:.03,delay:i*12,ease:ease.out});});}
 private endZ(col:number){const t=this.r.solitaire!.tableau[col];return t.cards.length?this.zAt(t,t.cards.length-1)+.059:TAB;}
 private nearest(h:NonNullable<SolitaireView['held']>,card:Card,n:number){const x=h.at.x+h.grip.x,z=h.at.z+h.grip.z;let best:To|undefined,bd=.19;for(const t of this.targets()){if(!this.fits(card,n,t,h.from))continue;const tx=t.to==='foundation'?X(3+t.target):X(t.target),tz=t.to==='foundation'?ROW:clamp(z,TAB-.05,this.endZ(t.target)+.08),d=Math.hypot(x-tx,(z-tz)*.8);if(d<bd){bd=d;best=t;}}return best;}
 private click(p:Piece,n:number,from:From){
  const s=this.r.solitaire!,options=this.targets().filter(t=>this.fits(p.card!,n,t,from)&&!(t.to==='tableau'&&!s.tableau[t.target].cards.length&&from.from==='tableau'&&from.index===0)),t=from.from==='foundation'?undefined:options.find(o=>o.to==='foundation')??options.sort((a,b)=>s.tableau[b.target].cards.length-s.tableau[a.target].cards.length)[0];
  if(t){this.t.sfx.play('slide');this.move(from,t);return;}this.t.sfx.play('tap');const m=p.mesh,x=p.at[0];if(m.userData.stopFly)return;this.t.e.tween(300,u=>{m.position.x=x+Math.sin(u*Math.PI*4)*.007*(1-u);},{done:()=>{m.position.x=x;}});
 }
 private glow(card?:Card,n=1,from?:From){this.targets().forEach((t,i)=>{const m=this.frames[i],on=!!card&&!!from&&this.fits(card,n,t,from);m.userData.on=on;if(on){const c=t.to==='tableau'?this.r.solitaire!.tableau[t.target]:undefined;m.position.set(t.to==='foundation'?X(3+t.target):X(t.target),TOP+(t.to==='foundation'?this.r.solitaire!.foundations[t.target].length+2:(c?.cards.length??0)+2)*CT*1.25+.002,t.to==='foundation'?ROW:c?.cards.length?this.zAt(c,c.cards.length-1):TAB);}});}
 event(e:GameEvent){
  if(e.kind==='deal'){this.first=false;this.won=false;this.auto=false;this.seen=[];this.wasStock=-1;for(const p of this.pieces.values())p.mesh.removeFromParent();this.pieces.clear();this.loose.forEach(l=>l.mesh.removeFromParent());this.loose=[];this.dealing=performance.now()+2900;this.t.sfx.play('shuffle');}
  if(e.kind==='solitaireDraw'){void this.char(e.actor)?.play('drawCard');if(this.wasStock===0)this.t.sfx.play('shuffle');}
  if(e.kind==='solitaireMove'){const before=this.homeCount;this.t.e.after(200,()=>{this.t.sfx.play('card');const s=this.r?.solitaire;if(!s)return;const n=s.foundations.reduce((a,f)=>a+f.length,0);if(n>before){const i=s.foundations.findIndex((f,k)=>f.length>(this.homes[k]??0));if(i>=0){this.t.fx.burst([X(3+i),TOP+.03,ROW],{n:9,color:'#ffd77a',speed:.6,up:.7,size:.009,life:.55,glow:2});this.t.sfx.play('step');}}this.homes=s.foundations.map(f=>f.length);});}
 }
 private homes=[0,0,0,0];private get homeCount(){return this.homes.reduce((a,b)=>a+b,0);}
 /** The reward: all 52 cards leap off their piles and bounce away across the table. */
 finished(r:View){
  if(this.won||!r.solitaire||!r.winner)return;this.won=true;const E=this.t.e;let k=0;for(const p of this.pieces.values())if(!p.where||p.where.from!=='foundation')p.mesh.removeFromParent();
  for(let rank=13;rank>=1;rank--)for(let f=0;f<4;f++){const card=r.solitaire.foundations[f][rank-1];if(!card)continue;const n=k++;E.after(500+n*95,()=>{const old=this.pieces.get(card.id);old?.mesh.removeFromParent();const m=new CardMesh(card);m.scale.setScalar(S);m.position.set(X(3+f),TOP+rank*CT+.01,ROW);m.rotation.set(...flat(0,true));this.add(m);const a=(n*2.399)%6.28;this.loose.push({mesh:m,v:new THREE.Vector3(Math.sin(a)*(.45+(n%5)*.12)-.2,1.2+(n%4)*.2,.62+Math.cos(a)*.34),spin:new THREE.Vector3((n%3-1)*1.4,0,(n%5-2)*.9),life:0});this.t.sfx.play('flip',{gain:.5});});}
 }
 frame(dt:number,t:number){
  this.frames.forEach((m,i)=>{const o=m.material as THREE.MeshBasicMaterial;o.opacity+=((m.userData.on?.7+.3*Math.sin(t*6+i):0)-o.opacity)*damp(14,dt);});
  const h=this.held;if(h?.moved){const vx=(h.at.x-h.last.x)/Math.max(.001,dt);h.last.lerp(h.at,damp(20,dt));h.tilt+=(clamp(-vx*.12,-.35,.35)-h.tilt)*damp(10,dt);const k=damp(24,dt);h.pieces.forEach((p,i)=>{const m=p.mesh,x=h.at.x+h.grip.x,z=h.at.z+h.grip.z+i*.059;m.position.x+=(x-m.position.x)*k;m.position.z+=(z-m.position.z)*k;m.position.y+=(TOP+.075+i*CT*2-m.position.y)*k;m.rotation.set(-Math.PI/2+.05,h.tilt,h.tilt*.25);});}
  const top=this.stock.filter(c=>c.visible).at(-1);if(top)top.position.z=lerp(top.position.z,this.stockHover?.014:0,damp(12,dt));
  for(const l of [...this.loose]){l.life+=dt;l.v.y-=4.6*dt;l.mesh.position.addScaledVector(l.v,dt);const on=Math.abs(l.mesh.position.x)<W/2&&Math.abs(l.mesh.position.z)<D/2,floor=on&&l.mesh.position.y>TABLE_Y-.1?TOP+.01:.02;if(l.mesh.position.y<floor&&l.v.y<0){l.mesh.position.y=floor;l.v.y*=-.72;if(floor<.1&&Math.abs(l.v.y)<.5){l.v.set(0,0,0);l.mesh.rotation.set(-Math.PI/2,0,l.mesh.rotation.z);l.spin.set(0,0,0);}}l.mesh.rotation.x+=l.spin.x*dt;l.mesh.rotation.z+=l.spin.z*dt;if(l.life>9){l.mesh.removeFromParent();this.loose=this.loose.filter(x=>x!==l);}}
 }
 key(e:KeyboardEvent){if(e.key===' '&&this.live&&this.mine){this.draw();return true;}}
 isTurn(){return false;}
}
