import * as THREE from 'three';
import {hole,obstacles,type Piece,type Runner} from '../../../shared/arcade';
import {blob,box,ball,clamp,cyl,damp,glow,lathe,lerp,mix,model,smooth,tone,torus,tube,type Batch,type V3} from '../../core/kit';
import type {Pose} from '../../core/character';
import {broom,disc,fist,GOLF_BALL,putt,slideStone,span} from '../../core/sports';
import type {Drag} from '../../core/engine';
import {Throw,balls,type Actor,type Where} from './play';

const S=.0092,NEAR=3.35;
/** Golf, disc golf and curling are all one long field played away from the camera. */
abstract class Green extends Throw{
 protected at(x:number,y:number):[number,number]{return[(y-240)*S,NEAR-x*S];}
 protected rolling(i:number){return this.a.pieces.find(b=>b.type==='ball'&&b.owner===i&&(b.vx||b.vy));}
 protected can(r:Runner){return r.attempts<(this.game==='curling'?2:6)&&!r.line&&!this.rolling(this.v.seat);}
 /** World direction a body is aiming in, as [x,z]. */
 protected facing(A:Actor,r:Runner):[number,number]{const mine=A.i===this.v.seat;if(mine&&!this.holding&&!(A.act==='throw'&&A.since<1.4)){const h=this.goal(r);return this.unit(h.x-r.x,h.y-r.y);}if(mine&&this.holding){return this.unit(Math.cos(this.angle),Math.sin(this.angle));}if(A.act==='throw'&&A.since<1.4)return A.num.ax!==undefined?[A.num.ax,A.num.az]:[0,-1];if(this.t-A.aimed<2)return this.unit(A.aim.x-r.x,A.aim.y-r.y);const h=this.goal(r);return this.unit(h.x-r.x,h.y-r.y);}
 private unit(dx:number,dy:number):[number,number]{const d=Math.hypot(dx,dy)||1;return[dy/d,-dx/d];}
 /** My ball and the first stretch of its way stay in view. */
 protected focus(){const r=this.me;if(!r||r.line)return[];const b=this.rolling(this.v.seat)??r,way=this.holding?this.angle:this.rest(r),far=b===r?[0,60,130,210,300]:[0];return far.map(d=>{const[x,z]=this.at(b.x+Math.cos(way)*d,b.y+Math.sin(way)*d);return new THREE.Vector3(x,this.floor+.06,z);});}
 protected goal(_r:Runner):{x:number;y:number}{return hole(this.a.round);}
 protected rest(r:Runner){const h=this.goal(r);return Math.atan2(h.y-r.y,h.x-r.x);}
 did(A:Actor,r:Runner){if(r.act==='throw'){const d=this.unit(r.lx-r.x,r.ly-r.y);A.num.ax=d[0];A.num.az=d[1];A.num.pull=A.pull;this.launch(A);}}
 protected launch(_A:Actor){}
 protected thrown(){const r=this.me,A=this.mine;if(r&&A){const g=this.target(r),d=this.unit(g.x-r.x,g.y-r.y);A.num.ax=d[0];A.num.az=d[1];}}
 shot(){return this.cam([.5,4.5,6.2],[.05,.1,-.35],42);}
 wide(){return this.cam([0,7.6,4.6],[0,0,-.3],42);}
}
const turf=(b:Batch,base:string,hi:string,edge:string,trim:string)=>{
 const L=800*S,W=480*S,z=NEAR-L/2;b.add(box(W+.5,.1,L+.5,.05),edge,{at:[0,.05,z],jitter:.06});b.add(box(W,.03,L,.004),base,{at:[0,.1,z],jitter:.02});
 for(let i=0;i<16;i++)if(i%2)b.add(box(W-.01,.004,L/16,.0005),hi,{at:[0,.117,NEAR-(i+.5)*L/16],jitter:.02});
 for(const s of[-1,1]){b.add(box(.13,.16,L+.4,.03),trim,{at:[s*(W/2+.065),.16,z],jitter:.05});b.add(box(W+.39,.16,.13,.03),trim,{at:[0,.16,z+s*(L/2+.065)],jitter:.05});}
};
const flower=(b:Batch,at:V3,c:string)=>{b.add(cyl(.006,.008,.1,4),'#4a8a4a',{at:[at[0],at[1]+.05,at[2]]});b.add(blob(.032,0,.2,at[0]*9|0,.7),c,{at:[at[0],at[1]+.11,at[2]]});b.add(ball(.013,0),'#ffe08a',{at:[at[0],at[1]+.13,at[2]]});};

