import * as THREE from 'three';
import {BAT,PIN_ROW,PLATE,beat,piece,type Runner} from '../../../shared/arcade';
import {blob,box,ball,canvas,clamp,cyl,ease,FONT,glow,lathe,lerp,mix,model,part,smooth,taper,tone,torus,tube,type V3} from '../../core/kit';
import type {Pose} from '../../core/character';
import {bat,bowl,fist,hammer,mix3,span} from '../../core/sports';
import {Play,Throw,balls,type Actor,type Where} from './play';

/** Neighbours alternate right and left of me, so my own lane is always the middle one. */
const slot=(i:number,me:number,n:number)=>{if(me<0)return i-(n-1)/2;const k=(i-me+n)%n;return k%2?(k+1)/2:-k/2;};
export const sign=(text:string,w:number,h:number,o:{bg?:string;fg?:string;px?:number}={})=>{const px=o.px??180,map=canvas(Math.round(w*px),Math.round(h*px),(c,W,H)=>{if(o.bg){c.fillStyle=o.bg;c.fillRect(0,0,W,H);}let s=H*.72;c.font=`800 ${s}px ${FONT}`;while(c.measureText(text).width>W*.92){s*=.94;c.font=`800 ${s}px ${FONT}`;}c.fillStyle=o.fg??'#fff';c.textAlign='center';c.textBaseline='middle';c.fillText(text,W/2,H*.53);});const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map,transparent:!o.bg,toneMapped:false}));m.raycast=()=>{};return m;};
export const bowlingBall=(c:string)=>model(b=>{b.add(ball(.105,3),c,{kind:'gloss',jitter:.1});for(const [x,z] of[[0,.03],[-.022,-.006],[.022,-.006]])b.add(cyl(.011,.011,.006,8,0),'#14151c',{at:[x,.103,z],jitter:0});});

