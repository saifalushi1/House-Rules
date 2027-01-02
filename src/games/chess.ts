import * as THREE from 'three';
import {chessEnds,chessMaterial,chessMoves,chessName,chessSide,chessTime,clockText,fileOf,kingSquare,rankOf,sideOf,squareName,type ChessLast,type ChessMove,type ChessState,type Promotion,type Side} from '../../shared/chess';
import type {GameEvent,PublicPlayer,View} from '../../shared/types';
import type {Character,Clip,Pose} from '../core/character';
import {ball,box,canvas,clamp,clear,cone,cyl,ease,extrude,glow,Label,lathe,lerp,model,torus,type V3} from '../core/kit';
import {slabTable} from '../core/props';
import {ringSpot} from '../core/stage';
import {GameView,type ActionButton,type RadialItem,type Shot,type Spot} from './base';
import {dust,replate,TOP} from './boardkit';

/** Size of a square, and the height of the playing surface. */
const S=.08,DECK=TOP+.024,HALF=S*4,SEAT=.77,TRAY=.46;
const LIGHT={wood:'#f4e6cb',trim:'#d9b77c'},DARK={wood:'#3a2c33',trim:'#a2634a'};
const TALL:Record<string,number>={p:.066,r:.076,n:.088,b:.1,q:.107,k:.118};
/** Where a game stands on the shelf: a few natural moves in. */
const SHELF='R.BQK..RPPPP.PPP..N..N....B.P.....b.p.....n..n..pppp.pppr.bqk..r';
interface Man{g:THREE.Group;letter:string;at:number}
/** Places a character's hands are busy with right now, in world space. */
interface Grip{l?:THREE.Vector3;r?:THREE.Vector3;lc:number;rc:number;quick?:boolean;/** Held out for a handshake. */palm?:boolean;wave?:boolean}

const REACH=.432,eul=new THREE.Euler(),arm=new THREE.Vector3(),back=new THREE.Vector3();
/** Rises from the chair and leans over just far enough for the hands to get where they are needed. */
function lean(p:Pose,goals:{l?:V3;r?:V3}){
 const hip=p.hip,pitch=p.body[0],twist=(goals.r?1:0)-(goals.l?1:0);let k=0;
 const at=(k:number)=>({hip:[hip[0],lerp(hip[1],.63,clamp(k*1.5)),lerp(hip[2],.25,k)] as V3,body:[lerp(pitch,.98,k),twist*.42*k,0] as V3});
 const fits=(k:number)=>{const s=at(k);return(['l','r'] as const).every(h=>{const to=goals[h];if(!to)return true;arm.set(h==='l'?.178:-.178,.335,0).applyEuler(eul.set(...s.body,'YXZ'));return Math.hypot(arm.x+s.hip[0]-to[0],arm.y+s.hip[1]-to[1],arm.z+s.hip[2]-to[2])<=REACH;});};
 while(k<1&&!fits(k))k+=.04;
 const s=at(Math.min(1,k));p.hip=s.hip;p.body=s.body;p.head=[p.head[0]-(s.body[0]-pitch)*.62,p.head[1]-s.body[1]*.5,p.head[2]];
 if(k>.3){p.fl=[.11,.05,.2];p.fr=[-.11,.05,.16];}
 // The free hand props itself up on the table.
 if(!goals.l)p.l=[lerp(p.l[0],.27,k),lerp(p.l[1],.79,k),lerp(p.l[2],.38,k)];if(!goals.r)p.r=[lerp(p.r[0],-.27,k),lerp(p.r[1],.79,k),lerp(p.r[2],.38,k)];
}
/**
 * Chess on a wooden board. Pick a piece up by dragging it or clicking it; your own hand
 * takes hold of it, the squares it may go to light up, and your opponent sees it hover.
 */
