import * as THREE from 'three';
import {clamp as limit,glide,reachSpeed,body,type Arcade,type Piece,type Runner,type Sport} from '../../../shared/arcade';
import {clamp,damp,dispose,glow,lerp,type V3} from '../../core/kit';
import type {Character,Clip,Pose} from '../../core/character';
import {flail,gait,recoil,rejoice,wield} from '../../core/sports';
import type {Drag,Shot} from '../../core/engine';
import type {Table} from '../base';

/** What a set needs to know about the table it is on. In the lobby a pretend match stands in for the real one. */
export interface Host{
 t:Table;live:boolean;arcade:Arcade;/** My place in `arcade.people`, or -1 when watching. */seat:number;
 /** Seconds since the round began, running smoothly between server frames. */clock:number;
 /** The round is on and I may act. */open:boolean;
 send(key:string,data?:object):void;color(i:number):string;name(i:number):string;character(i:number):Character|undefined;
}
/** One body in the game: where it is, what it is doing, and since when. */
export interface Actor{
 i:number;c:Character;x:number;y:number;z:number;yaw:number;vx:number;vz:number;gait:number;
 act:string;since:number;moves:number;/** Shown before the server confirmed it. */early:string;
 aim:{x:number;y:number};pull:number;aimed:number;gone:number;fall:number;
 tools:Map<string,THREE.Object3D>;pose:Clip;num:Record<string,number>;
}
export interface Where{x:number;z:number;yaw:number;y?:number;/** Metres per second when walking; otherwise the body just follows. */speed?:number;snap?:boolean}
interface Loose{o:THREE.Object3D;v:THREE.Vector3;spin:THREE.Vector3;life:number;floor:number;g:number;bounce:number}
const turn=(from:number,to:number)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));

/**
 * One sport: its set, how field units map to the room, what each body does and how a
 * player's hand drives it. Nothing here decides an outcome.
 */
export abstract class Play{
 group=new THREE.Group();actors:Actor[]=[];/** Height of the floor people stand on. */floor=.05;
 protected t=0;private loose:Loose[]=[];private pools=new Map<string,Map<string,THREE.Object3D>>();private notes:string[]=[];
 constructor(protected v:Host,readonly game:Sport){}
 protected get a(){return this.v.arcade;}
 protected get me():Runner|undefined{return this.a.people[this.v.seat];}
 protected get mine():Actor|undefined{return this.actors[this.v.seat];}
 protected get fx(){return this.v.t.fx;}
 protected sfx(name:string,gain=.5,rate=1){if(this.v.live)this.v.t.sfx.play(name,{gain,rate});}
 protected add(...o:THREE.Object3D[]){this.group.add(...o);}
 /** Field position now, a touch ahead of the last server frame. */
 protected ahead(b:{x:number;y:number;vx:number;vy:number}){const lag=this.v.live?clamp(this.v.clock-this.a.time,0,.12):0;return{x:b.x+b.vx*lag,y:b.y+b.vy*lag};}

 abstract set():void;
 abstract where(A:Actor,r:Runner):Where;
 abstract move(A:Actor,p:Pose,r:Runner,t:number):void;
 /** Hands are final: put tools in them. */
 after(_A:Actor,_r:Runner,_dt:number){}
 /** A body just did something. */
 did(_A:Actor,_r:Runner){}
 tick(_dt:number,_t:number){}
 /** Bring the pretend lobby match to life. */
 demo(_t:number){}
 abstract shot():Shot;
 wide():Shot{const s=this.shot();return{...s,pos:[s.pos[0]*.6,s.pos[1]*1.35+.5,s.pos[2]*1.05]};}
 down(_e:PointerEvent):Drag|void{}
 hover(_e:PointerEvent){}
 menu():boolean{return false;}
 /** The window lost the keyboard: nobody is holding anything any more. */
 calm(){}
 key(_k:string,_down:boolean,_e:KeyboardEvent):boolean|void{}
 /** What to do right now, in a few words. */
 abstract hint():string;
 /** The number that matters in this game. */
 score(r:Runner){return String(r.points);}
 /** A step back on tall screens. When the set is `half` metres wide each way and will not fit, the view slides along with my own body. */
 protected cam(pos:V3,look:V3,fov=40,half=0):Shot{
  const e=this.v.t.e,a=e.camera.aspect,k=!e.portrait?1:half>3?1.55:1.3,at=(i:0|1|2)=>look[i]+(pos[i]-look[i])*k,lens=fov*(a<1?1+(1-a)*.75:1),d=Math.hypot(pos[0]-look[0],pos[1]-look[1],pos[2]-look[2])*k;
  const slack=Math.max(0,half-d*Math.tan(lens*Math.PI/360)*a),x=slack?clamp(this.mine?.x??0,-slack,slack):0;return{pos:[at(0)+x,at(1),at(2)],look:[look[0]+x,look[1],look[2]],fov};
 }

