import * as THREE from 'three';
import {catalog,newArcade,teamGame,type Arcade,type Sport} from '../../shared/arcade';
import type {PublicPlayer,View} from '../../shared/types';
import {Character,lookFor} from '../core/character';
import {dispose,type V3} from '../core/kit';
import {roundTable,TABLE_Y} from '../core/props';
import {GameView,type Shot,type Spot,type Table} from './base';
import {replate} from './boardkit';
import {makePlay,type Host,type Play} from './sports';

const extras=[['Ada','#4aa3df'],['Mo','#e4596a'],['Kit','#f2b24a'],['Rio','#69bf7b']] as const,MINI=.245;
/**
 * Hosts the sports and party games. Players are the pieces: everyone leaves the table and
 * their own body runs, swings and throws. Each sport brings its set; this keeps the round,
 * the camera and the words on screen in step with the server.
 */
export class ArcadeView extends GameView implements Host{
 private play!:Play;private serial=-1;private result=false;private plateKey='';private went=false;private dolls:Character[]=[];private preview?:Arcade;private start=0;private table3=new THREE.Group();private tickAt=0;
 constructor(public t:Table,private game:Sport){super(t);}
 // --- what the sets may ask ---------------------------------------------------------
 get arcade(){return this.live?this.r.arcade!:this.preview!;}
 get seat(){return this.live?this.arcade.people.findIndex(p=>p.id===this.id):0;}
 get clock(){return this.live?(this.t.net.now()-this.arcade.start)/1000:this.start;}
 get open(){const a=this.live&&this.r.arcade;if(!a)return false;const now=this.t.net.now();return this.r.phase==='playing'&&a.phase==='play'&&now>=a.start&&now<a.end&&(a.people[this.seat]?.hp??0)>0&&!this.t.hud.root.querySelector('.sheet:not(.out)');}
 send(key:string,data:object={}){const a=this.r.arcade;if(a&&this.open)this.act('arcInput',{gameInstance:this.r.gameInstance,serial:a.serial,key,...data});}
 color(i:number){return this.live?this.player(this.arcade.people[i]?.id)?.color??'#cccccc':extras[i%4][1];}
 name(id?:string|number):string{return typeof id==='number'?super.name(this.arcade.people[id]?.id):super.name(id);}
 character(i:number){return this.live?this.char(this.arcade.people[i]?.id):this.dolls[i];}
 // --- the set --------------------------------------------------------------------------
 build(){
  if(this.live&&this.r.arcade){this.raise();const r=this.r;this.t.e.raw={down:e=>this.play.down(e),move:e=>this.play.hover(e),menu:()=>this.open&&this.play.menu()};
   const up=(e:KeyboardEvent)=>this.play.key(e.key.toLowerCase(),false,e);const calm=()=>this.play.calm();addEventListener('keyup',up);addEventListener('blur',calm);this.offs.push(()=>{removeEventListener('keyup',up);removeEventListener('blur',calm);});void r;return;}
  // On the lobby table the same set stands as a little working model.
  this.live=false;this.preview=newArcade(this.game,['a','b','c','d'],3);this.preview.wind=38;this.start=1;
  this.dolls=this.preview.people.map((_,i)=>new Character(lookFor(extras[i][0],extras[i][1])));this.play=makePlay(this,this.game);this.play.cast();this.play.set();
  const mini=this.table3;mini.add(this.play.group,...this.dolls);mini.scale.setScalar(MINI);mini.position.y=TABLE_Y+.008;this.add(roundTable(1.16,this.t.world.palette),mini);
  for(let i=0;i<50;i++){this.start+=.04;this.poseDolls(.04,this.start);}
 }
 private poseDolls(dt:number,t:number){this.play.frame(dt,t);for(const c of this.dolls)c.update(dt,t);}
 /** Put up the set for this round's event. */
 private raise(){const a=this.arcade;this.play?.close();this.play=makePlay(this,a.event);this.play.cast();this.play.set();const b=new THREE.Box3().setFromObject(this.play.group);this.t.world.clearing({half:Math.max(-b.min.x,b.max.x)+.35,back:-b.min.z+.15});this.add(this.play.group);this.serial=a.serial;this.side=a.people[this.seat]?.team;this.result=a.phase==='result';this.went=this.clock>0;this.camKey=a.event;this.plateKey='';if(this.t.net.now()<a.start)this.title();}
 private title(){const a=this.arcade,mini=a.game!==a.event,team=teamGame(a.event)&&this.seat>=0?(a.people[this.seat].team?'You are red':'You are blue'):'',giant=a.event==='giant'?(this.seat===a.giant?'You are the giant':this.name(a.giant)+' is the giant'):'';this.t.hud.banner(catalog[a.event][0],{sub:[mini?'Play for coins':a.limit>1?'Round '+a.round+' of '+a.limit:'',team||giant].filter(Boolean).join(' · ')||catalog[a.event][1],ms:1900});this.t.sfx.play('banner');}
 spot(i:number,n:number,p:PublicPlayer):Spot|undefined{
  if(!this.live||!this.play)return super.spot(i,n,p);const k=this.arcade?.people.findIndex(q=>q.id===p.id)??-1,A=this.play.actors[k];
  // A constant spot per event: after that the set moves the body itself.
  if(!A)return{at:[3.6,0,3.4],yaw:-2.3,pose:'stand',chair:false};const key=this.camKey+k;if(!this.spots.has(key))this.spots.set(key,{at:[A.x,A.y,A.z],yaw:A.yaw,pose:'stand',chair:false});return{...this.spots.get(key)!,at:[...this.spots.get(key)!.at] as V3};
 }
 private spots=new Map<string,Spot>();
 shot():Shot{return this.live?this.play.shot():super.shot();}
 wide():Shot{return this.live?this.play.wide():super.wide();}
 portrait():Shot{return{pos:[.62,2.15,2.1],look:[0,.86,0],fov:36};}
 winding(){return 900;}
 isTurn(){return false;}
 badge(p:PublicPlayer){const a=this.r.arcade,q=a?.people.find(q=>q.id===p.id);return!a||!q?undefined:a.phase==='play'&&this.r.phase==='playing'?this.play.score(q):q.total+' pts';}
 pieceColor(p:PublicPlayer){const a=this.r.arcade,q=a?.people.find(q=>q.id===p.id);return q&&a&&teamGame(a.event)?q.team?'#e25563':'#3f86d8':undefined;}
 key(e:KeyboardEvent){if(!this.live||this.r.phase!=='playing'||e.ctrlKey||e.metaKey||e.altKey||this.seat<0)return;return this.play.key(e.key.toLowerCase(),true,e)||undefined;}
 gesture(from:string,kind:string,d:unknown){if(kind==='aim'&&this.live&&d&&typeof d==='object')this.play.heard(this.arcade.people.findIndex(p=>p.id===from),d as object);}
 sync(r:View){if(!this.live||!r.arcade)return;if(r.phase!=='playing'){this.t.e.raw=undefined;this.t.hud.hint();return;}this.t.hud.actions([]);this.watch();}
 /** Notice new rounds and results. */
 private watch(){
  const a=this.arcade;if(a.serial!==this.serial){if(a.event!==this.play.game||a.event==='giant'||a.event==='bowling'||a.people[this.seat]?.team!==this.side)this.raise();else{this.serial=a.serial;this.result=false;this.went=false;for(const A of this.play.actors){A.fall=A.gone=0;A.act='';A.since=99;A.pull=0;}this.title();}this.t.stage.seat(this.r.players,(i,n,p)=>this.spot(i,n,p),true);}
  if(a.phase==='result'&&!this.result){this.result=true;this.finale(a);}
 }
 private finale(a:Arcade){
  const best=Math.max(...a.people.map(p=>p.points)),won=best>0?a.people.map((p,i)=>({p,i})).filter(x=>x.p.points===best):[],mine=won.some(x=>x.i===this.seat),trail=a.event==='treasure';
  const line=[...a.people].map((p,i)=>({p,i})).sort((x,y)=>y.p.points-x.p.points).slice(0,4).map(({p,i})=>this.name(i)+' '+(p.points>=0?'+':'')+p.points).join('  ·  ');
  const names=won.map(x=>this.name(x.i)),title=trail?(this.seat>=0?a.people[this.seat].note||'Everyone moves':'Everyone moves'):!won.length?'Nobody scores':won.length===a.people.length?'All square!':teamGame(a.event)?(won[0].p.team?'Red':'Blue')+' team wins!':names.length>2?names.length+' players tie!':names.join(' & ')+(names.length===1&&names[0]!=='You'?' wins!':' win!');
  this.t.hud.banner(title,{sub:line,tone:mine?'warm':'main',ms:2700});this.t.sfx.play(mine?'correct':'bell',{gain:.6});
  if(!trail)a.people.forEach((p,i)=>{const c=this.character(i);if(c&&p.hp>0)this.t.e.after(150+i*70,()=>void c.play(won.some(x=>x.i===i)?'cheer':'clap'));});
 }
 frame(dt:number,t:number){
  if(!this.live){if(!this.preview||!this.group.visible)return;this.start+=dt;this.poseDolls(dt,this.start);return;}
  const r=this.r;if(!r?.arcade)return;if(r.phase!=='playing'){if(r.phase==='finished'&&!this.freed){this.freed=true;this.release();}return;}
  this.watch();this.play.frame(dt,t);const a=this.arcade,now=this.t.net.now(),hud=this.t.hud;
  if(!this.went&&now>=a.start){this.went=true;hud.banner('Go!',{ms:700});this.t.sfx.play('bell',{gain:.5});}
  const wait=Math.ceil((a.start-now)/1000);if(wait>0&&wait!==this.tickAt)this.t.sfx.play('tick',{gain:.5});this.tickAt=wait;
  const me=a.people[this.seat],lead=[...a.people].sort((x,y)=>y.total-x.total)[0],playing=a.phase==='play'&&now>=a.start,score=me?this.play.score(me):'Watching',sub=a.phase==='result'?me?me.total+' points in all':'Leading: '+this.name(lead.id):a.limit>1&&me&&a.round>1?score+'   ·   '+me.total+' pts in all':score;
  hud.status({title:catalog[a.event][0]+(a.limit>1?'  ·  '+a.round+'/'+a.limit:''),sub,...(playing?{ends:a.end,total:Math.round((a.end-a.start)/1000),tone:'main' as const}:{})});
  const back=!!me&&me.hp<=0&&!['swords','giant','bumpers','lava','panic'].includes(a.event);
  hud.hint(a.phase==='result'||now<a.start-400?undefined:back?'Welcome back! You join in again next round':this.play.hint()||undefined);
  const empty=a.people.map((p,i)=>p.away||this.play.actors[i]?.c?.visible===false),key=a.phase+a.people.map((p,i)=>this.play.score(p)+p.total+empty[i]).join();if(key!==this.plateKey){this.plateKey=key;replate(this.t,this,r);for(const p of r.players){const c=this.pieceColor(p);if(c)hud.plate(p.id,{name:p.name,color:c,offline:!p.connected,badge:this.badge(p)});}}
  // No name hangs over an empty spot.
  a.people.forEach((p,i)=>{if(empty[i])hud.plate(p.id);});
  // People watch the play, not each other.
  for(const A of this.play.actors)if(A.c)A.c.userData.looking=true;
 }
 private freed=false;/** Which team this set was built for. */private side?:number;
 /** The match is over: bodies go back to being guests. */
 private release(){this.play.free();this.t.e.raw=undefined;}
 close(){if(this.live){this.t.world.clearing();if(!this.freed)this.play?.close();}else for(const c of this.dolls)dispose(c);super.close();}
}
