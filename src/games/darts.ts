import * as THREE from 'three';
import type {GameEvent,PublicPlayer,View} from '../../shared/types';
import {dartNumbers,dartScore} from '../../shared/club';
import {chaosDartsPerTurn} from '../../shared/chaos-policy';
import {box,canvas,cone,cyl,ease,FONT,glow,Label,mix,model,tone,torus,type V3} from '../core/kit';
import {aimDart} from '../core/clips';
import {AimView} from './aim';
import type {Shot,Spot} from './base';

const R=.56,C:V3=[0,1.62,-2.7],FACE=C[2]+.075,LINE=.35;
const arc=(r0:number,r1:number,i:number,n=1)=>{const a=Math.PI/2-(i+.5)*Math.PI/10,g=new THREE.RingGeometry(r0*R,r1*R,n===20?64:5,1,n===20?0:a,n===20?Math.PI*2:Math.PI/10);return g;};
/** What the board calls a segment. */
const short=(s:{points:number;multiplier:number;label:string})=>s.points===50?'Bull':s.label.replace('Triple ','T').replace('Double ','D');
export function dart(color:string){return model(b=>{b.add(cyl(.0015,.0032,.045,6),'#c9ced6',{at:[0,0,.0225],rot:[Math.PI/2,0,0],kind:'metal'});b.add(cyl(.0062,.0062,.05,8,.002),'#c79a4b',{at:[0,0,-.025],rot:[Math.PI/2,0,0],kind:'metal'});b.add(cyl(.0035,.003,.045,6),'#24262e',{at:[0,0,-.072],rot:[Math.PI/2,0,0]});for(let i=0;i<4;i++){const s=new THREE.Shape();s.moveTo(0,0);s.lineTo(.02,-.012);s.lineTo(.02,-.036);s.lineTo(0,-.042);const g=new THREE.ShapeGeometry(s).rotateX(Math.PI/2);for(const f of[1,-1]){const h=g.clone();if(f<0)h.index!.array.reverse();b.add(h,color,{at:[0,0,-.088],rot:[0,0,i*Math.PI/2]});}}});}