// --- mini golf -------------------------------------------------------------------
export class Golf extends Green{
 private flag!:THREE.Group;private cloth!:THREE.Object3D;private course=0;private rocks=new THREE.Group();
 set(){
  this.floor=.118;this.add(model(b=>{turf(b,'#58a954','#66b861','#7d5a41','#c48a5a');
   const r=(i:number,m:number)=>((i*7919)%997)/997*m;for(let i=0;i<26;i++){const side=i%2?1:-1;flower(b,[side*(2.33+r(i,.12)),.1,3.3-r(i+40,7.2)],['#ff8fa3','#ffd257','#b79bff','#ffffff'][i%4]);}
  }),this.rocks);
  this.flag=new THREE.Group();this.flag.add(model(b=>{b.add(cyl(.115,.115,.006,24,0),'#1c2a22',{at:[0,.004,0],jitter:0});b.add(torus(.12,.012,5,26),'#f7f4ea',{at:[0,.004,0],rot:[Math.PI/2,0,0],scale:[1,1,.5]});b.add(cyl(.013,.015,1.5,8),'#f7f4ea',{at:[0,.75,0]});b.add(ball(.026,1),'#ffd257',{at:[0,1.51,0],kind:'metal'});}));
  this.cloth=model(b=>b.add(new THREE.ConeGeometry(.19,.5,3),'#e6503f',{at:[.25,1.34,0],rot:[0,0,-Math.PI/2],scale:[1,1,.08]}));this.flag.add(this.cloth);this.add(this.flag);this.buildDots('#ffffff');this.reveal=.8;
 }
 private lay(){
  this.course=this.a.round;this.rocks.clear();const h=this.at(hole(this.a.round).x,hole(this.a.round).y);this.flag.position.set(h[0],this.floor,h[1]);
  this.rocks.add(model(b=>obstacles(this.a.round).forEach(([x,y,r],k)=>{const[X,Z]=this.at(x,y),R=r*S;if(k){// a pond-side windmill rock garden
    b.add(cyl(R,R+.03,.2,18,.05),'#a89a8c',{at:[X,.2,Z],jitter:.08});b.add(cyl(R-.09,R-.09,.03,18,.005),'#4aa7cf',{at:[X,.3,Z],kind:'gloss',jitter:.05});b.add(cyl(.2,.27,.78,8,.03),'#f3e6cf',{at:[X,.68,Z]});b.add(new THREE.ConeGeometry(.28,.3,8),'#d8564a',{at:[X,1.2,Z]});b.add(box(.12,.2,.03,.01),'#7a5338',{at:[X,.42,Z+.235]});}
   else for(let i=0;i<5;i++){const a=i*1.9,q=i?R*.5:0,s=i?R*.52:R*.82;b.add(blob(s,1,.2,i*5+2,.8),i%2?'#9c9384':'#b0a698',{at:[X+Math.cos(a)*q,.1+s*.35,Z+Math.sin(a)*q],top:'#8dae6a'});}
  })));
  const[x,y]=obstacles(this.a.round)[1],[X,Z]=this.at(x,y),sails=new THREE.Group();sails.position.set(X,1.02,Z+.3);sails.add(model(b=>{for(let i=0;i<3;i++)b.at({rot:[0,0,i*Math.PI*2/3]},b=>{b.add(box(.02,.5,.02,.004),'#7a5338',{at:[0,.25,0]});b.add(box(.13,.36,.012,.004),'#fbf3e0',{at:[.07,.3,0]});});b.add(ball(.045,1),'#ffd257',{at:[0,0,.02],kind:'gloss'});}));sails.userData.spin=1;this.rocks.add(sails);
 }
 where(A:Actor,r:Runner):Where{
  const d=this.facing(A,r),yaw=Math.atan2(-d[1],d[0]),s=Math.sin(yaw),c=Math.cos(yaw),k=A.c?.looks.height??1,[X,Z]=this.at(r.x,r.y),bx=GOLF_BALL[0]*k,bz=GOLF_BALL[2]*k;
  return{x:clamp(X-(bx*c+bz*s),-2.7,2.7),z:Z-(-bx*s+bz*c),yaw,speed:2.7};
 }
 move(A:Actor,p:Pose,r:Runner){
  const going=Math.hypot(A.vx,A.vz)>.5&&A.since>1;if(r.line||going){p.r=[-.24,.62,.16];p.l=[.24,.6,.04];p.rc=.9;A.num.hx=-.2;A.num.hy=.05;A.num.hz=.55;return;}
  const h=putt(p,A.pull,A.act==='throw'?A.since:9);A.num.hx=h[0];A.num.hy=h[1];A.num.hz=h[2];
 }
 after(A:Actor,_r:Runner,dt:number){
  this.pullOf(A,dt);const l=fist(A.c,'l'),r=fist(A.c,'r'),two=Math.hypot(l[0]-r[0],l[1]-r[1],l[2]-r[2])<.2,g:V3=two?[(l[0]+r[0])/2,(l[1]+r[1])/2,(l[2]+r[2])/2]:r,h:V3=[A.num.hx??0,A.num.hy??.04,A.num.hz??.4];
  // The shaft is as long as it takes for the head to reach the ball.
  const o=this.wield(A,'putter',()=>{const g=new THREE.Group(),shaft=model(b=>{b.add(cyl(.009,.011,1,7,0),'#dfe4ee',{at:[0,.5,0],kind:'metal'});}),top=model(b=>b.add(cyl(.018,.015,.24,8),tone(this.v.color(A.i),-.06),{at:[0,-.02,0]})),head=model(b=>b.add(box(.04,.055,.15,.014),'#aeb6c6',{kind:'metal'}));shaft.name='s';head.name='h';g.add(shaft,top,head);return g;},g,[h[0]-g[0],h[1]-g[1],h[2]-g[2]]),len=Math.hypot(h[0]-g[0],h[1]-g[1],h[2]-g[2]);
  o.getObjectByName('s')!.scale.y=len;o.getObjectByName('h')!.position.y=len;
 }
 protected launch(A:Actor){this.v.t.e.after(200,()=>{this.sfx('cue',A.i===this.v.seat?.6:.25,1.5);});}
 tick(dt:number,t:number){
  if(this.course!==this.a.round)this.lay();this.aiming(dt);this.cloth.rotation.y=Math.sin(t*1.7)*.35;for(const o of this.rocks.children)if(o.userData.spin)o.rotation.z=t*.9;
  const all=this.a.people.map((r,i)=>({i,r,b:balls(this.a).find(b=>b.owner===i)})).filter(x=>!x.r.line);
  this.keep('ball',all,x=>String(x.i),x=>{const c=this.v.color(x.i);return model(b=>{b.add(ball(.045,2),mix('#ffffff',c,.62),{kind:'gloss',jitter:.03});b.add(torus(.0445,.004,4,18),'#ffffff',{rot:[.6,0,.4]});});},(o,x)=>{const q=x.b?this.ahead(x.b):x.r,[X,Z]=this.at(q.x,q.y),dx=X-o.position.x,dz=Z-o.position.z;o.position.set(X,this.floor+.045,Z);if(x.b){o.rotation.x+=dz/.045;o.rotation.z-=dx/.045;const key=Math.sign(x.b.vx)+','+Math.sign(x.b.vy);if(o.userData.way&&o.userData.way!==key&&Math.hypot(x.b.vx,x.b.vy)>40)this.sfx('cushion',.5,1.2);o.userData.way=key;}},(o,k)=>{if(!this.v.live||!this.a.people[+k]?.line)return;const f=this.flag.position;this.sfx('pocket',.8,1.3);this.fx.confetti([f.x,.5,f.z],34);this.v.t.e.tween(260,q=>o.position.set(lerp(o.position.x,f.x,q),this.floor+.04-.09*q,lerp(o.position.z,f.z,q)),{done:()=>o.removeFromParent()});return true;});
 }
 demo(t:number){const r=this.a.people;r.forEach((p,i)=>{const u=(t+i*.9)%3.6,k=Math.floor((t+i*.9)/3.6);this.actors[i].pull=u<1.2?clamp(u):0;this.a.pieces=this.a.pieces.filter(b=>b.owner!==i);if(u>1.2){if(this.actors[i].num.k!==k){this.actors[i].num.k=k;p.act='throw';p.moves++;p.lx=p.x+300;p.ly=p.y;}const s=clamp((u-1.4)/1.4);if(u>1.4&&s<1)this.a.pieces.push({x:p.x+(1-(1-s)**2)*210,y:p.y,vx:1,vy:0,owner:i,type:'ball',age:0});}});}
 hint(){const r=this.me;if(!r)return'';if(r.line)return'Sunk it!';if(r.attempts>=6)return'Out of strokes';if(this.rolling(this.v.seat))return'Rolling…';return this.holding?'Turn to aim, let go to putt':'Pull back from your ball to swing';}
 score(r:Runner){return r.line?'in '+r.attempts:r.attempts+'/6';}
}

