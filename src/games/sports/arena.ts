import * as THREE from 'three';
import {grid,piece,SLAM,SLAM_REACH,ringReach,swatches,symbols,type Runner} from '../../../shared/arcade';
import {ball,blob,box,canvas,clamp,cone,cyl,damp,ease,FONT,glow,lathe,lerp,mix,model,part,taper,tone,torus,tube,type V3} from '../../core/kit';
import type {Pose} from '../../core/character';
import {basket,drive,fencer,fist,giantSlam} from '../../core/sports';
import type {Drag} from '../../core/engine';
import {Play,type Actor,type Where} from './play';

/** An arena seen from above and behind: hold to run where you point, tap to act. */
abstract class Arena extends Play{
 protected S=.0094;protected glass=.45;private held=false;private running=false;private t0=0;private px={x:0,y:0};private last=-1;private keys=new Set<string>();private moved=false;
 protected at(x:number,y:number):[number,number]{return[(x-400)*this.S,(y-240)*this.S];}
 private field(){const p=this.pointer();return p?{x:clamp(p.x/this.S+400,0,800),y:clamp(p.z/this.S+240,0,480)}:undefined;}
 /** A quick tap, if this game has a use for one. */protected tap?():void;protected guard?():void;protected coasts=false;
 private aim(){const f=this.field();if(f&&this.v.open&&this.t-this.last>.07){this.last=this.t;this.moved=true;this.v.send('aim',f);}}
 down(e:PointerEvent):Drag{if(this.guard&&this.onMe()){this.guard();return{};}this.held=true;this.running=!this.tap;this.t0=this.t;this.px={x:e.clientX,y:e.clientY};if(this.running){this.last=-1;this.aim();}
  return{move:m=>{if(Math.hypot(m.clientX-this.px.x,m.clientY-this.px.y)>16)this.running=true;},up:()=>{if(!this.running)this.tap?.();this.stop();},cancel:()=>this.stop()};}
 calm(){const on=this.keys.size;this.keys.clear();if(on&&this.v.open)this.v.send('stop');}
 protected focus(){const c=this.mine?.c;return c?.visible?[c.face3(),c.position.clone().add(new THREE.Vector3(0,.35,0))]:[];}
 private stop(){this.held=false;if(this.coasts&&this.moved&&this.v.open)this.v.send('stop');this.moved=false;}
 menu(){if(!this.guard)return false;this.guard();return true;}
 key(k:string,down:boolean,e:KeyboardEvent){if(k===' '){if(down&&!e.repeat)this.tap?.();return true;}if((k==='shift'||k==='f')&&this.guard){if(down&&!e.repeat)this.guard();return true;}if(!/^([wasd]|arrow(up|down|left|right))$/.test(k))return;if(down)this.keys.add(k);else{this.keys.delete(k);if(!this.keys.size&&this.v.open)this.v.send('stop');}return true;}
 protected steer(){const r=this.me;if(!r)return;if(this.held&&!this.running&&this.t-this.t0>.17)this.running=true;if(this.held&&this.running)this.aim();else if(this.keys.size&&this.t-this.last>.07&&this.v.open){this.last=this.t;const h=(a:string,b:string)=>+(this.keys.has(a)||this.keys.has('arrow'+b));this.v.send('aim',{x:clamp(r.x+(h('d','right')-h('a','left'))*130,0,800),y:clamp(r.y+(h('s','down')-h('w','up'))*130,0,480)});}}
 protected act(name:string){const r=this.me;if(!r||!this.v.open||r.cool>0||r.loose||r.hp<=0)return false;this.v.send('act');this.jump(name);return true;}
 /** Face where you run, or the nearest rival when you stand. */
 protected heading(A:Actor,r:Runner,watch=0){const v=Math.hypot(r.vx,r.vy);if(v>25)A.num.yaw=Math.atan2(r.vx,r.vy);if(watch&&(v<60||A.since<.5)){let best:Runner|undefined,d=watch;for(const q of this.a.people){const e=Math.hypot(q.x-r.x,q.y-r.y);if(q!==r&&q.hp>0&&e<d){d=e;best=q;}}if(best)A.num.yaw=Math.atan2(best.x-r.x,best.y-r.y);}return A.num.yaw??Math.atan2(400-r.x,240-r.y);}
 /** The body of someone who is out: it drops, then it is gone. */
 protected sink(A:Actor,r:Runner,dt:number,depth:number){if(r.hp>0){A.fall=0;A.c.visible=true;return 0;}if(!A.fall&&this.v.live&&this.a.phase==='play')this.sfx('gasp',.5);A.fall+=dt;A.c.visible=A.fall<1.1;return Math.min(depth,A.fall*A.fall*5.5);}
 hearts(r:Runner){return r.hp>6?r.hp+' ♥':r.hp>0?'♥'.repeat(r.hp):'Out';}
 shot(){return this.cam([0,5.9,5.75],[0,.3,.02],41,4);}
 wide(){return this.cam([0,8.2,3.4],[0,0,.1],42,4);}
}
const stand=(b:Parameters<Parameters<typeof model>[0]>[0],w:number,z:number,y=.2)=>{const c=['#e4596a','#f2c14e','#56b6c2','#7bc67b','#9d7be0','#f3efe6'];for(let k=0;k<2;k++){b.add(box(w,.3+k*.28,.42,.03),k?'#6b5a78':'#5c4d69',{at:[0,(.3+k*.28)/2,z-k*.42]});for(let i=0;i<Math.round(w/.5);i++){const x=-w/2+.3+i*.5+k*.16,h=y+.1+k*.28;b.add(blob(.13,1,.06,i+k*31,1.2),c[(i*3+k)%6],{at:[x,h+.13,z-k*.42]});b.add(ball(.08,1),['#f3cfb3','#c18153','#7d4e2f','#e8b48f'][(i+k)%4],{at:[x,h+.35,z-k*.42]});}}};