/** Darts: step up to the line, hold to raise your arm, let go when the ring settles. */
export class DartsView extends AimView{
 protected word='dart' as const;protected raised=aimDart;private stuck:{o:THREE.Object3D;key:number}[]=[];private flying=0;private hand?:THREE.Object3D;private handFor='';private glowSeg!:THREE.Mesh;private seg='';private tip=new Label('',{width:.62,height:.19,size:.115,weight:800,bg:'rgba(18,20,28,.78)',radius:.09});private boards:THREE.Mesh[]=[];private boardKey='';private turnKey='';private wobble!:THREE.Group;
 protected state(){return this.r?.darts;}
 build(){
  const p=this.t.world?.palette??{wood:'#6a4028',dark:'#3a2418',metal:'#d8b36a',felt:'#2f7d63',seat:'#8a4a34',accent:'#d9545c'},wood=mix(p.wood,p.dark,.62),cream='#efe2c2',ink='#1d1f26',red='#c8423e',green='#2f8a5b';
  this.wobble=new THREE.Group();this.wobble.position.set(...C);
  this.wobble.add(model(b=>{b.add(cyl(R*1.26,R*1.26,.09,40,.018),'#15161b',{at:[0,0,.01],rot:[Math.PI/2,0,0]});b.add(torus(R*1.25,.02,8,48),p.metal,{at:[0,0,.05],kind:'metal'});b.add(cyl(R*1.02,R*1.02,.012,48,.001),'#101116',{at:[0,0,.063],rot:[Math.PI/2,0,0]});
   const face=(g:THREE.BufferGeometry,c:THREE.ColorRepresentation)=>b.add(g,c,{at:[0,0,.0735],jitter:.012});dartNumbers.forEach((_n,i)=>{const even=i%2===0,a=even?ink:cream,bb=even?red:green;face(arc(.088,.517,i),a);face(arc(.523,.587,i),bb);face(arc(.593,.897,i),a);face(arc(.903,1,i),bb);});face(arc(.038,.085,0,20),green);b.add(new THREE.CircleGeometry(.035*R,28),red,{at:[0,0,.0737]});
   for(let i=0;i<20;i++){const a=(i+.5)*Math.PI/10;b.add(box(.0022,R*.915,.0022),'#b9bec8',{at:[Math.sin(a)*R*.5425,Math.cos(a)*R*.5425,.0745],rot:[0,0,-a],kind:'metal'});}for(const r of[.035,.0865,.52,.59,.9,1])b.add(torus(r*R,.0013,4,64),'#b9bec8',{at:[0,0,.0745],kind:'metal'});}));
  const ring=new THREE.Mesh(new THREE.PlaneGeometry(R*2.5,R*2.5),new THREE.MeshStandardMaterial({map:canvas(1024,1024,(g,w)=>{g.clearRect(0,0,w,w);g.fillStyle='#f3ead4';g.font=`800 66px ${FONT}`;g.textAlign='center';g.textBaseline='middle';dartNumbers.forEach((n,i)=>{const a=i*Math.PI/10;g.fillText(String(n),w/2+Math.sin(a)*w*.45,w/2-Math.cos(a)*w*.45);});}),transparent:true,roughness:.8,depthWrite:false}));ring.position.z=.062;this.wobble.add(ring);
  this.glowSeg=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial({color:glow('#ffe39a',1.5),transparent:true,opacity:.55,depthWrite:false}));this.glowSeg.position.z=.0755;this.glowSeg.visible=false;this.wobble.add(this.glowSeg);this.add(this.wobble);
  // A free-standing cabinet: works in a tavern, a forest or a space station.
  this.add(model(b=>{for(const s of[-1,1]){b.add(box(.09,2.75,.11,.02),wood,{at:[s*1.62,1.375,C[2]-.08]});b.add(box(.34,.07,.62,.025),p.dark,{at:[s*1.62,.035,C[2]-.06]});b.add(box(.075,.62,.075,.015),wood,{at:[s*1.62,.3,C[2]+.12],rot:[-.62,0,0]});b.add(cone(.075,.12,6),p.metal,{at:[s*1.62,2.81,C[2]-.08],kind:'metal'});}
   for(const y of[.62,2.62])b.add(box(3.3,.11,.09,.02),wood,{at:[0,y,C[2]-.08]});for(let i=0;i<9;i++)b.add(box(.34,1.92,.035,.012),i%2?tone(wood,-.035):tone(wood,.02),{at:[-1.4+i*.35,1.62,C[2]-.1],jitter:.02});
   b.add(box(2.1,.045,.24,.015),p.dark,{at:[0,2.76,C[2]+.05]});b.add(box(1.5,.018,.05,.006),glow('#ffe7b0',2.4),{at:[0,2.73,C[2]+.12],kind:'glow'});
   b.add(box(1.5,.012,.075,.004),'#e9e4d6',{at:[-.0,.008,LINE+.26]});b.add(box(1.1,.01,2.55,.005),tone(p.dark,.03),{at:[0,.004,-1.1]});for(const s of[-1,1])b.add(box(.03,.014,2.55,.004),p.metal,{at:[s*.53,.006,-1.1],kind:'metal'});
   // Standing tables with drinks, so the crowd has somewhere to lean.
   for(const [x,z] of[[-1.92,-1.0],[1.92,-1.0]]){b.add(cyl(.03,.03,1,8),p.dark,{at:[x,.5,z]});b.add(cyl(.22,.26,.04,14,.01),p.dark,{at:[x,.02,z]});b.add(cyl(.33,.31,.045,18,.012),wood,{at:[x,1.02,z]});for(const [dx,dz,c] of[[.12,.06,'#e8b04a'],[-.1,.1,'#d9545c'],[.02,-.14,'#e8b04a']] as [number,number,string][]){b.add(cyl(.036,.03,.11,10,.004),c,{at:[x+dx,1.1,z+dz],kind:'gloss'});b.add(cyl(.037,.037,.02,10,.008),'#fff6e2',{at:[x+dx,1.16,z+dz]});}}}));
  for(const s of[-1,1]){const m=new THREE.Mesh(new THREE.PlaneGeometry(.62,1.5),new THREE.MeshStandardMaterial({map:canvas(512,1240,()=>{}),roughness:.95}));m.position.set(s*1.13,1.62,C[2]-.07);const frame=model(b=>{b.add(box(.68,1.56,.03,.012),p.dark,{at:[s*1.13,1.62,C[2]-.088]});b.add(box(.5,.03,.06,.008),p.dark,{at:[s*1.13,.85,C[2]-.05]});b.add(box(.06,.016,.016,.006),'#f7f2e6',{at:[s*1.13+.1,.873,C[2]-.035],rot:[0,.4,0]});});this.boards.push(m);this.add(m,frame);}
  this.chalk(!this.live);this.buildReticle(.05,false);this.tip.renderOrder=21;(this.tip.material as THREE.Material).depthTest=false;this.tip.visible=false;this.add(this.tip);
  this.catcher(new THREE.PlaneGeometry(4.6,3.4),new THREE.Vector3(0,1.7,FACE+.02),new THREE.Euler());
  if(!this.live){for(const [x,y] of[[.02,-.55],[-.06,-.57],[.01,.02]] as [number,number][])this.stick(x,y,0,'#d9545c');}
 }
 portrait():Shot{return{pos:[1.05,1.72,.75],look:[0,1.52,-2.7],fov:39};}
 shot():Shot{return{pos:[.62,1.98,2.5],look:[-.04,1.42,-2.7],fov:36,free:.12};}
 wide():Shot{return{pos:[3.1,2.6,1.9],look:[0,1.15,-1.2],fov:42};}
 protected line(p:PublicPlayer):Spot{void p;return{at:[-.5,0,LINE],yaw:Math.PI-.18,pose:'stand'};}
 protected side(i:number,n:number,p:PublicPlayer):Spot{void n;void p;const k=i,left=k%2===0,row=Math.floor(k/2),pts:[number,number][]=[[1.5,-1.25],[1.72,-.35],[2.12,-1.75],[2.35,-.85]],[x,z]=pts[row%4];return{at:[left?-x:x,0,z],yaw:Math.atan2(left?x*.8:-x*.8,-.55),pose:'stand'};}
 protected pointer(){const p=this.t.e.onPlane(0,new THREE.Plane(new THREE.Vector3(0,0,1),-FACE));return p?{x:(p.x-C[0])/R,y:-(p.y-C[1])/R}:undefined;}
 protected at(x:number,y:number,out=new THREE.Vector3()){return out.set(C[0]+x*R,C[1]-y*R,FACE+.004);}
 // --- state ---------------------------------------------------------------------------
 sync(r:View){
  const d=r.darts;if(!d)return;this.reconcile(r);this.chalk();
  // Darts of the current visit stay in the board; anyone joining sees them too.
  const per=chaosDartsPerTurn(r.chaos),count=Math.max(0,per-d.left),key=`${r.turn}:${r.round}`;if(this.turnKey&&this.turnKey!==key)this.t.e.after(1650,()=>this.pull());else if(!this.turnKey&&count){for(const h of d.recent.filter(h=>h.player===this.current?.id).slice(-count))if(Math.abs(h.x)<1.3)this.stick(h.x,h.y,h.at,this.player(h.player)?.color??'#fff');}this.turnKey=key;
  if(r.phase!=='playing')return;const {hud}=this.t,mine=this.myTurn,left=d.remaining[this.current!.id],dots='●'.repeat(d.left)+'○'.repeat(Math.max(0,per-d.left));
  hud.status({title:mine?`${left} to go`:`${this.name(this.current?.id)}, ${left} to go`,sub:`${dots}  ${this.advice(left,r.rules.dartsDoubleOut)}`,ends:d.ends,total:r.rules.aimSeconds,tone:mine?'main':'plain'});
  hud.actions([]);hud.hint(!mine?undefined:this.classic?d.aimLock?'Click to lock the direction and throw':'Click to lock the height':'Hold on the board to raise your arm. Let go when the ring turns green');
 }
 private advice(n:number,out:boolean){if(n===50)return'Bull finishes it';if(n<=40&&n%2===0)return`Double ${n/2} finishes it`;if(!out&&n<=20)return`${n} finishes it`;if(!out&&n<=60&&n%3===0)return`Triple ${n/3} finishes it`;return n<=60?'Set up the finish':this.r.rules.dartsDoubleOut?'Finish on a double':'First to zero';}
 badge(p:PublicPlayer){const n=this.r?.darts?.remaining[p.id];return n===undefined?undefined:String(n);}
 /** Chalk scoreboards either side, updated by hand. */
 private chalk(demo=false){
  const r=this.r,d=r?.darts,list=demo||!d?[{name:'Ana',n:121,on:true,last:'T20 T20 5'},{name:'Leo',n:164,on:false,last:'60'}]:r.players.map(p=>{const hits=d.recent.filter(h=>h.player===p.id).slice(-3);return{name:p.name,n:d.remaining[p.id],on:p.id===this.current?.id,last:hits.map(h=>h.bust?'Bust':short(h)).join('  ')};});const key=JSON.stringify(list);if(key===this.boardKey)return;this.boardKey=key;
  this.boards.forEach((m,side)=>{const rows=list.filter((_,i)=>i%2===side),t=(m.material as THREE.MeshStandardMaterial).map as THREE.CanvasTexture,c=t.image as HTMLCanvasElement,g=c.getContext('2d')!,w=c.width,h=c.height;g.fillStyle='#22302b';g.fillRect(0,0,w,h);for(let i=0;i<26;i++){g.fillStyle=`rgba(255,255,255,${.012+(i%5)*.004})`;g.beginPath();g.ellipse((i*97)%w,(i*211)%h,130,34,i,0,7);g.fill();}
   const rh=Math.min(300,h/Math.max(2,rows.length));rows.forEach((p,i)=>{const y=40+i*rh;g.fillStyle=p.on?'#ffe08a':'#e8efe6';g.textAlign='center';g.textBaseline='top';g.font=`600 ${Math.min(50,rh*.2)}px ${FONT}`;g.fillText(p.name.slice(0,14),w/2,y);g.font=`800 ${Math.min(128,rh*.48)}px ${FONT}`;g.fillText(String(p.n),w/2,y+rh*.19);g.globalAlpha=.75;g.font=`500 ${Math.min(36,rh*.15)}px ${FONT}`;g.fillText(p.last||'',w/2,y+rh*.66);g.globalAlpha=1;if(i<rows.length-1){g.strokeStyle='rgba(255,255,255,.18)';g.lineWidth=3;g.beginPath();g.moveTo(60,y+rh-18);g.lineTo(w-60,y+rh-22);g.stroke();}});t.needsUpdate=true;});
 }
 private stick(x:number,y:number,key:number,color:string){const o=dart('#'+mix(color,'#ffffff',.35).getHexString());o.position.set(x*R,-y*R,.066);o.scale.setScalar(2.9);o.rotation.order='YXZ';o.rotation.set(.26+Math.random()*.12,Math.PI+(Math.random()-.5)*.34,Math.random());this.wobble.add(o);this.stuck.push({o,key});return o;}
 private pull(){const list=this.stuck;if(!list.length)return;this.stuck=[];const c=this.char(this.up);void c;list.forEach(({o},i)=>{const z=o.position.z,y=o.position.y;this.t.e.tween(420,t=>{o.position.z=z+.5*t;o.position.y=y-.5*t*t;o.scale.setScalar(Math.max(.01,1-t));},{delay:i*110,ease:ease.in,done:()=>{o.removeFromParent();}});});this.t.sfx.play('slide',{gain:.3});}
 event(e:GameEvent){
  super.event(e);const {sfx,hud,fx}=this.t,d=e.data as any;if(e.kind==='dartStart')return;
  if(e.kind==='dartThrow'&&e.actor){
   const c=this.char(e.actor),color=this.player(e.actor)?.color??'#fff',missed=Math.abs(d.x)>1.3,mine=e.actor===this.id;this.flying++;if(c){c.set('stand');void c.play('throwDart');}sfx.play('whoosh',{gain:.6,rate:1.35});
   const from=new THREE.Vector3(-.3,1.42,LINE-.35);c?.hand('r',from);if(this.hand)this.hand.visible=false;const o=dart(color);o.scale.setScalar(2.4);const to=missed?new THREE.Vector3((Math.random()-.5)*2.2,.012,C[2]+.55):this.at(d.x,d.y);this.add(o);const last=from.clone();
   this.t.e.tween(missed?520:290,t=>{o.position.lerpVectors(from,to,t);o.position.y+=Math.sin(t*Math.PI)*.11;if(last.distanceTo(o.position)>1e-4)o.lookAt(o.position.clone().multiplyScalar(2).sub(last));o.rotateZ(t*9);last.copy(o.position);},{delay:120,ease:ease.linear,done:()=>{this.flying--;this.t.e.scene;o.removeFromParent();
    if(missed){const f=dart(color);f.position.copy(to);f.rotation.set(0,Math.random()*6,0);this.add(f);this.t.e.after(2600,()=>f.removeFromParent());sfx.play('bounce',{gain:.5});}
    else{this.stick(d.x,d.y,d.at,color);sfx.play('dart');let k=1;this.t.e.tween(420,t=>{k=1-t;this.wobble.position.z=C[2]-.012*k*Math.cos(t*22);this.wobble.rotation.x=-.012*k*Math.sin(t*20);});fx.burst(to,{n:8,color:'#f3ead4',speed:.7,size:.01,life:.35});}
    if(mine)this.t.e.shake(.05);const pts=Number(d.points)||0,big=d.points>=40||d.multiplier===3&&d.points>=30;fx.text(d.bust?'Bust!':pts?(d.multiplier>1&&pts!==50?short(d)+' · '+pts:String(d.label==='Bullseye'?'Bullseye 50':pts)):'Miss',[to.x,Math.max(to.y,1)+.2,to.z+.25],{color:d.bust?'#ff8d7a':pts?big?'#ffd76b':'#ffffff':'#c9ced8',size:big?.2:.15,ms:1500});
    if(d.bust){hud.banner('Bust!',{sub:'Back to where this visit started',tone:'bad'});sfx.play('wrong');void c?.play('facepalm');this.crowd(e.actor!,'gasp');}else if(big){sfx.play('cheer',{gain:.6});void c?.play('yes');this.crowd(e.actor!,'clap');}else if(!pts){void c?.play('shrug');}}});}
  if(e.kind==='dartMiss')hud.toast(`${this.name(e.actor)} ran out of time`);
 }
 private crowd(not:string,clip:'clap'|'gasp'){for(const p of this.r.players)if(p.id!==not&&p.id!==this.up)this.t.e.after(Math.random()*280,()=>void this.char(p.id)?.play(clip));}
 private look=new THREE.Vector3();private watch=0;
 frame(dt:number,t:number){
  super.frame(dt,t);if(!this.live)return;const r=this.r,c=this.char(this.up),d=r?.darts;
  // A dart sits in the thrower's hand between throws.
  if(this.handFor!==this.up){this.hand?.removeFromParent();this.hand=undefined;this.handFor=this.up;if(c){this.hand=dart(this.player(this.up)?.color??'#fff');this.hand.scale.setScalar(1.8);c.hold(this.hand,'r',[0,-.09,.05],[.15,0,0]);}}
  if(this.hand)this.hand.visible=!this.flying&&!!d&&d.left>0&&r.phase==='playing'&&r.busyUntil<=this.t.net.now()+120;
  this.watch-=dt;if(this.watch<0){this.watch=.4;for(const p of r?.players??[]){const q=this.char(p.id);if(!q)continue;if(p.id===this.up)q.gaze=this.look.set(...C);else q.gaze=this.flying?new THREE.Vector3(...C):()=>c?.face3();}}
  const a=this.aimed;this.tip.visible=false;let key='';if(a&&!this.classic&&Math.hypot(a.x,a.y)<=1){const s=dartScore(a.x,a.y),rad=Math.hypot(a.x,a.y);key=s.label;this.tip.visible=this.holding;this.tip.set(s.points===50?'Bull 50':s.multiplier>1?`${short(s)} · ${s.points}`:String(s.points));this.tip.position.set(C[0]+a.x*R,C[1]-a.y*R+(a.y<-.62?-.19:.19),FACE+.1);
   if(key!==this.seg){const i=((Math.floor(((Math.atan2(a.x,-a.y)+Math.PI/20+Math.PI*2)%(Math.PI*2))/(Math.PI/10)))%20+20)%20;this.glowSeg.geometry.dispose();this.glowSeg.geometry=rad<=.035?new THREE.CircleGeometry(.035*R,28):rad<=.085?arc(.035,.085,0,20):arc(rad<.52?.085:rad<=.59?.52:rad<.9?.59:.9,rad<.52?.52:rad<=.59?.59:rad<.9?.9:1,i);}}
  this.seg=key;this.glowSeg.visible=!!key;(this.glowSeg.material as THREE.MeshBasicMaterial).opacity=.4+Math.sin(t*7)*.12;
 }
 close(){this.hand?.removeFromParent();super.close();}
}