export class ChessView extends GameView{
 private men:Man[]=[];private moulds=new Map<string,THREE.Object3D>();private shown=-1;private acting=0;
 private marks=new THREE.Group();private tint=new THREE.Group();private picks=new THREE.Group();private trays:Record<Side,THREE.Group[]>={w:[],b:[]};
 private held?:{man:Man;goal:THREE.Vector3;drag:boolean};private legal:ChessMove[]=[];private sent='';private choice?:{from:number;to:number};private over=-1;private cursor=-1;private frameMark!:THREE.Mesh;
 private remote?:{man:Man;goal:THREE.Vector3;until:number};private grips=new Map<string,Grip>();private clips=new Map<string,Clip>();
 private timer?:{g:THREE.Group;faces:Record<Side,Label>;rocker:THREE.Group};private second='';private waited=false;private ends=0;private alone='';private coords?:THREE.Mesh;private coordsFor='';
 // --- the set --------------------------------------------------------------------
 build(){
  this.add(slabTable(1.5,.96,this.t.world.palette,{round:.2}));
  this.add(model(b=>{
   b.add(box(HALF*2+.064,.02,HALF*2+.064,.006),'#5b3623',{at:[0,DECK-.012,0],jitter:.03});
   b.add(box(HALF*2+.012,.006,HALF*2+.012,.001),'#c99c5d',{at:[0,DECK-.0035,0]});
   for(let i=0;i<64;i++){const dark=(fileOf(i)+rankOf(i))%2===0;b.add(box(S-.0006,.005,S-.0006,.0008),dark?'#96633f':'#ecd5aa',{at:[(fileOf(i)-3.5)*S,DECK-.0024,(3.5-rankOf(i))*S],jitter:.045,seed:i+3});}
   // A shallow felt tray on each player's left for what they capture.
   for(const s of[1,-1]){b.add(box(.2,.012,.34,.005),'#5b3623',{at:[-s*(TRAY+.07),TOP+.005,s*.245]});b.add(box(.184,.003,.324,.001),s>0?'#41634f':'#4b5378',{at:[-s*(TRAY+.07),TOP+.0112,s*.245]});}
  }));
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(HALF*2,HALF*2),new THREE.MeshBasicMaterial({visible:false}));plane.rotation.x=-Math.PI/2;plane.position.y=DECK;plane.userData.pick={enabled:()=>this.can()&&(!!this.held||!!this.choice||this.aimed()>=0),grab:()=>this.grab(),click:()=>this.tap(this.aimed()),cursor:'pointer'};this.add(plane);
  this.frameMark=new THREE.Mesh(this.square(.5,.43),new THREE.MeshBasicMaterial({color:glow('#ffffff',1.1),transparent:true,opacity:.95,depthWrite:false}));this.frameMark.rotation.x=-Math.PI/2;this.frameMark.visible=false;this.frameMark.raycast=()=>{};
  this.add(this.tint,this.marks,this.picks,this.frameMark);this.letters();
  if(!this.live){this.setMen(SHELF);this.makeClock(600000);return;}
  if(this.r.rules.chessMinutes)this.makeClock(this.r.rules.chessMinutes*60000);
 }
 private square(out:number,inner:number){const s=new THREE.Shape(),h=new THREE.Path(),r=(p:THREE.Path,k:number)=>{p.moveTo(-k*S,-k*S);p.lineTo(k*S,-k*S);p.lineTo(k*S,k*S);p.lineTo(-k*S,k*S);p.closePath();};r(s,out);r(h,inner);s.holes.push(h);return new THREE.ShapeGeometry(s);}
 /** File letters and rank numbers in the frame, always the right way up for the person looking. */
 private letters(){
  const near=this.near;if(this.coordsFor===near)return;this.coordsFor=near;if(this.coords){this.coords.removeFromParent();this.coords.geometry.dispose();(this.coords.material as THREE.Material).dispose();}
  const size=HALF*2+.064,px=1280,k=px/size,map=canvas(px,px,c=>{c.textAlign='center';c.textBaseline='middle';c.fillStyle='#e9cfa2';c.font=`700 ${.019*k}px "Segoe UI",system-ui,sans-serif`;for(let i=0;i<8;i++){const f=near==='w'?i:7-i,r=near==='w'?7-i:i,x=(.032+(i+.5)*S)*k;c.fillText('abcdefgh'[f],x,px-.0155*k);c.fillText(String(r+1),.0155*k,x);}});
  const m=this.coords=new THREE.Mesh(new THREE.PlaneGeometry(size,size),new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.y=DECK-.0014;m.renderOrder=1;m.raycast=()=>{};this.add(m);
 }
 /** A digital double clock: each side reads its own time, and the bar tips to whoever is thinking. */
 private makeClock(ms:number){
  const g=new THREE.Group(),rocker=new THREE.Group();g.add(model(b=>{b.add(box(.15,.05,.2,.014),'#2c3350',{at:[0,.026,0],kind:'gloss'});b.add(box(.132,.006,.062,.003),'#11151f',{at:[0,.0505,.058]});b.add(box(.132,.006,.062,.003),'#11151f',{at:[0,.0505,-.058]});for(const x of[-1,1])for(const z of[-1,1])b.add(cyl(.012,.014,.008,8),'#171b29',{at:[x*.055,.003,z*.08]});}));
  rocker.add(model(b=>{b.add(box(.03,.014,.044,.005),'#e9edf5',{at:[0,0,.022],kind:'gloss'});b.add(box(.03,.014,.044,.005),'#e9edf5',{at:[0,0,-.022],kind:'gloss'});}));rocker.position.y=.056;rocker.scale.set(1.6,1,.5);g.add(rocker);
  const face=(z:number)=>{const l=new Label(clockText(ms),{width:.126,height:.054,size:.05,weight:800,px:1500,color:'#9ff3c8',glow:1.25});l.rotation.x=-Math.PI/2;l.position.set(0,.0542,z);g.add(l);return l;},near=this.near;
  g.position.set(.462,TOP,0);this.timer={g,rocker,faces:{[near]:face(.058),[near==='w'?'b':'w']:face(-.058)} as Record<Side,Label>};this.add(g);
 }
 private mould(letter:string){let m=this.moulds.get(letter);if(!m){m=carve(letter);this.moulds.set(letter,m);}return m.clone();}
 private man(letter:string,at:number){
  const g=new THREE.Group(),kind=letter.toLowerCase(),tall=TALL[kind],m:Man={g,letter,at};g.add(this.mould(letter));
  const hit=new THREE.Mesh(new THREE.CylinderGeometry(S*.36,S*.43,tall,8),new THREE.MeshBasicMaterial({visible:false}));hit.position.y=tall/2;g.add(hit);
  g.userData.pick={cursor:'grab',enabled:()=>this.can()&&m.at>=0&&this.aimed()>=0,grab:()=>this.grab(),click:()=>this.tap(this.aimed())};
  g.rotation.y=(sideOf(letter)===this.near?Math.PI/2:-Math.PI/2);this.add(g);this.men.push(m);if(at>=0)g.position.copy(this.where(at));return m;
 }
 private drop(m:Man){m.g.removeFromParent();this.men=this.men.filter(x=>x!==m);}
 private on(sq:number){return this.men.find(m=>m.at===sq);}
 // --- seats and cameras -------------------------------------------------------------
 private get s():ChessState|undefined{return this.live?this.r?.chess:undefined;}
 /** The side sitting nearest the camera. Spectators sit behind the first player. */
 private get near():Side{const s=this.s;return s?chessSide(s,this.r.players[Math.max(0,this.myIndex)]?.id)??'w':'w';}
 private get side():Side|undefined{const s=this.s;return s&&!this.r.spectating?chessSide(s,this.id):undefined;}
 private where(sq:number,y=DECK){const k=this.near==='w'?1:-1;return new THREE.Vector3((fileOf(sq)-3.5)*S*k,y,(3.5-rankOf(sq))*S*k);}
 private at(p?:THREE.Vector3|null){if(!p)return-1;const k=this.near==='w'?1:-1,f=Math.floor(p.x*k/S+4),r=Math.floor(4-p.z*k/S);return f<0||f>7||r<0||r>7?-1:r*8+f;}
 private under(){return this.at(this.t.e.onPlane(DECK));}
 spot(i:number,n:number,_p:PublicPlayer):Spot|undefined{const k=this.ringIndex(i,n);return n>2?ringSpot(k,n,1.3):ringSpot(k,2,SEAT,{rest:{l:[.17,.755,.3],r:[-.17,.755,.3]}});}
 shot():Shot{
  // Whoever watches sits beside the table: from behind a player, every lean would hide the board.
  if(this.live&&!this.side)return this.t.e.portrait?{pos:[1.05,2.5,.3],look:[.04,.74,0],fov:44,free:.9}:{pos:[1.16,2.02,.62],look:[.04,.78,0],fov:44,free:.9};
  return this.t.e.portrait?this.r?.rules.chessMinutes?{pos:[.085,2.34,.68],look:[.085,.72,-.17],fov:44,free:.5}:{pos:[0,2.08,.6],look:[0,.72,-.15],fov:44,free:.5}:{pos:[0,1.96,.92],look:[0,.83,-.14],fov:52,free:.5};
 }
 /** In the seat view the name hangs beside your opponent, so their face stays free. */
 plateAt(id:string){if(!this.live||this.t.e.portrait||!this.side||id===this.id||this.t.e.camera.position.distanceTo(arm.set(...this.shot().pos))>.6)return undefined;return new THREE.Vector3(-.5,1.02,-.8);}
 wide():Shot{return this.t.e.portrait?{pos:[1.5,2.9,2.3],look:[0,.72,0],fov:44}:{pos:[1.75,1.85,1.35],look:[0,.8,0],fov:42};}
 portrait():Shot{return{pos:[.78,1.5,1],look:[.02,.76,.02],fov:36};}
 winding(){return Math.max(0,this.ends-performance.now());}
 // --- choosing a move ----------------------------------------------------------------
 private ready(){return!!this.s&&this.r.phase==='playing'&&this.myTurn&&!!this.side&&!this.r.chaos?.vote;}
 private can(){return this.ready()&&!this.sent&&!this.acting&&this.r.busyUntil<=this.t.net.now();}
 /** What the pointer means: the nearest of your own pieces and the lit squares. Tall pieces hide the ones behind, so being touched first is not enough. */
 private aimed(){
  const {e}=this.t,p=e.pointerPx,near=new THREE.Vector3(),size=Math.abs(e.screen(near.set(S/2,DECK,0)).x-e.screen(arm.set(-S/2,DECK,0)).x);let best=size*.85,at=-1;
  const take=(sq:number,y:number)=>{const s=e.screen(this.where(sq,DECK+y)),d=Math.hypot(s.x-p.x,s.y-p.y);if(d<best){best=d;at=sq;}},tall=(m:Man)=>TALL[m.letter.toLowerCase()]*.6;
  for(const m of this.men)if(m.at>=0&&sideOf(m.letter)===this.side)take(m.at,tall(m));
  if(this.held)for(const m of this.legal)if(m.from===this.held.man.at){const there=this.on(m.to);take(m.to,there?tall(there):0);}
  return at;
 }
 private grab(){
  const m=this.choice?undefined:this.on(this.aimed());if(!this.can()||!m||sideOf(m.letter)!==this.side)return;const again=this.held?.man===m&&!this.held.drag,start={...this.t.e.pointerPx};this.lift(m,true);let moved=false;
  return{move:()=>{const p=this.t.e.pointerPx;moved||=Math.hypot(p.x-start.x,p.y-start.y)>9;if(!moved||this.held?.man!==m)return;const at=this.t.e.onPlane(DECK+.02);if(at){this.held.goal.set(clamp(at.x,-.44,.44),DECK+.055,clamp(at.z,-.42,.42));this.hoverAt(this.under());this.tell();}},
   up:()=>{if(this.held?.man!==m)return;if(!moved){if(again)this.let();else{this.held.drag=false;this.held.goal.copy(this.where(m.at,DECK+.03));}return;}const to=this.under();if(to===m.at||!this.go(m.at,to))this.let();},cancel:()=>this.let()};
 }
 private lift(m:Man,drag:boolean){
  const {sfx}=this.t;if(this.held?.man!==m){this.let(true);sfx.play('clack',{gain:.28,rate:1.3});}this.choice=undefined;clear(this.picks);
  this.held={man:m,goal:this.where(m.at,DECK+.03),drag};this.cursor=-1;this.tell(true);this.light();this.controls();
  if(!this.legal.some(x=>x.from===m.at)){const s=this.s!;this.t.hud.toast(s.check?'You are in check. That piece cannot help.':`That ${chessName[m.letter.toLowerCase()]} cannot move right now.`);}
 }
 /** Put the piece back where it came from. */
 private let(quiet=false){const h=this.held;this.held=undefined;this.choice=undefined;clear(this.picks);this.hoverAt(-1);if(h){const m=h.man,from=m.g.position.clone(),to=this.where(m.at);this.t.e.tween(170,t=>{if(this.held?.man!==m&&m.at>=0)m.g.position.lerpVectors(from,to,t);},{done:()=>{if(!quiet)this.t.sfx.play('clack',{gain:.25});}});this.t.net.gesture('aim',{f:-1});}this.light();this.controls();}
 private tap(sq:number){
  if(!this.can())return;if(this.choice){this.let();return;}const m=this.on(sq);
  if(this.held&&this.go(this.held.man.at,sq))return;
  if(m&&sideOf(m.letter)===this.side&&m!==this.held?.man)this.lift(m,false);else if(this.held)this.let();
 }
 /** Play a move if it is legal; a pawn that arrives asks what it should become. */
 private go(from:number,to:number){
  const all=this.legal.filter(m=>m.from===from&&m.to===to);if(!all.length)return false;
  if(all[0].promo){if(this.held){this.held.drag=false;this.held.goal.copy(this.where(to,DECK+.05));}this.choice={from,to};this.offer(to);this.light();this.controls();return true;}
  this.play(all[0]);return true;
 }
 private play(m:ChessMove){
  const s=this.s!;this.choice=undefined;clear(this.picks);this.sent=from2(m);clear(this.marks);this.hoverAt(-1);if(this.held){this.held.drag=false;this.held.goal.copy(this.where(m.to,DECK+.05));}
  this.act('chessMove',{from:m.from,to:m.to,...(m.promo?{promo:m.promo}:{}),serial:s.serial});
  const serial=s.serial;this.t.e.after(1800,()=>{if(this.sent&&this.s?.serial===serial){this.sent='';this.let();}});this.controls();
 }
 /** Four pieces float over the last rank: take the one the pawn becomes. */
 private offer(to:number){
  const base=this.where(to),edge=this.t.e.portrait?S*3.4:S*2.2,x0=clamp(base.x,-HALF+edge,HALF-edge);clear(this.picks);this.t.sfx.play('bloom');
  (['q','r','b','n'] as const).forEach((k,i)=>{
   const g=new THREE.Group(),m=this.mould(this.side==='w'?k.toUpperCase():k),disc=new THREE.Mesh(new THREE.CircleGeometry(S*.56,32),new THREE.MeshBasicMaterial({color:glow('#ffd37a',1.15),transparent:true,opacity:.85,depthWrite:false}));disc.rotation.x=-Math.PI/2;
   const hit=new THREE.Mesh(new THREE.CylinderGeometry(S*.56,S*.56,.16,8),new THREE.MeshBasicMaterial({visible:false}));hit.position.y=.07;m.rotation.y=Math.PI/2+.5;g.add(disc,m,hit);g.position.set(x0+(i-1.5)*S*1.75,DECK+.2,base.z+S*2.6);
   g.userData.pick={click:()=>this.promote(k),hover:(on:boolean)=>{g.userData.on=on;},cursor:'pointer',tip:chessName[k][0].toUpperCase()+chessName[k].slice(1)};g.scale.setScalar(.01);this.t.e.tween(280,t=>g.scale.setScalar(Math.max(.01,t*1.5)),{delay:i*45,ease:ease.back});this.picks.add(g);});
 }
 private promote(k:Promotion){const c=this.choice,m=c&&this.legal.find(m=>m.from===c.from&&m.to===c.to&&m.promo===k);if(m&&this.can())this.play(m);}
 private hoverAt(sq:number){if(sq===this.over)return;this.over=sq;const ok=sq>=0&&!!this.held&&this.legal.some(m=>m.from===this.held!.man.at&&m.to===sq);this.frameMark.visible=ok||sq>=0&&this.cursor===sq;if(sq>=0){const p=this.where(sq,DECK+.0024);this.frameMark.position.copy(p);}if(ok)this.t.sfx.play('hover',{gain:.35});}
 /** Let the other side of the table see the piece in hand. */
 private tell(now=false){const h=this.held;if(h){const k=this.near==='w'?1:-1;this.t.net.gesture('aim',{f:h.man.at,x:+(h.goal.x*k/S).toFixed(2),z:+(h.goal.z*k/S).toFixed(2)},now?0:80);}}
 gesture(from:string,kind:string,d:any){
  if(kind!=='aim'||!this.s||from!==this.current?.id||from===this.id||this.acting)return;const m=Number.isInteger(d?.f)&&d.f>=0?this.on(d.f):undefined,k=this.near==='w'?1:-1;
  if(!m||sideOf(m.letter)!==chessSide(this.s,from)||!Number.isFinite(d.x)||!Number.isFinite(d.z)){this.unhand();return;}
  if(this.remote?.man!==m)this.unhand();this.remote={man:m,goal:new THREE.Vector3(clamp(d.x*k*S,-.44,.44),DECK+.045,clamp(d.z*k*S,-.42,.42)),until:performance.now()+12000};
 }
 private unhand(){const r=this.remote;this.remote=undefined;if(r&&r.man.at>=0){const from=r.man.g.position.clone(),to=this.where(r.man.at);this.t.e.tween(200,t=>{if(this.remote?.man!==r.man&&!this.acting)r.man.g.position.lerpVectors(from,to,t);});}}
 key(e:KeyboardEvent){
  if(!this.can())return;const k=e.key.toLowerCase();if(this.choice){if(['q','r','b','n'].includes(k)){this.promote(k as Promotion);return true;}if(k==='escape'){this.let();return true;}return;}
  if(k==='escape'&&this.held){this.let();return true;}
  const step:Record<string,[number,number]>={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,1],arrowdown:[0,-1]},d=step[k];
  if(d){const s=this.near==='w'?1:-1,at=this.cursor>=0?this.cursor:this.held?.man.at??kingSquare(this.s!.board,this.side!),f=clamp(fileOf(at)+d[0]*s,0,7),r=clamp(rankOf(at)+d[1]*s,0,7);this.over=-1;this.cursor=r*8+f;this.frameMark.visible=true;this.hoverAt(this.cursor);return true;}
  if((k==='enter'||k===' ')&&this.cursor>=0){const c=this.cursor;this.tap(c);if(this.can()&&!this.choice){this.cursor=c;this.over=-1;this.hoverAt(c);}return true;}
 }
 // --- light on the board ---------------------------------------------------------------
 private light(){
  clear(this.marks);const h=this.held;if(!h||this.sent||this.choice)return;const seen=new Set<number>();
  for(const m of this.legal)if(m.from===h.man.at&&!seen.has(m.to)){seen.add(m.to);const take=m.take!==undefined,o=new THREE.Mesh(take?new THREE.RingGeometry(S*.39,S*.47,32):new THREE.CircleGeometry(S*.15,24),new THREE.MeshBasicMaterial({color:glow(take?'#ff7a5c':'#ffe08a',1.25),transparent:true,opacity:.92,depthWrite:false}));o.rotation.x=-Math.PI/2;o.position.copy(this.where(m.to,DECK+.0018));o.raycast=()=>{};this.marks.add(o);}
 }
 private paintTint(){
  clear(this.tint);const s=this.s;if(!s)return;const put=(sq:number,color:string,opacity:number)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(S*.985,S*.985),new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.copy(this.where(sq,DECK+.0009));m.raycast=()=>{};this.tint.add(m);};
  if(s.last){put(s.last.from,'#ffc94a',.34);put(s.last.to,'#ffc94a',.5);}if(s.check)put(kingSquare(s.board,s.side),'#ff3b30',.62);
 }
 // --- hands --------------------------------------------------------------------------
 private clipOf(id:string){let c=this.clips.get(id);if(!c){c=(t,p,ch)=>this.pose(id,t,p,ch);this.clips.set(id,c);}return c;}
 /** Both hands follow whatever they are holding; the body follows the hands. */
 private pose(id:string,t:number,p:Pose,c:Character){
  const g=this.grips.get(id);if(!g)return;const goals:{l?:V3;r?:V3}={};
  for(const h of['l','r'] as const){const w=g[h];if(w)goals[h]=c.reach(w);}
  lean(p,goals);if(goals.l){p.l=goals.l;p.lc=g.lc;p.lr=[.8,0,0];}if(goals.r){p.r=g.wave?[goals.r[0],goals.r[1]+Math.sin(t*11)*.022,goals.r[2]]:goals.r;p.rc=g.rc;p.rr=g.palm?[0,-1.3,0]:[.8,0,0];}
  p.k=g.quick?34:20;p.smile=.15;if(!g.wave)p.brow=-.12;
 }
 private grip(id:string,g?:Grip){const c=this.char(id);if(g)this.grips.set(id,g);else this.grips.delete(id);if(c){const mine=this.clips.get(id);c.fidgets=!g;if(g){if(c.overlay!==mine||!mine)c.stop();c.set(c.stance,this.clipOf(id));}else if(mine&&c.overlay===mine)c.set(c.stance);}}
 /** The wrist sits above a piece so that the fingers close around its head. */
 /** Where the wrist goes so the fingertips close on the piece: a little back towards its owner's shoulder, or the forearm would hide it. */
 private above(m:Man,out=new THREE.Vector3(),left=false,by=sideOf(m.letter)){const k=by===this.near?1:-1;return out.copy(m.g.position).add(back.set((left?-.05:.05)*k,TALL[m.letter.toLowerCase()]+.07,.075*k));}
 private trayAt(taker:Side,i:number){const k=taker===this.near?1:-1,col=i%3,row=Math.floor(i/3);return new THREE.Vector3(-k*(TRAY+.018+col*.053),TOP+.013,k*(.385-row*.056));}
 // --- playing a move -------------------------------------------------------------------
 private perform(s:ChessState,last:ChessLast){
  const E=this.t.e,{sfx,fx}=this.t,id=last.by,side=chessSide(s,id)!,man=this.on(last.from);if(!man){this.settle(s);return;}
  const mine=id===this.id&&this.held?.man===man,hovering=mine||this.remote?.man===man,wait=hovering?0:230,turn=++this.acting,victim=last.take===undefined?undefined:this.on(last.take),rook=last.rook&&this.on(last.rook[0]);
  this.held=undefined;this.remote=undefined;this.sent='';clear(this.marks);clear(this.picks);this.hoverAt(-1);this.cursor=-1;
  const grip:Grip={r:this.above(man),lc:.55,rc:.62,quick:hovering};this.grip(id,grip);const ours=()=>this.acting===turn;
  const c=this.char(id);if(c)c.gaze=()=>man.g.position;
  if(victim){victim.at=-1;grip.l=this.above(victim,undefined,true,side);const from=victim.g.position.clone(),to=this.trayAt(side,this.trays[side].length);this.trays[side].push(victim.g);this.men=this.men.filter(x=>x!==victim);
   E.tween(470,t=>{victim.g.position.lerpVectors(from,to,t);victim.g.position.y=lerp(from.y,to.y,t)+Math.sin(t*Math.PI)*.1;if(ours())this.above(victim,grip.l,true,side);},{delay:Math.max(120,wait),ease:ease.inOut,done:()=>{victim.g.position.copy(to);sfx.play('clack',{gain:.4,rate:.85});if(ours()&&this.grips.get(id)===grip)grip.l=undefined;}});}
  if(rook){grip.l=this.above(rook,undefined,true);rook.at=last.rook![1];const from=rook.g.position.clone(),to=this.where(rook.at);E.tween(380,t=>{rook.g.position.lerpVectors(from,to,t);rook.g.position.y=DECK+Math.sin(t*Math.PI)*.1;if(ours())this.above(rook,grip.l,true);},{delay:wait+120,done:()=>{rook.g.position.copy(to);sfx.play('clack',{gain:.5,rate:.9});if(ours())grip.l=undefined;}});}
  man.at=last.to;const from=man.g.position.clone(),to=this.where(last.to),far=Math.hypot(to.x-from.x,to.z-from.z),high=victim?.15:.05+Math.min(.1,far*.25),start=wait+(victim?150:0),ms=mine?190:340+Math.min(160,far*420);let moved=new THREE.Vector3();
  E.tween(ms,t=>{moved=man.g.position.lerpVectors(from,to,t);moved.y=lerp(from.y,to.y,t)+Math.sin(Math.min(1,t*1.08)*Math.PI)*(mine?.02:high);grip.quick=true;if(ours())this.above(man,grip.r);},{delay:start,ease:ease.inOut,done:()=>{
   man.g.position.copy(to);sfx.play('clack',{gain:.75,rate:.92+Math.random()*.1});dust(this.t,to,'#e9cf9e',victim?9:4,.006);E.shake(victim?.02:.006);
   if(last.promo){this.drop(man);const up=this.man(side==='w'?last.promo.toUpperCase():last.promo,last.to);up.g.scale.setScalar(.2);E.tween(420,t=>up.g.scale.setScalar(Math.max(.2,t)),{ease:ease.back});sfx.play('magic');fx.burst(to.clone().setY(DECK+.07),{n:26,color:'#ffd76a',speed:.5,up:.8,size:.011,life:.8,glow:2.4});}
   if(s.check){fx.ring([...this.where(kingSquare(s.board,s.side),DECK+.01).toArray()] as V3,'#ff5a4a',.2,520);sfx.play('bell',{gain:.5});}
   if(!ours())return;grip.rc=.1;grip.quick=false;
   const free=()=>{if(ours()){this.grip(id);if(c)c.gaze=undefined;this.acting=0;this.settle(this.s);this.controls();}};
   if(this.timer&&s.clock[id]!==undefined&&!s.result)this.press(id,side,grip,free);else E.after(120,free);}});
 }
 /** A move only counts once the clock is hit. */
 private press(id:string,side:Side,grip:Grip,done:()=>void){
  const E=this.t.e,near=side===this.near,z=near?.03:-.03,top=new THREE.Vector3(this.timer!.g.position.x,TOP+.135,z),hand=near?'r':'l';grip[hand]=top;if(hand==='l')grip.r=undefined;grip.lc=grip.rc=.15;
  E.after(190,()=>{if(this.grips.get(id)!==grip)return done();grip[hand]=top.clone().setY(TOP+.112);grip.quick=true;E.after(70,()=>{this.t.sfx.play('tap',{gain:.9});this.t.sfx.play('knock',{gain:.25,rate:1.7});});E.after(150,done);});
 }
 // --- state ---------------------------------------------------------------------------
 private setMen(board:string){
  const spare=this.men.filter(m=>board[m.at]!==m.letter);for(let i=0;i<64;i++){const c=board[i],now=this.on(i);if(c==='.'||now&&now.letter===c)continue;const k=spare.findIndex(m=>m.letter===c);if(k<0){this.man(c,i);continue;}const m=spare.splice(k,1)[0],from=m.g.position.clone(),to=this.where(i);m.at=i;this.t.e.tween(520,t=>{m.g.position.lerpVectors(from,to,t);m.g.position.y=DECK+Math.sin(t*Math.PI)*.1;},{done:()=>m.g.position.copy(to)});}
  for(const m of spare)if(board[m.at]!==m.letter||this.men.some(x=>x!==m&&x.at===m.at))this.drop(m);
 }
 /** Make the table agree with the server: after an animation, on joining late and after a move was taken back. */
 private settle(s?:ChessState){
  if(!s)return;this.setMen(s.board);for(const m of this.men)if(m!==this.held?.man&&m!==this.remote?.man&&!this.acting&&m.g.position.distanceTo(this.where(m.at))>.5)m.g.position.copy(this.where(m.at));
  for(const side of['w','b'] as const){const want=[...s.taken].filter(c=>sideOf(c)!==side),have=this.trays[side];while(have.length>want.length)have.pop()!.removeFromParent();while(have.length<want.length){const m=this.man(want[have.length],-1);this.men=this.men.filter(x=>x!==m);m.g.position.copy(this.trayAt(side,have.length));have.push(m.g);}}
 }
 private seat='';
 sync(r:View){
  const s=this.s;if(!s)return;this.letters();const seat=s.white+this.near;if(seat!==this.seat){this.seat=seat;for(const m of[...this.men])this.drop(m);this.shown=-1;}
  if(s.serial!==this.shown){const step=this.shown>=0&&s.serial===this.shown+1&&s.last;this.shown=s.serial;this.sent='';if(step)this.perform(s,s.last!);else{this.acting=0;this.held=this.remote=undefined;for(const id of[...this.grips.keys()])this.grip(id);this.settle(s);}this.paintTint();}
  this.legal=this.ready()?chessMoves(s):[];
  // An open hand over the board: shake it to agree.
  for(const p of r.players){const g=this.grips.get(p.id);if(s.drawFrom===p.id&&!g&&!this.acting&&r.phase==='playing')this.grip(p.id,{r:this.middle(p.id,.2),lc:.3,rc:.02,palm:true,wave:true});else if(g?.wave&&s.drawFrom!==p.id)this.grip(p.id);}
  this.controls();
 }
 /** A point over the board in front of someone. */
 private middle(id:string,z:number){const near=chessSide(this.s!,id)===this.near;return new THREE.Vector3(0,TOP+.27,near?z:-z);}
 private controls(){
  const r=this.r,s=this.s,{hud}=this.t;if(!s||r.phase!=='playing')return;this.waited=!this.can();const cur=this.current,mine=this.ready(),me=this.side,m=chessMaterial(s.board),up=me?(m.w-m.b)*(me==='w'?1:-1):0,total=r.rules.chessMinutes*60||undefined,foe=r.players.find(p=>p.id!==this.id),asked=me&&s.drawFrom&&s.drawFrom!==this.id,last=s.last&&`${this.name(s.last.by)} played ${s.last.san}`,worth=me&&up?`You are ${Math.abs(up)} ${up>0?'ahead':'behind'}`:'';
  const title=this.choice?'What should it become?':mine?s.check?'You are in check':'Your move':`${this.name(cur?.id)} ${cur?.id===this.id?'are':'is'} thinking`,sub=this.choice?'Click a piece, or press Q, R, B or N':me&&foe&&!foe.connected?`${foe.name} is away. ${s.left?'Wait for them or claim the win':'Their seat is saved'}`:asked?`${this.name(s.drawFrom)} offers a draw`:s.drawFrom===this.id?'Your hand is out for a draw':[last,worth].filter(Boolean).join(' · ')||(me?`You have the ${me==='w'?'white':'black'} pieces`:'White moves first');
  hud.status({title,sub,ends:s.ends||undefined,total,tone:s.check&&mine?'bad':mine?'main':'plain'});
  const acts:ActionButton[]=[];if(me){if(s.left&&s.left===foe?.id)acts.push({id:'claim',label:'Claim the win',icon:'crown',tone:'main',onClick:()=>this.act('chessClaim')});if(asked)acts.push({id:'agree',label:'Shake on a draw',icon:'hand',tone:'main',onClick:()=>this.act('chessDraw')},{id:'on',label:'Play on',icon:'close',onClick:()=>this.act('chessDecline')});else if(s.moves.length>1&&s.drawFrom!==this.id)acts.push({id:'draw',label:'Offer a draw',icon:'hand',onClick:()=>this.act('chessDraw')});
   acts.push({id:'resign',label:'Resign',icon:'flag',onClick:async()=>{if(await hud.confirm('Resign this game?',`${foe?.name??'Your opponent'} wins.`,'Resign'))this.act('chessResign');}});}
  hud.actions(acts);hud.hint(this.held&&!this.choice&&!this.sent?'Click a lit square, or click the piece again to put it back':undefined);
 }
 radial(id:string):RadialItem[]{const s=this.s;if(!s||this.r.phase!=='playing'||!this.side||id===this.id)return[];return s.drawFrom===this.id?[]:[{label:s.drawFrom?'Shake on a draw':'Offer a draw',icon:'hand',onClick:()=>this.act('chessDraw')}];}
 // --- the end ---------------------------------------------------------------------------
 event(e:GameEvent){
  const {hud,sfx}=this.t,E=this.t.e,s=this.s;if(!s)return;
  if(e.kind==='chessOffer'&&e.actor){hud.say(e.actor,'Draw?',{ms:2200});sfx.play('pop');}
  if(e.kind==='chessDecline'&&e.actor){hud.say(e.actor,'No, we play on.',{ms:2000});void this.char(e.actor)?.play('waveOff');}
  if(e.kind==='chessMove'&&e.data.check&&!s.result)E.after(700,()=>hud.banner('Check',{tone:'warm',ms:1100}));
  if(e.kind==='chessDrawn'){const move=s.result?.kind!=='agreed'&&s.result?.kind!=='timeDraw',t=move?1100:200;this.ends=performance.now()+t+2600;E.after(t,()=>{this.shake();hud.banner('Draw',{sub:chessEnds[s.result!.kind],ms:3000,low:true});sfx.play('clap');});}
  if(e.kind==='win'&&s.result?.winner){const kind=s.result.kind,t=kind==='checkmate'?1000:150;this.ends=performance.now()+t+1500;
   E.after(t,()=>{hud.banner(chessEnds[kind],{tone:'warm',ms:1900});sfx.play(kind==='time'?'bell':'gong',{gain:.7});this.topple(s,s.result!.winner===s.white?s.black:s.white);});}
 }
 /** The loser lays their own king down. */
 private topple(s:ChessState,loser:string){
  const E=this.t.e,side=chessSide(s,loser)!,king=this.men.find(m=>m.letter===(side==='w'?'K':'k'));if(!king)return;const id=loser,g:Grip={r:this.above(king),lc:.3,rc:.5};this.acting=-1;this.grip(id,g);void this.char(s.result!.winner)?.play('cheer');
  E.after(420,()=>{const k=side===this.near?1:-1,from=king.g.rotation.clone();E.tween(620,t=>{king.g.rotation.set(0,from.y,0);king.g.rotateX(-1.5*t);king.g.position.y=DECK+.024*t;g.r!.y-=.0012;g.r!.x+=k*.0015;},{ease:ease.in,done:()=>{this.t.sfx.play('clack',{rate:.7});this.t.sfx.play('knock',{gain:.4});dust(this.t,king.g.position,'#e9cf9e',8,.007);this.grip(id);void this.char(id)?.play('facepalm');this.char(id)?.express(-1,-.5,4);}});});
 }
 /** Both players stand up and shake hands over the board. */
 private shake(){
  this.acting=-1;const E=this.t.e,ids=this.r.players.map(p=>p.id),hands=ids.map(id=>{const near=chessSide(this.s!,id)===this.near,v=new THREE.Vector3(near?.004:-.004,TOP+.33,near?.045:-.045);this.grip(id,{r:v,lc:.3,rc:.55,palm:true});return v;});
  E.tween(1900,t=>{const y=TOP+.33+(t>.25?Math.sin(t*34)*.028:0);for(const h of hands)h.y=y;},{ease:ease.linear,done:()=>{for(const id of ids){this.grip(id);void this.char(id)?.play('nodAlong');}}});
 }
 // --- every frame -------------------------------------------------------------------------
 badge(p:PublicPlayer){const s=this.s;if(!s)return;const left=chessTime(s,p.id,this.t.net.now()),n=p.score;return[left===undefined?'':clockText(left<10000?left:Math.ceil(left/1000)*1000),n>0?'+'+n:''].filter(Boolean).join(' · ')||undefined;}
 mark(p:PublicPlayer){const side=this.s&&chessSide(this.s,p.id);return side?side==='w'?'white':'black':undefined;}
 frame(dt:number,t:number){
  for(const o of this.picks.children){const k=o.userData.on?1.7:1.5;if(o.scale.x>1.3)o.scale.setScalar(o.scale.x+(k-o.scale.x)*Math.min(1,dt*12));o.children[1].rotation.y+=dt*.8;}
  if(!this.live)return;const s=this.s;if(!s)return;this.hideBody();
  if(this.waited&&this.can())this.controls();
  const follow=(id:string,h:{man:Man;goal:THREE.Vector3}|undefined,quick:boolean)=>{const g=this.grips.get(id);if(h){const k=1-Math.exp(-dt*(quick?26:11));h.man.g.position.lerp(h.goal,k);if(!g||g.wave)this.grip(id,{r:this.above(h.man),lc:.3,rc:.62,quick:true});else this.above(h.man,g.r??=new THREE.Vector3());}else if(g&&!g.wave)this.grip(id);};
  if(!this.acting&&this.r.phase==='playing')for(const p of this.r.players)follow(p.id,p.id===this.id?this.held:this.remote&&p.id===this.current?.id?this.remote:undefined,p.id===this.id&&!!this.held?.drag);
  if(this.remote&&performance.now()>this.remote.until)this.unhand();
  for(const m of this.marks.children)m.scale.setScalar(1+Math.sin(t*5+m.position.x*9+m.position.z*7)*.05);
  if(this.timer){const now=this.t.net.now(),text=(['w','b'] as const).map(k=>chessTime(s,k==='w'?s.white:s.black,now)??0),key=text.map(clockText).join()+s.side;
   if(key!==this.second){const tens=text.some(x=>x<10000);this.second=key;(['w','b'] as const).forEach((k,i)=>this.timer!.faces[k].set(clockText(text[i]),text[i]<20000?'#ff8a78':s.side===k&&!s.result?'#a8ffd2':'#6fa790'));if(!tens||Math.floor(t*4)%2===0)replate(this.t,this,this.r);}
   const want=(s.side===this.near?-1:1)*.3;this.timer.rocker.rotation.x+=(want-this.timer.rocker.rotation.x)*Math.min(1,dt*22);}
 }
 /** From your own seat you look out of your own eyes: you see your arms, not the back of your head. */
 private hideBody(){
  const c=this.side?this.char(this.id):undefined,shot=this.shot(),seat=!!c&&this.group.visible&&this.t.e.camera.position.distanceTo(arm.set(...shot.pos))<.45;this.armsOnly(seat?this.id:'');if(c)c.fidgets=!seat&&!this.grips.has(this.id);
 }
 private armsOnly(id:string){if(id===this.alone)return;for(const [who,on] of[[this.alone,false],[id,true]] as const){const a=who&&this.t.stage.actors.get(who);if(a){a.char.fidgets=!on;a.char.armsOnly(on);if(a.chair)a.chair.visible=!on;}}this.alone=id;}
 close(){this.armsOnly('');for(const id of[...this.grips.keys()])this.grip(id);for(const p of this.r?.players??[]){const c=this.char(p.id);if(c)c.gaze=undefined;}super.close();for(const m of this.moulds.values())m.traverse(o=>(o as THREE.Mesh).geometry?.dispose());}
}
const from2=(m:ChessMove)=>squareName(m.from)+squareName(m.to);

