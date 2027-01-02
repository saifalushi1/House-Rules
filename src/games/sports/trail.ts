import * as THREE from 'three';
import {pathSpace,type Runner} from '../../../shared/arcade';
import {ball,blob,box,clamp,cone,cyl,damp,Label,model,torus,tube,type V3} from '../../core/kit';
import {Character,lookFor} from '../../core/character';
import type {Pose} from '../../core/character';
import type {Drag} from '../../core/engine';
import {Play,type Actor,type Where} from './play';

const N=36;
/** Treasure Rush: an island you walk around, a fork to choose, and a merchant to talk to. */
export class Trail extends Play{
 private merchant!:Character;private wares:Record<string,THREE.Group>={};private gates:Record<string,THREE.Group>={};private labels:Label[]=[];private hot='';
 /** Tile `k` around the shore, starting at the front. */
 private tile(k:number):[number,number]{const a=-k/N*Math.PI*2+1.98,sx=Math.cos(a),sz=Math.sin(a),p=.72;return[Math.sign(sx)*Math.abs(sx)**p*3.25,Math.sign(sz)*Math.abs(sz)**p*2.15-.1];}
 set(){
  this.floor=.2;const pad=this.floor;this.add(model(b=>{
   b.add(cyl(4.25,4.3,.06,48,.02),'#3f9ec4',{at:[0,.03,-.1],scale:[1,1,.74],kind:'gloss',jitter:.04});for(let i=0;i<20;i++){const a=i*.314;b.add(torus(.16,.01,3,10,2.2),'#c5ecf7',{at:[Math.cos(a)*4,.065,Math.sin(a)*2.92-.1],rot:[Math.PI/2,0,a]});}
   b.add(cyl(3.85,3.95,.1,40,.04),'#f0d79c',{at:[0,.09,-.1],scale:[1,1,.72],jitter:.05});b.add(cyl(3.6,3.72,.08,38,.03),'#7dbb5c',{at:[0,.13,-.1],scale:[1,1,.7],jitter:.07});
   for(let k=0;k<N;k++){const[x,z]=this.tile(k),s=pathSpace(k),c=s==='trap'?'#e05a52':s==='stash'?'#f5c542':k?k%2?'#f3e4c3':'#e6d0a2':'#ffffff';b.add(cyl(.2,.215,.05,10,.016),c,{at:[x,pad-.03,z],jitter:.05});if(s==='trap'){for(let i=0;i<4;i++)b.add(cone(.028,.1,4),'#8b2f2c',{at:[x+Math.cos(i*1.57)*.09,pad+.03,z+Math.sin(i*1.57)*.09]});}if(s==='stash')b.add(cyl(.07,.07,.02,12,.005),'#fff0b0',{at:[x,pad+.005,z],kind:'metal'});if(!k){b.add(cyl(.016,.02,.8,6),'#7a5338',{at:[x+.2,pad+.38,z+.1]});b.add(box(.34,.2,.012,.003),'#ffffff',{at:[x+.38,pad+.67,z+.1]});for(let i=0;i<6;i++)b.add(box(.056,.1,.014,.001),'#23283a',{at:[x+.24+i*.056,pad+.62+(i%2)*.1,z+.1]});}}
   for(const[x,z,h]of[[-3.65,1.0,1.0],[3.62,.95,1.15],[-3.3,-1.5,1.3],[2.9,-1.72,1.2]]as V3[]){b.add(tube([[x,.15,z],[x+.06,.15+h*.5,z],[x+.2,.15+h,z+.04]],.045,6,8),'#a8774a');for(let i=0;i<6;i++){const a=i*1.05;b.add(tube([[x+.2,.15+h,z+.04],[x+.2+Math.cos(a)*.26,.22+h,z+.04+Math.sin(a)*.26],[x+.2+Math.cos(a)*.5,.03+h,z+.04+Math.sin(a)*.5]],.035,3,6),i%2?'#4f9e50':'#63b35a',{kind:'leaf'});}for(let i=0;i<2;i++)b.add(ball(.05,1),'#7a5030',{at:[x+.17+i*.09,.07+h,z+.08]});}
  }));
  const pick=(key:string,o:THREE.Group,tip:string)=>{o.userData.pick={enabled:()=>this.v.open&&(key in this.wares||this.can(key)),click:()=>this.choose(key),hover:(on:boolean)=>{this.hot=on?key:this.hot===key?'':this.hot;},tip,cursor:'pointer'};this.add(o);};
  const ridge=this.gates.ridge=new THREE.Group();ridge.position.set(-1.25,pad-.03,-.75);ridge.add(model(b=>{for(const[x,z,r,h]of[[0,0,.72,1.5],[-.62,.1,.5,.95],[.6,.12,.46,.8]]as const){b.add(cone(r,h,6),'#8d7f8e',{at:[x,h/2,z],jitter:.1});b.add(cone(r*.42,h*.42,6),'#fbfdff',{at:[x,h*.8,z],jitter:.03});}b.add(tube([[-.3,.03,.75],[.1,.25,.58],[-.15,.5,.45],[.12,.78,.3]],.035,5,20),'#e9cf9a');b.add(box(.3,.24,.03,.01),'#7a5338',{at:[.45,.42,.72]});b.add(cyl(.016,.018,.4,5),'#7a5338',{at:[.45,.2,.71]});b.add(cone(.07,.11,3),'#ffd257',{at:[.45,.43,.745],rot:[0,0,0],scale:[1,1,.2]});}));pick('ridge',ridge,'Ridge: five steps, but one in three is a trap');
  const river=this.gates.river=new THREE.Group();river.position.set(1.15,pad-.03,-.7);river.add(model(b=>{b.add(tube([[-.75,.01,-.7],[-.2,.02,-.3],[.15,.02,.15],[-.05,.02,.7]],.17,6,26),'#4fb0dc',{scale:[1,.25,1],kind:'gloss'});for(let i=0;i<8;i++)b.add(blob(.08+(i%3)*.03,0,.25,i+2,.7),i%2?'#a59a8c':'#b8ad9e',{at:[-.6+i*.14+(i%2?.35:-.22),.06,-.55+i*.17]});for(let i=0;i<6;i++)b.add(box(.13,.035,.46,.01),i%2?'#b98450':'#c9955e',{at:[-.27+i*.14,.16+Math.sin(i/5*3.14)*.08,.12],jitter:.1});for(const s of[-1,1]){b.add(tube([[-.33,.34,.12+s*.24],[.08,.46,.12+s*.24],[.48,.34,.12+s*.24]],.014,5,10),'#8a5f3e');for(const x of[-.33,.48])b.add(cyl(.02,.025,.34,6),'#8a5f3e',{at:[x,.2,.12+s*.24]});}for(const[x,z]of[[-.7,.3],[.65,-.35],[.75,.5]]){b.add(cone(.16,.4,7),'#3f8a58',{at:[x,.3,z]});b.add(cone(.12,.3,7),'#54a368',{at:[x,.5,z]});}}));pick('river',river,'River: two safe steps');
  for(const[key,x,y,z,text]of[['ridge',-1.35,1.86,-.75,'Ridge · 5 steps'],['river',1.3,1.2,-.7,'River · 2 steps']]as const){const l=new Label(text,{width:1.9,height:.3,size:.22,weight:800,color:'#ffffff',shadow:'rgba(20,20,40,.8)'});l.position.set(x,y,z);l.raycast=()=>{};l.userData.key=key;this.labels.push(l);this.add(l);}
  // The stall, its keeper and the two things worth buying.
  const stall=new THREE.Group();stall.position.set(0,pad-.03,.42);stall.add(model(b=>{b.add(box(1.25,.42,.36,.03),'#8a5f3e',{at:[0,.21,.12]});b.add(box(1.34,.045,.44,.014),'#c99b66',{at:[0,.44,.12]});for(const s of[-1,1]){b.add(cyl(.022,.026,1.35,6),'#7a5338',{at:[s*.62,.67,-.28]});b.add(cyl(.022,.026,1.2,6),'#7a5338',{at:[s*.62,.6,.3]});}for(let i=0;i<7;i++)b.add(box(.2,.03,.78,.008),i%2?'#fbf3e0':'#e6503f',{at:[-.6+i*.2,1.33,.0],rot:[.22,0,0]});for(let i=0;i<7;i++)b.add(cyl(.1,.1,.03,10,.004),i%2?'#fbf3e0':'#e6503f',{at:[-.6+i*.2,1.22,.39],rot:[Math.PI/2,0,0]});}));/* A near miss at the counter must not choose the river behind it. */stall.userData.pick={click:()=>{},cursor:'default'};this.add(stall);
  const m=this.merchant=new Character({...lookFor('Merchant','#4a8a7a'),style:9,beard:3});m.scale.setScalar(.92);m.position.set(0,pad-.03,.12);m.set('stand',(t,p)=>{p.l=[.2,.56+Math.sin(t*1.3)*.01,.25];p.r=[-.2,.56,.25];p.smile=.8;});this.add(m);for(let i=0;i<12;i++)m.update(.05,i*.05);
  const boots=this.wares.boots=new THREE.Group();boots.position.set(-.33,pad+.44,.56);boots.add(model(b=>{for(const s of[-1,1]){b.add(box(.075,.07,.16,.025),'#c8553a',{at:[s*.055,.035,.03]});b.add(cyl(.04,.042,.13,9),'#c8553a',{at:[s*.055,.1,-.025]});b.add(torus(.041,.011,5,12),'#ffd257',{at:[s*.055,.16,-.025],rot:[Math.PI/2,0,0]});b.add(cone(.03,.11,4),'#fff6df',{at:[s*.1,.11,-.03],rot:[0,0,-s*1.1],scale:[1,1,.35]});}}));pick('boots',boots,'Boots, 4 coins: two extra steps this turn');
  const shield=this.wares.shield=new THREE.Group();shield.position.set(.33,pad+.44,.55);shield.add(model(b=>{b.add(cyl(.12,.125,.03,18,.008),'#3f86d8',{at:[0,.14,0],rot:[Math.PI/2-.15,0,0]});b.add(torus(.12,.013,6,20),'#ffd257',{at:[0,.14,0],rot:[-.15,0,0],kind:'metal'});b.add(ball(.032,1),'#ffd257',{at:[0,.14,.025],kind:'metal'});}));pick('shield',shield,'Shield, 3 coins: stops one trap or raid');
  for(const[x,t]of[[-.33,'4'],[.33,'3']]as const){const l=new Label(t+' ¢',{width:.3,height:.14,size:.12,weight:800,color:'#ffe08a',shadow:'rgba(30,20,10,.8)'});l.position.set(x,pad+.31,.73);l.raycast=()=>{};this.add(l);}
  for(const o of[...Object.values(this.wares)])o.add(hitbox(.34,.34,.3,.13));ridge.add(hitbox(1.9,1.6,1,.75));river.add(hitbox(1.6,.8,1.5,.35));
 }
 protected focus(){const c=this.mine?.c;return c?[c.face3()]:[];}
 private can(key:string){const r=this.me;return!!r&&!r.route&&(key==='boots'?r.coins>=4&&!r.boots:key==='shield'?r.coins>=3&&!r.shield:true);}
 private choose(key:string){if(!this.v.open||!this.can(key))return;this.v.send(key);this.sfx(key==='ridge'||key==='river'?'step':'cash',.7);if(key==='boots'||key==='shield'){const o=this.wares[key],A=this.mine;void this.merchant.play('yes');if(A&&o){const c=o.children[0].clone();this.fx.toss(c,o.getWorldPosition(new THREE.Vector3()),A.c.hand('r'),480,.5,()=>c.removeFromParent());void A.c.play('cheer');}}}
 down(_e:PointerEvent):Drag|void{const r=this.me,e=this.v.t.e;if(!r||!this.v.open||r.route||r.attempts||r.coins<2)return;const b=e.el.getBoundingClientRect(),x=e.pointerPx.x-b.left,y=e.pointerPx.y-b.top;for(const A of this.actors){if(A.i===this.v.seat)continue;const f=e.screen(A.c.position),h=e.screen(A.c.top());if(Math.abs(x-f.x)<Math.max(16,(f.y-h.y)*.28)&&y>h.y&&y<f.y+8){const rival=this.a.people[A.i];if(rival?.away)continue;if(!rival?.coins&&!rival?.shield){this.fx.text('Empty purse',A.c.top(),{color:'#ffb3a6',size:.17,ms:1000});return{};}this.v.send('raid',{x:A.i});void this.mine?.c.play('point');this.sfx('whoosh',.6);return{};}}}
 key(k:string,down:boolean,e:KeyboardEvent){const m:Record<string,string>={'1':'river','2':'ridge','3':'boots','4':'shield','5':'raid'};if(!down||e.repeat||!m[k])return;if(m[k]==='raid'){if(this.v.open)this.v.send('raid');}else this.choose(m[k]);return true;}
 where(A:Actor,r:Runner):Where{
  if(A.num.at===undefined)A.num.at=r.steps;const n=A.num.at,d=r.steps-n,same=this.a.people.filter((q,i)=>i<A.i&&Math.round(this.actors[i]?.num.at??q.steps)%N===Math.round(n)%N).length,all=this.a.people.length,spread=(k:number):[number,number]=>{const[x,z]=this.tile(Math.round(k)),out=Math.hypot(x,z)||1,s=same?(same%2?1:-1)*Math.ceil(same/2)*.42:0;return[x-z/out*s+x/out*(same?.12:0),z+x/out*s+z/out*(same?.1:0)];};void all;
  if(Math.abs(d)>.01){const goal=Math.min(Math.abs(d),this.dt*4.6)*Math.sign(d);A.num.at=n+goal;const a=this.tile(Math.floor(A.num.at)),b=this.tile(Math.floor(A.num.at)+1),u=A.num.at-Math.floor(A.num.at);if(Math.floor(A.num.at)!==Math.floor(n))this.sfx('step',A.i===this.v.seat?.7:.2);return{x:a[0]+(b[0]-a[0])*u,z:a[1]+(b[1]-a[1])*u,y:this.floor+Math.abs(Math.sin(u*Math.PI))*.14,yaw:Math.atan2(b[0]-a[0],b[1]-a[1])+(d<0?Math.PI:0)};}
  if(this.a.phase==='play'&&r.route){const ridge=r.route==='ridge',k=A.i-(all-1)/2;return{x:(ridge?-1.35:1.1)+k*.16,z:.22+(A.i%2)*.16,yaw:Math.PI,speed:3.2};}
  const[x,z]=spread(n);return{x,z,yaw:Math.atan2(-x*.4,2.6-z),speed:3.4};
 }
 private dt=.016;frame(dt:number,t:number){this.dt=dt;super.frame(dt,t);}
 move(A:Actor,p:Pose,r:Runner){if(r.note==='Raided!'&&A.num.raid!==this.a.serial){A.num.raid=this.a.serial;A.act='hurt';A.since=0;}void p;}
 after(A:Actor,r:Runner){
  const s=this.tool(A,'shield',()=>model(b=>{b.add(cyl(.15,.155,.03,18,.008),'#3f86d8',{rot:[Math.PI/2,0,0]});b.add(torus(.15,.014,6,20),'#ffd257',{kind:'metal'});b.add(ball(.035,1),'#ffd257',{at:[0,0,-.025],kind:'metal'});}));s.visible=r.shield;s.position.set(0,.92,-.17);
  const w=this.tool(A,'wings',()=>model(b=>{for(const s of[-1,1])b.add(cone(.045,.17,4),'#fff6df',{at:[s*.17,.13,-.04],rot:[0,0,-s*1.1],scale:[1,1,.35]});}));w.visible=r.boots;
  const c=this.tool(A,'purse',()=>model(b=>{b.add(blob(.07,1,.08,4,.95),'#a8774a');b.add(torus(.035,.01,5,10),'#ffd257',{at:[0,.055,0],rot:[Math.PI/2,0,0]});}));c.position.set(.17,.58,.05);c.scale.setScalar(.7+clamp(r.coins/25)*.9);
  if(A.num.coins!==undefined&&r.coins>A.num.coins&&this.v.live){this.sfx('coin',A.i===this.v.seat?.5:.15);this.fx.burst(A.c.face3(),{n:8,color:'#ffd257',speed:.9,up:1.2,size:.02,life:.6,glow:1.8});}A.num.coins=r.coins;
 }
 tick(dt:number,t:number){
  this.merchant.update(dt,t);if(!this.v.live){for(const l of this.labels)l.visible=false;return;}
  const cam=this.v.t.e.camera;for(const l of this.labels){l.quaternion.copy(cam.quaternion);const key=l.userData.key as string;l.visible=this.v.open&&!this.me?.route;l.scale.setScalar(l.scale.x+((this.hot===key?1.18:1)-l.scale.x)*damp(12,dt));}
  for(const[k,o]of Object.entries(this.wares)){const on=this.v.open&&this.can(k),s=this.hot===k?1.2:1;o.scale.setScalar(o.scale.x+(s-o.scale.x)*damp(12,dt));o.children[0].position.y=on?Math.abs(Math.sin(t*3+(k==='boots'?0:1)))*.035:0;o.children[0].rotation.y=on?Math.sin(t*1.4)*.35:0;}
 }
 demo(t:number){this.a.people.forEach((r,i)=>{r.steps=Math.floor(t*.55+i*5)+3;r.shield=i===1;r.boots=i===2;});}
 shot(){
  const s=this.cam([0,5.1,6],[0,.25,.1],41,4),r=this.me;
  // While choosing on a tall screen, both ways and the stall matter more than my own feet.
  if(this.v.t.e.portrait&&this.v.open&&r&&!r.route){s.pos[0]=0;s.look[0]=0;}
  return s;
 }
 wide(){return this.cam([0,7.4,3.2],[0,0,-.1],42,4);}
 hint(){const r=this.me;return!r?'':this.a.phase==='result'?'':r.route?'You chose the '+r.route+'. Waiting for the others.':'Shop at the stall, click a rival to raid for 2 coins, then click the ridge or the river';}
 score(r:Runner){return r.steps+' steps · '+r.coins+' ¢';}
}
const hitbox=(w:number,h:number,d:number,y:number)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshBasicMaterial({visible:false}));m.position.y=y;return m;};