// --- swords, and the giant -----------------------------------------------------------------
export class Swords extends Arena{
 protected get giant(){return this.game==='giant'?this.a.giant:-1;}private ring!:THREE.Mesh;private sized=new Map<number,number>();
 set(){
  this.floor=.1;const W=800*this.S,D=480*this.S;this.add(model(b=>{
   b.add(box(W+.9,.1,D+.9,.05),'#8f7d6b',{at:[0,.05,0],jitter:.05});b.add(box(W+.2,.02,D+.2,.006),'#dcb983',{at:[0,.095,0],jitter:.025});for(let i=0;i<46;i++)b.add(blob(.05+(i%4)*.02,0,.3,i,.16),i%2?'#cfa970':'#e6c793',{at:[((i*83)%760)/100-3.8,.105,((i*57)%440)/100-2.2]});
   b.add(torus(1.25,.03,4,40),'#c0935a',{at:[0,.105,0],rot:[Math.PI/2,0,0],scale:[1,1,.2]});
   for(let i=0;i<22;i++){const e=i<11,x=(e?i:i-11)*(W+.7)/10-(W+.7)/2;b.add(box(.52,.3,.24,.05),i%2?'#a8947f':'#b7a38d',{at:[x,.24,(e?-1:1)*(D/2+.32)],jitter:.08});}for(const s of[-1,1])for(let i=0;i<7;i++)b.add(box(.24,.3,.56,.05),i%2?'#a8947f':'#b7a38d',{at:[s*(W/2+.32),.24,-D/2+i*D/6],jitter:.08});
   for(const sx of[-1,1])for(const sz of[-1,1]){const x=sx*(W/2+.3),z=sz*(D/2+.3);b.add(taper(.42,.42,.32,.32,1.1,.04),'#9a8672',{at:[x,.6,z]});b.add(box(.46,.1,.46,.03),'#c3b09a',{at:[x,1.18,z]});b.add(lathe([[.05,1.2],[.18,1.3],[.2,1.4],[.15,1.4]],10),'#5a4d48',{at:[x,0,z],kind:'metal'});for(let i=0;i<4;i++)b.add(cone(.07-i*.012,.22,5),glow(i%2?'#ffb347':'#ff7a3c',2.1),{at:[x+Math.cos(i*2)*.05,1.5+i*.05,z+Math.sin(i*2)*.05],kind:'glow'});}
   stand(b,W*.82,-D/2-.85);for(const x of[-2.2,0,2.2]){b.add(cyl(.03,.03,1.5,6),'#7a5338',{at:[x,1.25,-D/2-.36]});b.add(box(.5,.8,.02,.006),x?'#3f5f9a':'#a8394a',{at:[x,1.5,-D/2-.33]});b.add(ball(.09,0),'#ffd257',{at:[x,1.55,-D/2-.31],scale:[1,1.3,.2],kind:'gloss'});}
  }));
  if(this.giant>=0){this.add(model(b=>{for(let i=0;i<5;i++){const a=i*1.256+.5;b.add(blob(.2,1,.2,i+3,.8),'#9c8a78',{at:[Math.cos(a)*3.3,.15,Math.sin(a)*1.9]});}}));this.ring=new THREE.Mesh(new THREE.RingGeometry(.9,1,48),new THREE.MeshBasicMaterial({color:glow('#ff6b4a',1.7),transparent:true,depthWrite:false}));this.ring.rotation.x=-Math.PI/2;this.ring.visible=false;this.add(this.ring);}
 }
 protected loud(note:string){return note==='Out';}
 private eye={x:0,z:0,k:1};
 /** Move in on the fight, and back out when it spreads. */
 private follow(dt:number){
  const up=this.a.phase==='play'?this.actors.filter(A=>this.a.people[A.i]?.hp>0):[],E=this.eye,me=this.mine,tall=this.v.t.e.portrait;let x=0,z=0,k=1;
  if(up.length){const xs=up.map(A=>A.x),zs=up.map(A=>A.z),x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs);x=tall&&me&&up.includes(me)?me.x:(x0+x1)/2;z=(z0+z1)/2;k=clamp(Math.max((x1-x0)/(tall?2.2:5.2),(z1-z0)/3.4)+.38,tall?.72:.6,1);if(!tall){x*=1-(k-.6);z*=1-(k-.6);}}
  const q=damp(1.6,dt);E.x+=(x-E.x)*q;E.z+=(z-E.z)*q;E.k+=(k-E.k)*q;
 }
 shot(){const{x,z,k}=this.eye;return this.v.live?this.cam([x,.3+5.6*k,z+.02+5.73*k],[x,.3+.25*(1-k),z+.02],41):super.shot();}
 private big(i:number){return i===this.giant;}
 where(A:Actor,r:Runner):Where{const q=this.ahead(r),[x,z]=this.at(q.x,q.y);return{x,z,yaw:this.heading(A,r,this.big(A.i)?300:170)};}
 move(A:Actor,p:Pose,r:Runner,t:number){
  if(r.hp<=0){const w=ease.out(clamp(A.gone/.5));p.hip=[0,lerp(p.hip[1],.14,w),lerp(0,-.2,w)];p.body=[-1.45*w,0,.1*w];p.l=[.42,.2,-.35];p.r=[-.42,.2,-.3];p.fl=[.12,.08,.35];p.fr=[-.14,.08,.3];p.lids=.05;p.open=.3;p.k=16;return;}
  if(this.big(A.i)){giantSlam(p,t,A.act==='slam'?A.since:99,SLAM);return;}
  const d=fencer(p,t,A.since,A.act,r.guard>0);A.num.dx=d[0];A.num.dy=d[1];A.num.dz=d[2];
 }
 after(A:Actor,r:Runner,dt:number){
  const k=A.c.looks.height*(this.big(A.i)?1.8:this.game==='giant'?.86:1),s=this.sized.get(A.i)??(this.v.live?A.c.looks.height:k),n=s+(k-s)*damp(5,dt);this.sized.set(A.i,n);A.c.scale.setScalar(n);A.gone=r.hp>0?0:A.gone+dt;
  // Blinking means untouchable for a moment; whoever is out fades from the ring.
  const left=r.safe-this.v.clock;A.num.soft=!this.v.live?1:r.hp<=0&&A.gone>1.4?.3:left>0&&r.hp>0?.8+.2*Math.sign(Math.sin(this.t*22)):1;
  const armed=!this.big(A.i),sw=this.wield(A,'sword',()=>model(b=>{b.add(box(.045,.52,.014,.005),'#dfe6f2',{at:[0,.36,0],kind:'metal'});b.add(cone(.024,.08,4),'#dfe6f2',{at:[0,.655,0],scale:[1,1,.35],kind:'metal'});b.add(torus(.055,.014,5,12,Math.PI),'#e8b23e',{at:[0,.1,0],rot:[0,0,Math.PI],kind:'metal'});b.add(cyl(.016,.018,.13,7),'#6b3f2c',{at:[0,.01,0]});b.add(ball(.026,1),'#e8b23e',{at:[0,-.07,0],kind:'metal'});}),fist(A.c,'r'),[A.num.dx??0,A.num.dy??1,A.num.dz??.4]);
  const sh=this.tool(A,'shield',()=>{const c=this.v.color(A.i);return model(b=>{b.add(cyl(.19,.2,.035,18,.01),c,{rot:[Math.PI/2,0,0]});b.add(torus(.19,.016,6,22),'#cfd6e2',{kind:'metal'});b.add(ball(.045,1),'#cfd6e2',{at:[0,0,.03],kind:'metal'});for(let i=0;i<5;i++)b.add(ball(.014,0),'#cfd6e2',{at:[Math.cos(i*1.257)*.13,Math.sin(i*1.257)*.13,.02],kind:'metal'});});}),l=fist(A.c,'l');sh.position.set(l[0],l[1]+.02,l[2]+.06);sh.rotation.set(-.08,r.guard>0?0:.5,0);sw.visible=sh.visible=armed&&r.hp>0;
 }
 did(A:Actor,r:Runner){
  if(!this.v.live)return;const near=A.i===this.v.seat;
  if(r.act==='strike')this.sfx('sword',near?.45:.2);
  if(r.act==='guard')this.sfx('whoosh',.25,.7);
  if(r.act==='hurt'){const p=A.c.face3();this.fx.burst(p,{n:12,color:['#ffffff','#ffd257'],speed:1.5,up:.8,size:.02,life:.45,glow:1.6});this.sfx(r.note==='Parried'?'sword':'hit',.7,r.note==='Parried'?1.3:1);if(near)this.v.t.e.shake(.06);}
  if(r.act==='slam'){this.sfx('whoosh',.5,.5);this.v.t.e.after(SLAM*1000,()=>{if(!A.c||this.a.people[A.i]?.hp<=0)return;const f=SLAM_REACH*this.S;this.sfx('slam',1);this.fx.ring([A.x,this.floor+.02,A.z],'#ffb37a',f*1.1,520);for(let i=0;i<10;i++){const a=i*.628;this.fx.puff([A.x+Math.sin(a)*f*.7,this.floor+.05,A.z+Math.cos(a)*f*.7],'#d9b98a',3);}this.v.t.e.shake(.13);});}
 }
 tick(dt:number){this.steer();this.follow(dt);const g=this.giant,A=this.actors[g];if(!A||!this.ring)return;const u=A.act==='slam'?A.since:9;this.ring.visible=this.v.live&&u<SLAM;if(u<SLAM){this.ring.position.set(A.x,this.floor+.03,A.z);this.ring.scale.setScalar(SLAM_REACH*this.S*(.55+.45*u/SLAM));}}
 protected tap=()=>{this.act(this.v.seat===this.giant?'slam':'strike');};
 protected guard=this.game==='swords'?()=>{const r=this.me;if(!r||!this.v.open||r.guard>-1.3||r.loose)return;this.v.send('guard');this.jump('guard');}:undefined;
 demo(t:number){const g=this.giant;this.a.people.forEach((r,i)=>{const a=i/this.a.people.length*6.283+t*.35,R=i===g?0:this.giant>=0?120:70;const x=400+Math.cos(a)*R*1.3,y=240+Math.sin(a)*R;r.vx=(x-r.x)*3;r.vy=(y-r.y)*3;r.x=x;r.y=y;const k=Math.floor(t/1.3+i*.37);if(this.actors[i].num.k!==k){this.actors[i].num.k=k;r.act=i===g?'slam':(k+i)%3?'strike':'guard';r.guard=r.act==='guard'?.5:-1;r.moves++;}r.guard-=.016;});}
 hint(){const r=this.me;if(!r)return'';if(r.hp<=0)return'Knocked out. Cheer for someone.';if(this.giant<0)return'Hold to run · Tap to slash · Right-click or tap yourself to block';return this.v.seat===this.giant?'You are the giant! Hold to stomp around, tap to slam':'Hold to run · Tap to slash the giant · Get out when the arms go up';}
 score(r:Runner){return this.hearts(r);}
}