// --- frisbee golf -------------------------------------------------------------------
export class Discs extends Green{
 private basket!:THREE.Group;private trees=new THREE.Group();private course=0;private ribbons:THREE.Object3D[]=[];
 set(){
  this.floor=.118;this.add(model(b=>{turf(b,'#6aa84f','#76b459','#6d5240','#8a6a4a');for(let i=0;i<34;i++){const x=((i*53)%440)/100-2.2,z=3.2-((i*97)%700)/100;b.add(new THREE.ConeGeometry(.02,.1,4),i%2?'#8fc96a':'#5a9a48',{at:[x,.15,z],rot:[0,i,(i%5-2)*.1]});}}),this.trees);
  this.basket=new THREE.Group();this.basket.add(model(b=>{b.add(cyl(.018,.022,1.15,8),'#c9d0dc',{at:[0,.57,0],kind:'metal'});b.add(lathe([[.02,.42],[.2,.44],[.24,.6],[.225,.6],[.19,.46],[.02,.45]],16),'#ffc93f',{kind:'gloss'});b.add(cyl(.2,.22,.07,16,.02),'#ffc93f',{at:[0,1.1,0],kind:'gloss'});for(let i=0;i<12;i++){const a=i/12*Math.PI*2;b.add(tube([[Math.cos(a)*.18,1.07,Math.sin(a)*.18],[Math.cos(a)*.1,.82,Math.sin(a)*.1],[Math.cos(a)*.03,.62,Math.sin(a)*.03]],.006,4,6),'#dfe4ee',{kind:'metal'});}b.add(cyl(.2,.24,.04,14),'#8a8f9c',{at:[0,.02,0]});}));this.add(this.basket);
  for(const s of[-1,1]){const g=new THREE.Group();g.position.set(s*2.42,.1,-.2);g.add(model(b=>{b.add(cyl(.018,.024,1.5,7),'#8a6a4a',{at:[0,.75,0]});b.add(ball(.03,1),'#ffd257',{at:[0,1.52,0]});}));const f=new THREE.Group();f.position.y=1.38;f.add(model(b=>{for(let i=0;i<4;i++)b.add(box(.15,.13-i*.024,.012,.004),i%2?'#ffffff':'#ff7b54',{at:[.08+i*.145,-.01*i,0]});}));g.add(f);this.ribbons.push(f);this.add(g);}
  this.buildDots('#ffffff');this.reveal=.5;
 }
 private lay(){this.course=this.a.round;this.trees.clear();const h=hole(this.a.round),[x,z]=this.at(h.x,h.y);this.basket.position.set(x,this.floor,z);this.trees.add(model(b=>obstacles(this.a.round).forEach(([x,y,r],k)=>{const[X,Z]=this.at(x,y),R=r*S;b.add(cyl(R*.9,R,.06,16,.02),'#7a8f4f',{at:[X,.13,Z],jitter:.1});b.add(cyl(.09,.16,1.1,8),'#7a5236',{at:[X,.66,Z],jitter:.1});for(let i=0;i<6;i++){const a=i*1.05,q=i<5?R*.48:0;b.add(blob(R*.62,1,.17,i+k*9,.85),['#4f9a4a','#62ad55','#438a48'][i%3],{at:[X+Math.cos(a)*q,1.2+(i%2)*.16+(i===5?.34:0),Z+Math.sin(a)*q],kind:'leaf',top:'#8fcf68'});}})));}
 where(A:Actor,r:Runner):Where{const d=this.facing(A,r),[X,Z]=this.at(r.x,r.y);return{x:clamp(X,-2.6,2.6),z:Z+.12,yaw:Math.atan2(d[1],-d[0]),speed:3};}
 move(A:Actor,p:Pose,r:Runner){if(r.line)return;if(Math.hypot(A.vx,A.vz)>.5&&A.since>.9){p.r=[-.27,.66,.1];return;}disc(p,A.pull,A.act==='throw'?A.since:9);}
 private plate(i:number){const c=this.v.color(i);return model(b=>{b.add(lathe([[0,.022],[.09,.02],[.125,.008],[.135,-.014],[.125,-.016],[.112,.0],[0,.012]],22),c,{kind:'gloss',jitter:.02});b.add(torus(.075,.004,4,22),'#ffffff',{at:[0,.021,0],rot:[Math.PI/2,0,0]});});}
 after(A:Actor,r:Runner,dt:number){this.pullOf(A,dt);const o=this.tool(A,'disc',()=>this.plate(A.i)),f=fist(A.c,'r'),out=Math.sign(f[0]||-1);o.visible=!r.line&&!this.rolling(A.i)&&!(A.act==='throw'&&A.since>.28&&A.since<1);o.position.set(f[0]+(A.pull>.1||A.act==='throw'&&A.since<.3?-.02:out*.06),f[1],f[2]+.07);o.rotation.set(.12,0,0);}
 protected launch(A:Actor){this.v.t.e.after(260,()=>this.sfx('whoosh',A.i===this.v.seat?.7:.3,1.3));}
 tick(dt:number,t:number){
  if(this.course!==this.a.round)this.lay();this.aiming(dt);const w=this.a.wind;this.ribbons.forEach((f,i)=>{f.rotation.y=(w>0?0:Math.PI)+Math.sin(t*4+i)*.12;f.scale.x=.55+Math.min(.6,Math.abs(w)/110);f.rotation.z=Math.sin(t*5+i)*.06-.35*(1-Math.abs(w)/75);});
  this.keep('disc',balls(this.a),b=>String(b.owner),b=>this.plate(b.owner),(o,b,fresh)=>{const q=this.ahead(b),[X,Z]=this.at(q.x,q.y),v=Math.hypot(b.vx,b.vy);if(fresh)o.userData.top=v;const h=this.floor+.02+.95*smooth(clamp(v/Math.max(200,o.userData.top)*1.25));o.position.set(X,h,Z);o.rotation.set(clamp(b.vy/900,-.3,.3)*0,o.rotation.y+dt*(6+v*.04),0);o.rotation.z=-clamp(w/260,-.3,.3);},(o,k)=>{if(!this.v.live||!this.a.people[+k]?.line)return;const f=this.basket.position,from=o.position.clone();this.sfx('chips',.7,.7);this.fx.confetti([f.x,1,f.z],34);this.v.t.e.tween(420,q=>o.position.set(lerp(from.x,f.x,Math.min(1,q*2)),q<.5?lerp(from.y,.8,q*2):lerp(.8,.62,q*2-1),lerp(from.z,f.z,Math.min(1,q*2))),{done:()=>{this.v.t.e.after(900,()=>o.removeFromParent());}});return true;});
  if(this.v.live)this.keep('lie',this.a.people.map((r,i)=>({r,i})).filter(x=>!x.r.line&&x.r.attempts>0&&!this.rolling(x.i)),x=>String(x.i),x=>model(b=>b.add(cyl(.05,.05,.008,12,0),this.v.color(x.i))),(o,x)=>{const[X,Z]=this.at(x.r.x,x.r.y);o.position.set(X,this.floor+.006,Z);});
 }
 demo(t:number){this.a.people.forEach((p,i)=>{const u=(t+i*.9)%3.4,k=Math.floor((t+i*.9)/3.4);this.actors[i].pull=u<1.1?clamp(u):0;this.a.pieces=this.a.pieces.filter(b=>b.owner!==i);if(u>1.1){if(this.actors[i].num.k!==k){this.actors[i].num.k=k;p.act='throw';p.moves++;p.lx=p.x+300;p.ly=p.y;}const s=(u-1.38)/1.3;if(s>0&&s<1)this.a.pieces.push({x:p.x+s*480,y:p.y,vx:500*(1-s*.8),vy:0,owner:i,type:'ball',age:0});}});}
 hint(){const r=this.me;if(!r)return'';if(r.line)return'In the chains!';if(r.attempts>=6)return'Out of throws';if(this.rolling(this.v.seat))return'Floating…';const w=this.a.wind;return this.holding?'Turn to aim, let go to throw':'Pull back to wind up · Wind blows '+(w>0?'right':'left')+(Math.abs(w)>50?', hard':'');}
 score(r:Runner){return r.line?'in '+r.attempts:r.attempts+'/6';}
}