 // --- bodies ---------------------------------------------------------------------
 cast(){this.actors=this.a.people.map((r,i)=>{
  const A:Actor={i,c:undefined as never,x:0,y:this.floor,z:0,yaw:0,vx:0,vz:0,gait:i,act:'',since:99,moves:r.moves,early:'',aim:{x:r.tx,y:r.ty},pull:0,aimed:-9,gone:0,fall:0,tools:new Map(),num:{},pose:(t,p)=>{const q=this.a.people[i];if(!q||!this.actors[i])return;if(A.fall>0){flail(p,A.fall);return;}gait(p,A.gait,A.vx,A.vz);this.move(A,p,q,t);if(A.act==='hurt')recoil(p,A.since);if(A.act==='cheer')rejoice(p,A.since);}};
  return A;});
  for(const A of this.actors){const w=this.where(A,this.a.people[A.i]);A.x=w.x;A.z=w.z;A.yaw=w.yaw;}
 }
 /** Play a move at once; the server's echo of it will not restart it. */
 protected jump(act:string){const A=this.mine;if(A){A.act=act;A.since=0;A.early=act;}}
 /** Something a body carries. It is made once and stays with them. */
 protected tool(A:Actor,name:string,make:()=>THREE.Object3D){let o=A.tools.get(name);if(!o){o=make();o.traverse(x=>{x.raycast=()=>{};});A.tools.set(name,o);A.c.add(o);}return o;}
 protected wield(A:Actor,name:string,make:()=>THREE.Object3D,at:V3,dir:V3,dt=1,k=60){const o=this.tool(A,name,make);wield(A.c,o,at,dir,dt,k);return o;}
 frame(dt:number,t:number){
  this.t=t;if(!this.v.live)this.demo(t);
  for(const A of this.actors){
   const r=this.a.people[A.i],c=this.v.character(A.i);if(!r||!c)continue;
   if(c!==A.c){for(const o of A.tools.values())dispose(o);A.tools.clear();A.c=c;if(this.v.live)c.place([A.x,A.y,A.z],A.yaw);}
   if(c.overlay!==A.pose||c.stance!=='stand')c.set('stand',A.pose);if(c.travelling)c.place([A.x,A.y,A.z],A.yaw);c.fidgets=false;
   A.since+=dt;if(r.moves!==A.moves){const echo=A.early===r.act&&A.since<.6;A.moves=r.moves;A.early='';if(!echo){A.act=r.act;A.since=0;}this.did(A,r);}
   const w=this.where(A,r),ox=A.x,oz=A.z;
   if(w.snap){A.x=w.x;A.z=w.z;}
   else if(w.speed){const dx=w.x-A.x,dz=w.z-A.z,d=Math.hypot(dx,dz),s=Math.min(d,w.speed*dt*clamp(d*5,.25,1));if(d>.002){A.x+=dx/d*s;A.z+=dz/d*s;}}
   else{const k=damp(16,dt);A.x+=(w.x-A.x)*k;A.z+=(w.z-A.z)*k;}
   A.yaw+=turn(A.yaw,w.yaw)*damp(w.speed?8:12,dt);
   const gx=(A.x-ox)/dt,gz=(A.z-oz)/dt,s=Math.sin(A.yaw),co=Math.cos(A.yaw),k=damp(12,dt);if(w.snap)A.vx=A.vz=0;else{A.vx+=(gx*co-gz*s-A.vx)*k;A.vz+=(gx*s+gz*co-A.vz)*k;}
   A.gait+=dt*Math.max(4,Math.hypot(A.vx,A.vz)*5.6);
   A.y=w.y??this.floor;c.position.set(A.x,A.y,A.z);c.rotation.y=A.yaw;
   if(this.v.live){const spot=this.v.t.stage.spot(this.a.people[A.i].id);if(spot){spot.at=[A.x,A.y,A.z];spot.yaw=A.yaw;}}
   this.after(A,r,dt);
   // Whoever has left the table is not standing in everybody's way.
   if(r.away){c.visible=false;A.num.left=1;}else if(A.num.left){A.num.left=0;c.visible=true;}
  }
  this.unveil(dt);
  this.tick(dt,t);this.fly(dt);this.shout();this.markMe(t);
 }
 /** World points nobody may hide from me right now: my ball, the puck, my own feet. */
 protected focus():THREE.Vector3[]{return[];}
 /** My own body may hide those as well. */
 protected seeThroughMe=false;/** How faint a body in the way becomes. */protected glass=.25;
 /** Bodies between my eyes and what matters turn to glass. */
 private unveil(dt:number){
  if(!this.v.live)return;const e=this.v.t.e,pts=this.me&&this.a.phase==='play'?this.focus().map(p=>({...e.screen(p)})):[];
  for(const A of this.actors){
   const c=A.c;if(!c)continue;const mine=A.i===this.v.seat;let want=A.num.soft?Math.min(1,A.num.soft):1;
   if(pts.length&&c.visible&&(!mine||this.seeThroughMe)){
    const foot=e.screen(c.position),top=e.screen(c.top()),tall=Math.abs(foot.y-top.y),lean=e.screen(c.face3()),x0=Math.min(foot.x,lean.x)-tall*.2,x1=Math.max(foot.x,lean.x)+tall*.2;
    if(pts.some(p=>p.depth>lean.depth+.12&&p.x>x0&&p.x<x1&&p.y>Math.min(top.y,lean.y)-4&&p.y<foot.y+4))want=mine?.5:this.glass;
   }
   const v=(A.num.veil??1)+(want-(A.num.veil??1))*damp(want<(A.num.veil??1)?12:5,dt);A.num.veil=v;c.veil(v>.95?1:v);
  }
 }
 /** Everyone wears their own clothes, so a soft ring shows which body is yours. */
 protected marked=true;private halo?:THREE.Mesh;
 private markMe(t:number){const A=this.mine;if(!this.v.live||!this.marked||!A?.c)return;if(!this.halo){const m=this.halo=new THREE.Mesh(new THREE.RingGeometry(.25,.3,40),new THREE.MeshBasicMaterial({color:glow('#fff3cf',1.25),transparent:true,opacity:0,depthWrite:false}));m.rotation.x=-Math.PI/2;m.renderOrder=3;m.raycast=()=>{};this.add(m);}const h=this.halo,k=this.v.open?1:.35;h.visible=A.c.visible&&!A.fall;h.position.set(A.x,(A.y>this.floor+.2?A.y:this.floor)+.012,A.z);h.scale.setScalar((A.c.scale.x/A.c.looks.height)*(1+Math.sin(t*3)*.035)*this.ringSize);(h.material as THREE.MeshBasicMaterial).opacity+=(k*.8-(h.material as THREE.MeshBasicMaterial).opacity)*.1;}
 protected ringSize=1;
 /** Scores float up from whoever earned them. */
 private shout(){if(!this.v.live)return;this.a.people.forEach((r,i)=>{const key=r.note+'|'+r.points,was=this.notes[i];if(was===key)return;this.notes[i]=key;if(was===undefined||!r.note||this.a.phase!=='play')return;const A=this.actors[i],mine=i===this.v.seat,crowd=this.a.people.length>4;if(crowd&&!mine&&!this.loud(r.note))return;const bad=/Miss|−|Out|Gutter|Split|Raided|Trap/.test(r.note);if(A?.c)this.fx.text(r.note,A.c.top().add(new THREE.Vector3(0,.16,0)),{color:bad?'#ffb3a6':'#ffe9a8',size:mine?.19:crowd?.12:.15,ms:mine?1300:900});});}
 /** In a crowd only the big moments of others are worth a word. */
 protected loud(note:string){return /Strike|Spare|Home run|Out|In!|Smash/.test(note);}
 // --- things -----------------------------------------------------------------------
 /** Keep one object per key: made when it appears, `lost` when it goes. */
 protected keep<T>(name:string,list:T[],key:(x:T)=>string,make:(x:T)=>THREE.Object3D,use:(o:THREE.Object3D,x:T,fresh:boolean)=>void,lost?:(o:THREE.Object3D,key:string)=>boolean|void){
  let pool=this.pools.get(name);if(!pool)this.pools.set(name,pool=new Map());const live=new Set<string>();
  for(const x of list){const k=key(x);live.add(k);let o=pool.get(k);const fresh=!o;if(!o){o=make(x);pool.set(k,o);this.group.add(o);}use(o,x,fresh);}
  for(const [k,o] of pool)if(!live.has(k)){pool.delete(k);if(!lost?.(o,k))dispose(o);}
 }
 protected kept(name:string,key:string){return this.pools.get(name)?.get(key);}
 /** Let go of something and let it tumble. */
 protected drop(o:THREE.Object3D,v:V3,o2:{life?:number;floor?:number;g?:number;spin?:number;bounce?:number}={}){if(o.parent!==this.group)this.group.attach(o);const s=o2.spin??7,r=()=>(Math.random()-.5)*2*s;this.loose.push({o,v:new THREE.Vector3(...v),spin:new THREE.Vector3(r(),r(),r()),life:o2.life??1.6,floor:o2.floor??this.floor,g:o2.g??9,bounce:o2.bounce??.35});}
 private fly(dt:number){this.loose=this.loose.filter(l=>{l.life-=dt;l.v.y-=l.g*dt;l.o.position.addScaledVector(l.v,dt);l.o.rotation.x+=l.spin.x*dt;l.o.rotation.y+=l.spin.y*dt;l.o.rotation.z+=l.spin.z*dt;if(l.o.position.y<l.floor+.04&&l.v.y<0){l.o.position.y=l.floor+.04;l.v.y*=-l.bounce;l.v.x*=.7;l.v.z*=.7;l.spin.multiplyScalar(.5);}if(l.life<.25)l.o.scale.multiplyScalar(Math.exp(-dt*12));if(l.life>0)return true;dispose(l.o);return false;});}
 // --- pointing -----------------------------------------------------------------------
 protected pointer(y=this.floor){return this.v.t.e.onPlane(y);}
 /** Whether the pointer is on my own body. */
 protected onMe(){const c=this.mine?.c,e=this.v.t.e;if(!c)return false;const feet=e.screen(c.position),top=e.screen(c.top()),h=Math.abs(feet.y-top.y),b=e.el.getBoundingClientRect(),x=e.pointerPx.x-b.left,y=e.pointerPx.y-b.top;return Math.abs(x-feet.x)<Math.max(20,h*.28)&&y>top.y&&y<feet.y+10;}
 /** Let the others see where I point. */
 protected share(x:number,y:number,pull=0){const A=this.mine;if(A){A.aim={x,y};A.pull=pull;A.aimed=this.t;}this.v.t.net.gesture('aim',{x:Math.round(x),y:Math.round(y),p:+pull.toFixed(2)},90);}
 heard(i:number,d:{x?:unknown;y?:unknown;p?:unknown}){const A=this.actors[i];if(!A||i===this.v.seat||typeof d?.x!=='number'||typeof d.y!=='number')return;A.aim={x:limit(d.x,-900,1700),y:limit(d.y,-900,1380)};A.num.pull=clamp(typeof d.p==='number'?d.p:0);A.aimed=this.t;}
 /** Others' pull arrives in steps; smooth it, and forget it when they go quiet. */
 protected pullOf(A:Actor,dt:number){if(A.i!==this.v.seat&&this.v.live)A.pull+=((this.t-A.aimed<.5?A.num.pull??0:0)-A.pull)*damp(14,dt);return A.pull;}
 /** Give the bodies back; the set stays up. */
 free(){for(const A of this.actors){for(const o of A.tools.values())dispose(o);A.tools.clear();const c=A.c;if(!c)continue;if(c.overlay===A.pose)c.set('stand');c.fidgets=true;c.scale.setScalar(c.looks.height);c.visible=true;c.rotation.set(0,c.rotation.y,0);c.veil(1);if(this.v.live)c.position.y=this.floor;}}
 close(){this.free();dispose(this.group);}
}