// --- floors that will not stay -------------------------------------------------------------------
abstract class Tiles extends Arena{
 protected tiles:THREE.Group[]=[];protected low:number[]=[];
 protected corner(i:number):[number,number]{const[x,z]=this.at(i%8*100+50,Math.floor(i/8)*96+48);return[x,z];}
 where(A:Actor,r:Runner):Where{const q=this.ahead(r),[x,z]=this.at(q.x,q.y),k=grid(q.x,q.y);if(A.num.tile!==k){if(A.num.tile!==undefined&&r.hp>0){A.num.hop=0;}A.num.tile=k;}A.num.hop=(A.num.hop??9)+this.step;const y=this.floor+Math.sin(clamp(A.num.hop/.26)*Math.PI)*.15;return{x,z,yaw:this.heading(A,r),y:A.c?y-this.sink(A,r,this.step,this.deep):y};}
 private step=.016;protected deep=1.6;
 frame(dt:number,t:number){this.step=dt;super.frame(dt,t);}
 move(A:Actor,p:Pose){const h=A.num.hop??9;if(h<.3){const w=Math.sin(clamp(h/.26)*Math.PI);p.l=[.34,.95+w*.1,.06];p.r=[-.34,.95+w*.1,.06];p.fl[1]+=.12*w;p.fr[1]+=.12*w;p.k=34;}}
 score(r:Runner){return r.hp>0?r.points+' s':'Out';}
 protected walk(t:number){this.a.people.forEach((r,i)=>{const a=t*.5+i*1.57,x=400+Math.cos(a)*240,y=240+Math.sin(a*1.3)*130;r.vx=(x-r.x)*6;r.vy=(y-r.y)*6;r.x=x;r.y=y;});}
}
export class Lava extends Tiles{
 private sea:THREE.Mesh[]=[];private bubble=0;
 set(){
  this.floor=.52;this.deep=.95;const W=800*this.S,D=480*this.S;this.add(model(b=>{b.add(box(W+1.2,.1,D+1.1,.04),'#4a3434',{at:[0,.05,0]});for(let i=0;i<34;i++){const e=i/34*6.283,x=Math.cos(e)*(W/2+.42),z=Math.sin(e)*(D/2+.42);b.add(blob(.26+(i%4)*.05,1,.25,i+1,1),i%2?'#5a4040':'#6a4a48',{at:[clamp(x*1.25,-W/2-.42,W/2+.42),.16,clamp(z*1.25,-D/2-.42,D/2+.42)]});}}));
  const tex=canvas(512,320,(c,w,h)=>{c.fillStyle='#ff5a1f';c.fillRect(0,0,w,h);for(let i=0;i<70;i++){const x=(i*197)%w,y=(i*131)%h,r=18+(i*37)%46,g=c.createRadialGradient(x,y,2,x,y,r);g.addColorStop(0,i%3?'#ffd24a':'#ffb02e');g.addColorStop(1,'rgba(255,90,31,0)');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);}c.strokeStyle='rgba(120,20,10,.55)';c.lineWidth=5;for(let i=0;i<26;i++){c.beginPath();c.moveTo((i*97)%w,(i*61)%h);c.quadraticCurveTo((i*97+40)%w,(i*61+50)%h,(i*97+90)%w,(i*61+20)%h);c.stroke();}});tex.wrapS=tex.wrapT=THREE.MirroredRepeatWrapping;
  const m=new THREE.Mesh(new THREE.PlaneGeometry(W+.9,D+.8),new THREE.MeshBasicMaterial({map:tex,toneMapped:false}));(m.material as THREE.MeshBasicMaterial).color.setScalar(1.25);m.rotation.x=-Math.PI/2;m.position.y=.12;this.sea.push(m);this.add(m);
  for(let i=0;i<40;i++){const[x,z]=this.corner(i),g=new THREE.Group();g.position.set(x,0,z);const w=100*this.S-.05,d=96*this.S-.05,s=((i*13)%7)/7;g.add(model(b=>{b.add(box(w,.13,d,.045,2),mix('#8f8494','#b7a9b4',s),{at:[0,.45,0],jitter:.06});b.add(taper(w*.5,d*.5,w*.92,d*.92,.32,.05),'#5d4c58',{at:[0,.24,0],jitter:.08});for(let k=0;k<3;k++)b.add(box(.16+.05*k,.006,.1,.002),mix('#9d91a0','#c5b8c0',s),{at:[((i*7+k*5)%9-4)*.08,.516,((i*3+k*7)%9-4)*.075],rot:[0,k,0]});}));const crack=model(b=>{for(let k=0;k<5;k++){const a=k*1.26+i;b.add(box(.3,.006,.026,.001),glow('#ff7a2e',2.4),{at:[Math.cos(a)*.17,.519,Math.sin(a)*.17],rot:[0,-a+(k%2)*.4,0],kind:'glow'});}});crack.name='crack';crack.visible=false;g.add(crack);this.tiles.push(g);this.add(g);this.low.push(0);}
 }
 tick(dt:number,t:number){
  this.steer();const m=this.sea[0].material as THREE.MeshBasicMaterial;m.map!.offset.set(Math.sin(t*.1)*.2,t*.02);this.a.tiles.forEach((v,i)=>{const g=this.tiles[i],warn=this.a.warning.includes(i),down=v<0;if(!g)return;if(down&&!this.low[i]&&this.v.live){const[x,z]=this.corner(i);this.fx.burst([x,.3,z],{n:7,color:['#ff7a2e','#ffd24a'],speed:1,up:1.4,size:.03,life:.7,glow:2});this.sfx('splat',.25,.6);}this.low[i]=down?Math.min(1,this.low[i]+dt*1.5):Math.max(0,this.low[i]-dt*3);g.position.y=-this.low[i]*.75+(warn?Math.sin(t*38+i)*.012:0);g.rotation.z=warn?Math.sin(t*31+i*2)*.014:this.low[i]*.12;g.visible=this.low[i]<1;g.getObjectByName('crack')!.visible=warn;});
  this.bubble-=dt;if(this.bubble<0&&this.v.live){this.bubble=.35;const open=this.a.tiles.map((v,i)=>v<0?i:-1).filter(i=>i>=0),i=open[Math.floor(Math.random()*open.length)];if(i!==undefined){const[x,z]=this.corner(i);this.fx.burst([x+(Math.random()-.5)*.6,.16,z+(Math.random()-.5)*.6],{n:3,color:'#ffb02e',speed:.5,up:1.3,size:.03,life:.6,glow:2});}}
  for(const A of this.actors)if(A.fall>.38&&!A.num.splash&&this.v.live){A.num.splash=1;this.fx.burst([A.x,.2,A.z],{n:34,color:['#ff7a2e','#ffd24a','#ff4a1f'],speed:1.5,up:2,size:.04,life:.9,glow:2.2});this.sfx('explode',.3,1.5);if(A.i===this.v.seat)this.v.t.e.shake(.08);}else if(!A.fall)A.num.splash=0;
 }
 demo(t:number){this.walk(t);const k=Math.floor(t/3)%4;this.a.tiles=this.a.tiles.map((_,i)=>[2,7,13,18,24,29,35].includes((i+k*3)%40)?-1:0);this.a.warning=[5,11,22,31].map(i=>(i+k*3)%40);}
 hint(){const r=this.me;return!r?'':r.hp<=0?'Splash. Cheer for someone.':'Hold to run · Glowing cracks are about to sink';}
}
const word=(k:number)=>['RED','BLUE','GOLD','GREEN'][k];
export class Panic extends Tiles{
 private looks:number[]=[];private board!:THREE.Mesh;private called='';private tex!:THREE.CanvasTexture;private el!:HTMLCanvasElement;
 set(){
  this.floor=.5;this.deep=4;const W=800*this.S,D=480*this.S;this.add(model(b=>{b.add(box(W+.5,.06,D+.5,.03),'#1d1838',{at:[0,.03,0]});for(const s of[-1,1]){b.add(box(.14,.5,D+.5,.03),'#4c3f86',{at:[s*(W/2+.17),.25,0]});b.add(box(W+.5,.5,.14,.03),'#4c3f86',{at:[0,.25,s*(D/2+.17)]});b.add(box(.05,.03,D+.4,.006),glow('#8ff0ff',1.5),{at:[s*(W/2+.17),.51,0],kind:'glow'});b.add(box(W+.4,.03,.05,.006),glow('#ff9ae0',1.5),{at:[0,.51,s*(D/2+.17)],kind:'glow'});b.add(cyl(.07,.09,1.5,8),'#4c3f86',{at:[s*1.75,.75,-D/2-.72]});}b.add(box(3.9,1.15,.2,.08,2),'#2a2352',{at:[0,1.62,-D/2-.75],rot:[-.32,0,0]});}));
  const face=[0,1,2,3].map(k=>{const t=canvas(256,256,(c,w)=>{c.fillStyle=swatches[k];c.fillRect(0,0,w,w);c.fillStyle='rgba(255,255,255,.13)';c.fillRect(12,12,w-24,w-24);c.fillStyle='rgba(20,16,50,.72)';c.font=`800 ${k===1?190:160}px ${FONT}`;c.textAlign='center';c.textBaseline='middle';c.fillText(symbols[k],w/2,w*.53);});return new THREE.MeshStandardMaterial({map:t,roughness:.45});}),w=100*this.S-.04,d=96*this.S-.04,plane=new THREE.PlaneGeometry(w-.05,d-.05);
  for(let i=0;i<40;i++){const[x,z]=this.corner(i),g=new THREE.Group();g.position.set(x,0,z);for(let k=0;k<4;k++){const o=new THREE.Group();o.add(part(box(w,.1,d,.03),tone(swatches[k],-.1),{at:[0,.445,0],kind:'gloss'}));const f=new THREE.Mesh(plane,face[k]);f.rotation.x=-Math.PI/2;f.position.y=.4985;f.receiveShadow=true;o.add(f);o.visible=false;g.add(o);}this.tiles.push(g);this.add(g);this.low.push(0);this.looks.push(0);}
  this.el=document.createElement('canvas');this.el.width=880;this.el.height=270;this.tex=new THREE.CanvasTexture(this.el);this.tex.colorSpace=THREE.SRGBColorSpace;this.board=new THREE.Mesh(new THREE.PlaneGeometry(3.7,1.04),new THREE.MeshBasicMaterial({map:this.tex,toneMapped:false}));this.board.rotation.x=-.32;this.board.position.set(0,1.655,-D/2-.645);this.add(this.board);
 }
 shot(){return this.cam([0,5.4,6.5],[0,.55,-.35],43,4);}
 private call(){const a=this.a,left=Math.max(0,a.next-a.time),drop=a.tiles.includes(-1),key=a.target+'|'+Math.ceil(left*5)+drop;if(key===this.called)return;this.called=key;const c=this.el.getContext('2d')!,w=880,h=270;c.fillStyle='#171232';c.fillRect(0,0,w,h);c.fillStyle=swatches[a.target]??'#fff';c.font=`800 190px ${FONT}`;c.textAlign='center';c.textBaseline='middle';c.fillText(symbols[a.target]??'',140,h*.5);c.font=`800 130px ${FONT}`;c.fillText(word(a.target)??'',470,h*.5);if(!drop){c.fillStyle='rgba(255,255,255,.16)';c.fillRect(30,h-24,w-60,12);c.fillStyle='#fff3cf';c.fillRect(30,h-24,(w-60)*clamp(left/4),12);c.font=`800 90px ${FONT}`;c.fillText(String(Math.ceil(left)),800,h*.46);}this.tex.needsUpdate=true;}
 tick(dt:number){this.steer();this.call();this.a.tiles.forEach((v,i)=>{const g=this.tiles[i];if(!g)return;if(v>=0&&this.looks[i]!==v){this.looks[i]=v;}if(v<0&&!this.low[i]&&i%9===0)this.sfx('whoosh',.3,.5);this.low[i]=v<0?Math.min(1,this.low[i]+dt*2.2):Math.max(0,this.low[i]-dt*5);g.position.y=-(this.low[i]**2)*3;g.scale.setScalar(1-this.low[i]*.35);g.children.forEach((o,k)=>o.visible=k===this.looks[i]&&this.low[i]<1);});for(const A of this.actors)if(A.fall>.1&&!A.num.yell&&this.v.live){A.num.yell=1;this.sfx('whoosh',.5,.6);}else if(!A.fall)A.num.yell=0;}
 demo(t:number){this.walk(t);const k=Math.floor(t/4);if(this.actors[0].num.k!==k){this.actors[0].num.k=k;this.a.tiles=Array.from({length:40},(_,i)=>(i*7+k*3+Math.floor(i/8))%4);this.a.target=k%4;}this.a.time=t;this.a.next=(k+1)*4;}
 hint(){const r=this.me;return!r?'':r.hp<=0?'Down you went. Cheer for someone.':this.a.tiles.includes(-1)?'Stay put!':'Hold to run to '+symbols[this.a.target]+' '+word(this.a.target);}
}

