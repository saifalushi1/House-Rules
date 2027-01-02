import * as THREE from 'three';
import type {Runner} from '../../../shared/arcade';
import {ball,box,clamp,cyl,damp,glow,lerp,mix,model,part,taper,torus,type V3} from '../../core/kit';
import type {Pose} from '../../core/character';
import {fist,paddle,strikerReach} from '../../core/sports';
import type {Drag} from '../../core/engine';
import {Play,type Actor,type Where} from './play';
export const BLUE='#3f86d8',RED='#e25563';

/** Two teams across a table. My own end is always the near one. */
abstract class Rally extends Play{
 protected abstract sx:number;protected abstract sy:number;protected abstract top:number;private last=-1;private goal={x:0,y:0};private moved=false;private keys=new Set<string>();
 protected get flip(){return this.me?.team===1?-1:1;}
 protected at(x:number,y:number):[number,number]{return[(y-240)*this.sy*this.flip,(400-x)*this.sx*this.flip];}
 protected field(p:THREE.Vector3){return{x:400-p.z/this.sx*this.flip,y:240+p.x/this.sy*this.flip};}
 private follow(){const p=this.pointer(this.top);if(!p||!this.me)return;const f=this.field(p);this.goal={x:clamp(f.x,0,800),y:clamp(f.y,0,480)};this.moved=true;}
 hover(){this.follow();}
 protected tap(){}
 down():Drag|void{this.follow();this.tap();return{move:()=>this.follow()};}
 key(k:string,down:boolean,e:KeyboardEvent){if(k===' '){if(down&&!e.repeat)this.tap();return true;}if(!/^([wasd]|arrow(up|down|left|right))$/.test(k))return;if(down)this.keys.add(k);else this.keys.delete(k);return true;}
 calm(){this.keys.clear();}
 protected seeThroughMe=true;
 protected push(){const r=this.me,h=(a:string,b:string)=>+(this.keys.has(a)||this.keys.has('arrow'+b));if(!r)return;if(this.keys.size){const x=h('d','right')-h('a','left'),z=h('s','down')-h('w','up');this.goal={x:clamp(r.x-z*120*this.flip,0,800),y:clamp(r.y+x*120*this.flip,0,480)};this.moved=true;}if(this.moved&&this.v.open&&this.t-this.last>.07){this.last=this.t;this.moved=false;this.v.send('aim',this.goal);}}
 protected team(i:number){return this.a.people[i].team?RED:BLUE;}
 /** Everyone on a side, and my place among them. */
 protected line(i:number){const team=this.a.people[i].team,all=this.a.people.map((p,k)=>({p,k})).filter(x=>x.p.team===team&&!x.p.away);return{k:Math.max(0,all.findIndex(x=>x.k===i)),n:all.length};}
 demo(t:number){const b=this.a.pieces[0];if(!b)return;const u=(t*.55)%2,x=u<1?lerp(90,710,u):lerp(710,90,u-1);b.vx=u<1?400:-400;b.x=x;b.y=240+Math.sin(t*1.3)*130;this.a.people.forEach((r,i)=>{r.y+=(clamp(b.y+(i<2?0:90),60,420)-r.y)*.05;if(this.game==='airHockey')r.x+=((r.team?clamp(b.x+20,470,740):clamp(b.x-20,60,330))-r.x)*.05;const end=r.team?u>.97&&u<1:u>1.97;if(end&&this.actors[i].num.f!==Math.floor(t)){this.actors[i].num.f=Math.floor(t);r.act='swing';r.moves++;}});}
 score(r:Runner){return String(r.points);}
}
// --- table tennis -------------------------------------------------------------------------
export class Tennis extends Rally{
 protected sx=.0052;protected sy=.0044;protected top=.76;private shadow!:THREE.Mesh;private bounced=false;private way=0;private trail:THREE.InstancedMesh|undefined;private past:THREE.Vector3[]=[];
 set(){
  this.floor=.04;this.add(model(b=>{b.add(box(5.4,.04,6.4,.02),'#b5523f',{at:[0,.02,0],jitter:.03});b.add(box(5.1,.006,6.1,.002),'#c4614b',{at:[0,.042,0],jitter:.03});for(const s of[-1,1]){b.add(box(5,.004,.04,.001),'#fbf1df',{at:[0,.046,s*2.95]});b.add(box(.04,.004,5.9,.001),'#fbf1df',{at:[s*2.48,.046,0]});}
   b.add(box(2.14,.05,2.5,.012),'#1f6aa5',{at:[0,.735,0],jitter:.015});for(const s of[-1,1]){b.add(box(2.14,.004,.03,.001),'#fdfdf8',{at:[0,.762,s*1.235],jitter:0});b.add(box(.03,.004,2.5,.001),'#fdfdf8',{at:[s*1.055,.762,0],jitter:0});for(const z of[-.9,.9]){b.add(taper(.06,.06,.09,.09,.68,.01),'#23283a',{at:[s*.85,.38,z],kind:'gloss'});}b.add(cyl(.02,.02,.2,7),'#d8dde6',{at:[s*1.13,.84,0],kind:'metal'});}b.add(box(.012,.004,2.5,.001),'#fdfdf8',{at:[0,.7615,0],jitter:0});b.add(box(2.28,.018,.018,.004),'#fdfdf8',{at:[0,.925,0]});for(let i=0;i<38;i++)b.add(box(.005,.15,.004,.0005),'#eef2f8',{at:[-1.11+i*.06,.845,0]});for(let i=0;i<4;i++)b.add(box(2.24,.005,.004,.0005),'#eef2f8',{at:[0,.79+i*.035,0]});
   // Low barriers keep the ball on court.
   for(const s of[-1,1])for(let i=0;i<4;i++){const z=-2.25+i*1.5;b.add(box(.06,.42,1.42,.02),i%2?'#2f4a86':'#e9b949',{at:[s*2.66,.25,z]});}
  }));
  this.shadow=new THREE.Mesh(new THREE.CircleGeometry(.05,16),new THREE.MeshBasicMaterial({color:'#0b2038',transparent:true,opacity:.4,depthWrite:false}));this.shadow.rotation.x=-Math.PI/2;this.add(this.shadow);
  this.trail=new THREE.InstancedMesh(new THREE.SphereGeometry(.026,8,6),new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.3}),10);this.trail.frustumCulled=false;this.trail.raycast=()=>{};this.trail.count=0;this.add(this.trail);
 }
 private spot():V3{const b=this.a.pieces[0];if(!b)return[0,1,0];const q=this.ahead(b),[x,z]=this.at(q.x,q.y),u=b.vx>0?(q.x-80)/640:(720-q.x)/640,B=.72,H=.97,T=.79;const h=u<B?lerp(H,T,clamp(u/B))+Math.sin(clamp(u/B)*Math.PI)*.3:u<1?T+(H-T)*Math.sin((u-B)/(1-B)*Math.PI/2):H-(u-1)*3.2;return[x,Math.max(.1,h),z];}
 where(A:Actor,r:Runner):Where{const q=this.ahead(r),[x]=this.at(r.x,q.y),z=(r.team?-1:1)*this.flip*(1.66+(this.line(A.i).k%2)*.06);return{x:x+this.part(A,r),z,yaw:z>0?Math.PI:0};}
 /** Partners never stand in each other. */
 private part(A:Actor,r:Runner){let d=0;this.a.people.forEach((q,i)=>{if(i===A.i||q.team!==r.team||q.away)return;const gap=(r.y-q.y)*this.sy*this.flip,s=Math.sign(gap)||(i<A.i?1:-1),near=.66-Math.abs(gap);if(near>0)d+=s*near/2;});return d;}
 move(A:Actor,p:Pose,_r:Runner,t:number){const s=this.spot(),l=A.c.reach(tmp.set(...s)),near=clamp(1-(l[2]-.5)/1.1)*(l[2]>-.2?1:0);paddle(p,t,A.act==='swing'||A.act==='smash'&&A.num.hit?A.since:9,l,near,A.act==='smash');if(Math.abs(A.vx)>.3){const f=Math.sin(A.gait)*.13*clamp(Math.abs(A.vx));p.fl[0]+=f;p.fr[0]-=f;p.fl[1]+=Math.max(0,Math.cos(A.gait))*.05;p.fr[1]+=Math.max(0,-Math.cos(A.gait))*.05;}if(A.act==='smash'&&A.since<.3&&!A.num.hit){p.r=[-.34,1.28,.02];p.body[1]-=.35;p.k=40;}}
 after(A:Actor){const f=fist(A.c,'r');this.wield(A,'paddle',()=>model(b=>{b.add(box(.034,.13,.026,.01),'#d9a566',{at:[0,-.02,0]});b.add(cyl(.095,.095,.014,20,.003),this.team(A.i),{at:[0,.13,.006],rot:[Math.PI/2,0,0]});b.add(cyl(.096,.096,.01,20,.002),mix(this.team(A.i),'#1c2033',.35),{at:[0,.13,-.006],rot:[Math.PI/2,0,0]});}),f,[f[0]<-.05?-.55:.4,.75,.3]);}
 did(A:Actor,r:Runner){if(r.act==='smash')A.num.hit=0;if(r.act==='swing')this.sfx('bounce',.6,1.25);if(r.act==='cheer'&&A.i===this.a.people.findIndex(p=>p.team===r.team))this.point(r.team);}
 protected focus(){const o=this.kept('ball','b');return o?[o.position.clone()]:[];}
 private point(team:number){const ours=this.me?.team===team;this.sfx(ours?'correct':'pop',.45);}
 protected tap(){const r=this.me;if(r&&this.v.open&&r.cool<=0){this.v.send('act');this.jump('smash');if(this.mine)this.mine.num.hit=0;}}
 tick(dt:number){
  this.push();const b=this.a.pieces[0],s=this.spot();
  this.keep('ball',b?[b]:[],()=>'b',()=>part(ball(.032,2),'#fffdf2',{kind:'gloss'}),o=>{o.position.set(...s);});
  this.shadow.position.set(s[0],Math.abs(s[2])<1.25&&Math.abs(s[0])<1.07?.765:.05,s[2]);const fast=!!b&&Math.abs(b.vx)>560;
  this.past.unshift(new THREE.Vector3(...s));this.past.length=Math.min(10,this.past.length);if(this.trail){const m=new THREE.Matrix4();this.past.forEach((p,i)=>this.trail!.setMatrixAt(i,m.makeScale(1-i*.09,1-i*.09,1-i*.09).setPosition(p)));this.trail.count=fast?this.past.length:0;this.trail.instanceMatrix.needsUpdate=true;}
  if(!b)return;const u=b.vx>0?(b.x-80)/640:(720-b.x)/640;if(Math.sign(b.vx)!==this.way){if(this.way){const last=this.actors.find(A=>A.act==='smash'&&A.since<.45&&!A.num.hit&&(this.a.people[A.i].team?b.vx<0:b.vx>0));if(last){last.num.hit=1;last.since=0;this.sfx('cue',.8,1.2);this.fx.sparks(s,'#ffffff',10);}}this.way=Math.sign(b.vx);this.bounced=u>.72;}if(!this.bounced&&u>.72){this.bounced=true;this.sfx('bounce',.35,1.5);}void dt;
 }
 shot(){return this.cam([.55,2.5,4.75],[0,.72,-.35],40);}
 hint(){return this.me?'Move to reach the ball · Click just before it arrives to smash':'';}
}
// --- air hockey --------------------------------------------------------------------------------
export class Hockey extends Rally{
 protected sx=.0028;protected sy=.0028;protected top=.78;private lamps:THREE.Mesh[]=[];private flash=[0,0];private was={vx:0,vy:0};
 set(){
  const L=800*this.sx,W=480*this.sy,y=.74,g=190*this.sy;this.floor=.03;
  this.add(model(b=>{b.add(box(5,.03,5.6,.01),'#2a2547',{at:[0,.015,0],jitter:.03});for(let i=0;i<5;i++)b.add(torus(1.5+i*.28,.012,4,44),glow(['#3f86d8','#9d7be0','#e25563','#9d7be0','#3f86d8'][i],1.3),{at:[0,.032,0],rot:[Math.PI/2,0,0],kind:'glow'});
   b.add(box(W+.24,.3,L+.24,.06,2),'#2b3a78',{at:[0,y-.2,0]});b.add(box(W+.02,.02,L+.02,.004),'#eef6ff',{at:[0,y+.0,0],kind:'gloss',jitter:.01});for(let i=0;i<9;i++)for(let k=0;k<15;k++)b.add(cyl(.006,.006,.002,5,0),'#a9bcd6',{at:[(i-4)*.14,y+.011,(k-7)*.145],jitter:0});
   b.add(box(W,.003,.018,.0005),RED,{at:[0,y+.011,0],jitter:0});b.add(torus(.24,.008,4,34),BLUE,{at:[0,y+.011,0],rot:[Math.PI/2,0,0],scale:[1,1,.2]});
   for(const s of[-1,1]){b.add(box(.06,.1,L+.16,.02),'#f5f7ff',{at:[s*(W/2+.03),y+.04,0],kind:'gloss'});for(const e of[-1,1]){const w=(W-g)/2+.06;b.add(box(w,.1,.06,.02),'#f5f7ff',{at:[e*(g/2+w/2),y+.04,s*(L/2+.03)],kind:'gloss'});b.add(taper(.2,.2,.14,.14,y-.3,.03),'#1d2858',{at:[e*(W/2-.1),(y-.3)/2+.03,s*(L/2-.2)]});}b.add(torus(.24,.008,4,24,Math.PI),s*this.flip>0?BLUE:RED,{at:[0,y+.011,s*L/2],rot:[s>0?-Math.PI/2:Math.PI/2,0,0],scale:[1,1,.2]});b.add(box(g,.02,.05,.004),'#12152b',{at:[0,y+.005,s*(L/2+.03)]});}
  }));
  for(const s of[1,-1]){const c=s*this.flip>0?BLUE:RED,m=new THREE.Mesh(new THREE.BoxGeometry(g+.04,.035,.035),new THREE.MeshBasicMaterial({color:c,toneMapped:false}));m.position.set(0,y+.11,s*(L/2+.03));m.userData.c=c;this.lamps.push(m);this.add(m);}
 }
 protected focus(){const o=this.kept('puck','p'),m=this.kept('mallet'+this.v.seat,'m'),y=this.top,e=400*this.sx;return[...(o?[o.position.clone()]:[]),...(m?[m.position.clone()]:[]),new THREE.Vector3(0,y,e-.12),new THREE.Vector3(0,y,-e+.1)];}
 private puckAt(r:{x:number;y:number}):V3{const[x,z]=this.at(r.x,r.y);return[x,this.top-.02,z];}
 where(A:Actor,r:Runner):Where{
  const{k,n}=this.line(A.i),near=(r.team?-1:1)*this.flip,[x,z]=this.at(r.x,r.y),L=400*this.sx,W=240*this.sy,side=n===3?k>0:n>3?k>1:false;
  if(side){const s=k%2?1:-1;return{x:s*(W+.27),z:clamp(z,near>0?.3:-L+.1,near>0?L-.1:-.3),yaw:s>0?-Math.PI/2:Math.PI/2};}
  const pair=n===2||n>3?((k?.37:-.37)*this.flip):0;return{x:clamp(x*(pair?.4:.8),pair?-.28:-W,pair?.28:W)+pair,z:near*(L+.27),yaw:near>0?Math.PI:0};
 }
 move(A:Actor,p:Pose,r:Runner){const s=this.puckAt(this.ahead(r)),l=A.c.reach(tmp.set(s[0],s[1]+.08,s[2]));strikerReach(p,[clamp(l[0],-.75,.6),l[1],clamp(l[2],.2,1.1)],this.top-this.floor);if(A.act==='swing'&&A.since<.3){p.body[1]-=.2*(1-A.since/.3);p.open=.3;}}
 did(A:Actor,r:Runner){if(r.act==='swing'){this.sfx('clack',.7,1.1);const b=this.a.pieces[0];if(b&&this.v.live){const s=this.puckAt(b);this.fx.sparks([s[0],s[1],s[2]],this.team(A.i),8);}}if(r.act==='cheer'&&A.i===this.a.people.findIndex(p=>p.team===r.team)){this.flash[r.team?0:1]=1.4;this.sfx(this.me?.team===r.team?'correct':'bell',.5);if(this.v.live){const z=(r.team?1:-1)*400*this.sx*this.flip;this.fx.confetti([0,1,z],26);}}}
 tick(dt:number){
  this.push();this.a.people.forEach((r,i)=>this.keep('mallet'+i,r.away?[]:[r],()=>'m',()=>model(b=>{const c=this.team(i);b.add(cyl(.1,.108,.05,22,.012),c,{at:[0,.0,0],kind:'gloss'});b.add(torus(.085,.012,5,22),mix(c,'#ffffff',.6),{at:[0,.026,0],rot:[Math.PI/2,0,0]});b.add(cyl(.03,.045,.08,12,.01),c,{at:[0,.06,0],kind:'gloss'});b.add(ball(.036,2),mix(c,'#ffffff',.25),{at:[0,.1,0],kind:'gloss'});}),(o,_r,fresh)=>{const s=this.puckAt(this.ahead(r));tmp.set(s[0],s[1],s[2]);if(fresh)o.position.copy(tmp);else o.position.lerp(tmp,damp(26,dt));}));
  const b=this.a.pieces[0];this.keep('puck',b?[b]:[],()=>'p',()=>model(k=>{k.add(cyl(.078,.078,.022,24,.006),'#23263a',{kind:'gloss'});k.add(torus(.055,.008,4,24),glow('#ffd257',1.6),{at:[0,.011,0],rot:[Math.PI/2,0,0],kind:'glow'});}),(o,b)=>{const q=this.ahead(b),s=this.puckAt({x:clamp(q.x,4,796),y:clamp(q.y,12,468)});o.position.set(s[0],s[1]-.005,s[2]);o.rotation.y+=dt*6;});
  if(b){if(Math.sign(b.vy)!==Math.sign(this.was.vy)&&(b.y<40||b.y>440))this.sfx('cushion',.5,1.3);this.was={vx:b.vx,vy:b.vy};}
  this.lamps.forEach((m,i)=>{const k=this.flash[i===0===(this.flip>0)?0:1]=Math.max(0,this.flash[i===0===(this.flip>0)?0:1]-dt);(m.material as THREE.MeshBasicMaterial).color.set(m.userData.c).multiplyScalar(1.3+(k>0?2*Math.abs(Math.sin(k*14)):0));});
 }
 shot(){return this.cam([.3,3.15,3.55],[0,.62,.1],40);}
 hint(){return this.me?'Your hand follows the pointer · Move fast to hit hard':'';}
}
const tmp=new THREE.Vector3();