// --- bowling --------------------------------------------------------------------
const Z0=2.35,DZ=.0087,DX=.0028;
export class Bowling extends Throw{
 private gap=1.4;private balls:THREE.Object3D[]=[];private away=new Map<string,number>();private rack=-1;private struck:number[]=[];
 protected at(x:number,y:number):[number,number]{return[(y-240)*DX,Z0-(x-65)*DZ];}
 private lane(i:number){return slot(i,this.v.seat,this.a.people.length)*this.gap;}
 set(){
  const n=this.a.people.length;this.gap=Math.min(1.42,9.2/Math.max(1,n));this.floor=.09;
  const xs=this.a.people.map((_,i)=>this.lane(i)),L=Math.min(...xs)-this.gap/2,R=Math.max(...xs)+this.gap/2,W=R-L,mid=(L+R)/2,end=this.at(800,0)[1];
  this.add(model(b=>{
   b.add(box(W+.3,.09,2.1,.02),'#8a5f3e',{at:[mid,.045,3.36],jitter:.03});for(let i=0;i<Math.round(W/.3);i++)b.add(box(.27,.012,2.06,.003),i%2?'#c99562':'#bd8856',{at:[L+.15+i*.3,.088,3.36],jitter:.05});
   b.add(box(W+.3,.06,Z0-end+.2,.01),'#2b2536',{at:[mid,.03,(Z0+end)/2]});
   for(const x of xs){
    for(let k=0;k<9;k++)b.add(box(.116,.04,Z0-end,.002),k%2?'#e9bf86':'#dfb077',{at:[x+(k-4)*.118,.068,(Z0+end)/2],kind:'gloss',jitter:.03});
    for(const s of[-1,1]){b.add(box(.1,.02,Z0-end,.004),'#3b3550',{at:[x+s*.585,.052,(Z0+end)/2],kind:'gloss'});b.add(box(.045,.1,Z0-end+.02,.012),'#4f4470',{at:[x+s*.66,.05,(Z0+end)/2]});}
    b.add(box(1.06,.006,.03,.001),'#2b2536',{at:[x,.091,Z0-.02],jitter:0});
    for(let k=-3;k<4;k++)b.add(new THREE.ConeGeometry(.026,.13,3),'#a8552f',{at:[x+k*.13,.0895,Z0-1.35-(3-Math.abs(k))*.11],rot:[-Math.PI/2,0,0],scale:[1,1,.05],jitter:0});
    for(let k=-2;k<3;k++)b.add(cyl(.016,.016,.003,8,0),'#a8552f',{at:[x+k*.18,.09,Z0-.5],jitter:0});
   }
   // The pit and its hood.
   b.add(box(W+.3,2.1,.1,.02),'#241f33',{at:[mid,1.05,end-.35]});b.add(box(W+.36,.82,.5,.05),'#54407a',{at:[mid,1.22,end-.02]});b.add(box(W+.4,.05,.54,.02),'#ffc15a',{at:[mid,.82,end-.02],kind:'gloss'});b.add(box(W+.4,.05,.54,.02),'#ffc15a',{at:[mid,1.65,end-.02],kind:'gloss'});
   for(const x of[...xs.map(x=>x-this.gap/2),R])b.add(box(.12,.84,.6,.03),'#3b2f58',{at:[x,.42,end-.02]});
   for(let i=0;i<Math.round(W/.34);i++)b.add(ball(.032,1),i%2?glow('#ffd37a',1.7):glow('#ff7f8f',1.6),{at:[L+.17+i*.34,1.7,end+.22],kind:'glow'});
   // Ball returns stand between the lanes.
   for(const x of[...xs.map(x=>x-this.gap/2),R]){b.add(taper(.3,.62,.22,.5,.3,.05),'#3b2f58',{at:[x,.24,3.55]});b.add(box(.27,.03,.58,.012),'#ffc15a',{at:[x,.405,3.55],kind:'gloss'});}
  }));
  const s=sign('★  STRIKE ALLEY  ★',Math.min(W,3.6),.5,{fg:'#ffe9b0'});s.position.set(0,1.24,end+.245);this.add(s);
  for(const A of this.actors){const b=bowlingBall(this.v.color(A.i));this.balls[A.i]=b;this.add(b);}
  this.buildDots();this.reveal=.55;this.power=700;
 }
 where(A:Actor,_r:Runner):Where{const u=A.act==='throw'?A.since:9,run=u<1.5?smooth(span(u,.08,.5))-smooth(span(u,1.05,1.5)):0;return{x:this.lane(A.i)+.16,z:3.35-run*.72,yaw:Math.PI};}
 move(A:Actor,p:Pose,r:Runner,t:number){if(A.act!=='throw'||A.since>1.5)A.gait=0;const quiet=this.a.pieces.some(b=>b.type==='ball'&&b.owner===A.i)||r.attempts>=2||!!r.line;bowl(p,A.pull,A.act==='throw'?A.since:9,quiet?1:0);if(quiet&&A.since>1.5)p.head[1]+=Math.sin(t*.7)*.1;}
 after(A:Actor,r:Runner,dt:number){
  this.pullOf(A,dt);const o=this.balls[A.i],roll=this.a.pieces.find(b=>b.type==='ball'&&b.owner===A.i),x0=this.lane(A.i);if(!o)return;
  if(roll){const q=this.ahead(roll),[x,z]=this.at(q.x,q.y),gut=Math.abs(x)>.53;const was=o.position.z;o.visible=true;o.position.set(x0+clamp(x,-.585,.585),gut?.15:.195,z);o.rotation.x-=Math.abs(was-z)/.105;if(!A.num.roll)this.sfx('slide',.5,.4);A.num.roll=1;return;}
  if(A.num.roll){A.num.roll=0;A.num.back=this.t;}
  const held=A.act==='throw'&&A.since<.5||!r.line&&r.attempts<2;o.visible=held&&this.t-(A.num.back??-9)>.5;
  if(o.visible){const h=A.c.hand('r');o.position.copy(h);o.position.y-=.05;}
 }
 protected can(r:Runner){return r.attempts<2&&!r.line&&!this.a.pieces.some(b=>b.type==='ball'&&b.owner===this.v.seat);}
 protected steer(dx:number,dy:number){const size=Math.min(innerHeight,900)*.32;return Math.atan(-dx/size*.16)*(dy<0?.6:1);}
 protected sway(held:number){return Math.sin(held*2.3+.7)*.02+Math.sin(held*5.1)*.006;}
 protected target(r:Runner){const a=this.angle+this.sway(this.heldFor),d=180+520*this.pull;return{x:r.x+Math.cos(a)*d,y:240+Math.sin(a)*d};}
 protected path(r:Runner,g:{x:number;y:number}):[number,number][]{const out:[number,number][]=[];for(let i=0;i<=40;i++){const x=r.x+(560-r.x)*i/40,y=240+(g.y-240)*(x-r.x)/(g.x-r.x);if(Math.abs(y-240)>195)break;out.push(this.at(x,y));}return out;}
 private pin(){return model(b=>b.add(lathe([[0,0],[.028,0],[.05,.075],[.042,.14],[.021,.2],[.028,.235],[.022,.262],[0,.272]],10),'#fbf7ee',{kind:'gloss',jitter:.02}).add(torus(.0235,.006,4,12),'#d8404a',{at:[0,.192,0],rot:[Math.PI/2,0,0]}).add(torus(.026,.005,4,12),'#d8404a',{at:[0,.176,0],rot:[Math.PI/2,0,0]}));}
 tick(dt:number){
  this.aiming(dt);if(this.rack!==this.a.serial){this.rack=this.a.serial;this.away.clear();}
  const pins=balls(this.a,'pin'),key=(p:{owner:number;x:number;y:number})=>p.owner+':'+p.x+':'+p.y+':'+this.a.serial;
  this.keep('pin',pins,key,()=>this.pin(),(o,p,fresh)=>{if(!fresh)return;const[x,z]=this.at(p.x,p.y);o.position.set(this.lane(p.owner)+x,.09,z);},(o,k)=>{
   if(!k.endsWith(':'+this.a.serial))return;const[own,px,py]=k.split(':').map(Number),b=this.a.pieces.find(q=>q.type==='ball'&&q.owner===own),wait=b?clamp((px-this.ahead(b).x-20)/Math.max(200,b.vx),0,.4):.03*((px-555)/PIN_ROW),side=Math.sign(py-(b?.y??240))||(Math.random()-.5),hit=()=>{this.drop(o,[side*(.5+Math.random())*.7,1.2+Math.random()*1.3,-1.6-Math.random()*1.2],{life:1.3,spin:13});const now=performance.now();if(now-(this.struck[own]??0)>90){this.struck[own]=now;this.sfx('clack',.9,.55);if(px===555)this.sfx('dice',.8,.7);}};
   if(!this.v.live||wait<.02)hit();else this.v.t.e.after(wait*1000,hit);return true;});
 }
 did(A:Actor,r:Runner){if(r.act==='throw'&&A.i!==this.v.seat)this.sfx('whoosh',.12,.6);}
 demo(t:number){this.a.people.forEach((r,i)=>{const u=(t+i*1.3)%5.2,k=Math.floor((t+i*1.3)/5.2);if(this.actors[i].num.k!==k&&u>1.6){this.actors[i].num.k=k;r.act='throw';r.moves++;}this.actors[i].pull=u<1.6?clamp(u/1.3):0;this.a.pieces=this.a.pieces.filter(b=>!(b.type==='ball'&&b.owner===i));const s=u-2.1;if(s>0&&s<1.35)this.a.pieces.push({...piece('ball',65+s*520,246,i)});if(s>1.05&&s<1.2)this.a.pieces=this.a.pieces.filter(b=>b.type!=='pin'||b.owner!==i);if(u<.2&&!this.a.pieces.some(b=>b.type==='pin'&&b.owner===i))for(let row=0;row<4;row++)for(let q=0;q<=row;q++)this.a.pieces.push(piece('pin',555+row*PIN_ROW,240+(q-row/2)*52,i));});}
 shot(){return this.cam([-.62,2.15,5.75],[.08,.5,-.9],40);}
 hint(){const r=this.me;if(!r)return'';if(r.line)return'Ten down. Enjoy it.';if(r.attempts>=2)return'Frame done';if(!this.can(r)||r.loose||r.cool>0)return'Rolling…';return this.holding?'Lean to aim, let go to roll':r.attempts?'One more roll for the spare':'Press, pull back, let go';}
}

