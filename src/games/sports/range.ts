import * as THREE from 'three';
import {bull,hoop,piece,type Piece,type Runner} from '../../../shared/arcade';
import {ball,blob,box,clamp,cyl,glow,lerp,model,smooth,torus,tube,type V3} from '../../core/kit';
import type {Pose} from '../../core/character';
import {archer,fist,jumpShot} from '../../core/sports';
import {sign} from './lanes';
import {Play,type Actor,type Where} from './play';

/** Shooters side by side with me in the middle, facing something that will not hold still. */
abstract class Range extends Play{
 protected holding=false;protected since=0;protected line=2.5;protected gap=.95;protected far=-3.2;private plane=new THREE.Plane(new THREE.Vector3(0,0,1),3.2);
 protected abstract world(x:number,y:number):V3;protected abstract field(p:THREE.Vector3):{x:number;y:number};
 protected stand(i:number){const n=this.a.people.length,me=this.v.seat;if(me<0)return(i-(n-1)/2)*this.gap;const k=(i-me+n)%n;return(k%2?(k+1)/2:-k/2)*this.gap;}
 protected point(){this.plane.constant=-this.far;const p=this.v.t.e.ray.ray.intersectPlane(this.plane,new THREE.Vector3());if(!p)return;const f=this.field(p);f.x=clamp(f.x,0,800);f.y=clamp(f.y,0,480);this.share(f.x,f.y,this.holding?1:0);}
 down(_e:PointerEvent){if(!this.me)return{};this.holding=true;this.since=this.t;this.point();this.sfx('whoosh',.14,.6);return{move:()=>this.point(),up:()=>{this.point();this.let();},cancel:()=>{this.holding=false;}};}
 hover(){this.point();}
 key(k:string,down:boolean,e:KeyboardEvent){if(k!==' ')return;if(down&&!e.repeat&&this.me){this.holding=true;this.since=this.t;}if(!down&&this.holding)this.let();return true;}
 protected abstract let():void;
 protected get held(){return this.holding?this.t-this.since:0;}
}
// --- archery ----------------------------------------------------------------------------
export class Archery extends Range{
 private target!:THREE.Group;private dot!:THREE.Group;private flags:THREE.Object3D[]=[];private stuck:{o:THREE.Object3D;t:number}[]=[];
 protected world(x:number,y:number):V3{return[(x-400)*.0092,.95+(440-y)*.0076,this.far];}
 protected field(p:THREE.Vector3){return{x:400+p.x/.0092,y:440-(p.y-.95)/.0076};}
 set(){
  this.line=2.35;this.far=-3.1;this.add(model(b=>{
   b.add(box(7.6,.06,1.7,.03),'#8a6a4a',{at:[0,.03,2.5],jitter:.05});for(let i=0;i<19;i++)b.add(box(.38,.015,1.66,.004),i%2?'#c99b66':'#bb8c58',{at:[-3.42+i*.38,.058,2.5],jitter:.05});b.add(box(7.5,.02,.05,.004),'#fbf7ee',{at:[0,.066,1.72]});
   b.add(box(7.8,.05,4.9,.02),'#6fae5a',{at:[0,.02,-.85],jitter:.06});for(let i=0;i<5;i++)b.add(box(7.4,.006,.05,.001),'#8cc673',{at:[0,.048,1-i]});
   for(let i=0;i<9;i++){const x=-3.6+i*.9;b.add(cyl(.34,.34,.62,10,.05),i%2?'#d9b45f':'#e3c272',{at:[x,.34,-3.75],rot:[Math.PI/2,0,0],jitter:.08});if(i<8)b.add(cyl(.34,.34,.62,10,.05),'#cfa850',{at:[x+.45,.9,-3.8],rot:[Math.PI/2,0,0],jitter:.08});}
   for(const s of[-1,1]){b.add(cyl(.035,.045,2.9,8),'#7a5338',{at:[s*3.55,1.45,-2.9]});b.add(ball(.06,1),'#ffd257',{at:[s*3.55,2.93,-2.9],kind:'gloss'});}
   b.add(tube([[-3.55,2.8,-2.9],[-1.2,2.5,-2.95],[1.2,2.5,-2.95],[3.55,2.8,-2.9]],.012,4,24),'#f3e6cf');for(let i=0;i<13;i++){const x=-3.1+i*.52,y=2.62-.14*Math.cos(x/3.3*1.3)+Math.abs(x)*.03;b.add(new THREE.ConeGeometry(.1,.2,3),['#e6503f','#ffd257','#3f86d8','#57b57a'][i%4],{at:[x,y-.1,-2.95],rot:[Math.PI,0,0],scale:[1,1,.1]});}
  }));
  for(const s of[-1,1]){const f=new THREE.Group();f.position.set(s*3.55,2.7,-2.9);f.add(model(b=>{for(let i=0;i<4;i++)b.add(box(.17,.2-i*.035,.014,.004),i%2?'#ffffff':'#e6503f',{at:[.1+i*.165,0,0]});}));this.flags.push(f);this.add(f);}
  const g=this.target=new THREE.Group();g.add(model(b=>{for(const[r,c,z]of[[.78,'#fbf7ee',0],[.62,'#2f3446',.012],[.46,'#3f86d8',.024],[.31,'#e6503f',.036],[.155,'#ffd257',.048]]as const)b.add(cyl(r,r,.05,32,.008),c,{at:[0,0,z-.03],rot:[Math.PI/2,0,0],jitter:.02});b.add(torus(.79,.035,6,32),'#a8714a',{at:[0,0,-.03]});for(const s of[-1,1])b.add(tube([[s*.5,.6,-.03],[s*.3,1.0,-.05],[0,1.25,-.06]],.008,4,8),'#f3e6cf');b.add(blob(.46,2,.03,4,1.12),'#ff7b6b',{at:[0,1.72,-.1],kind:'gloss'});for(let i=0;i<5;i++)b.add(torus(.46,.012,4,20,Math.PI),'#ffb08a',{at:[0,1.72,-.1],rot:[0,i*Math.PI/5,Math.PI/2],scale:[1.1,1,1]});b.add(new THREE.ConeGeometry(.06,.08,6),'#e6503f',{at:[0,1.22,-.1]});}));this.add(g);
  this.dot=new THREE.Group();const mat=(c:string)=>new THREE.MeshBasicMaterial({color:glow(c,1.5),transparent:true,depthTest:false,side:THREE.DoubleSide});for(const m of[new THREE.Mesh(new THREE.RingGeometry(.07,.085,28),mat('#ffffff')),new THREE.Mesh(new THREE.CircleGeometry(.016,12),mat('#ffffff'))]){m.renderOrder=15;m.raycast=()=>{};this.dot.add(m);}this.add(this.dot);
 }
 where(A:Actor):Where{return{x:this.stand(A.i),z:this.line,yaw:Math.PI-.15};}
 private dir(A:Actor){const w=this.world(A.aim.x,A.aim.y),dx=w[0]-A.x,dy=w[1]-(this.floor+1),dz=w[2]-A.z,yaw=Math.atan2(dx,dz)-A.yaw;return{yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw)),rise:Math.atan2(dy+.25,Math.hypot(dx,dz))};}
 private drawn(A:Actor){return A.i===this.v.seat?clamp(this.held/.38):A.pull;}
 move(A:Actor,p:Pose,_r:Runner){const d=this.dir(A),u=A.act==='throw'?A.since:9,v=archer(p,smooth(this.drawn(A)),u,d.yaw,d.rise);A.num.dx=v[0];A.num.dy=v[1];A.num.dz=v[2];}
 private arrow(c:string){return model(b=>{b.add(cyl(.007,.007,.6,6,0),'#e8d7b0',{at:[0,0,0]});b.add(new THREE.ConeGeometry(.016,.05,5),'#cfd6e2',{at:[0,.32,0],kind:'metal'});for(let i=0;i<3;i++)b.add(box(.045,.1,.004,.001),c,{at:[Math.cos(i*2.094)*.02,-.25,Math.sin(i*2.094)*.02],rot:[0,-i*2.094,0]});});}
 after(A:Actor,r:Runner,dt:number){
  if(A.i!==this.v.seat)this.pullOf(A,dt);const draw=Math.max(this.drawn(A),0),u=A.act==='throw'?A.since:9,up=draw>.05||u<.5,l=fist(A.c,'l'),f=fist(A.c,'r'),d:V3=up?[A.num.dx,A.num.dy,A.num.dz]:[.05,-.5,1];
  const bow=this.wield(A,'bow',()=>{const g=new THREE.Group(),c=this.v.color(A.i);g.add(model(b=>{b.add(tube([[0,-.07,-.5],[0,.035,-.36],[0,.055,-.12],[0,.03,0],[0,.055,.12],[0,.035,.36],[0,-.07,.5]],.016,6,30),'#a5653a',{kind:'gloss'});b.add(box(.035,.045,.15,.012),c,{at:[0,.03,0]});for(const s of[-1,1])b.add(ball(.02,0),'#ffd257',{at:[0,-.07,s*.5],kind:'metal'});}));const s=new THREE.Line(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(new Float32Array(9),3)),new THREE.LineBasicMaterial({color:'#fffaf0'}));s.name='string';s.frustumCulled=false;g.add(s);return g;},l,d);
  const s=bow.getObjectByName('string') as THREE.Line,pos=s.geometry.attributes.position as THREE.BufferAttribute,pull=draw>.15&&u>.1;bow.updateMatrix();const mid=pull?new THREE.Vector3(...f).applyMatrix4(bow.matrix.clone().invert()):new THREE.Vector3(0,-.07+(u<.3?Math.sin(u*90)*.02:0),0);pos.setXYZ(0,0,-.07,-.5);pos.setXYZ(1,mid.x,mid.y,mid.z);pos.setXYZ(2,0,-.07,.5);pos.needsUpdate=true;
  const a=this.wield(A,'arrow',()=>this.arrow(this.v.color(A.i)),[lerp(f[0],l[0],.55),lerp(f[1],l[1],.55),lerp(f[2],l[2],.55)],[l[0]-f[0],l[1]-f[1],l[2]-f[2]]);a.visible=pull&&r.attempts<5;
  const q=this.tool(A,'quiver',()=>model(b=>{b.add(cyl(.05,.042,.3,8),'#8a5a3c',{at:[0,0,0]});for(let i=0;i<4;i++)b.add(box(.04,.08,.005,.001),this.v.color(A.i),{at:[(i-1.5)*.018,.21,(i%2)*.02],rot:[0,i,0]});}));q.position.set(-.08,.98,-.15);q.rotation.set(-.1,0,.4);
 }
 did(A:Actor,r:Runner){if(r.act==='throw'){A.num.ex=r.lx;A.num.ey=r.ly;this.sfx('dart',A.i===this.v.seat?.4:.15,1.7);}}
 protected let(){if(!this.holding)return;const ok=this.held>.22;this.holding=false;const r=this.me,A=this.mine;if(!r||!A||!this.v.open||r.cool>0||r.loose||r.attempts>=5||!ok)return;this.v.send('aim',{x:A.aim.x,y:A.aim.y});this.jump('throw');}
 tick(dt:number,t:number){
  const b=bull(Math.max(0,this.v.clock)),w=this.world(b.x,b.y);this.target.position.set(w[0],w[1],w[2]);this.target.rotation.set(Math.sin(t*1.7)*.05,Math.sin(t*1.1)*.08,Math.cos(t*1.3)*.07);
  const wind=this.a.wind;this.flags.forEach((f,i)=>{f.rotation.y=wind>0?Math.sin(t*4+i)*.12:Math.PI+Math.sin(t*4+i)*.12;f.scale.x=.5+Math.abs(wind)/90;f.rotation.z=(wind>0?-1:1)*.35*(1-Math.abs(wind)/75)+Math.sin(t*6+i)*.05;});
  const end=(p:Piece):V3=>{const r=this.a.people[p.owner];return this.world(r.lx+wind,r.ly);};
  this.keep('arrow',this.a.pieces.filter(p=>p.type==='shot'),p=>p.owner+':'+this.a.people[p.owner].attempts,p=>{const o=this.arrow(this.v.color(p.owner));o.userData.from=this.actors[p.owner].c.hand('l').clone();return o;},(o,p)=>{const u=clamp((p.age+(this.v.live?clamp(this.v.clock-this.a.time,0,.1):0))/.5),a=o.userData.from as THREE.Vector3,e=end(p),lift=(u:number)=>Math.sin(u*Math.PI)*.16,x=(u:number)=>a.x+(e[0]-wind*.0092-a.x)*u+wind*.0092*u*u;o.position.set(x(u),lerp(a.y,e[1],u)+lift(u),lerp(a.z,e[2]+.28,u));const v=new THREE.Vector3(x(u+.05)-x(u),(e[1]-a.y)*.05+lift(u+.05)-lift(u),(e[2]-a.z)*.05).normalize();o.quaternion.setFromUnitVectors(Y,v);},(o,k)=>{const r=this.a.people[+k.split(':')[0]];if(!this.v.live)return;if(r?.note==='Miss'||r?.note==='+0'){this.drop(o,[0,.3,-1.5],{life:.9,spin:2});this.sfx('knock',.2,.8);return true;}this.target.attach(o);this.stuck.push({o,t:2.4});const n=+(r?.note??'').slice(1);this.sfx('dart',.9);if(n>=9){this.sfx('correct',.5);this.fx.sparks(o.getWorldPosition(new THREE.Vector3()),'#ffd257',22);}return true;});
  this.stuck=this.stuck.filter(s=>(s.t-=dt)>0||(s.o.removeFromParent(),false));
  const A=this.mine;this.dot.visible=this.v.live&&!!A&&this.v.open&&Math.abs(this.v.t.e.pointer.x)<=1;if(A&&this.dot.visible){const g=this.world(A.aim.x,A.aim.y);this.dot.position.set(g[0],g[1],g[2]+.3);this.dot.scale.setScalar(1.7-.7*clamp(this.held/.38));}
 }
 demo(t:number){const a=this.a;a.people.forEach((r,i)=>{const A=this.actors[i],u=(t+i*.7)%2.4,k=Math.floor((t+i*.7)/2.4),b=bull(Math.max(0,this.v.clock));A.aim={x:b.x,y:b.y};A.num.pull=A.pull=clamp(u/.9)*(u<1.5?1:0);if(u>1.5&&A.num.k!==k){A.num.k=k;r.act='throw';r.moves++;r.attempts=k%4;r.lx=b.x;r.ly=b.y;a.pieces=a.pieces.filter(p=>p.owner!==i);a.pieces.push({...piece('shot',0,0,i)});}});for(const p of a.pieces)p.age+=1/60;a.pieces=a.pieces.filter(p=>p.age<.5);}
 shot(){return this.cam([.85,2.1,5.2],[0,1.5,-2.2],42,2.6);}
 hint(){const r=this.me;return!r?'':r.attempts>=5?'Quiver empty':this.holding?'Lead the target, let go to loose':'Hold to draw · Wind pushes '+(this.a.wind>0?'right':'left');}
 score(r:Runner){return r.points+' · '+Math.max(0,5-r.attempts)+' left';}
}
// --- basketball ------------------------------------------------------------------------------
const RIM=2.05;
export class Hoops extends Range{
 private hoop!:THREE.Group;private net!:THREE.Object3D;private ring!:THREE.Mesh;private mark!:THREE.Group;private swish=9;
 protected world(x:number,_y:number):V3{return[(x-400)*.0088,RIM,this.far];}
 protected field(p:THREE.Vector3){return{x:400+p.x/.0088,y:123};}
 set(){
  this.line=1.9;this.gap=.9;this.far=-2.35;this.add(model(b=>{
   b.add(box(7.4,.06,6.6,.02),'#5b3a2c',{at:[0,.03,0]});for(let i=0;i<24;i++)b.add(box(.3,.012,6.5,.002),['#d99a5b','#cf8e50','#dfa265'][i%3],{at:[-3.45+i*.3,.058,0],kind:'gloss',jitter:.05});
   b.add(box(7.1,.004,.05,.001),'#fbf7ee',{at:[0,.066,1.45]});b.add(box(2.3,.003,2.6,.001),'#c9503f',{at:[0,.0655,-1.6],jitter:.02});b.add(torus(1.15,.022,4,40),'#fbf7ee',{at:[0,.066,-.3],rot:[Math.PI/2,0,0],scale:[1,1,.15]});
   for(const s of[-1,1])b.add(cyl(.05,.06,3,8),'#3a4466',{at:[s*3.3,1.5,this.far-.55]});b.add(box(6.8,.12,.12,.03),'#3a4466',{at:[0,2.95,this.far-.55]});b.add(box(6.5,.05,.05,.01),'#ffc15a',{at:[0,2.86,this.far-.48],kind:'metal'});
   for(let k=0;k<2;k++){b.add(box(7,.28,.4,.03),k?'#4b5a8a':'#3f4d78',{at:[0,.2+k*.28,this.far-.95-k*.4]});for(let i=0;i<14;i++){const x=-3.2+i*.49+(k%2)*.2,c=['#e4596a','#f2c14e','#56b6c2','#7bc67b','#f3efe6'][(i*3+k)%5];b.add(blob(.12,1,.06,i+k*30,1.2),c,{at:[x,.48+k*.28,this.far-.95-k*.4]});b.add(ball(.075,1),['#f3cfb3','#c18153','#7d4e2f','#e8b48f'][(i+k)%4],{at:[x,.68+k*.28,this.far-.95-k*.4]});}}
  }));
  const h=this.hoop=new THREE.Group();h.add(model(b=>{b.add(box(1.3,.86,.05,.02),'#f5f8ff',{at:[0,RIM+.32,-.36],kind:'gloss'});for(const[w,h2,x,y]of[[.5,.03,0,.42],[.5,.03,0,.08],[.03,.36,-.24,.25],[.03,.36,.24,.25]]as const)b.add(box(w,h2,.012,.002),'#e6503f',{at:[x,RIM+y,-.33]});b.add(box(1.36,.05,.07,.01),'#e6503f',{at:[0,RIM-.11,-.36]});b.add(box(.14,.06,.14,.01),'#e6503f',{at:[0,RIM,-.28]});b.add(torus(.22,.017,7,28),'#ff6a3c',{at:[0,RIM,0],rot:[Math.PI/2,0,0],kind:'gloss'});b.add(box(.08,.75,.06,.01),'#3a4466',{at:[0,RIM+.5,-.46]});}));
  this.net=model(b=>{for(let i=0;i<12;i++){const a=i/12*Math.PI*2,c=(i+1)/12*Math.PI*2,o=(i-1)/12*Math.PI*2;for(const e of[c,o])b.add(tube([[Math.cos(a)*.215,0,Math.sin(a)*.215],[Math.cos((a+e)/2)*.17,-.15,Math.sin((a+e)/2)*.17],[Math.cos(e)*.13,-.31,Math.sin(e)*.13]],.0045,3,4),'#ffffff');}});this.net.position.y=RIM-.01;h.add(this.net);this.add(h);
  this.ring=new THREE.Mesh(new THREE.RingGeometry(.84,1,40),new THREE.MeshBasicMaterial({transparent:true,depthTest:false,side:THREE.DoubleSide}));this.ring.renderOrder=14;this.add(this.ring);
  this.mark=new THREE.Group();const m=new THREE.Mesh(new THREE.RingGeometry(.2,.235,30),new THREE.MeshBasicMaterial({color:glow('#ffffff',1.4),transparent:true,depthTest:false,side:THREE.DoubleSide}));m.rotation.x=-Math.PI/2;m.renderOrder=13;m.raycast=()=>{};this.mark.add(m);this.add(this.mark);
  const s=sign('SHOOTOUT',1.9,.36,{fg:'#ffe9b0',bg:'#26305c'});s.position.set(0,3.28,this.far-.5);this.add(s);
 }
 where(A:Actor):Where{return{x:this.stand(A.i),z:this.line,yaw:Math.PI+Math.atan2(-(this.world(A.aim.x,0)[0]-this.stand(A.i)),this.line-this.far)*.7};}
 private load(A:Actor){return A.i===this.v.seat?this.cycle:A.pull;}
 /** Knees go down, and up again if you wait too long. */
 private get cycle(){const h=this.held;return h?clamp(h/.62)*(h>1.5?1-clamp((h-1.5)/.5)*.6:1):0;}
 move(A:Actor,p:Pose){jumpShot(p,smooth(this.load(A)),A.act==='throw'?A.since:9);}
 private orange(){return model(b=>{b.add(ball(.125,3),'#e8803a',{jitter:.05});for(const r of[[0,0,0],[Math.PI/2,0,0],[0,Math.PI/2,0]]as V3[])b.add(torus(.1245,.0045,4,26),'#3a241c',{rot:r});});}
 after(A:Actor,_r:Runner,dt:number){if(A.i!==this.v.seat)this.pullOf(A,dt);const o=this.tool(A,'ball',()=>this.orange()),u=A.act==='throw'?A.since:9;o.visible=u<.3||u>.95;const l=fist(A.c,'l'),f=fist(A.c,'r');o.position.set(u<.3?f[0]+.03:(l[0]+f[0])/2,(l[1]+f[1])/2+(u<.3?.1:.03),(l[2]+f[2])/2+.06);o.scale.setScalar(u>.95?clamp((u-.95)*8,.01,1):1);}
 protected let(){if(!this.holding)return;const h=this.held;this.holding=false;const r=this.me,A=this.mine;if(!r||!A||!this.v.open||r.cool>0||r.loose||h<.12)return;const off=h<.5?h-.5:h>1?h-1:0;this.v.send('aim',{x:A.aim.x,y:clamp(123-Math.sign(off)*Math.abs(off)*260,0,480)});this.jump('throw');}
 tick(dt:number,t:number){
  const hx=this.world(hoop(Math.max(0,this.v.clock)),0)[0];this.hoop.position.set(hx,0,this.far);this.swish+=dt;const s=Math.exp(-this.swish*4)*Math.sin(this.swish*16);this.net.scale.set(1-s*.25,1+s*.45,1-s*.25);
  const from=(p:Piece)=>this.actors[p.owner].c.hand('r').clone();
  this.keep('ball',this.a.pieces.filter(p=>p.type==='shot'),p=>p.owner+':'+this.a.people[p.owner].attempts,p=>{const o=this.orange();o.userData.from=from(p);return o;},(o,p)=>{const u=clamp(p.age+(this.v.live?clamp(this.v.clock-this.a.time,0,.1):0)),a=o.userData.from as THREE.Vector3,r=this.a.people[p.owner],e=this.world(r.lx,0),short=(r.ly-123)*.0052;o.position.set(lerp(a.x,e[0],u),lerp(a.y,RIM+.05,u)+Math.sin(u*Math.PI)*.95,lerp(a.z,this.far+short,u));o.rotation.x+=dt*7;},(o,k)=>{if(!this.v.live)return;const r=this.a.people[+k.split(':')[0]],c=o.position;if(r?.note.startsWith('+')){this.swish=0;this.sfx('cup',.8,.8);this.sfx('whoosh',.3,1.8);c.x=hx;c.z=this.far;this.drop(o,[0,-1.4,.15],{life:1.5,bounce:.65,spin:3});this.fx.burst([hx,RIM,this.far],{n:12,color:'#ffe08a',speed:.9,up:.8,size:.016,life:.6,glow:2});}else{this.sfx('cushion',.8,.8);this.drop(o,[(c.x-hx)*2+(Math.random()-.5),1.7,1.1+Math.random()*.7],{life:1.7,bounce:.65,spin:5});}return true;});
  const A=this.mine,on=this.v.live&&!!A&&this.v.open;this.mark.visible=on&&Math.abs(this.v.t.e.pointer.x)<=1;if(A){const w=this.world(A.aim.x,0);this.mark.position.set(w[0],RIM+.01,this.far);}
  const h=this.held;this.ring.visible=on&&h>0;if(A&&h){const c=A.c.hand('r');this.ring.position.set(A.x,c.y+.02,A.z);this.ring.quaternion.copy(this.v.t.e.camera.quaternion);this.ring.scale.setScalar(lerp(.62,.24,clamp(h/.62)));(this.ring.material as THREE.MeshBasicMaterial).color.set(h<.5?'#ffffff':h<=1?'#8dffae':'#ff8a75').multiplyScalar(1.4);}

 }
 demo(t:number){const a=this.a;a.people.forEach((r,i)=>{const A=this.actors[i],u=(t+i*.8)%2.6,k=Math.floor((t+i*.8)/2.6);A.num.pull=A.pull=u<.8?clamp(u/.6):0;if(u>.8&&A.num.k!==k){A.num.k=k;r.act='throw';r.moves++;r.attempts=k%5;r.lx=hoop(Math.max(0,this.v.clock)+1.3);r.ly=123;A.aim={x:r.lx,y:123};}if(u>1.1&&A.num.b!==k){A.num.b=k;a.pieces=a.pieces.filter(p=>p.owner!==i);a.pieces.push(piece('shot',0,0,i));}});for(const p of a.pieces)p.age+=1/60;a.pieces=a.pieces.filter(p=>p.age<1);}
 shot(){return this.cam([.75,2.15,5.1],[0,1.5,-1.6],42,2.6);}
 hint(){const r=this.me;return!r?'':r.streak>1?r.streak+' in a row! Keep going':this.holding?'Let go on green':'Point ahead of the hoop, hold, let go on green';}
}
const Y=new THREE.Vector3(0,1,0);