// --- curling ---------------------------------------------------------------------------
const HOUSE={x:661,y:240};
export class Curling extends Green{
 private rub=0;private lastRub={x:0,y:0,way:0};private glow!:THREE.Mesh;
 set(){
  this.floor=.112;this.add(model(b=>{const L=800*S,W=480*S,z=NEAR-L/2;b.add(box(W+.6,.1,L+.6,.05),'#b9a7c9',{at:[0,.05,z],jitter:.04});b.add(box(W,.02,L,.004),'#dff2fb',{at:[0,.1,z],kind:'gloss',jitter:.015});
   const[hx,hz]=this.at(HOUSE.x,HOUSE.y);for(const[r,c]of[[.98,'#3f86d8'],[.68,'#eef8fc'],[.4,'#e25563'],[.13,'#f9fdff']]as const)b.add(cyl(r,r,.004,44,0),c,{at:[hx,.109+(1-r)*.003,hz],jitter:.015,kind:'gloss'});
   for(const x of[150,560])b.add(box(W,.003,x===560?.05:.03,.0005),x===560?'#e25563':'#3f86d8',{at:[0,.1115,NEAR-x*S],jitter:0});b.add(box(.018,.003,L,.0005),'#9cc6de',{at:[0,.1113,z],jitter:0});
   for(const s of[-1,1]){b.add(box(.14,.24,L+.5,.04),'#5b4a86',{at:[s*(W/2+.09),.18,z]});b.add(box(.15,.03,L+.5,.01),'#ffd257',{at:[s*(W/2+.09),.31,z],kind:'gloss'});b.add(box(W+.5,.24,.14,.04),'#5b4a86',{at:[0,.18,z+s*(L/2+.09)]});}
   for(let i=0;i<8;i++){const s=i%2?1:-1,zz=2.4-Math.floor(i/2)*1.9;b.add(cyl(.02,.03,1.15,6),'#5b4a86',{at:[s*(W/2+.3),.6,zz]});b.add(ball(.07,1),glow('#bfe9ff',1.7),{at:[s*(W/2+.3),1.22,zz],kind:'glow'});}
  }));this.buildDots('#4a7fd0');this.reveal=.6;this.power=760;
  this.glow=new THREE.Mesh(new THREE.RingGeometry(.2,.235,30),new THREE.MeshBasicMaterial({color:glow('#ffd257',1.5),transparent:true,opacity:.9,depthWrite:false}));this.glow.rotation.x=-Math.PI/2;this.add(this.glow);
 }
 protected goal(){return HOUSE;}
 protected steer(dx:number,dy:number){return Math.atan2(-dx*.55,Math.max(8,dy*1.25));}
 private stone(i:number){const c=this.v.color(i);return model(b=>{b.add(cyl(.155,.155,.06,20,.02),'#8d93a3',{at:[0,.05,0],kind:'gloss'});b.add(cyl(.15,.158,.05,20,.018),'#a5abba',{at:[0,.09,0],kind:'gloss'});b.add(cyl(.1,.11,.022,18,.006),c,{at:[0,.122,0],kind:'gloss'});b.add(tube([[0,.12,-.06],[0,.19,-.055],[0,.2,.02],[0,.195,.075]],.017,6,10),c,{kind:'gloss'});});}
 private sweeping(A:Actor){const s=this.rolling(A.i);return s&&A.since>1.05&&s.x>110?s:undefined;}
 where(A:Actor,r:Runner):Where{
  const s=this.sweeping(A);if(s){const q=this.ahead(s),[X,Z]=this.at(q.x,q.y);A.num.sw=1;return{x:X+(X>1.7?-.4:.4)*.9,z:Z-.1,yaw:Math.PI+(X>1.7?-.6:.6),speed:5.4};}
  const[X,Z]=this.at(r.x,r.y),u=A.act==='throw'?A.since:9,glide=u<1.1?-.55+.95*smooth(span(u,.1,.9)):-.55;if(r.attempts>=2&&u>1.1)return{x:X,z:Z+.35,yaw:Math.PI,speed:2.4};
  return{x:X+.06,z:Z+.42-.55-glide,yaw:Math.PI,speed:u<1.1?undefined:2.4,snap:false};
 }
 move(A:Actor,p:Pose,r:Runner,t:number){
  const s=this.sweeping(A),u=A.act==='throw'?A.since:9;A.num.b=0;
  if(s){const on=A.i===this.v.seat?this.rub:A.num.rub??0,h=broom(p,t,Math.max(.15,on));A.num.b=1;A.num.hx=h[0];A.num.hy=h[1];A.num.hz=h[2];const v=Math.hypot(A.vx,A.vz);if(v>.2){const f=Math.sin(A.gait)*.17;p.fl[2]+=f;p.fr[2]-=f;p.fl[1]+=Math.max(0,Math.cos(A.gait))*.07;p.fr[1]+=Math.max(0,-Math.cos(A.gait))*.07;}return;}
  if(Math.hypot(A.vx,A.vz)>.6&&u>1.2)return;if(r.attempts>=2&&u>1.5)return;slideStone(p,A.pull,u);
 }
 after(A:Actor,r:Runner,dt:number){
  this.pullOf(A,dt);A.num.rub=Math.max(0,(A.num.rub??0)-dt*3);
  const o=this.tool(A,'broom',()=>model(b=>{b.add(cyl(.013,.013,1.02,7,0),'#e8d7a8',{at:[0,0,0]});b.add(box(.24,.045,.085,.014),this.v.color(A.i),{at:[0,.5,0]});b.add(box(.22,.03,.07,.006),'#fff6da',{at:[0,.535,0]});}));o.visible=!!A.num.b;
  if(A.num.b){const l=fist(A.c,'l'),f=fist(A.c,'r'),h:V3=[A.num.hx,A.num.hy,A.num.hz],m:V3=[(l[0]+f[0])/2,(l[1]+f[1])/2,(l[2]+f[2])/2],d:V3=[h[0]-m[0],h[1]-m[1],h[2]-m[2]],L=Math.hypot(...d);this.wield(A,'broom',()=>o,[h[0]-d[0]/L*.52,h[1]-d[1]/L*.52+.02,h[2]-d[2]/L*.52],d);}
  const s=this.tool(A,'stone',()=>this.stone(A.i)),u=A.act==='throw'?A.since:9;s.visible=(r.attempts<2&&!this.rolling(A.i)&&Math.hypot(A.vx,A.vz)<.6&&u>.5)||u<.5;const f=fist(A.c,'r');s.position.set(f[0],0,f[2]);
 }
 did(A:Actor,r:Runner){super.did(A,r);if(r.act==='sweep'){A.num.rub=1;if(this.v.live){const s=this.rolling(A.i);if(s){const[X,Z]=this.at(s.x+22,s.y);this.fx.burst([X,this.floor+.02,Z],{n:4,color:'#ffffff',speed:.6,up:.5,size:.014,life:.45});}this.sfx('pencil',A.i===this.v.seat?.9:.3,.8);}}}
 protected launch(){this.v.t.e.after(450,()=>this.sfx('slide',.5,.35));}
 protected target(r:Runner){const g=super.target(r);return{x:g.x,y:clamp(g.y,-400,880)};}
 down(e:PointerEvent):Drag|void{if(this.mine&&this.rolling(this.v.seat)){this.lastRub={x:e.clientX,y:e.clientY,way:0};this.stroke();return{move:(m:PointerEvent)=>this.scrub(m)};}return super.down(e);}
 hover(e:PointerEvent){if(this.rolling(this.v.seat))this.scrub(e);}
 private scrub(e:PointerEvent){const dx=e.clientX-this.lastRub.x,dy=e.clientY-this.lastRub.y,d=Math.abs(dx)>Math.abs(dy)?dx:dy;if(Math.abs(d)<16)return;const way=Math.sign(d);if(way!==this.lastRub.way)this.stroke();this.lastRub={x:e.clientX,y:e.clientY,way};}
 private stroke(){this.rub=1;const r=this.me;if(r&&this.v.open&&r.cool<=0)this.v.send('act');}
 key(k:string,down:boolean,e:KeyboardEvent){if(k===' '&&down&&this.rolling(this.v.seat)){this.stroke();return true;}return super.key(k,down,e);}
 tick(dt:number,t:number){
  this.aiming(dt);this.rub=Math.max(0,this.rub-dt*2.4);const count=new Map<number,number>(),list=balls(this.a).map(b=>{const n=count.get(b.owner)??0;count.set(b.owner,n+1);return{b,k:b.owner+':'+n};});
  this.keep('stone',list,x=>x.k,x=>this.stone(x.b.owner),(o,{b}:{b:Piece})=>{const q=this.ahead(b),[X,Z]=this.at(q.x,q.y),v=Math.hypot(b.vx,b.vy),was=o.userData.v??v;o.position.set(X,this.floor,Z);o.rotation.y+=dt*clamp(v/260,0,1.4);if(Math.abs(was-v)>70)this.sfx('clack',.9,.5);o.userData.v=v;});
  const s=list.map(x=>x.b).sort((a,b)=>Math.hypot(a.x-HOUSE.x,a.y-HOUSE.y)-Math.hypot(b.x-HOUSE.x,b.y-HOUSE.y))[0];this.glow.visible=!!s&&this.v.live;if(s){const[X,Z]=this.at(s.x,s.y);this.glow.position.lerp(tmp.set(X,this.floor+.01,Z),damp(12,dt));this.glow.scale.setScalar(1+Math.sin(t*5)*.05);}
 }
 demo(t:number){this.a.people.forEach((p,i)=>{const u=(t+i*1.1)%4.4,k=Math.floor((t+i*1.1)/4.4);this.actors[i].pull=u<1?clamp(u):0;this.a.pieces=this.a.pieces.filter(b=>b.owner!==i);if(u>1){if(this.actors[i].num.k!==k){this.actors[i].num.k=k;p.act='throw';p.moves++;}const s=clamp((u-1.5)/2.2);if(u>1.5)this.a.pieces.push({x:p.x+(1-(1-s)**2)*(520+i*25),y:p.y,vx:s<1?300*(1-s):0,vy:0,owner:i,type:'ball',age:0});if(s>.1&&s<.95)this.actors[i].num.rub=1;}});}
 hint(){const r=this.me;if(!r)return'';if(this.rolling(this.v.seat))return'Rub back and forth to sweep!';if(r.attempts>=2)return'Both stones thrown';return this.holding?'Turn to aim, let go to slide':'Pull back from the hack, let go to slide';}
 score(r:Runner){return 2-r.attempts+' left';}
}
const tmp=new THREE.Vector3();