// --- bumper cars ------------------------------------------------------------------------------------
export class Bumpers extends Arena{
 protected S=.0122;protected coasts=true;protected ringSize=1.5;private cars:THREE.Group[]=[];private deck!:THREE.Group;private warned=false;
 set(){
  this.floor=.72;const R=224*this.S;this.add(this.deck=model(b=>{b.add(cyl(R,R-.06,.14,52,.04),'#4c5f9a',{at:[0,.65,0]});b.add(cyl(R-.14,R-.14,.02,52,.004),'#e9edf7',{at:[0,.716,0],kind:'gloss',jitter:.02});for(const[r,c]of[[R*.72,'#f2c14e'],[R*.38,'#e4596a']]as const)b.add(torus(r,.035,4,54),c,{at:[0,.727,0],rot:[Math.PI/2,0,0],scale:[1,1,.12]});for(let i=0;i<32;i++){const a=i/32*6.283;b.add(box(.27,.05,.1,.015),i%2?'#ffffff':'#e4596a',{at:[Math.sin(a)*(R-.05),.725,Math.cos(a)*(R-.05)],rot:[0,a,0]});if(i%2)b.add(ball(.035,1),glow('#ffe08a',1.9),{at:[Math.sin(a)*(R+.02),.62,Math.cos(a)*(R+.02)],kind:'glow'});}b.add(taper(1.0,1.0,2.6,2.6,.4,.1),'#3a4876',{at:[0,.4,0]});b.add(cyl(.35,.6,.25,14),'#2c375c',{at:[0,.12,0]});for(let i=0;i<9;i++){const a=i*.7;b.add(blob(.26,1,.16,i+2,.55),'#f2f5fc',{at:[Math.sin(a)*(R*.75+(i%3)*.5),.12,Math.cos(a)*(R*.75+(i%3)*.5)]});}}));
 }
 where(A:Actor,r:Runner):Where{
  const q=this.ahead(r);let[x,z]=this.at(q.x,q.y),y=this.floor+.01;const v=Math.hypot(r.vx,r.vy);if(r.drive&&r.hp>0&&Math.hypot(r.tx-r.x,r.ty-r.y)>20)A.num.yaw=Math.atan2(r.tx-r.x,r.ty-r.y);else if(v>40&&A.num.yaw===undefined)A.num.yaw=Math.atan2(r.vx,r.vy);
  if(r.hp<=0&&A.c){A.gone+=this.dt;const d=Math.hypot(x,z)||1,k=A.gone;x+=x/d*k*1.5;z+=z/d*k*1.5;y-=Math.max(0,k-.08)**2*6;A.c.visible=k<1;}else if(A.c){A.gone=0;A.c.visible=true;}
  return{x,z,y,yaw:A.num.yaw??Math.atan2(-x,-z)};
 }
 private dt=.016;frame(dt:number,t:number){this.dt=dt;super.frame(dt,t);}
 move(A:Actor,p:Pose){A.gait=0;const turn=clamp(A.vx*.5,-1,1);drive(p,turn,A.act==='boost'||A.act==='hurt'?A.since:9);if(A.gone>0){p.l=[.36,1.2,.05];p.r=[-.36,1.2,.05];p.open=.9;p.brow=1;}}
 after(A:Actor,r:Runner){const car=this.tool(A,'car',()=>{const c=this.v.color(A.i);return model(b=>{b.add(cyl(.34,.34,.13,22,.05),'#2b2f40',{at:[0,.11,0]});b.add(torus(.335,.055,7,26),'#3a4057',{at:[0,.12,0],rot:[Math.PI/2,0,0]});b.add(taper(.5,.56,.4,.44,.2,.08,2),c,{at:[0,.24,.02],kind:'gloss'});b.add(box(.3,.1,.16,.04),tone(c,.08),{at:[0,.33,.2],rot:[.35,0,0],kind:'gloss'});b.add(box(.34,.3,.07,.03),tone(c,-.12),{at:[0,.44,-.22],rot:[-.14,0,0]});b.add(torus(.085,.014,5,16),'#23283a',{at:[0,.56,.2],rot:[-.9,0,0]});b.add(cyl(.012,.012,.16,6),'#23283a',{at:[0,.48,.24],rot:[.7,0,0]});for(const s of[-1,1])b.add(ball(.036,1),glow('#fff0b8',1.9),{at:[s*.14,.26,.29],kind:'glow'});b.add(cyl(.008,.008,.95,5),'#c9d0dc',{at:[0,.85,-.27],rot:[-.05,0,0],kind:'metal'});b.add(ball(.028,0),glow(c,1.8),{at:[0,1.33,-.29],kind:'glow'});});});car.position.set(0,0,0);const w=Math.hypot(r.vx,r.vy);this.cars[A.i]=car as THREE.Group;const hit=A.num.v!==undefined?Math.hypot(r.vx-A.num.vx,r.vy-A.num.vy):0;if(hit>75&&A.since>.12&&this.v.live&&r.hp>0){this.sfx('punch',.55,.9);this.sfx('bounce',.5,.6);this.fx.sparks([A.x,A.y+.25,A.z],'#ffe08a',9);if(A.i===this.v.seat)this.v.t.e.shake(.05);A.act='hurt2';A.since=0;}A.num.v=w;A.num.vx=r.vx;A.num.vy=r.vy;if(A.act==='hurt2')car.position.y=Math.sin(clamp(A.since/.25)*Math.PI)*.04;}
 did(A:Actor,r:Runner){if(r.act==='boost'&&this.v.live){A.num.vx=r.vx;A.num.vy=r.vy;const s=Math.sin(A.yaw),c=Math.cos(A.yaw);this.fx.burst([A.x-s*.35,A.y+.15,A.z-c*.35],{n:20,color:['#ffb347','#ff6b4a','#fff0b8'],speed:1.3,up:.4,size:.035,life:.5,glow:2,dir:[-s,0,-c]});this.sfx('whoosh',.7,.8);}}
 protected tap=()=>{this.act('boost');};
 tick(dt:number){
  this.steer();const t=this.v.live&&this.a.phase==='play'?Math.max(0,this.v.clock):this.v.live?this.a.time:0,k=ringReach(t)/ringReach(0),s=this.deck.scale.x+(k-this.deck.scale.x)*damp(10,dt);this.deck.scale.set(s,1,s);
  if(k<1&&!this.warned){this.warned=true;this.v.t.e.shake(.04);this.sfx('slam',.5,.6);}else if(k===1)this.warned=false;
 }
 demo(t:number){this.a.people.forEach((r,i)=>{const a=t*.9+i*1.57,R=95+45*Math.sin(t*1.3+i*2),x=400+Math.cos(a)*R,y=240+Math.sin(a)*R;r.vx=(x-r.x)*9;r.vy=(y-r.y)*9;r.tx=x+r.vx;r.ty=y+r.vy;r.drive=true;r.x=x;r.y=y;});}
 shot(){return this.cam([0,5.1,5.1],[0,.45,.25],41,2.9);}
 hint(){const r=this.me;return!r?'':r.hp<=0?'Over the edge. Cheer for someone.':this.v.clock>11&&this.v.clock<16?'The ring is closing in!':'Hold to steer, let go to coast · Tap to boost';}
 score(r:Runner){return r.hp>0?r.points+' s':'Out';}
}

