import * as THREE from 'three';
import type {PublicPlayer} from '../../shared/types';
import {Character,lookFor} from './character';
import {dispose,ease,type V3} from './kit';
import {chair,type Palette} from './props';
import type {Engine} from './engine';
import type {Fx} from './fx';

/** Where a player belongs, and how they occupy it. */
export interface Spot{at:V3;yaw:number;pose:'sit'|'stand';chair?:boolean;seatY?:number;rest?:{l:V3;r:V3};scale?:number}
/** Even ring around the origin, all facing in. Index 0 sits nearest the camera's home side (+Z). */
export function ringSpot(i:number,n:number,r:number,o:Partial<Spot>={}):Spot{const a=i/n*Math.PI*2;return{at:[Math.sin(a)*r,0,Math.cos(a)*r],yaw:a+Math.PI,pose:'sit',...o};}
interface Actor{id:string;char:Character;spot?:Spot;chair?:THREE.Object3D;name:string;key:string;/** Counts errands, so an interrupted one never drags its owner back. */trip:number;away?:boolean}

/** All the people at the table. Owns bodies and seating; games tell it where everyone goes. */
export class Stage extends THREE.Group{
 actors=new Map<string,Actor>();palette?:Palette;/** Newcomers walk in from here. */door:V3=[-2.6,0,-6.4];
 onPick?:(id:string,e:PointerEvent)=>void;private hiddenHead='';private leaving=new Set<Character>();
 constructor(private e:Engine,private fx:Fx){super();e.onFrame((dt,t)=>{for(const a of this.actors.values())a.char.update(dt,t);});}
 char(id?:string){return id?this.actors.get(id)?.char:undefined;}
 spot(id?:string){return id?this.actors.get(id)?.spot:undefined;}
 /** World position just above someone's head. */
 above(id:string,out=new THREE.Vector3()){return this.char(id)?.top(out);}
 /** Bring the cast in line with the room and send everyone to their spot. */
 seat(players:PublicPlayer[],spotOf:(i:number,n:number,p:PublicPlayer)=>Spot|undefined,snap=false){
  const live=new Set(players.map(p=>p.id));
  for(const [id,a] of this.actors)if(!live.has(id)){this.actors.delete(id);const c=a.char;if(a.chair)this.dropChair(a);this.leaving.add(c);void c.walk([...this.around(c.position,this.door),this.door],{speed:2.4}).then(()=>{this.leaving.delete(c);dispose(c);});const stop=this.e.onFrame((dt,t)=>{if(!c.parent)return stop();c.update(dt,t);});}
  players.forEach((p,i)=>{
   let a=this.actors.get(p.id);
   const look=p.look??lookFor(p.name,p.color);
   const changed=a&&JSON.stringify(a.char.looks)!==JSON.stringify(look);
   if(a&&changed){
    a.trip++;a.spot=undefined;
    if(a.chair)this.dropChair(a);
    dispose(a.char);this.actors.delete(p.id);a=undefined;
   }
   const fresh=!a;
   if(!a){const c=new Character(look);a={id:p.id,char:c,name:p.name,key:'',trip:0};this.actors.set(p.id,a);this.add(c);c.place(this.door,Math.PI);c.userData.pick={click:(_h:unknown,e:PointerEvent)=>this.onPick?.(p.id,e),menu:(_h:unknown,e:PointerEvent)=>this.onPick?.(p.id,e)};}
   const s=spotOf(i,players.length,p);a.char.visible=!!s;if(!s)return;const key=JSON.stringify(s);if(key===a.key)return;a.key=key;const was=a.spot;a.spot=s;this.go(a,s,snap||!!changed,fresh||!was);
  });
 }
 private go(a:Actor,s:Spot,snap:boolean,fresh:boolean){
  a.trip++;a.away=false;const c=a.char;c.seatY=s.seatY??.47;c.rest=s.rest??{l:[.16,.755,.37],r:[-.16,.755,.37]};
  const settle=()=>{if(a.spot!==s)return;c.place(s.at,s.yaw);c.set(s.pose,c.overlay);if(s.pose==='sit'&&s.chair!==false)this.giveChair(a,s);else if(a.chair){dispose(a.chair);a.chair=undefined;}};
  const d=Math.hypot(c.position.x-s.at[0],c.position.z-s.at[2]);
  if(snap||d<.08){settle();return;}
  if(a.chair)this.dropChair(a);
  // Step out, walk around the table rather than through it, then sit.
  const path:V3[]=[...(fresh||c.position.distanceTo(new THREE.Vector3(...s.at))>.9?this.around(c.position,s.at):[]),s.at];
  void c.walk(path,{speed:2.3,face:s.yaw}).then(settle);
 }
 /** Get up, go round the table to someone's side, do something there, then return to the seat, which stays free. */
 async visit(id:string,target:string,act:(guest:Character,host:Character)=>Promise<void>){
  const a=this.actors.get(id),b=this.actors.get(target),s=a?.spot,h=b?.spot;if(!a||!b||!s||!h||a===b||a.away||a.char.travelling||b.away||!a.char.visible||!b.char.visible)return;
  const c=a.char,trip=++a.trip,far=Math.hypot(h.at[0],h.at[2])||1,out=[h.at[0]/far,h.at[2]/far],turn=out[0]*s.at[2]-out[1]*s.at[0]>0?-1:1,side:V3=[h.at[0]+out[0]*.16+out[1]*.5*turn,0,h.at[2]+out[1]*.16-out[0]*.5*turn];
  const ours=()=>a.trip===trip&&this.actors.get(id)===a&&!!c.parent,near=(p:V3)=>Math.hypot(c.position.x-p[0],c.position.z-p[2])<.12;
  a.away=true;await c.walk([...this.around(c.position,side),side],{speed:3.6,face:Math.atan2(h.at[0]-side[0],h.at[2]-side[2])});
  if(!ours())return;if(near(side)&&this.actors.get(target)===b)await act(c,b.char);if(!ours())return;
  await c.walk([...this.around(c.position,s.at),s.at],{speed:3.2,face:s.yaw});if(!ours())return;
  a.away=false;if(near(s.at)){c.place(s.at,s.yaw);c.set(s.pose,c.overlay);}
 }
 /** Waypoints that skirt the table instead of cutting across it. */
 private around(from:THREE.Vector3,to:V3){const A=Math.atan2(from.x,from.z),B=Math.atan2(to[0],to[2]),R=Math.max(2.15,Math.min(Math.hypot(to[0],to[2]),2.6)+.4);let d=B-A;d=Math.atan2(Math.sin(d),Math.cos(d));const n=Math.max(1,Math.ceil(Math.abs(d)/.45)),out:V3[]=[];for(let i=0;i<=n;i++)out.push([Math.sin(A+d*i/n)*R,0,Math.cos(A+d*i/n)*R]);return out;}
 private giveChair(a:Actor,s:Spot){if(a.chair)this.dropChair(a);const c=chair(this.palette!);c.position.set(...s.at);c.rotation.y=s.yaw;c.scale.setScalar(.01);this.add(c);a.chair=c;this.e.tween(320,t=>c.scale.setScalar(Math.max(.01,t)),{ease:ease.back});}
 private dropChair(a:Actor){const c=a.chair;a.chair=undefined;if(c)this.e.tween(200,t=>c.scale.setScalar(Math.max(.01,1-t)),{done:()=>dispose(c)});}
 repaint(p:Palette){this.palette=p;for(const a of this.actors.values())if(a.chair&&a.spot){this.dropChair(a);this.giveChair(a,a.spot);}}
 /** Nobody is still strolling when a game begins. */
 settle(){for(const c of this.leaving)dispose(c);this.leaving.clear();for(const a of this.actors.values())if(a.spot&&a.char.position.distanceTo(new THREE.Vector3(...a.spot.at))>.1)this.go(a,a.spot,true,false);}
 /** Force everyone back to their assigned place (after a game walked them around). */
 home(id:string){const a=this.actors.get(id);if(a?.spot)this.go(a,a.spot,false,false);}
 /** First-person view hides only the player's own head. */
 hideHead(id:string){if(id===this.hiddenHead)return;const old=this.char(this.hiddenHead);if(old)old.head.visible=true;this.hiddenHead=id;const c=this.char(id);if(c)c.head.visible=false;}
 gazeAll(target?:THREE.Vector3|(()=>THREE.Vector3|undefined),except?:string){for(const [id,a] of this.actors)if(id!==except)a.char.gaze=target;}
 clear2(){for(const a of this.actors.values()){dispose(a.char);if(a.chair)dispose(a.chair);}this.actors.clear();}
}