// --- home run derby ------------------------------------------------------------------
const HOME=2.1,MACHINE=-2.9,HIT:V3=[.05,.9,.82];
export class Derby extends Play{
 private gap=1.9;private ring!:THREE.Mesh;private arms:THREE.Object3D[]=[];private lamps:THREE.Mesh[]=[];private heard9=-1;
 private lane(i:number){return slot(i,this.v.seat,this.a.people.length)*this.gap;}
 set(){
  const n=this.a.people.length;this.gap=Math.min(1.9,9.4/n);this.floor=.06;const xs=this.a.people.map((_,i)=>this.lane(i)),L=Math.min(...xs)-this.gap/2,R=Math.max(...xs)+this.gap/2,W=Math.max(R-L,6.4),mid=(L+R)/2;
  this.add(model(b=>{
   b.add(box(W+.6,.06,8,.02),'#5fa04e',{at:[mid,.03,-.2],jitter:.03});for(let i=0;i<8;i++)if(i%2)b.add(box(W+.58,.004,1,.001),'#70b25c',{at:[mid,.062,-3.7+i],jitter:.04});
   for(const x of xs){
    b.add(cyl(.72,.72,.012,22,.003),'#c98f5a',{at:[x,.064,HOME-.05],jitter:.05});b.add(box(.2,.014,.16,.003),'#fbf7ee',{at:[x,.075,HOME-.02]});b.add(new THREE.ConeGeometry(.142,.014,3),'#fbf7ee',{at:[x,.075,HOME+.1],rot:[0,Math.PI,0]});
    for(const s of[-1,1]){b.add(box(.015,.006,.72,.001),'#fbf7ee',{at:[x+s*.22-(s<0?.0:0),.072,HOME],jitter:0});}
    // Pitching machine.
    b.add(box(.34,.34,.4,.05),'#2f4a7a',{at:[x,.42,MACHINE-.1]});for(const s of[-1,1])b.add(cyl(.02,.025,.4,6),'#8f97a8',{at:[x+s*.14,.2,MACHINE],rot:[0,0,s*.25]});b.add(cyl(.14,.14,.05,14),'#e8b23e',{at:[x-.19,.66,MACHINE],rot:[0,0,Math.PI/2],kind:'gloss'});b.add(cyl(.14,.14,.05,14),'#e8b23e',{at:[x+.19,.66,MACHINE],rot:[0,0,Math.PI/2],kind:'gloss'});
   }
   // Cage posts with a light net between neighbours.
   for(const x of[L,...xs.map(x=>x+this.gap/2)]){for(const z of[3.2,1.3])b.add(cyl(.022,.026,1.5,7),'#d8dde6',{at:[x,.8,z],kind:'metal'});b.add(cyl(.016,.016,1.9,6),'#d8dde6',{at:[x,1.53,2.25],rot:[Math.PI/2,0,0],kind:'metal'});for(let k=0;k<9;k++)b.add(box(.005,1.45,.005,.001),'#eef1f6',{at:[x,.8,1.4+k*.21]});for(let k=0;k<7;k++)b.add(box(.005,.005,1.9,.001),'#eef1f6',{at:[x,.2+k*.21,2.25]});}
   // Outfield wall and bleachers.
   b.add(box(W+.6,.72,.12,.02),'#2f7a5c',{at:[mid,.4,-3.95]});b.add(box(W+.62,.05,.16,.02),'#ffd257',{at:[mid,.78,-3.95],kind:'gloss'});
   for(let k=0;k<3;k++)b.add(box(W+.4,.24,.34,.02),k%2?'#7d6a8a':'#6c5a7c',{at:[mid,.5+k*.24,-4.3-k*.32]});
   const c=['#e4596a','#56b6c2','#f2c14e','#7bc67b','#9d7be0','#f3efe6'];for(let k=0;k<3;k++)for(let i=0;i<Math.round(W/.36);i++){const x=mid-W/2+.25+i*.36+(k%2)*.16,y=.74+k*.24,z=-4.3-k*.32;b.add(blob(.1,1,.06,i+k*40,1.15),c[(i*7+k*3)%6],{at:[x,y+.06,z]});b.add(ball(.068,1),['#f3cfb3','#c18153','#7d4e2f','#e8b48f'][(i+k)%4],{at:[x,y+.23,z]});}
   for(const s of[-1,1]){b.add(cyl(.04,.05,3.1,8),'#8f97a8',{at:[mid+s*(W/2-.1),1.55,-4.15],kind:'metal'});b.add(box(.72,.42,.08,.03),'#3a4152',{at:[mid+s*(W/2-.1),3.1,-4.1]});for(let i=0;i<6;i++)b.add(ball(.062,1),glow('#fff3cf',2.1),{at:[mid+s*(W/2-.1)+(i%3-1)*.21,3.2-Math.floor(i/3)*.19,-4.04],kind:'glow'});}
  }));
  const s=sign('HOME RUN ALLEY',3,.44,{fg:'#ffe9b0'});s.position.set(mid,.42,-3.88);this.add(s);
  for(const x of xs){const lamp=part(ball(.045,1),'#ffffff',{kind:'glow',at:[x,.82,MACHINE-.02]});lamp.material=new THREE.MeshBasicMaterial({color:'#333'});this.lamps.push(lamp);const arm=model(b=>{b.add(box(.05,.05,.34,.015),'#cfd6e2',{at:[0,0,-.17],kind:'metal'});b.add(torus(.05,.014,5,12),'#e4596a',{at:[0,0,-.36],rot:[Math.PI/2,0,0]});});arm.position.set(x,.66,MACHINE);this.arms.push(arm);this.add(lamp,arm);}
  this.ring=new THREE.Mesh(new THREE.RingGeometry(.9,1,40),new THREE.MeshBasicMaterial({transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide}));this.ring.renderOrder=12;this.ring.visible=false;this.add(this.ring);
 }
 /** Feet beside the plate, left shoulder to the machine. */
 where(A:Actor):Where{return{x:this.lane(A.i)-HIT[2],z:HOME+HIT[0],yaw:Math.PI/2};}
 private spot(i:number):V3{return[this.lane(i),this.floor+HIT[1]*.98,HOME];}
 move(A:Actor,p:Pose,_r:Runner,t:number){const d=bat(p,t,A.act==='swing'?A.since:9);A.num.dx=d[0];A.num.dy=d[1];A.num.dz=d[2];}
 after(A:Actor){const l=fist(A.c,'l'),r=fist(A.c,'r');this.wield(A,'bat',()=>model(b=>{b.add(lathe([[0,0],[.022,0],[.022,.018],[.013,.03],[.014,.26],[.028,.46],[.033,.6],[.026,.7],[0,.715]],10),'#d9a566',{at:[0,-.09,0],kind:'gloss'});b.add(cyl(.0155,.0155,.2,8),tone(this.v.color(A.i),-.05),{at:[0,.03,0]});}),mix3(l,r,.5),[A.num.dx??0,A.num.dy??1,A.num.dz??0],1);}
 private baseball(){return model(b=>{b.add(ball(.042,2),'#fbf7ee',{jitter:.01});for(const s of[-1,1])b.add(torus(.034,.0035,4,14),'#d8404a',{at:[s*.018,0,0],rot:[0,Math.PI/2,0]});});}
 tick(){
  const c=Math.max(0,this.v.clock),k=Math.floor(c/3),u=c%3,on=k<5&&this.v.clock>0&&this.a.phase==='play',flying=this.a.people.map((r,i)=>({r,i})).filter(({r})=>on&&u>1.15&&u<2.55&&!(r.line===k+1&&r.note!=='Miss'&&u>=Math.min(PLATE,2.2)));
  this.keep('pitch',flying,f=>String(f.i),()=>this.baseball(),(o,f)=>{const s=this.spot(f.i),q=(u-1.15)/(PLATE-1.15);o.position.set(s[0],lerp(.72,s[1],q)+Math.sin(clamp(q)*Math.PI)*.22,lerp(MACHINE+.1,s[2],q));o.rotation.x+=.4;});
  this.keep('hit',balls(this.a,'hit'),b=>b.owner+':'+this.a.people[b.owner]?.line,()=>this.baseball(),(o,b)=>{const age=b.age+(this.v.live?clamp(this.v.clock-this.a.time,0,.1):0),s=this.spot(b.owner),big=b.vx>400,side=((this.a.people[b.owner]?.line??0)*37+b.owner*13)%10/10-.5;o.visible=age>0;if(!o.visible)return;if(big)o.position.set(s[0]+side*1.5*age,s[1]+4.1*age-2.3*age*age,s[2]-6.4*age);else o.position.set(s[0]+side*1.4*age,Math.max(.1,Math.abs(s[1]*Math.cos(age*5.5))*Math.exp(-age*1.6)),s[2]-4.4*age*(1-age*.22));});
  this.lamps.forEach((l,i)=>{const warm=on&&u>.7&&u<1.2;(l.material as THREE.MeshBasicMaterial).color.set(warm?'#ff5b4a':'#3a3340').multiplyScalar(warm?2.4:1);this.arms[i].rotation.x=u<1.15?lerp(.5,-1.1,smooth(span(u,.3,1))):lerp(-1.1,1.5,ease.out(span(u,1.13,1.25)));});
  if(on&&u>1.15&&this.heard9!==k){this.heard9=k;this.sfx('pop',.35,.8);}
  const r=this.me,see=!!r&&this.v.live&&on&&u>1.15&&u<PLATE+.18&&r.line!==k+1,left=PLATE-BAT-u;this.ring.visible=see;if(see){const s=this.spot(this.v.seat);this.ring.position.set(...s);this.ring.quaternion.copy(this.v.t.e.camera.quaternion);this.ring.scale.setScalar(.1+Math.max(0,left)*.62);(this.ring.material as THREE.MeshBasicMaterial).color.set(Math.abs(left)<.155?'#9dffb8':Math.abs(left)<.35?'#ffe08a':'#ffffff').multiplyScalar(1.4);}
 }
 did(A:Actor,r:Runner){if(r.act!=='swing'||!this.v.live)return;const s=new THREE.Vector3(...this.spot(A.i));if(r.note==='Home run!'){this.sfx('cue',1,.6);this.sfx('cheer',.8);this.fx.sparks(s,'#ffe08a',26);if(A.i===this.v.seat)this.v.t.e.shake(.05);this.v.t.e.after(800,()=>this.fx.confetti([s.x,1.6,-3.9],40));}else if(r.note==='Single')this.sfx('cue',.7,.9);else this.sfx('whoosh',.35,1.2);}
 private swing(){const r=this.me;if(!r||!this.v.open||r.cool>0||r.attempts>=5)return;this.v.send('act');this.jump('swing');this.sfx('whoosh',.3,1.1);}
 down(){this.swing();return{};}
 key(k:string,down:boolean,e:KeyboardEvent){if(k===' '){if(down&&!e.repeat)this.swing();return true;}}
 demo(t:number){this.a.people.forEach((r,i)=>{const k=Math.floor((t+.15)/3);if((t%3)>PLATE-BAT&&this.actors[i].num.k!==k){this.actors[i].num.k=k;r.act='swing';r.moves++;r.line=(k%5)+1;r.note='Home run!';this.a.pieces.push({...piece('hit',0,0,i),age:-BAT,vx:540});}});for(const b of this.a.pieces)b.age+=1/60;this.a.pieces=this.a.pieces.filter(b=>b.age<1.6);}
 shot(){return this.v.t.e.portrait?this.cam([.3,2.15,5.4],[-.2,.95,-.6],42):this.cam([1.35,1.95,5.5],[.15,.85,-.6],42);}
 hint(){const r=this.me;return!r?'':r.attempts>=5?'That was your last pitch':'Click when the ring closes on the plate';}
 score(r:Runner){return r.points+' · '+r.attempts+'/5';}
}