/** Turned and carved pieces. The king wears a crown with a jewel. */
function carve(letter:string){
 const c=letter<'a'?LIGHT:DARK,k=letter.toLowerCase(),W=c.wood,T=c.trim;
 return model(b=>{
  const r=k==='p'?.0225:k==='k'||k==='q'?.029:.0265,turn=(points:[number,number][],color=W)=>b.add(lathe(points,16),color,{kind:'gloss',jitter:.02});
  turn([[0,0],[r,0],[r+.001,.006],[r-.002,.011],[r*.78,.014],[r*.74,.019]]);b.add(torus(r*.8,.0024,5,18),T,{at:[0,.0145,0],rot:[Math.PI/2,0,0],kind:'metal'});
  if(k==='p'){turn([[r*.74,.018],[.0125,.027],[.009,.04],[.0155,.043],[.0155,.046],[.008,.048]]);b.add(ball(.0145,2),W,{at:[0,.054,0],kind:'gloss'});}
  if(k==='r'){turn([[r*.74,.018],[.0165,.03],[.0155,.05],[.0215,.054],[.0225,.066],[.016,.066],[.0155,.06],[0,.06]]);for(let i=0;i<6;i++){const a=i*Math.PI/3;b.add(box(.0105,.0105,.007,.0015),W,{at:[Math.cos(a)*.0188,.0705,Math.sin(a)*.0188],rot:[0,-a+Math.PI/2,0],kind:'gloss'});}}
  if(k==='b'){turn([[r*.74,.018],[.0125,.032],[.009,.055],[.0165,.058],[.0165,.061],[.009,.063],[.0145,.072],[.0135,.081],[.007,.091],[.003,.095],[0,.095]]);b.add(ball(.0046,1),T,{at:[0,.0965,0],kind:'metal'});b.add(box(.0022,.018,.016,.0005),T,{at:[.0085,.082,0],rot:[0,0,-.62],kind:'metal'});}
  if(k==='q'){turn([[r*.74,.018],[.0145,.036],[.0105,.059],[.019,.063],[.019,.0665],[.0105,.069],[.0185,.089],[.0125,.0885],[0,.093]]);for(let i=0;i<8;i++){const a=i*Math.PI/4;b.add(cone(.0043,.0125,5),T,{at:[Math.cos(a)*.0168,.0935,Math.sin(a)*.0168],kind:'metal'});}b.add(ball(.0062,1),T,{at:[0,.0985,0],kind:'metal'});}
  if(k==='k'){turn([[r*.74,.018],[.0155,.038],[.0115,.062],[.0205,.0665],[.0205,.07],[.0115,.073],[.0195,.094],[.0195,.098],[.014,.0995],[0,.1035]]);b.add(torus(.019,.0028,5,18),T,{at:[0,.0955,0],rot:[Math.PI/2,0,0],kind:'metal'});for(const a of[0,Math.PI/2])b.add(torus(.0165,.002,4,12,Math.PI),T,{at:[0,.0975,0],rot:[0,a,0],kind:'metal'});b.add(ball(.0066,0),'#e8425a',{at:[0,.1185,0],scale:[1,1.25,1],kind:'gloss'});}
  if(k==='n'){
   turn([[r*.74,.018],[.0175,.024],[.0165,.028],[0,.029]]);
   b.add(extrude([[-.016,.025],[.014,.025],[.0125,.034],[.0045,.045],[.0135,.046],[.0235,.0455],[.0275,.051],[.0255,.0585],[.0145,.068],[.0085,.0775],[-.001,.0815],[-.0105,.0765],[-.0175,.064],[-.019,.045]],.0165,.0032),W,{at:[0,0,-.00825],kind:'gloss'});
   for(const z of[-1,1]){b.add(cone(.0042,.0145,5),W,{at:[-.0005,.0845,z*.0062],rot:[z*.12,0,-.1],kind:'gloss'});b.add(ball(.0023,1),letter<'a'?'#3a2c33':'#f4e6cb',{at:[.0085,.0665,z*.0113],kind:'gloss'});}
   for(let i=0;i<5;i++)b.add(box(.0065,.0105,.0075,.0016),T,{at:[[-.0055,-.0125,-.0175,-.0195,-.0195][i],[.0825,.0765,.0665,.055,.043][i],0],rot:[0,0,[.55,.85,1.2,1.45,1.55][i]]});
  }
 });
}
