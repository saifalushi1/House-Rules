import * as THREE from 'three';
import type {GameEvent,PublicPlayer,View} from '../../shared/types';
import {cupPositions} from '../../shared/club';
import {chaosCupRadius,chaosPongShots} from '../../shared/chaos-policy';
import {box,cyl,ease,glow,lathe,Label,mix,model,orb,tone,type V3} from '../core/kit';
import {aimBall} from '../core/clips';
import {AimView} from './aim';
import type {Shot,Spot} from './base';

const S=.4,Y=.78,H=.135,CX=.98,HALF=1.42;/** Target units to metres, table height, cup height, rack centre, half length. */
const TEAM=['#e2574c','#3f8fd2'];
let cupGeo:THREE.BufferGeometry|undefined;
function cup(color:string){const m=model(b=>{b.add(cupGeo??=lathe([[.036,0],[.052,H*.96],[.056,H],[.052,H*1.0],[.0485,H*.93],[.034,.012],[0,.012]],18),color,{kind:'gloss'});b.add(cyl(.0465,.0455,.004,18,.0005),'#e9b24a',{at:[0,H*.74,0],kind:'gloss'});b.add(cyl(.045,.044,.0015,18,.0002),'#fff4d8',{at:[0,H*.76,0]});});return m;}

/** Shai Pong: two ends, real cups, a ball you lob by holding, aiming and letting go. */
export class PongView extends AimView{
 protected word='pong' as const;protected raised=aimBall;private racks:(THREE.Object3D|undefined)[][]=[[],[]];private rackKey=['',''];private ball?:THREE.Object3D;private ballFor='';private flying=0;private arc!:THREE.InstancedMesh;private cupRing!:THREE.Mesh;private signs:Label[]=[];
 protected state(){return this.r?.pong;}
 /** Your own end is always the near one. */
 private mine(){const p=this.r?.pong,t=p?.teams.findIndex(t=>t.includes(this.id))??0;return t<0?0:t;}
 private end(team:number){return team===(this.live?this.mine():0)?1:-1;}
 private place(team:number,x:number,y:number,h=0):V3{const s=this.end(team);return[x*S*s,Y+h,s*(CX+y*S)];}
 build(){
  const p=this.t.world?.palette??{wood:'#6a4028',dark:'#3a2418',metal:'#d8b36a',felt:'#2f7d63',seat:'#8a4a34',accent:'#d9545c'},wood=mix(p.wood,p.dark,.3);
  this.add(model(b=>{b.add(box(1.06,.05,HALF*2,.02,2),'#f1ece0',{at:[0,Y-.026,0]});b.add(box(1.12,.07,HALF*2+.06,.03,2),wood,{at:[0,Y-.075,0]});for(const s of[-1,1]){const c=s>0?TEAM[0]:TEAM[1];b.add(box(1.0,.002,.62,.001),mix(c,'#f1ece0',.45),{at:[0,Y+.0005,s*(HALF-.36)]});b.add(box(1.0,.0026,.022,.001),c,{at:[0,Y+.001,s*(HALF-.7)]});b.add(box(.02,.002,.6,.001),tone(c,.1),{at:[s*.49,Y+.0008,s*(HALF-.36)]});
    for(const x of[-1,1]){b.add(box(.07,.72,.07,.015),p.dark,{at:[x*.46,.36,s*(HALF-.12)]});}b.add(box(.9,.05,.05,.01),p.dark,{at:[0,.16,s*(HALF-.12)]});b.add(cyl(.07,.06,.09,14,.01),'#9fd3ea',{at:[.42,Y+.045,s*.42],kind:'glass'});b.add(cyl(.058,.052,.055,14,.004),'#bfe6f6',{at:[.42,Y+.032,s*.42],kind:'gloss'});}
   b.add(box(1.0,.0026,.014,.001),'#d7cfbd',{at:[0,Y+.001,0]});b.add(box(.06,.05,HALF*2-.4,.01),p.dark,{at:[0,.16,0]});
   for(let i=0;i<5;i++)b.add(orb(.02,1),'#fffaf0',{at:[.42+(i%3-1)*.022,Y+.068+(i>2?.014:0),.42+(i-2)*.012],kind:'gloss'});}));
  for(const s of[1,-1]){const l=new Label('',{width:.9,height:.15,size:.105,weight:800,color:'#ffffff',shadow:'rgba(0,0,0,.25)'});l.rotation.x=-Math.PI/2;l.position.set(0,Y+.004,s*.28);this.signs.push(l);this.add(l);}
  const dot=new THREE.InstancedMesh(new THREE.SphereGeometry(.0095,8,6),new THREE.MeshBasicMaterial({color:glow('#ffffff',1.3),transparent:true,opacity:.85,depthWrite:false}),22);dot.frustumCulled=false;dot.visible=false;this.arc=dot;this.add(dot);
  this.cupRing=new THREE.Mesh(new THREE.TorusGeometry(.06,.0055,8,32),new THREE.MeshBasicMaterial({color:glow('#ffe08a',2)}));this.cupRing.rotation.x=-Math.PI/2;this.cupRing.visible=false;this.add(this.cupRing);
  this.buildReticle(.055,true);this.catcher(new THREE.PlaneGeometry(4.4,3.2),new THREE.Vector3(0,Y+H,-CX),new THREE.Euler(-Math.PI/2,0,0));
  if(!this.live){for(const t of[0,1])this.rack(t,Array(6).fill(true));}
 }
 portrait():Shot{return{pos:[1.75,2.05,2.35],look:[0,.72,-.08],fov:35};}
 shot():Shot{return{pos:[.36,1.96,2.92],look:[.03,.8,-.78],fov:33,free:.12};}
 wide():Shot{return{pos:[3.5,2.7,.5],look:[0,.7,0],fov:42};}
 private teamOf(id:string){return this.r?.pong?.teams.findIndex(t=>t.includes(id))??-1;}
 protected line(p:PublicPlayer):Spot{const s=this.end(Math.max(0,this.teamOf(p.id)));return{at:[-.36*s,0,s*(HALF+.36)],yaw:s>0?Math.PI:0,pose:'stand'};}
 protected side(i:number,n:number,p:PublicPlayer):Spot{
  const live=this.live&&this.r?.pong,team=live?Math.max(0,this.teamOf(p.id)):i%2,s=this.end(team),mates=live?this.r.pong!.teams[team].filter(id=>id!==this.up):[],k=live?Math.max(0,mates.indexOf(p.id)):Math.floor(i/2);void n;
  const pts:[number,number][]=[[.98,.92],[-1.02,.72],[1.1,.28],[-1.14,.12]],solo=live&&this.r.pong!.teams[team].length===1,[x,z]=solo?[s>0?-.5:.36,HALF+.36]:pts[k%4];return{at:[x*s,0,z*s],yaw:solo?(s>0?Math.PI:0):Math.atan2(-x*s*.8,-(z*s)*.6),pose:'stand'};
 }
 protected pointer(){const p=this.t.e.onPlane(Y+H);if(!p)return;const team=this.targetTeam(),s=this.end(team);return{x:p.x/(S*s),y:(p.z*s-CX)/S};}
 protected at(x:number,y:number,out=new THREE.Vector3()){return out.set(...this.place(this.targetTeam(),x,y,H+.006));}
 private targetTeam(){return 1-(this.r?.pong?.team??0);}
 private rack(team:number,cups:boolean[]){const key=cups.length+':'+this.end(team);if(key!==this.rackKey[team]){this.racks[team].forEach(o=>o?.removeFromParent());this.racks[team]=[];this.rackKey[team]=key;}const pos=cupPositions(cups.length);cups.forEach((on,i)=>{const o=this.racks[team][i];if(on&&!o){const c=cup(TEAM[team]);c.position.set(...this.place(team,pos[i].x,pos[i].y));this.racks[team][i]=c;this.add(c);if(this.live){c.scale.setScalar(.01);this.t.e.tween(320,t=>c.scale.setScalar(Math.max(.01,t)),{delay:i*45,ease:ease.back});}}else if(!on&&o&&!o.userData.leaving){this.racks[team][i]=undefined;this.lift(o);}});}
 private lift(o:THREE.Object3D){o.userData.leaving=true;const y=o.position.y;this.t.e.tween(520,t=>{o.position.y=y+.34*t;o.rotation.z=t*.5;o.scale.setScalar(Math.max(.01,1-Math.max(0,t-.55)/.45));},{ease:ease.out,done:()=>o.removeFromParent()});}
 sync(r:View){
  const p=r.pong;if(!p)return;this.reconcile(r);if(!this.flying)p.cups.forEach((c,t)=>this.rack(t,c));
  p.teams.forEach((ids,t)=>{const l=this.signs[this.end(t)>0?0:1],mine=t===this.mine()&&ids.includes(this.id);l.set(ids.length>1?`Team ${t+1}`:mine?'You':this.player(ids[0])?.name??'','#8b8474');});
  if(r.phase!=='playing')return;const {hud}=this.t,mine=this.myTurn,per=chaosPongShots(r.chaos),left=p.cups[1-p.team].filter(Boolean).length;
  hud.status({title:mine?p.redemption?'Redemption shot!':'Your throw':`${this.name(this.current?.id)} ${p.redemption?'needs a redemption':'is throwing'}`,sub:`${'●'.repeat(p.left)}${'○'.repeat(Math.max(0,(p.redemption?2:per)-p.left))}  ${left} cup${left===1?'':'s'} left${p.overtime?` · overtime ${p.overtime}`:''}`,ends:p.ends,total:r.rules.aimSeconds,tone:mine?'main':'plain'});
  hud.actions([]);hud.hint(!mine?undefined:this.classic?p.aimLock?'Click to lock the direction and throw':'Click to lock the distance':'Hold over a cup to raise the ball. Let go when the ring turns green');
 }
 badge(p:PublicPlayer){const g=this.r?.pong;if(!g)return;const t=this.teamOf(p.id);return t<0?undefined:`${g.cups[t].filter(Boolean).length} cups`;}
 mark(p:PublicPlayer){const g=this.r?.pong;return g&&g.teams[0].length>1?`Team ${this.teamOf(p.id)+1}`:undefined;}
 event(e:GameEvent){
  super.event(e);const {sfx,hud,fx}=this.t,d=e.data as any;
  if(e.kind==='pongBack'){hud.banner('Balls back!',{sub:`${this.name(e.actor)} sank them all`,tone:'good'});sfx.play('cheer',{gain:.6});}
  if(e.kind==='pongRedemption')this.t.e.after(1200,()=>hud.banner('Redemption',{sub:'Two shots to stay alive',tone:'warm',ms:2400}));
  if(e.kind==='pongOvertime')this.t.e.after(1200,()=>{hud.banner('Overtime!',{sub:'Three cups each',tone:'warm',ms:2400});sfx.play('bell');});
  if(e.kind!=='pongThrow'||!e.actor)return;
  const c=this.char(e.actor),target=Number(d.targetTeam),s=this.end(target),off=Math.abs(d.x)>1.5,sunk=d.cup!==undefined&&d.cup!==null,cups=(d.cupsTaken??[]) as number[];this.flying++;if(c){c.set('stand');void c.play('throwBall');}sfx.play('whoosh',{gain:.45,rate:.9});
  const from=new THREE.Vector3(-.3*-s,1.35,-s*(HALF+.1));c?.hand('r',from);if(this.ball)this.ball.visible=false;const o=model(b=>b.add(orb(.021,2),'#fffaf0',{kind:'gloss'})),to=off?new THREE.Vector3((Math.random()-.5)*1.6,.02,s*(HALF+.7)):new THREE.Vector3(...this.place(target,d.x,d.y,sunk?H*.8:H*.2));if(sunk&&cups.length){const q=cupPositions(d.cupsBefore?.[target]?.length??this.r.pong!.cups[target].length)[d.cup];if(q)to.set(...this.place(target,q.x,q.y,H*.76));}
  this.add(o);const lift=.62,done=()=>{this.flying--;const p=this.r?.pong;if(p&&!this.flying)p.cups.forEach((c,t)=>this.rack(t,c));};
  this.t.e.tween(620,t=>{o.position.lerpVectors(from,to,t);o.position.y+=4*lift*t*(1-t);},{delay:150,ease:ease.linear,done:()=>{
   if(sunk){sfx.play('cup');fx.splash([to.x,to.y+.05,to.z],'#f2c463',26);fx.ring([to.x,Y+H+.01,to.z],'#ffe08a',.2);o.removeFromParent();fx.text(cups.length>1?'Two cups!':'Sunk!',[to.x,Y+.55,to.z],{color:'#ffd76b',size:.19,ms:1500});if(e.actor===this.id)this.t.e.shake(.06);void c?.play('cheer');for(const id of this.r.pong?.teams[target]??[])void this.char(id)?.play(Math.random()<.5?'facepalm':'gasp');this.t.e.after(260,done);}
   else{const edge=!off&&this.nearCup(target,d.x,d.y);sfx.play(edge?'cup':'bounce',{gain:edge?.35:.7,rate:edge?1.6:1});const a=o.position.clone(),b=new THREE.Vector3(a.x+(Math.random()-.5)*.7,.02,a.z+s*(.55+Math.random()*.35));this.t.e.tween(560,t=>{o.position.lerpVectors(a,b,t);o.position.y=a.y+(b.y-a.y)*t*t+4*.16*t*(1-t);},{ease:ease.linear,done:()=>{sfx.play('bounce',{gain:.3});this.t.e.tween(500,t=>o.scale.setScalar(Math.max(.01,1-t)),{done:()=>o.removeFromParent()});}});fx.text(edge?'Off the rim':'Miss',[to.x,Y+.45,to.z],{color:'#dfe4ec',size:.13,ms:1100});void c?.play(edge?'facepalm':'shrug');done();}}});
 }
 private nearCup(team:number,x:number,y:number){const cups=this.r.pong?.cups[team]??[];return cupPositions(cups.length).some((q,i)=>cups[i]&&Math.hypot(q.x-x,q.y-y)<.24);}
 private m4=new THREE.Matrix4();private v=new THREE.Vector3();private h=new THREE.Vector3();private watch=0;
 frame(dt:number,t:number){
  super.frame(dt,t);if(!this.live)return;const r=this.r,p=r?.pong,c=this.char(this.up);if(!p)return;
  if(this.ballFor!==this.up){this.ball?.removeFromParent();this.ball=undefined;this.ballFor=this.up;if(c){this.ball=model(b=>b.add(orb(.021,2),'#fffaf0',{kind:'gloss'}));c.hold(this.ball,'r',[0,-.075,.045]);}}
  if(this.ball)this.ball.visible=!this.flying&&r.phase==='playing'&&r.busyUntil<=this.t.net.now()+120;
  this.watch-=dt;if(this.watch<0){this.watch=.4;const rack=new THREE.Vector3(...this.place(this.targetTeam(),0,0,H));for(const q of r.players){const k=this.char(q.id);if(k)k.gaze=q.id===this.up||this.flying?rack:()=>c?.face3();}}
  const a=this.aimed;this.arc.visible=!!a&&this.holding;this.cupRing.visible=false;if(!a)return;const pos=cupPositions(p.cups[this.targetTeam()].length),hit=pos.findIndex((q,i)=>p.cups[this.targetTeam()][i]&&Math.hypot(q.x-a.x,q.y-a.y)<=chaosCupRadius(r.chaos));if(hit>=0){this.cupRing.visible=true;this.cupRing.position.set(...this.place(this.targetTeam(),pos[hit].x,pos[hit].y,H+.004));}
  if(this.arc.visible){c?.hand('r',this.h);this.at(a.x,a.y,this.v);for(let i=0;i<22;i++){const k=((i+(t*3)%1)/22),x=this.h.x+(this.v.x-this.h.x)*k,z=this.h.z+(this.v.z-this.h.z)*k,y=this.h.y+(this.v.y-this.h.y)*k+4*.62*k*(1-k),s=.55+.45*k;this.m4.makeScale(s,s,s).setPosition(x,y,z);this.arc.setMatrixAt(i,this.m4);}this.arc.instanceMatrix.needsUpdate=true;}
 }
 close(){this.ball?.removeFromParent();super.close();}
}