/**
 * Pull back, aim, let go. The body winds up as far as you pull, and the throw goes the
 * other way: the same hand movement as a putt, a stone or a bowling arm.
 */
export abstract class Throw extends Play{
 protected holding=false;protected pull=0;/** Direction in field units, downrange is +x. */protected angle=0;private from={x:0,y:0};private held=0;private keys=new Set<string>();private charge=false;private dots!:THREE.InstancedMesh;
 protected abstract at(x:number,y:number):[number,number];
 /** Field distance for a full pull. */protected power=880;/** How much of the path the dots give away. */protected reveal=1;
 protected abstract can(r:Runner):boolean;
 /** Where the throw would go. */
 protected target(r:Runner){const d=60+(this.power-60)*this.pull**1.25;return{x:r.x+Math.cos(this.angle)*d,y:r.y+Math.sin(this.angle)*d};}
 protected buildDots(color='#ffe7a0'){const g=new THREE.SphereGeometry(.022,8,6),m=this.dots=new THREE.InstancedMesh(g,new THREE.MeshBasicMaterial({color:glow(color,1.5),transparent:true,opacity:.95}),40);m.frustumCulled=false;m.raycast=()=>{};m.count=0;this.add(m);}
 protected ready(){const r=this.me;return this.v.open&&!!r&&this.can(r)&&!r.loose&&r.cool<=0;}
 down(e:PointerEvent):Drag|void{if(!this.me)return{};this.from={x:e.clientX,y:e.clientY};this.holding=true;this.held=this.t;this.pull=0;this.angle=this.rest(this.me);this.sfx('whoosh',.16,.6);return{move:(m:PointerEvent)=>this.drag(m),up:(m:PointerEvent)=>{this.drag(m);this.let();},cancel:()=>{this.holding=false;this.pull=0;}};}
 /** Aim before any pull. */protected rest(_r:Runner){return 0;}
 /** Turn a screen pull into an angle; up the screen is downrange. */
 protected steer(dx:number,dy:number){return Math.atan2(-dx,Math.max(-1e9,dy*1.25));}
 private drag(e:PointerEvent){const dx=e.clientX-this.from.x,dy=e.clientY-this.from.y,size=Math.min(innerHeight,900)*.32,d=Math.hypot(dx,dy);this.pull=clamp(d/size);if(d>10)this.angle=this.steer(dx,dy);}
 private let(){if(!this.holding)return;this.holding=false;const r=this.me;if(r&&this.pull>.07&&this.ready()){const g=this.target(r);this.share(g.x,g.y,this.pull);this.v.send('aim',g);this.jump('throw');this.thrown();}this.pull=0;}
 protected thrown(){}
 calm(){this.keys.clear();if(this.charge){this.charge=this.holding=false;this.pull=0;}}
 key(k:string,down:boolean,e:KeyboardEvent){if(['a','d','arrowleft','arrowright'].includes(k)){if(down)this.keys.add(k);else this.keys.delete(k);return true;}if(k===' '){if(down&&!e.repeat&&this.me){this.charge=this.holding=true;this.held=this.t;this.pull=0;}if(!down&&this.charge){this.charge=false;this.let();}return true;}}
 /** How unsteady the hand is. */protected sway(_held:number){return 0;}
 protected aiming(dt:number){
  const r=this.me;if(this.keys.size)this.angle+=(this.keys.has('d')||this.keys.has('arrowright')?1:-1)*dt*.9;if(this.charge)this.pull=clamp(this.pull+dt*.75);
  const show=this.holding&&!!r&&this.pull>.05&&this.v.live&&this.can(r);let n=0;
  if(show){const g=this.target(r);this.share(g.x,g.y,this.pull);const path=this.path(r,g),pts=path.slice(0,Math.max(2,Math.ceil(path.length*this.reveal))),m=new THREE.Matrix4();let run=0;for(let i=1;i<pts.length&&n<40;i++){run+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);if(run<.17)continue;run-=.17;const s=.6+.5*(1-i/pts.length)+(i>pts.length-3?.5:0);m.makeScale(s,s,s).setPosition(pts[i][0],this.floor+.05,pts[i][1]);this.dots.setMatrixAt(n++,m);}}
  else if(this.mine&&!this.holding)this.mine.pull=0;
  if(this.dots){this.dots.count=n;this.dots.instanceMatrix.needsUpdate=true;}
 }
 protected get heldFor(){return this.t-this.held;}
 /** World points along the throw. */
 protected path(r:Runner,g:{x:number;y:number}):[number,number][]{const b=body(r.x,r.y),d=Math.hypot(g.x-r.x,g.y-r.y)||1,s=reachSpeed(d),out:[number,number][]=[this.at(r.x,r.y)];b.vx=(g.x-r.x)/d*s;b.vy=(g.y-r.y)/d*s;for(let i=0;i<160;i++){const end=glide(this.game,this.a.round,this.a.wind,b);out.push(this.at(b.x,b.y));if(end)break;}return out;}
}
export const balls=(a:Arcade,type='ball')=>a.pieces.filter(p=>p.type===type) as Piece[];
export {lerp};