// --- bridge builders --------------------------------------------------------------------
const TOP=.95,EDGE=2.15,PLANK=.155;
export class Bridges extends Play{
 private gap=1.25;private planks:THREE.Object3D[][]=[];private mark!:THREE.Mesh;private nail!:THREE.Object3D;private bombs:{o:THREE.Object3D;from:THREE.Vector3;to:number;u:number}[]=[];
 private lane(i:number){return slot(i,this.v.seat,this.a.people.length)*this.gap;}
 private tip(i:number){return EDGE-(this.a.people[i]?.line??0)*PLANK;}
 set(){
  const n=this.a.people.length,far=EDGE-30*PLANK;this.gap=Math.min(1.25,8.8/n);this.floor=TOP;const xs=this.a.people.map((_,i)=>this.lane(i)),L=Math.min(...xs)-.75,R=Math.max(...xs)+.75,W=Math.max(R-L,5.4),mid=(L+R)/2;
  const cliff=(b:Parameters<Parameters<typeof model>[0]>[0],z:number,d:number,seed:number)=>{const e=z>0?-1:1;b.add(box(W+.5,TOP-.1,d,.1,2),'#8c6a58',{at:[mid,(TOP-.1)/2,z],jitter:.1});b.add(box(W+.54,.12,d+.06,.05),'#6fae5a',{at:[mid,TOP-.06,z],jitter:.08});for(let i=0;i<Math.round(W/.5);i++){const x=mid-W/2+.25+i*.5,s=.16+((i*seed)%5)*.035;b.add(blob(s,1,.25,i*seed+1,1.5),i%3?'#7a5a4c':'#9a7664',{at:[x,.25+((i*3+seed)%4)*.14,z+e*(d/2+.02)]});}};
  this.add(model(b=>{cliff(b,EDGE+1,2,3);cliff(b,far-.75,1.5,5);
   b.add(box(W+.5,.03,EDGE-far,.005),'#3f8fc0',{at:[mid,.03,(EDGE+far)/2],kind:'gloss',jitter:.05});for(let i=0;i<22;i++)b.add(blob(.12+(i%4)*.03,0,.3,i+3,.4),i%2?'#8fd0ea':'#7c6a66',{at:[mid-W/2+(i*1.37%W),.05,far+.4+(i*.83%(EDGE-far-.8))]});
   for(let i=0;i<9;i++){const x=mid-W/2+.2+i*W/8.5,z=i%2?EDGE+1.75:far-1.1;b.add(cyl(.03,.045,.3,6),'#6d4a34',{at:[x,TOP+.13,z]});b.add(new THREE.ConeGeometry(.22,.5,7),'#3f8a58',{at:[x,TOP+.45,z]});b.add(new THREE.ConeGeometry(.16,.38,7),'#54a368',{at:[x,TOP+.68,z]});}
   for(const x of xs){for(const s of[-1,1])for(const z of[EDGE+.03,far-.03])b.add(cyl(.03,.038,.5,7),'#7a5338',{at:[x+s*.3,TOP+.22,z]});for(const s of[-1,1])b.add(tube([[x+s*.3,TOP+.4,EDGE],[x+s*.3,TOP+.16,(EDGE+far)/2],[x+s*.3,TOP+.4,far]],.011,5,24),'#d9b98a');b.add(box(.02,.6,.02,.004),'#f3efe6',{at:[x+.3,TOP+.6,far-.03]});}
  }));
  xs.forEach((x,i)=>{const c=this.v.color(i),f=part(box(.3,.17,.01,.003),c,{at:[x+.46,TOP+.8,far-.03]});this.add(f);this.planks[i]=Array.from({length:30},(_,k)=>{const o=model(b=>{b.add(box(.56,.035,PLANK-.018,.008),mix(k%2?'#c9955e':'#b98450',c,.12),{jitter:.09,seed:k*9+i});for(const s of[-1,1])b.add(cyl(.011,.011,.008,6,0),'#5a5f6c',{at:[s*.23,.02,0],kind:'metal'});});o.position.set(x,TOP-.02,EDGE-(k+.5)*PLANK);o.visible=false;this.add(o);return o;});});
  this.mark=new THREE.Mesh(new THREE.RingGeometry(.86,1,36),new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,depthTest:false}));this.mark.rotation.x=-Math.PI/2;this.mark.renderOrder=9;this.nail=model(b=>{b.add(cyl(.02,.02,.012,8,.002),'#dfe4ee',{at:[0,.05,0],kind:'metal'});b.add(cyl(.006,.004,.06,6),'#dfe4ee',{at:[0,.02,0],kind:'metal'});});this.add(this.mark,this.nail);
 }
 where(A:Actor,r:Runner):Where{return{x:this.lane(A.i)-.06,z:EDGE-r.line*PLANK+.66,yaw:Math.PI,speed:2.6};}
 move(A:Actor,p:Pose,r:Runner,t:number){const d=hammer(p,t,A.act==='hurt'?9:A.since,A.act,r.guard>0);A.num.dx=d[0];A.num.dy=d[1];A.num.dz=d[2];}
 after(A:Actor,r:Runner){
  const o=this.wield(A,'hammer',()=>model(b=>{b.add(cyl(.013,.016,.34,7),'#a8714a',{at:[0,.1,0]});b.add(box(.075,.075,.15,.014),'#8b94a5',{at:[0,.28,0],kind:'metal'});}),fist(A.c,'r'),[A.num.dx??0,A.num.dy??1,A.num.dz??0]);o.visible=r.guard<=0&&!(A.act==='bomb'&&A.since<.8);
  const s=this.tool(A,'shield',()=>model(b=>{b.add(cyl(.4,.42,.05,16,.015),mix(this.v.color(A.i),'#8a5f3e',.45));b.add(torus(.4,.028,6,20),'#cfd6e2',{rot:[Math.PI/2,0,0],kind:'metal'});b.add(ball(.08,1),'#cfd6e2',{at:[0,.03,0],kind:'metal'});}));s.visible=r.guard>0;s.position.set(0,1.42,.1);s.rotation.set(-.15,0,0);
  const b=this.tool(A,'bomb',()=>this.bomb());b.visible=A.act==='bomb'&&A.since<.28;if(b.visible)b.position.set(...fist(A.c,'r'));
 }
 private bomb(){return model(b=>{b.add(ball(.1,2),'#272a35',{kind:'gloss'});b.add(cyl(.03,.03,.03,8),'#565d70',{at:[0,.1,0]});b.add(tube([[0,.11,0],[.02,.16,0],[.06,.17,.01]],.007,4),'#d9b98a');b.add(ball(.02,0),glow('#ffb347',3),{at:[.065,.175,.01],kind:'glow'});});}
 did(A:Actor,r:Runner){
  if(r.act==='hammer'){const x=this.lane(A.i),z=this.tip(A.i);this.sfx('knock',A.i===this.v.seat?.5:.15,1.5);if(this.v.live)this.fx.burst([x,TOP+.05,z],{n:r.note==='+3'?14:5,color:r.note==='+3'?'#ffd257':'#d9b98a',speed:.7,up:1.3,size:.014,life:.5,glow:r.note==='+3'?2:0});}
  if(r.act==='bomb'){const to=r.lx;this.sfx('fuse',.6);this.v.t.e.after(280,()=>{if(!A.c||!this.v.live)return;const o=this.bomb();this.add(o);this.bombs.push({o,from:A.c.hand('r'),to,u:0});});}
  if(r.act==='guard')this.sfx('inflate',.3,1.4);
 }
 tick(dt:number,t:number){
  this.a.people.forEach((r,i)=>{const list=this.planks[i];if(!list)return;list.forEach((o,k)=>{const on=k<r.line;if(on===o.visible)return;if(on){o.visible=true;o.scale.setScalar(1);const y=TOP-.02;if(this.v.live)this.v.t.e.tween(160,q=>o.position.y=y+.25*(1-q));}else{o.visible=false;if(this.v.live){const c=o.clone();c.traverse(m=>{const g=(m as THREE.Mesh).geometry;if(g)(m as THREE.Mesh).geometry=g.clone();});c.visible=true;this.add(c);this.drop(c,[(Math.random()-.5)*1.4,1.6,(Math.random()-.5)],{floor:-.4,life:1.1});}}});});
  this.bombs=this.bombs.filter(b=>{b.u+=dt/.32;const to=new THREE.Vector3(this.lane(b.to),TOP+(this.a.people[b.to]?.guard>0?1.4:.1),this.tip(b.to)+.15);b.o.position.lerpVectors(b.from,to,clamp(b.u));b.o.position.y+=Math.sin(clamp(b.u)*Math.PI)*.9;b.o.rotation.x+=dt*9;if(b.u<1)return true;this.fx.burst(to,{n:30,color:['#ffb347','#ff6b4a','#4a4552'],speed:1.8,up:1.1,size:.035,life:.7});this.fx.ring([to.x,to.y,to.z],'#ffb347',.8);this.sfx('explode',.5,1.2);if(b.to===this.v.seat)this.v.t.e.shake(.07);b.o.removeFromParent();return false;});
  const r=this.me,see=!!r&&this.v.live&&this.v.open&&r.guard<=0;this.mark.visible=this.nail.visible=see;if(see){const off=Math.abs(beat(this.v.clock)-.5),hot=off<.12;this.mark.position.set(this.lane(this.v.seat)-.02,TOP+.03,this.tip(this.v.seat)-.05);this.nail.position.copy(this.mark.position);this.mark.scale.setScalar(.055+off*.55);(this.mark.material as THREE.MeshBasicMaterial).color.set(hot?'#ffd257':'#ffffff').multiplyScalar(hot?2:1.1);}
  void t;
 }
 private hit(){const r=this.me;if(!r||!this.v.open||r.cool>0||r.loose)return;this.v.send('act');this.jump('hammer');}
 private special(key:'alt'|'guard',to=-1){const r=this.me;if(!r||!this.v.open||r.power>0)return;this.v.send(key,to<0?{}:{x:to});this.jump(key==='alt'?'bomb':'guard');}
 down(){if(!this.me)return{};if(this.onMe()){this.special('guard');return{};}const p=this.pointer(TOP);if(p&&p.z<EDGE+.9){let best=0,d=9;this.a.people.forEach((_r,i)=>{const e=Math.abs(p.x-this.lane(i));if(e<d){d=e;best=i;}});if(d<.45&&best!==this.v.seat){this.special('alt',best);return{};}}this.hit();return{};}
 menu(){this.special('guard');return true;}
 key(k:string,down:boolean,e:KeyboardEvent){if(!down||e.repeat)return k===' '||undefined;if(k===' '){this.hit();return true;}if(k==='shift'||k==='f'){this.special('guard');return true;}if(k==='b'){this.special('alt');return true;}}
 demo(t:number){this.a.people.forEach((r,i)=>{const u=t*(1.1+i*.17),k=Math.floor(u);if(this.actors[i].num.k!==k){this.actors[i].num.k=k;r.act='hammer';r.moves++;r.line=(k+i*6)%31;}});}
 shot(){return this.cam([.9,3.5,5.6],[0,.75,-.1],42);}
 hint(){const r=this.me;return!r?'':r.guard>0?'Shield up':r.power>0?'Click to hammer · Gold lays three':'Click to hammer · Gold lays three · Click a rival bridge to bomb · Click yourself to shield';}
 score(r:Runner){return r.line+'/30';}
}
