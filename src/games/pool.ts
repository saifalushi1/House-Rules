import * as THREE from 'three';
import type {GameEvent,PublicPlayer,View} from '../../shared/types';
import {cutGroup,poolColors,poolFrameBalls,poolGroup,poolPockets,poolRack,POOL_R,type PoolBall} from '../../shared/pool';
import {box,canvas,clamp,cyl,damp,ease,glow,Label,mix,model,tone,type V3} from '../core/kit';
import type {Clip} from '../core/character';
import {GameView,type Shot,type Spot,type Table} from './base';

const K=.64,Y=.8,R=POOL_R*K,CUE=1.24;/** Table units to metres. */
const W=(x:number,y:number,h=R):V3=>[x*K,Y+h,y*K];
const ballMats=new Map<number,THREE.Material>();
function ballMat(n:number){let m=ballMats.get(n);if(m)return m;const c=poolColors[n>8?n-8:n];const map=canvas(256,128,(g,w,h)=>{g.fillStyle=n>8||n===0?'#f7f1e2':c;g.fillRect(0,0,w,h);if(n>8){g.fillStyle=c;g.fillRect(0,h*.27,w,h*.46);}if(n===0){g.fillStyle='#d9545c';for(const x of [.25,.75]){g.beginPath();g.arc(w*x,h/2,5,0,7);g.fill();}}else for(const x of [.25,.75]){g.fillStyle='#f7f1e2';g.beginPath();g.ellipse(w*x,h/2,17,17,0,0,7);g.fill();g.fillStyle='#1b1d27';g.font='800 21px "Segoe UI",sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(String(n),w*x,h/2+1);}});
 m=new THREE.MeshPhysicalMaterial({map,roughness:.16,clearcoat:.8,clearcoatRoughness:.08,envMapIntensity:1.1});m.userData.shared=true;map.userData={...map.userData,shared:true};ballMats.set(n,m);return m;}
const ballGeo=new THREE.SphereGeometry(R,26,18);ballGeo.userData.shared=true;
const wrapA=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));

/**
 * Pool. You swing the cue round the white with the pointer, pull it back and let go.
 * Nothing to adjust: the distance you pull is the power, and you can see it on the cue.
 */
export class PoolView extends GameView{
 private balls=new Map<number,THREE.Mesh>();private last=new Map<number,{x:number;y:number;vx:number;vy:number;down:boolean}>();private cue!:THREE.Group;private cloth!:THREE.Mesh;private pockets:THREE.Mesh[]=[];private guide=new THREE.Group();private line!:THREE.Mesh;private line2!:THREE.Mesh;private line3!:THREE.Mesh;private ghost!:THREE.Mesh;private meter!:THREE.Mesh;private pct=new Label('',{width:.3,height:.12,size:.085,weight:800,shadow:'rgba(0,0,0,.6)'});
 private angle=0;private shown=0;private pull=0;private shownPull=0;private aiming=false;private pocket=-1;private picked=false;private serial=-1;private nudge=0;private strike=0;private remote={a:0,p:0,at:-1};private place?:{x:number;y:number;ok:boolean};private rolled=0;private tray=new THREE.Group();private follow=0;private lights=new THREE.Group();
 constructor(t:Table){super(t);}
 build(){
  const p=this.t.world?.palette??{wood:'#6a4028',dark:'#3a2418',metal:'#d8b36a',felt:'#2f7d63',seat:'#8a4a34',accent:'#d9545c'},felt='#2b7f68',hw=2*K,hd=K,wood=mix(p.wood,p.dark,.55);
  this.add(model(b=>{
   b.add(box(hw*2+.02,.05,hd*2+.02,.01),felt,{at:[0,Y-.026,0],jitter:.015});b.add(box(hw*2+.34,.2,hd*2+.34,.05,2),wood,{at:[0,Y-.155,0]});b.add(box(hw*2+.22,.06,hd*2+.22,.02),p.dark,{at:[0,Y-.27,0]});
   // Rails are split at the pockets so the holes read as holes.
   const g=.16*K+.03,railX=(hw*2-g*4)/2;for(const s of[-1,1]){for(const q of[-1,1]){b.add(box(railX+.03,.07,.15,.022,2),wood,{at:[q*(railX/2+g),Y+.022,s*(hd+.1)]});b.add(box(railX-.01,.045,.045,.014),tone(felt,.03),{at:[q*(railX/2+g),Y+.022,s*(hd+.012)]});for(let i=1;i<4;i++)b.add(cyl(.008,.008,.004,8,.0005),'#f4ead0',{at:[q*(i*hw/4),Y+.058,s*(hd+.115)],kind:'gloss'});}
    b.add(box(.15,.07,hd*2-g*2+.05,.022,2),wood,{at:[s*(hw+.1),Y+.022,0]});b.add(box(.045,.045,hd*2-g*2+.01,.014),tone(felt,.03),{at:[s*(hw+.012),Y+.022,0]});for(const z of[-.5,0,.5])b.add(cyl(.008,.008,.004,8,.0005),'#f4ead0',{at:[s*(hw+.115),Y+.058,z*hd],kind:'gloss'});}
   for(const [x,y] of poolPockets){const at:V3=[x*K+Math.sign(x)*.03,Y,y*K+y*(x?.03:.045)],open=x?1.75:2.5,face=Math.atan2(-x,-y*(x?2:1)),ring=(pts:[number,number][])=>new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(...p)),26,face+open/2,Math.PI*2-open);
    b.add(cyl(.105,.1,.004,28,.0004),'#08090c',{at:[at[0],Y+.0012,at[2]]});b.add(ring([[.158,-.05],[.158,.05],[.15,.058],[.112,.058],[.105,.05],[.105,-.01]]),wood,{at});b.add(ring([[.1055,.05],[.1015,.05],[.1,-.002]]),'#1a1210',{at});b.add(ring([[.126,.0585],[.126,.0625],[.117,.0625],[.117,.0585]]),p.metal,{at,kind:'metal'});b.add(cyl(.1,.07,.14,16,.02),'#1a1210',{at:[at[0],Y-.3,at[2]]});}
   for(const x of[-1,1])for(const z of[-1,1]){b.add(cyl(.085,.055,.52,10),wood,{at:[x*(hw-.14),.27,z*(hd-.06)]});b.add(cyl(.095,.095,.03,10),p.metal,{at:[x*(hw-.14),.5,z*(hd-.06)],kind:'metal'});b.add(cyl(.06,.07,.03,10),p.dark,{at:[x*(hw-.14),.015,z*(hd-.06)]});}
   // Ball return along the far rail.
   b.add(box(1.5,.03,.11,.012),p.dark,{at:[0,Y+.055,-hd-.24]});b.add(box(1.5,.05,.014,.005),wood,{at:[0,Y+.08,-hd-.19]});for(const s of[-1,1])b.add(box(.03,.12,.12,.01),wood,{at:[s*.75,Y+.045,-hd-.24]});
   b.add(cyl(.012,.012,.002,12,.0003),'#eef3e6',{at:[-1.15*K,Y+.0005,0]});}));
  const lamp=model(b=>{b.add(box(1.5,.035,.05,.012),p.metal,{at:[0,2.34,0],kind:'metal'});for(const x of[-.55,.55])b.add(cyl(.006,.006,1.2,5),'#2a2a30',{at:[x,2.95,0]});for(const x of[-.52,0,.52]){b.add(new THREE.ConeGeometry(.2,.17,12,1,true),'#2f7d63',{at:[x,2.24,0]});b.add(new THREE.ConeGeometry(.19,.16,12,1,true).scale(-1,1,1),'#fff2cf',{at:[x,2.235,0]});b.add(new THREE.SphereGeometry(.05,10,8),glow('#ffe9b8',2.6),{at:[x,2.19,0],kind:'glow'});}});lamp.position.y=.42;this.lights.add(lamp);this.add(this.lights);
  this.cloth=new THREE.Mesh(new THREE.PlaneGeometry(hw*2+.5,hd*2+.5),new THREE.MeshBasicMaterial({visible:false}));this.cloth.rotation.x=-Math.PI/2;this.cloth.position.y=Y+.002;this.cloth.userData.pick={enabled:()=>this.canShoot(),cursor:'crosshair',grab:(_h:unknown,e:PointerEvent)=>this.grab(e)};this.add(this.cloth);
  poolPockets.forEach(([x,y],i)=>{const m=new THREE.Mesh(new THREE.TorusGeometry(.135,.011,8,40),new THREE.MeshBasicMaterial({color:glow('#ffd76b',1.7),transparent:true,opacity:0}));m.rotation.x=-Math.PI/2;m.position.set(x*K+Math.sign(x)*.03,Y+.066,y*K+y*(x?.03:.045));const hit=new THREE.Mesh(new THREE.CylinderGeometry(.15,.15,.09,10),new THREE.MeshBasicMaterial({visible:false}));hit.position.copy(m.position);hit.userData.pick={enabled:()=>this.canShoot()&&this.calls(),/* A click calls the pocket; pulling back from it is an ordinary shot. */grab:(_h:unknown,e:PointerEvent)=>this.grab(e,()=>{this.pocket=i;this.picked=true;this.t.sfx.play('tap');this.hudNow();}),cursor:'pointer',tip:'Call this pocket'};this.pockets.push(m);this.add(m,hit);});
  this.cue=model(b=>{b.add(cyl(.0075,.0085,.03,10,.002),'#5a86c9',{at:[0,-.015,0]});b.add(cyl(.0088,.0092,.04,10,.001),'#f3ead6',{at:[0,-.05,0]});b.add(cyl(.0095,.0145,CUE*.55,10,.001),'#e0b77a',{at:[0,-.07-CUE*.275,0],kind:'gloss'});b.add(cyl(.015,.02,CUE*.4,10,.004),'#5b2a24',{at:[0,-.07-CUE*.75,0],kind:'gloss'});b.add(cyl(.0165,.0165,.02,10,.001),p.metal,{at:[0,-.07-CUE*.56,0],kind:'metal'});b.add(cyl(.0205,.019,.03,10,.004),'#1d1e25',{at:[0,-.07-CUE*.955,0]});});this.add(this.cue);this.cue.visible=false;
  const ink=(o:number)=>new THREE.MeshBasicMaterial({color:glow('#ffffff',1.15),transparent:true,opacity:o,depthWrite:false}),strip=()=>{const g=new THREE.PlaneGeometry(1,.009);g.rotateX(-Math.PI/2);g.translate(.5,0,0);return g;};this.line=new THREE.Mesh(strip(),ink(.7));this.line2=new THREE.Mesh(strip(),new THREE.MeshBasicMaterial({color:glow('#ffd76b',1.4),transparent:true,opacity:.95,depthWrite:false}));this.line3=new THREE.Mesh(strip(),ink(.32));this.ghost=new THREE.Mesh(new THREE.RingGeometry(R*.86,R,30),ink(.85));this.ghost.rotation.x=-Math.PI/2;this.meter=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial({color:'#fff',transparent:true,opacity:.95,side:THREE.DoubleSide,depthWrite:false}));this.guide.add(this.line,this.line2,this.line3,this.ghost,this.meter,this.pct);this.guide.visible=false;this.pct.renderOrder=12;this.add(this.guide,this.tray);
  for(const b of poolRack(this.live?this.r?.pool?.variant??'eight':'eight'))this.ball(b);
  if(!this.live){this.cue.visible=true;this.poseCue(-1.15,0,.12,.16);}else this.t.e.raw={move:()=>this.point()};
 }
 portrait():Shot{return{pos:[1.55,2.25,2.15],look:[0,.72,-.02],fov:38};}
 private ball(b:PoolBall){let m=this.balls.get(b.n);if(!m){m=new THREE.Mesh(ballGeo,ballMat(b.n));m.castShadow=true;m.receiveShadow=true;m.rotation.set(Math.random()*6,Math.random()*6,0);this.balls.set(b.n,m);this.add(m);if(b.n===0)m.userData.pick={enabled:()=>this.canShoot()&&!!this.r.pool?.ballInHand&&!this.aiming,cursor:'grab',tip:'Drag the cue ball anywhere',grab:()=>this.carry()};}m.position.set(...W(b.x,b.y));m.visible=!b.down;return m;}
 // --- where people stand ------------------------------------------------------------
 private edge(x:number,y:number,a:number,gap=.3):V3{const dx=-Math.cos(a),dz=-Math.sin(a),hw=2*K+.17+gap,hd=K+.17+gap,px=x*K,pz=y*K,tx=dx>0?(hw-px)/dx:dx<0?(-hw-px)/dx:1e9,tz=dz>0?(hd-pz)/dz:dz<0?(-hd-pz)/dz:1e9,t=Math.min(tx,tz);return[px+dx*t,0,pz+dz*t];}
 private shooterAt():{at:V3;yaw:number}{const c=this.cueBall(),a=this.shown,at=this.edge(c.x,c.y,a);const side=.16;return{at:[at[0]-Math.sin(a)*-side*0,0,at[2]],yaw:Math.PI/2-a};}
 spot(i:number,n:number,p:PublicPlayer):Spot|undefined{
  const s=this.r?.pool,playing=this.live&&s&&this.r.phase==='playing',turn=playing?this.r.turn:-1;if(i===turn){const c=s!.balls[0],a=this.shown,at=this.edge(c.down?-1.15:c.x,c.down?0:c.y,a);if(this.char(p.id)&&this.t.stage.spot(p.id)&&this.serial===s!.serial&&this.t.stage.spot(p.id)!.pose==='stand'&&this.standing===p.id)return this.t.stage.spot(p.id);this.standing=p.id;return{at,yaw:Math.PI/2-a,pose:'stand'};}
  if(this.standing===p.id)this.standing='';const [x,z]=this.places()[this.aside.get(p.id)??i%8];return{at:[x,0,z],yaw:Math.atan2(-x,-z),pose:'stand'};
 }
 private standing='';
 private places():[number,number][]{return this.t.e.portrait?[[1.95,-.5],[1.95,.5],[1.1,-1.35],[1.1,1.35],[2.35,0],[0,-1.4],[0,1.4],[.5,-1.6]]:[[-1.95,-.55],[1.95,-.55],[-.95,-1.35],[.95,-1.35],[2.05,.35],[-2.05,.35],[0,-1.5],[-1.6,-1.2]];}
 /** Waiting places people moved to because the shooter needed theirs. */
 private aside=new Map<string,number>();private asideNext=0;
 /** Nobody waits inside the person lining up a shot. */
 private makeRoom(shooter:string,at:THREE.Vector3){
  const now=performance.now();if(now<this.asideNext)return;this.asideNext=now+300;const all=this.places(),gap=(i:number)=>Math.hypot(all[i][0]-at.x,all[i][1]-at.z),wait=this.r.players.map((p,i)=>({id:p.id,at:this.aside.get(p.id)??i%8})).filter(p=>p.id!==shooter);
  for(const p of wait){if(gap(p.at)>.85&&!wait.some(q=>q!==p&&q.at===p.at))continue;const taken=new Set(wait.map(q=>q.at)),to=all.map((_,i)=>i).filter(i=>!taken.has(i)&&gap(i)>1.15).sort((a,b)=>Math.hypot(all[a][0]-all[p.at][0],all[a][1]-all[p.at][1])-Math.hypot(all[b][0]-all[p.at][0],all[b][1]-all[p.at][1]))[0];if(to===undefined)continue;p.at=to;this.aside.set(p.id,to);const c=this.char(p.id),[x,z]=all[to];if(c)void c.walk([...this.skirt(c.position,new THREE.Vector3(x,0,z)),[x,0,z]],{speed:2.4,face:Math.atan2(-x,-z)});}
 }
 /** Held upright, a phone looks down the length of the table. */
 shot():Shot{return this.t.e.portrait?{pos:[-2.7,3.9,0],look:[.06,.7,0],fov:42}:{pos:[0,2.62,2.28],look:[0,.7,-.06],fov:42};}
 wide():Shot{return this.t.e.portrait?{pos:[-.9,5,0],look:[.04,.7,0],fov:38}:{pos:[0,3.7,.9],look:[0,.7,-.02],fov:40};}
 // --- state ------------------------------------------------------------------------
 private cueBall(){const b=this.r?.pool?poolFrameBalls(this.r.pool,this.t.net.now()).find(b=>b.n===0):undefined;return this.place??(b&&!b.down?b:{x:-1.15,y:0});}
 private canShoot(){const s=this.r?.pool;return this.live&&this.myTurn&&this.r.phase==='playing'&&s?.phase==='aim'&&this.r.busyUntil<=this.t.net.now()&&!this.r.raid&&!this.r.chaos?.vote&&!this.strike;}
 private calls(){return this.r.rules.poolCallPocket&&this.r.pool?.variant==='eight'&&!this.r.pool.break;}
 sync(r:View){
  const s=r.pool;if(!s)return;const fresh=s.serial!==this.serial;
  if(fresh){const was=this.serial;this.serial=s.serial;this.place=undefined;this.picked=false;if(s.phase==='aim'){this.strike=0;this.pull=0;this.aiming=false;const c=s.balls[0],t=this.target(s.balls);if(t&&(was<0||!this.canShoot()||this.follow!==r.turn)){this.angle=Math.atan2(t.y-c.y,t.x-c.x);}this.follow=r.turn;this.point();}}
  if(s.phase!=='rolling')for(const b of s.balls){this.ball(b);if(b.n>0)this.potted(b);this.last.delete(b.n);}
  this.hudNow();
 }
 /** Something sensible to face when a turn starts. */
 private target(balls:PoolBall[]){const c=balls[0],ok=balls.filter(b=>b.n&&!b.down&&this.wanted(b.n));return (ok.length?ok:balls.filter(b=>b.n&&!b.down)).sort((a,b)=>Math.hypot(a.x-c.x,a.y-c.y)-Math.hypot(b.x-c.x,b.y-c.y))[0];}
 private wanted(n:number){const s=this.r.pool!,id=this.current?.id??'',i=this.r.turn,up=s.balls.filter(b=>b.n&&!b.down);if(s.variant==='nine')return n===Math.min(...up.map(b=>b.n));if(s.variant==='cutthroat')return!cutGroup(i).includes(n);const g=s.groups[id];if(!g)return n!==8;const own=up.filter(b=>b.n!==8&&poolGroup(b.n)===g);return own.length?n!==8&&poolGroup(n)===g:n===8;}
 private potted(b:PoolBall){const name='p'+b.n;let m=this.tray.getObjectByName(name) as THREE.Mesh|undefined;if(!b.down){m?.removeFromParent();this.layTray();return;}if(m)return;m=new THREE.Mesh(ballGeo,ballMat(b.n));m.name=name;m.castShadow=true;this.tray.add(m);this.layTray();}
 private layTray(){this.tray.children.forEach((m,i)=>{m.position.set(-.68+i*R*2.12,Y+.07+R,-K-.24);m.rotation.set(0,-Math.PI/2,0);});}
 private hudNow(){
  const r=this.r,s=r.pool!,{hud}=this.t;if(r.phase!=='playing')return;const mine=this.canShoot()||this.myTurn&&s.phase==='aim',left=s.balls.filter(b=>b.n&&!b.down).length,who=this.current?.id;
  const need=s.variant==='nine'?`Hit the ${Math.min(...s.balls.filter(b=>b.n&&!b.down).map(b=>b.n))} first`:s.variant==='cutthroat'?`Protect ${this.range(r.turn)}`:s.break?'Break the rack':s.groups[who??'']?(s.balls.some(b=>b.n&&b.n!==8&&!b.down&&poolGroup(b.n)===s.groups[who!])?`Shoot ${s.groups[who!]}`:'Shoot the 8'):'Open table';
  hud.status(s.phase==='rolling'?{title:'Rolling…',sub:`${left} on the table`}:s.phase==='rackEnd'?{title:s.rackWinner?`${this.name(s.rackWinner)} ${s.rackWinner===this.id?'take':'takes'} the rack`:'Rack over',sub:s.last}:{title:mine?'Your shot':`${this.name(who)} is lining up`,sub:need,ends:s.ends,total:r.rules.poolSeconds,tone:mine?'main':'plain'});
  hud.actions(mine&&r.rules.allowSkipping?[{id:'pass',label:'Pass',icon:'pass',onClick:()=>{if(!this.strike)this.act('poolPass',{serial:s.serial});}}]:[]);
  hud.hint(!mine?undefined:s.ballInHand?'Ball in hand: drag the white anywhere, then point, pull back and let go':this.calls()&&!this.picked?'Point to aim, pull back and let go. Click a pocket to call a different one':'Point to aim. Press, pull back and let go to strike');
 }
 private range(i:number){return`${i*5+1}–${i*5+5}`;}
 badge(p:PublicPlayer){const s=this.r?.pool;if(!s)return;const i=this.r.players.findIndex(x=>x.id===p.id),race=this.r.rules.poolRace>1?`${s.wins[p.id]??0}/${this.r.rules.poolRace}`:undefined;if(s.variant==='cutthroat')return`${s.balls.filter(b=>!b.down&&cutGroup(i).includes(b.n)).length} left`;if(s.variant==='eight'&&s.groups[p.id])return`${s.balls.filter(b=>b.n&&b.n!==8&&!b.down&&poolGroup(b.n)===s.groups[p.id]).length} left`+(race?` · ${race}`:'');return race??(p.score?String(p.score):undefined);}
 mark(p:PublicPlayer){const s=this.r?.pool;if(!s)return;if(s.variant==='cutthroat')return this.range(this.r.players.findIndex(x=>x.id===p.id));return s.variant==='eight'?s.groups[p.id]:undefined;}
 // --- aiming -----------------------------------------------------------------------
 private point(){if(!this.canShoot()||this.aiming||this.place)return;const p=this.t.e.onPlane(Y+R);if(!p||this.nudge>performance.now())return;const c=this.cueBall(),dx=p.x/K-c.x,dy=p.z/K-c.y;if(Math.hypot(dx,dy)>.1)this.angle=Math.atan2(dy,dx);}
 private grab(e:PointerEvent,tap?:()=>void){
  this.point();this.aiming=true;this.pull=0;const E=this.t.e,c=this.cueBall(),a=E.screen(new THREE.Vector3(...W(c.x,c.y))),b=E.screen(new THREE.Vector3(...W(c.x-Math.cos(this.angle)*.5,c.y-Math.sin(this.angle)*.5))),l=Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)),ux=(b.x-a.x)/l,uy=(b.y-a.y)/l,sx=e.clientX,sy=e.clientY,reach=Math.min(innerWidth,innerHeight)*.3;let tick=0;
  return{move:(ev:PointerEvent)=>{const d=(ev.clientX-sx)*ux+(ev.clientY-sy)*uy;this.pull=clamp(d/reach);const k=Math.floor(this.pull*12);if(k!==tick){tick=k;this.t.sfx.play('tick',{gain:.18,rate:.7+this.pull});}},up:()=>{this.aiming=false;const p=this.pull;if(p<.05||!this.canShoot()){this.pull=0;if(p<.05)tap?.();return;}this.shoot(p);},cancel:()=>{this.aiming=false;this.pull=0;}};
 }
 private shoot(power:number){const s=this.r.pool!;this.strike=performance.now();this.t.net.gesture('aim',{a:+this.angle.toFixed(4),p:+power.toFixed(2),s:1});this.act('poolShoot',{angle:wrapA(this.angle),power,pocket:Math.max(0,this.pocket),serial:s.serial});this.t.e.after(1400,()=>{if(this.r?.pool?.serial===s.serial){this.strike=0;this.pull=0;}});}
 /** Ball in hand: carry the white in your fingers. */
 private carry(){const lim=(v:number,m:number)=>Math.max(-m,Math.min(m,v)),s=this.r.pool!;return{move:()=>{const p=this.t.e.onPlane(Y+.1);if(!p)return;const x=lim(p.x/K,1.84),y=lim(p.z/K,.84),ok=s.balls.every(b=>b.n===0||b.down||Math.hypot(b.x-x,b.y-y)>=POOL_R*2+.008);this.place={x,y,ok};},up:()=>{const p=this.place;if(p?.ok){this.act('poolPlace',{x:p.x,y:p.y,serial:s.serial});this.t.sfx.play('tile');this.t.e.after(900,()=>{if(this.place===p)this.place=undefined;});}else{this.place=undefined;if(p)this.t.hud.toast('No room there.');}},cancel:()=>{this.place=undefined;}};}
 key(e:KeyboardEvent){if(!this.canShoot())return;const d={ArrowLeft:-1,ArrowRight:1}[e.key];if(d){this.angle+=d*(e.shiftKey?.0015:.007);this.nudge=performance.now()+1e9;const off=()=>{this.nudge=0;removeEventListener('pointermove',far);},x=this.t.e.pointerPx.x,y=this.t.e.pointerPx.y,far=(ev:PointerEvent)=>{if(Math.hypot(ev.clientX-x,ev.clientY-y)>24)off();};addEventListener('pointermove',far);return true;}}
 gesture(from:string,kind:string,d:any){if(kind!=='aim'||from!==this.current?.id||typeof d?.a!=='number')return;this.remote={a:d.a,p:clamp(Number(d.p)||0),at:performance.now()};if(d.s)this.strike=performance.now();}
 event(e:GameEvent){
  const {sfx,hud,fx}=this.t,d=e.data as any;
  if(e.kind==='poolShot'){this.strike=performance.now();sfx.play('cue');this.last.clear();}
  if(e.kind==='poolFoul'){hud.banner('Foul',{sub:String(d.text).replace(' · ','. '),tone:'bad',ms:2300});sfx.play('wrong');void this.char(e.actor)?.play('facepalm');}
  if(e.kind==='poolPot'){sfx.play('correct');void this.char(e.actor)?.play(Number(d.count)>1?'cheer':'yes');if(Number(d.count)>1)hud.banner(`${d.count} in one shot!`,{tone:'good'});}
  if(e.kind==='poolMiss')void this.char(e.actor)?.play('shrug');
  if(e.kind==='poolRack'){hud.banner(e.actor?`${this.name(e.actor)} ${e.actor===this.id?'win':'wins'} the rack`:'Rack over',{sub:d.text,tone:'warm',ms:3000});if(e.actor){void this.char(e.actor)?.play('cheer');fx.confetti([0,2,0],60);}sfx.play('win');}
  if(e.kind==='poolTimeout')hud.toast(String(d.text));
 }
 // --- animation --------------------------------------------------------------------
 private poseCue(x:number,y:number,a:number,back:number,lift=.1){const d=new THREE.Vector3(Math.cos(a)*Math.cos(lift),-Math.sin(lift),Math.sin(a)*Math.cos(lift)),tip=new THREE.Vector3(...W(x,y,R*1.1)).addScaledVector(d,-(R+.012+back));this.cue.position.copy(tip);this.cue.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d);return{tip,d};}
 private stance:Clip=(_t,p,c)=>{const tip=this.cue.position,d=new THREE.Vector3(0,1,0).applyQuaternion(this.cue.quaternion),bridge=tip.clone().addScaledVector(d,-.2),butt=tip.clone().addScaledVector(d,-CUE*.72),head=new THREE.Vector3().copy(tip),dist=c.worldToLocal(head).z;p.body=[clamp(.45+dist*.34,.5,1.08),-.16,0];p.hip=[0,.6,-.08];const l=c.reach(bridge),r=c.reach(butt),reach=(v:V3,from:V3,max:number):V3=>{const D=Math.hypot(v[0]-from[0],v[1]-from[1],v[2]-from[2]),f=Math.min(1,max/D);return[from[0]+(v[0]-from[0])*f,from[1]+(v[1]-from[1])*f,from[2]+(v[2]-from[2])*f];};p.l=reach(l,[.1,.88,.3],.5);p.r=reach(r,[-.18,.86,.18],.5);p.lc=.35;p.rc=.9;p.head=[-.55,.1,0];p.fl=[.12,.05,.18];p.fr=[-.12,.05,-.16];p.lids=.82;p.brow=-.25;p.k=16;};
 frame(dt:number,t:number){
  const r=this.r,s=r?.pool;this.lights.rotation.z=Math.sin(t*.5)*.006;if(!this.live||!s)return;
  const rolling=s.phase==='rolling',now=this.t.net.now(),mine=this.canShoot(),id=this.current?.id??'';
  if(rolling)this.roll(poolFrameBalls(s,now),dt);
  if(this.place){const m=this.balls.get(0)!;m.position.set(...W(this.place.x,this.place.y,R+.05));m.visible=true;}
  // Everyone sees the shooter's live aim, but only the server's answer moves a ball.
  const remote=!mine&&!this.myTurn,A=remote?(this.remote.at>0&&performance.now()-this.remote.at<20000?this.remote.a:this.angle):this.angle,P=remote?this.remote.p:this.pull;this.shown+=wrapA(A-this.shown)*damp(remote?9:26,dt);this.shownPull+=(P-this.shownPull)*damp(20,dt);
  if(mine&&s.phase==='aim')this.t.net.gesture('aim',{a:+this.angle.toFixed(3),p:+this.pull.toFixed(2)},110);
  const c=this.cueBall(),striking=this.strike?performance.now()-this.strike:1e9,aim=r.phase==='playing'&&s.phase==='aim'||striking<650,k=clamp(striking/90),back=striking<650?(.05+this.shownPull*.34)*(1-k)-.05*k:.05+this.shownPull*.34+(this.aiming?0:Math.sin(t*2.2)*.012);
  this.cue.visible=aim&&!this.place;if(this.cue.visible&&striking>90)this.anchorCue={x:c.x,y:c.y};if(this.cue.visible)this.poseCue(this.anchorCue.x,this.anchorCue.y,this.shown,back,.11);
  this.walkShooter(id,aim,dt);
  const show=aim&&striking>650&&!this.place&&s.phase==='aim'&&(this.myTurn||!!r.spectating||this.remote.at>0);this.guide.visible=show;if(show)this.aimLine(c,s.balls,mine,t);
  const calls=mine&&this.calls();this.pockets.forEach((m,i)=>{const o=m.material as THREE.MeshBasicMaterial,on=calls&&i===this.pocket;o.opacity+=((on?1:calls?.12:0)-o.opacity)*damp(10,dt);m.scale.setScalar(on?1+Math.sin(t*5)*.05:1);});
 }
 private anchorCue={x:-1.15,y:0};private walkNext=0;
 private walkShooter(id:string,aim:boolean,dt:number){
  const ch=this.char(id);for(const p of this.r.players)if(p.id!==id){const c=this.char(p.id);if(c?.overlay===this.stance)c.set('stand');}if(!ch||this.t.stage.spot(id)===undefined)return;if(!aim){if(ch.overlay===this.stance&&performance.now()-this.strike>500)ch.set('stand');return;}
  const want=this.shooterAt(),v=new THREE.Vector3(...want.at);this.makeRoom(id,v);const d=ch.position.distanceTo(v),now=performance.now();if(d>.5){if(ch.overlay===this.stance)ch.set('stand');if(now>this.walkNext){this.walkNext=now+450;void ch.walk([...this.skirt(ch.position,v),want.at],{speed:3.1,face:want.yaw});}return;}
  if(ch.travelling)return;ch.position.lerp(v,damp(7,dt));ch.turnTo=undefined;ch.rotation.y+=wrapA(want.yaw-ch.rotation.y)*damp(9,dt);if(ch.overlay!==this.stance&&!ch.clipName)ch.set('stand',this.stance);
 }
 /** Corners to round when the straight line would cross the table. */
 private skirt(a:THREE.Vector3,b:THREE.Vector3):V3[]{const hw=2*K+.42,hd=K+.42,cross=(p:THREE.Vector3,q:THREE.Vector3)=>{for(let i=1;i<12;i++){const x=p.x+(q.x-p.x)*i/12,z=p.z+(q.z-p.z)*i/12;if(Math.abs(x)<hw-.06&&Math.abs(z)<hd-.06)return true;}return false;};if(!cross(a,b))return[];const cs=[[-hw,-hd],[hw,-hd],[hw,hd],[-hw,hd]].map(c=>new THREE.Vector3(c[0],0,c[1]));let best:V3[]=[],len=1e9;for(let i=0;i<4;i++)for(const seq of [[i],[i,(i+1)%4],[i,(i+3)%4]]){const pts=[a,...seq.map(j=>cs[j]),b];if(pts.some((p,j)=>j&&cross(pts[j-1],p)))continue;const L=pts.reduce((n,p,j)=>j?n+p.distanceTo(pts[j-1]):0,0);if(L<len){len=L;best=seq.map(j=>[cs[j].x,0,cs[j].z] as V3);}}return best;}
 private aimLine(c:{x:number;y:number},balls:PoolBall[],mine:boolean,t:number){
  const a=this.shown,dx=Math.cos(a),dy=Math.sin(a),lim=(p:number,d:number,m:number)=>d>1e-6?(m-p)/d:d<-1e-6?(-m-p)/d:1e9;let dist=Math.min(lim(c.x,dx,2-POOL_R),lim(c.y,dy,1-POOL_R)),hit:PoolBall|undefined;for(const b of balls){if(!b.n||b.down)continue;const rx=b.x-c.x,ry=b.y-c.y,along=rx*dx+ry*dy;if(along<=0)continue;const off=rx*rx+ry*ry-along*along,rad=4*POOL_R*POOL_R;if(off>=rad)continue;const d=along-Math.sqrt(rad-off);if(d<dist&&d>=0){dist=d;hit=b;}}
  const gx=c.x+dx*dist,gy=c.y+dy*dist,lay=(m:THREE.Mesh,x:number,y:number,ang:number,len:number)=>{m.visible=len>.01;m.position.set(...W(x,y,.004));m.rotation.y=-ang;m.scale.set(len*K,1,1);};lay(this.line,c.x+dx*POOL_R,c.y+dy*POOL_R,a,Math.max(0,dist-POOL_R*2));this.ghost.position.set(...W(gx,gy,.005));
  if(hit){const oa=Math.atan2(hit.y-gy,hit.x-gx),cut=Math.abs(Math.cos(oa-a)),side=Math.sin(oa-a)>0?-1:1;lay(this.line2,hit.x,hit.y,oa,.22+.5*cut);lay(this.line3,gx,gy,oa+side*Math.PI/2,.34*Math.sqrt(Math.max(0,1-cut*cut)));
   if(mine&&!this.picked){let best=-1,bd=1e9;poolPockets.forEach(([x,y],i)=>{const d=Math.abs(wrapA(Math.atan2(y-hit!.y,x-hit!.x)-oa))*(1+.18*Math.hypot(x-hit!.x,y-hit!.y));if(d<bd){bd=d;best=i;}});this.pocket=best;}}
  else{this.line2.visible=false;const nx=Math.abs(gx)>2-POOL_R-.001,ra=nx?Math.PI-a:-a;lay(this.line3,gx,gy,ra,.4);}
  const p=this.shownPull;this.meter.visible=this.pct.visible=p>.02;if(p>.02){this.meter.geometry.dispose();this.meter.geometry=new THREE.RingGeometry(R*1.55,R*1.95,48,1,0,Math.PI*2*p);const col=new THREE.Color('#7fe0a0').lerp(new THREE.Color(p<.55?'#ffd66b':'#ff6a5e'),clamp(p<.55?p/.55:(p-.55)/.45*.6+.4));(this.meter.material as THREE.MeshBasicMaterial).color.copy(col).multiplyScalar(1.5);this.meter.rotation.set(-Math.PI/2,0,Math.PI/2);this.meter.position.set(...W(c.x,c.y,.006));this.pct.set(Math.round(p*100)+'%');this.pct.position.set(c.x*K,Y+.2+Math.sin(t*8)*.002,c.y*K);this.pct.quaternion.copy(this.t.e.camera.quaternion);}
 }
 private axis=new THREE.Vector3();private spin=new THREE.Quaternion();
 private roll(balls:PoolBall[],dt:number){
  const {sfx}=this.t;for(const b of balls){const m=this.balls.get(b.n)??this.ball(b),was=this.last.get(b.n);if(!was){this.last.set(b.n,{x:b.x,y:b.y,vx:0,vy:0,down:b.down});m.position.set(...W(b.x,b.y));m.visible=!b.down;continue;}
   if(was.down)continue;const vx=(b.x-was.x)/dt,vy=(b.y-was.y)/dt,dv=Math.hypot(vx-was.vx,vy-was.vy);
   if(b.down){was.down=true;const i=poolPockets.map(([x,y],i)=>[Math.hypot(b.x-x,b.y-y),i]).sort((p,q)=>p[0]-q[0])[0][1],[px,py]=poolPockets[i],from=m.position.clone(),to=new THREE.Vector3(px*K+Math.sign(px)*.03,Y-.13,py*K+py*.03);sfx.play('pocket');this.t.e.tween(230,u=>{m.position.lerpVectors(from,to,u);m.position.y=from.y-(from.y-to.y)*u*u;},{ease:ease.linear,done:()=>{m.visible=false;}});this.t.fx.burst([to.x,Y+.05,to.z],{n:14,color:['#ffe08a','#ffffff'],speed:.8,up:1,size:.012,life:.5,glow:2.4});if(b.n)this.t.e.after(700,()=>{const now=this.r?.pool?.pending?undefined:0;void now;this.potted({...b,down:true});});continue;}
   if(dv>.35&&Math.hypot(was.vx,was.vy)+Math.hypot(vx,vy)>.2){const rail=Math.abs(b.x)>2-POOL_R-.03||Math.abs(b.y)>1-POOL_R-.03;sfx.play(rail?'cushion':'clack',{gain:clamp(dv/4,.06,1),pan:clamp(b.x/3,-1,1)});}
   const mx=(b.x-was.x)*K,mz=(b.y-was.y)*K,len=Math.hypot(mx,mz);if(len>1e-5){this.axis.set(mz/len,0,-mx/len);this.spin.setFromAxisAngle(this.axis,len/R);m.quaternion.premultiply(this.spin);}m.position.set(...W(b.x,b.y));Object.assign(was,{x:b.x,y:b.y,vx,vy});}
 }
 close(){for(const p of this.r?.players??[]){const c=this.char(p.id);if(c?.overlay===this.stance)c.set('stand');}super.close();}
}
