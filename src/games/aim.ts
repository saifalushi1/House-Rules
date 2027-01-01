import * as THREE from 'three';
import type {GameEvent,PublicPlayer,View} from '../../shared/types';
import {gripSway,sweepAim,type AimLock} from '../../shared/club';
import {chaosAimSpeed} from '../../shared/chaos-policy';
import {clamp,damp,glow} from '../core/kit';
import type {Clip} from '../core/character';
import {GameView,type Spot} from './base';

export interface AimState{ends:number;aimAt:number;aimLock?:AimLock;left:number}
/**
 * Everything darts and Shai Pong share: step up, press to raise, feel the hand settle,
 * let go to throw. The server scores exactly the point the reticle showed.
 */
export abstract class AimView extends GameView{
 protected abstract word:'dart'|'pong';protected abstract state():AimState|undefined;/** Pointer in target units. */protected abstract pointer():{x:number;y:number}|undefined;/** World position of a target point. */protected abstract at(x:number,y:number,out?:THREE.Vector3):THREE.Vector3;protected abstract raised:Clip;/** Where the thrower stands. */protected abstract line(p:PublicPlayer):Spot;protected abstract side(i:number,n:number,p:PublicPlayer):Spot;
 /** Who is standing at the line. Lags the server a little, so throws can be watched. */
 protected up='';protected holding=false;private from=0;private aim={x:0,y:0};private pending=false;private hold=0;protected reticle=new THREE.Group();private ring!:THREE.Mesh;private rim!:THREE.Mesh;private dot!:THREE.Mesh;private bar!:THREE.Mesh;private theirs={x:0,y:0,at:-1e9};private changing=false;private ghostAim=new THREE.Vector3();
 protected get classic(){try{return localStorage.getItem('hr3d-classic')==='1';}catch{return false;}}
 protected get speed(){return chaosAimSpeed(this.r.rules,this.r.chaos);}
 protected buildReticle(size:number,flat:boolean){const mat=(o=1)=>new THREE.MeshBasicMaterial({color:'#fff',transparent:true,opacity:o,depthTest:false,depthWrite:false,side:THREE.DoubleSide});this.ring=new THREE.Mesh(new THREE.RingGeometry(size*.8,size*1.03,44),mat());this.dot=new THREE.Mesh(new THREE.CircleGeometry(size*.16,18),mat());this.bar=new THREE.Mesh(new THREE.PlaneGeometry(1,size*.12),mat(.9));this.rim=new THREE.Mesh(new THREE.RingGeometry(size*.74,size*1.1,44),mat(.55));(this.rim.material as THREE.MeshBasicMaterial).color.set('#12141c');this.rim.renderOrder=19;for(const m of[this.ring,this.dot,this.bar])m.renderOrder=20;this.reticle.add(this.rim,this.ring,this.dot,this.bar);if(flat)this.reticle.rotation.x=-Math.PI/2;this.reticle.visible=false;this.add(this.reticle);}
 protected catcher(geo:THREE.BufferGeometry,at:THREE.Vector3,rot:THREE.Euler){const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({visible:false}));m.position.copy(at);m.rotation.copy(rot);m.userData.pick={enabled:()=>this.ready(),cursor:'crosshair',grab:()=>this.press()};this.add(m);return m;}
 protected ready(){const g=this.state();return this.live&&!!g&&this.myTurn&&this.r.phase==='playing'&&this.up===this.id&&this.r.busyUntil<=this.t.net.now()&&g.ends>this.t.net.now()&&!this.r.raid&&!this.r.chaos?.vote&&!this.changing;}
 private data(g:AimState,extra:object={}){return{gameInstance:this.r.gameInstance,aimAt:g.aimAt,at:Math.round(this.t.net.now()),...extra};}
 private press(){
  const g=this.state();if(!g||!this.ready())return;const now=this.t.net.now();/* A press that comes a blink too early must not swing the view away from the target. */if(now<g.aimAt+90)return{};
  if(this.classic){if(!g.aimLock)this.act(this.word+'LockHeight',this.data(g));else if(!g.aimLock.grip&&now>=g.aimLock.at+90)this.act(this.word+'Throw',this.data(g));this.t.sfx.play('tick');return;}
  if(g.aimLock||this.holding)return;this.holding=true;this.pending=false;this.from=now;this.hold=performance.now();this.act(this.word+'Grip',this.data(g));this.t.sfx.play('whoosh',{gain:.25,rate:.7});this.track();
  return{move:()=>this.track(),up:()=>this.release(),cancel:()=>this.lower()};
 }
 private track(){const p=this.pointer();if(p)this.aim=p;}
 private release(){if(!this.holding)return;this.track();const wait=170-(performance.now()-this.hold);if(wait>0){this.pending=true;this.t.e.after(wait,()=>{if(this.pending)this.loose();});}else this.loose();}
 private loose(){const g=this.state();if(g&&!g.aimLock&&performance.now()-this.hold<900){this.pending=true;this.t.e.after(120,()=>{if(this.pending)this.loose();});return;}if(g&&this.myTurn&&(Math.abs(this.aim.x)>1.5||Math.abs(this.aim.y)>1.5)){this.lower();return;}this.pending=false;this.holding=false;if(!g||!this.myTurn)return;this.act(this.word+'Throw',this.data(g,{x:+this.aim.x.toFixed(4),y:+this.aim.y.toFixed(4)}));}
 private lower(){if(!this.holding&&!this.pending)return;this.holding=this.pending=false;this.act(this.word+'Lower');this.t.hud.toast('Lowered. Take your time.');}
 /** Space raises and throws too, for people without a steady mouse button. */
 key(e:KeyboardEvent){if(e.key!==' '||e.repeat||!this.ready())return;const d=this.press();if(d){const up=(k:KeyboardEvent)=>{if(k.key===' '){removeEventListener('keyup',up);d.up?.();}};addEventListener('keyup',up);}return true;}
 spot(i:number,n:number,p:PublicPlayer):Spot{return this.live&&this.r?.phase==='playing'&&p.id===this.up?this.line(p):this.side(i,n,p);}
 protected restage(){const r=this.r;if(r)this.t.stage.seat(r.players,(i,n,p)=>this.spot(i,n,p));}
 protected stepUp(id:string,wait:number){if(this.changing||id===this.up)return;const go=()=>{this.changing=false;const now=this.current?.id??'';if(!this.live||!this.r)return;this.up=now;this.restage();this.t.sfx.play('step');this.onStep();};if(!this.up||!wait){go();return;}this.changing=true;this.t.e.after(wait,go);}
 protected onStep(){}
 protected reconcile(r:View){const id=this.current?.id??'';if(r.phase==='playing'&&id!==this.up)this.stepUp(id,this.up?1500:0);if(!this.myTurn)this.holding=false;}
 gesture(from:string,kind:string,d:any){if(kind==='aim'&&from===this.current?.id&&typeof d?.x==='number'&&typeof d?.y==='number')this.theirs={x:clamp(d.x,-1.6,1.6),y:clamp(d.y,-1.6,1.6),at:performance.now()};}
 event(e:GameEvent){if(e.kind===this.word+'Grip')this.t.sfx.play('whoosh',{gain:.2,rate:.8});}
 frame(dt:number,t:number){
  const g=this.state(),r=this.r;if(!this.live||!g||r.phase!=='playing'){this.reticle.visible=false;return;}
  const now=this.t.net.now(),lock=g.aimLock,c=this.char(this.up),mine=this.myTurn&&this.up===this.id,up=this.holding||!!lock;
  if(c&&!c.travelling){if(up&&c.overlay!==this.raised)c.set('stand',this.raised);else if(!up&&c.overlay===this.raised)c.set('stand');}
  // A grip that never reached the server is simply raised again.
  if(mine&&this.holding&&!lock&&!this.pending&&performance.now()-this.hold>500){this.hold=performance.now();this.from=now;this.act(this.word+'Grip',this.data(g));}
  let show=false,x=0,y=0,size=1,line=false;
  if(mine&&this.classic&&(!lock||!lock.grip)&&this.ready()&&now>=g.aimAt){const p=sweepAim(g,now,this.speed);x=p.x;y=p.y;show=true;line=true;}
  else if(mine&&this.holding){const s=gripSway(now-(lock?.at??this.from),this.speed);x=this.aim.x+s.x;y=this.aim.y+s.y;size=1+s.size*3.2;show=true;this.t.net.gesture('aim',{x:+x.toFixed(3),y:+y.toFixed(3)},90);}
  else if(!mine&&lock){if(!lock.grip){const p=sweepAim(g,now,this.speed);x=p.x;y=p.y;show=true;line=true;}else if(performance.now()-this.theirs.at<700){x=this.theirs.x;y=this.theirs.y;show=true;size=1.3;}}
  this.reticle.visible=show;this.aimed=show?{x,y}:undefined;if(!show)return;
  this.at(x,y,this.ghostAim);if(mine)this.reticle.position.copy(this.ghostAim);else this.reticle.position.lerp(this.ghostAim,damp(14,dt));
  const steady=clamp(1-(size-1.18)/.75),col=new THREE.Color('#ff7a66').lerp(new THREE.Color('#8ff0b4'),steady);for(const m of[this.ring,this.dot,this.bar])(m.material as THREE.MeshBasicMaterial).color.copy(line?glow('#fff3c9',1.4):col).multiplyScalar(1.35);
  this.ring.scale.setScalar(size);this.rim.scale.setScalar(size);this.ring.visible=this.rim.visible=!line||!!lock;this.dot.visible=true;this.bar.visible=line;if(line){this.bar.scale.set(lock?.05:.9,lock?9:1,1);}void t;
 }
 protected aimed?:{x:number;y:number};
 close(){for(const p of this.r?.players??[]){const c=this.char(p.id);if(c?.overlay===this.raised)c.set('stand');}super.close();}
}