// --- coins from the sky ------------------------------------------------------------------------------
export class Coins extends Play{
 private last=-1;private goal=400;private moved=false;private keys=new Set<string>();private sx=.0088;
 private at(x:number,y:number):V3{return[(x-400)*this.sx,1.42+(422-y)*.0068,.75];}
 set(){
  this.floor=.06;this.add(model(b=>{b.add(box(7.9,.06,2.9,.03),'#7a5aa6',{at:[0,.03,.3],jitter:.04});for(let i=0;i<20;i++)b.add(box(.37,.012,2.8,.004),i%2?'#c99b66':'#b98a57',{at:[-3.62+i*.38,.057,.3],kind:'gloss',jitter:.05});
   // A night-market backdrop with a big piggy bank tipping out the coins.
   b.add(box(7.9,3.5,.12,.03),'#3a2d63',{at:[0,1.75,-1.25]});for(let i=0;i<26;i++)b.add(ball(.02+(i%3)*.01,0),glow('#ffe6a8',1.5),{at:[((i*97)%740)/100-3.7,1+((i*53)%230)/100,-1.17],kind:'glow'});for(const s of[-1,1]){for(let i=0;i<5;i++)b.add(box(.34-.02*i,3.5,.1,.04),i%2?'#c9405a':'#a8304a',{at:[s*(3.85-i*.25),1.75,-1.05+(i%2)*.08]});b.add(box(.1,.06,.3,.02),'#ffd257',{at:[s*3.3,1.5,-.95],kind:'gloss'});}b.add(box(8,.5,.3,.06),'#c9405a',{at:[0,3.55,-.95]});for(let i=0;i<20;i++)b.add(ball(.055,1),'#ffd257',{at:[-3.8+i*.4,3.29,-.82],kind:'gloss'});
   b.add(blob(.62,2,.02,3,.86),'#ff9fb2',{at:[0,3.25,-.75],kind:'gloss'});b.add(cyl(.17,.19,.16,14,.03),'#ff86a0',{at:[0,3.12,-.12],rot:[Math.PI/2,0,0]});for(const s of[-1,1]){b.add(ball(.03,1),'#3a2030',{at:[s*.06,3.14,-.03]});b.add(ball(.045,1),'#2a1a2a',{at:[s*.24,3.42,-.25]});b.add(cone(.13,.22,4),'#ff86a0',{at:[s*.33,3.78,-.6],rot:[0,0,-s*.3]});b.add(cyl(.09,.1,.24,8),'#ff86a0',{at:[s*.3,2.76,-.6]});}
  }));
 }
 where(A:Actor,r:Runner):Where{const q=this.ahead(r);return{x:this.at(q.x,0)[0],z:.75+(A.i%2)*.02,yaw:clamp(r.vx/500,-.8,.8)};}
 move(A:Actor,p:Pose,_r:Runner,t:number){basket(p,t,A.since,A.act);}
 after(A:Actor){const o=this.tool(A,'basket',()=>{const c=this.v.color(A.i);return model(b=>{b.add(lathe([[.0,0],[.17,0],[.25,.2],[.265,.21],[.25,.22],[.23,.2],[.155,.03],[0,.03]],14),'#d9a566',{jitter:.12});b.add(torus(.255,.02,5,20),c,{at:[0,.21,0],rot:[Math.PI/2,0,0]});b.add(torus(.215,.014,5,18),c,{at:[0,.11,0],rot:[Math.PI/2,0,0]});});}),l=fist(A.c,'l'),r=fist(A.c,'r');o.position.set((l[0]+r[0])/2,(l[1]+r[1])/2+.01,(l[2]+r[2])/2);o.rotation.z=Math.atan2(l[1]-r[1],l[0]-r[0])*.7;}
 private coin(){return model(b=>{b.add(cyl(.1,.1,.026,20,.006),'#ffc93f',{rot:[Math.PI/2,0,0],kind:'metal'});b.add(torus(.08,.009,4,20),'#fff0b0',{at:[0,0,.013],kind:'gloss'});b.add(torus(.08,.009,4,20),'#fff0b0',{at:[0,0,-.013],kind:'gloss'});b.add(box(.02,.075,.034,.005),'#fff0b0',{kind:'gloss'});});}
 private bomb(){return model(b=>{b.add(ball(.125,2),'#2a2d3b',{kind:'gloss'});b.add(cyl(.035,.035,.04,8),'#565d70',{at:[0,.125,0]});b.add(tube([[0,.14,0],[.03,.2,0],[.08,.21,0]],.009,4),'#d9b98a');b.add(ball(.028,0),glow('#ff7a3c',3),{at:[.085,.215,0],kind:'glow'});for(const s of[-1,1])b.add(box(.04,.014,.01,.003),'#ff6b5a',{at:[s*.045,.02,.118],rot:[0,0,-s*.4]});});}
 tick(dt:number){
  const list=this.a.pieces.filter(p=>p.type==='coin'||p.type==='bomb');
  this.keep('fall',list,p=>p.type+p.x+':'+Math.round(p.vy),p=>p.type==='coin'?this.coin():this.bomb(),(o,p)=>{const q=this.ahead(p),s=this.at(q.x,q.y);o.position.set(s[0],Math.max(this.floor+.1,s[1]),s[2]);if(p.type==='coin')o.rotation.y+=dt*6;else o.rotation.z=Math.sin(this.t*5+p.x)*.3;},(o,k)=>{if(!this.v.live||this.a.phase!=='play')return;const coin=k.startsWith('coin');if(o.position.y<.75){if(coin)this.drop(o,[(Math.random()-.5),1,.3],{life:.5});else{this.fx.puff(o.position,'#5a5568',7);}return coin;}const by=this.actors.reduce<Actor|undefined>((a,b)=>!a||Math.abs(b.x-o.position.x)<Math.abs(a.x-o.position.x)?b:a,undefined),mine=by?.i===this.v.seat;if(coin){this.sfx('coin',mine?.5:.12);this.fx.burst(o.position,{n:6,color:'#ffe08a',speed:.8,up:1,size:.016,life:.45,glow:2});}else{this.sfx('explode',mine?.5:.2,1.4);this.fx.burst(o.position,{n:26,color:['#ff7a3c','#ffd24a','#4a4552'],speed:1.6,up:1,size:.035,life:.6});if(by){by.act='hurt';by.since=0;}if(mine)this.v.t.e.shake(.08);}});
  const r=this.me;if(!r)return;if(this.keys.size){this.goal=clamp(r.x+((this.keys.has('d')||this.keys.has('arrowright')?1:0)-(this.keys.has('a')||this.keys.has('arrowleft')?1:0))*130,0,800);this.moved=true;}if(this.moved&&this.v.open&&this.t-this.last>.07){this.last=this.t;this.moved=false;this.v.send('aim',{x:this.goal,y:422});}
 }
 calm(){this.keys.clear();}
 private follow(){const e=this.v.t.e,p=e.ray.ray.intersectPlane(wall,new THREE.Vector3());if(p){this.goal=clamp(p.x/this.sx+400,0,800);this.moved=true;}}
 hover(){this.follow();}
 down():Drag{this.follow();this.shove();return{move:()=>this.follow()};}
 private shove(){const r=this.me;if(!r||!this.v.open||r.cool>0||!this.a.people.some(q=>q!==r&&Math.abs(q.x-r.x)<115))return;this.v.send('act');this.jump('shove');this.sfx('whoosh',.4);}
 key(k:string,down:boolean,e:KeyboardEvent){if(k===' '){if(down&&!e.repeat)this.shove();return true;}if(!['a','d','arrowleft','arrowright'].includes(k))return;if(down)this.keys.add(k);else this.keys.delete(k);return true;}
 did(_A:Actor,r:Runner){if(r.act==='hurt')this.sfx('punch',.4);}
 demo(t:number){this.a.people.forEach((r,i)=>{const x=160+i*160+Math.sin(t*1.4+i*2)*75;r.vx=(x-r.x)*9;r.x=x;});this.a.pieces=Array.from({length:14},(_,i)=>{const u=(t*.45+i*.37)%1.15;return{...piece(i%5?'coin':'bomb',60+(i*131)%690,u*420),vy:150+i};});}
 shot(){return this.cam([0,2.15,6.6],[0,1.95,0],43,3.9);}
 wide(){return this.shot();}
 hint(){return this.me?'Your player runs under the pointer · Click to shove':'';}
}
const wall=new THREE.Plane(new THREE.Vector3(0,0,1),-.75);
