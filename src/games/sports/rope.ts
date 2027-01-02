import * as THREE from 'three';
import {beat,type Runner} from '../../../shared/arcade';
import {ball,blob,box,clamp,cyl,damp,glow,model,tube,torus} from '../../core/kit';
import type {Pose} from '../../core/character';
import {haul} from '../../core/sports';
import type {Drag} from '../../core/engine';
import {BLUE,RED} from './rallies';
import {Play,type Actor,type Where} from './play';
const K=.0042,H=.8;
export class Tug extends Play{
 private rope=new THREE.Group();private lit!:THREE.Object3D;private knot=0;private from={x:0,y:0};
 set(){
  this.floor=.07;this.add(model(b=>{b.add(box(8.6,.07,3.4,.03),'#63a552',{at:[0,.035,0],jitter:.06});for(const s of[-1,1]){b.add(box(2.9,.012,1.5,.004),s<0?'#6fa4de':'#e58a8f',{at:[s*2.75,.07,0],jitter:.05});b.add(box(.07,.016,1.9,.004),'#fffaf0',{at:[s*300*K,.074,0]});b.add(cyl(.018,.022,1,6),'#8a6a4a',{at:[s*300*K,.55,-1.05]});b.add(new THREE.ConeGeometry(.12,.34,3),s<0?BLUE:RED,{at:[s*300*K+.16,.92,-1.05],rot:[0,0,-Math.PI/2],scale:[1,1,.08]});}
   b.add(cyl(.95,1.0,.03,22,.01),'#6b4a33',{at:[0,.07,0],scale:[1,1,.72],jitter:.1});b.add(cyl(.82,.82,.012,22,.003),'#8a6244',{at:[0,.088,0],scale:[1,1,.72],kind:'gloss',jitter:.1});for(let i=0;i<14;i++){const a=i*.449;b.add(blob(.08+(i%3)*.03,0,.2,i+2,.7),'#a59a8c',{at:[Math.cos(a)*1.0,.08,Math.sin(a)*.74]});}
   const c=['#e4596a','#f2c14e','#56b6c2','#7bc67b','#f3efe6'];for(let k=0;k<2;k++){b.add(box(7.8,.24+k*.22,.36,.03),'#7a5a42',{at:[0,.12+k*.11,-1.85-k*.38]});for(let i=0;i<15;i++){const x=-3.6+i*.51+k*.2,y=.38+k*.22;b.add(blob(.13,1,.06,i+k*31,1.2),c[(i*3+k)%5],{at:[x,y+.06,-1.85-k*.38]});b.add(ball(.08,1),['#f3cfb3','#c18153','#7d4e2f','#e8b48f'][(i+k)%4],{at:[x,y+.27,-1.85-k*.38]});}}
  }));
  const pts:[number,number,number][]=Array.from({length:12},(_,i)=>[-3.9+i*.71,H,0]);this.rope.add(model(b=>{b.add(tube(pts,.026,7,60),'#d9bd8b',{jitter:.14});b.add(ball(.075,1),'#e6503f',{at:[0,H,0]});b.add(box(.05,.34,.02,.008),'#e6503f',{at:[0,H-.2,0]});for(const s of[-1,1])b.add(torus(.034,.012,5,10),'#fffaf0',{at:[s*.5,H,0],rot:[0,Math.PI/2,0]});}));this.lit=model(b=>b.add(tube(pts,.031,7,60),glow('#ffd257',2.1),{kind:'glow'}));this.rope.add(this.lit);this.add(this.rope);
 }
 private side(r:Runner){return r.team?1:-1;}
 where(A:Actor,r:Runner):Where{const s=this.side(r),k=this.a.people.slice(0,A.i).filter(p=>p.team===r.team&&!p.away).length,end=this.a.phase==='result'&&Math.abs(this.a.tug)>=300&&Math.sign(this.a.tug)!==s;return{x:this.knot+s*(.85+k*.66)-(end?s*.5:0),z:s*.2,yaw:-s*Math.PI/2};}
 move(A:Actor,p:Pose,_r:Runner,t:number){haul(p,t+A.i,A.since,A.act);const v=A.vz;if(Math.abs(v)>.15){const f=Math.sin(A.gait)*.12;p.fl[2]+=f;p.fr[2]-=f;}}
 did(A:Actor,r:Runner){if(!this.v.live)return;if(r.act==='heave'){this.fx.text('Heave!',A.c.top(),{color:'#ffd98a',size:.16,ms:800});this.sfx('punch',.5,.8);this.fx.puff([A.x,this.floor+.05,A.z],'#a98a66',7);if(A.i===this.v.seat)this.v.t.e.shake(.03);}else if(r.act==='pull'&&A.i===this.v.seat)this.sfx('step',.9,.8);}
 tick(dt:number){this.knot+=(clamp(this.a.tug,-330,330)*K-this.knot)*damp(9,dt);this.rope.position.x=this.knot;this.rope.position.y=Math.sin(this.t*23)*.004;this.lit.visible=this.a.phase==='play'&&this.v.clock>0&&Math.abs(beat(this.v.clock)-.5)<.16;}
 private pull(){const r=this.me;if(!r||!this.v.open||r.cool>0)return;this.v.send('act');this.jump(Math.abs(beat(this.v.clock)-.5)<.16&&r.power<=0?'heave':'pull');}
 down(e:PointerEvent):Drag{this.from={x:e.clientX,y:e.clientY};this.pull();return{move:m=>{const d=Math.hypot(m.clientX-this.from.x,m.clientY-this.from.y);if(d>70){this.from={x:m.clientX,y:m.clientY};this.pull();}}};}
 key(k:string,down:boolean,e:KeyboardEvent){if(k===' '){if(down&&!e.repeat)this.pull();return true;}}
 demo(t:number){this.a.tug=Math.sin(t*.8)*150;this.a.people.forEach((r,i)=>{const k=Math.floor(t*1.6+i*.3);if(this.actors[i].num.k!==k){this.actors[i].num.k=k;r.act=k%3?'pull':'heave';r.moves++;}});}
 shot(){const n=this.a.people.length;return this.cam([0,2.3,4.6+Math.max(0,n-4)*.28],[0,.72,-.2],44,1.6+Math.ceil(n/2)*.66);}
 hint(){return this.me?'Click or yank the pointer · Pull when the rope glows for a big heave':'';}
 score(r:Runner){const d=Math.round(this.a.tug*this.side(r)/3);return(d>0?'+':'')+d+'%';}
}
