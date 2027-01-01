import * as THREE from 'three';
import type {Role} from '../../shared/club';
import type {GameEvent,PublicPlayer,View} from '../../shared/types';
import type {Clip} from '../core/character';
import {canvas,clamp,damp,ease,extrude,FONT,rng,wrap} from '../core/kit';
import type {World} from '../world/base';
import type {RadialItem} from './base';
import {ball,blob,box,cone,cyl,glow,model,orb,PartyView,sharedGeo,TAU,tone,torus,tube,type Shot,type Spot,type V3} from './party';

type Mode='bite'|'see'|'save'|'vote';
const R=1.8,SEAT=.37,HOVER=.17;
const about:Record<Role,{name:string;line:string;color:string}>={werewolf:{name:'Werewolf',line:'Hunt with your pack at night. Look innocent by day.',color:'#6d2434'},villager:{name:'Villager',line:'Sleep at night. Find the wolves by day.',color:'#3e6b48'},seer:{name:'Seer',line:'Each night, learn if one player is a werewolf.',color:'#4d3b8c'},doctor:{name:'Doctor',line:'Each night, protect one player from the wolves.',color:'#23707a'}};
const verbs:Record<Mode,{label:string;icon:string;tip:(n:string)=>string;color:string}>={bite:{label:'Hunt',icon:'wolf',tip:n=>`Hunt ${n}`,color:'#b23243'},see:{label:'Look into',icon:'eye',tip:n=>`Look into ${n}`,color:'#6b52c4'},save:{label:'Protect',icon:'shield',tip:n=>`Protect ${n}`,color:'#1f8f86'},vote:{label:'Vote out',icon:'vote',tip:n=>`Vote out ${n}`,color:'#d98a2b'}};
const heart=(s:number):[number,number][]=>Array.from({length:26},(_,i)=>{const a=-i/26*TAU;return[Math.pow(Math.sin(a),3)*s,(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))/16*s];});
const mirror=(half:[number,number][],s:number):[number,number][]=>[...half,...half.slice().reverse().map(([x,y]):[number,number]=>[-x,y])].filter(([x],i,a)=>x!==0||a.findIndex(p=>p[0]===0&&p[1]===a[i][1])===i).map(([x,y])=>[x*s,y*s]);
/** Carved symbols, used on the role card, the gravestones and above heads at the end. */
function emblem(role:Role){return model(b=>{
 if(role==='werewolf'){
  b.add(extrude(mirror([[0,-.52],[.15,-.44],[.22,-.2],[.46,-.12],[.38,.08],[.44,.56],[.17,.3],[0,.26]],.36),.07,.02),'#8791ab',{at:[0,0,-.035]});b.add(extrude(mirror([[0,-.5],[.12,-.42],[.16,-.16],[.06,.06],[0,.08]],.36),.05,.02),'#c9cfdd',{at:[0,0,.03]});
  for(const s of[-1,1]){b.add(extrude([[s*.075,.065],[s*.13,.035],[s*.055,.018]].map(([x,y]):[number,number]=>[x,y]).sort(()=>s),.015,.003),glow('#ffcf4a',2.2),{at:[0,-.01,.06],kind:'glow'});b.add(cone(.03,.09,4),'#5c4450',{at:[s*.118,.135,.045],rot:[0,0,-s*.12],scale:[1,1,.4]});b.add(cone(.011,.04,4),'#ffffff',{at:[s*.03,-.165,.075],rot:[Math.PI,0,0]});}
  b.add(blob(.028,1,.02,1,.7),'#23202b',{at:[0,-.1,.09]});
 }else if(role==='villager'){
  b.add(box(.28,.2,.2,.01),'#efe2c4',{at:[0,-.06,0]});b.add(extrude([[-.2,.03],[.2,.03],[0,.2]],.25,.012),'#b5553c',{at:[0,0,-.125]});b.add(box(.045,.1,.045,.006),'#8a5a48',{at:[.1,.15,0]});b.add(box(.07,.12,.02,.006),'#7b4a2c',{at:[-.06,-.1,.1]});b.add(box(.075,.07,.02,.005),glow('#ffcf78',1.7),{at:[.07,-.045,.1],kind:'glow'});for(const s of[-1,1])b.add(box(.008,.16,.012,.002),'#8a5f3c',{at:[s*.135,-.06,.102]});
 }else if(role==='seer'){
  b.add(orb(.145,18,12),'#8f7bf0',{at:[0,.05,0],kind:'gloss'});b.add(extrude(Array.from({length:10},(_,i):[number,number]=>[Math.cos(i/10*TAU+Math.PI/2)*.07*(i%2?.42:1),Math.sin(i/10*TAU+Math.PI/2)*.07*(i%2?.42:1)]),.012,.003),glow('#fff1b8',2),{at:[0,.05,.14],kind:'glow'});b.add(torus(.1,.022,6,18),'#e2b354',{at:[0,-.09,0],rot:[Math.PI/2,0,0],kind:'metal'});b.add(cyl(.08,.13,.06,10,.01),'#e2b354',{at:[0,-.135,0],kind:'metal'});
 }else{b.add(extrude(heart(.17),.08,.025),'#e0525c',{at:[0,0,-.04]});b.add(box(.36,.075,.12,.02),'#f7ead2',{at:[0,.0,0],rot:[0,0,.55]});b.add(box(.075,.078,.125,.012),'#f0c9a0',{rot:[0,0,.55]});}
});}
function pin(mode:Mode){return model(b=>{const c=verbs[mode].color;b.add(cyl(.135,.135,.03,24,.008),glow(c,.95),{rot:[Math.PI/2,0,0],kind:'glow'});b.add(torus(.135,.015,6,26),glow('#ffd585',1),{kind:'glow'});b.add(cone(.05,.1,4),glow('#ffd585',1),{at:[0,-.19,0],rot:[Math.PI,0,0],kind:'glow'});const w=glow('#fff4de',1.25);
 if(mode==='bite'){b.add(tube([[-.07,.045,.025],[-.035,.03,.025],[0,.026,.025],[.035,.03,.025],[.07,.045,.025]],.012,5,8),w,{kind:'glow'});for(const s of[-1,1])b.add(cone(.022,.085,5),w,{at:[s*.043,-.015,.025],rot:[Math.PI,0,0],kind:'glow'});}
 else if(mode==='see'){b.add(orb(.08,14,8),w,{at:[0,0,.012],scale:[1,.62,.3],kind:'glow'});b.add(orb(.036,12,8),'#3a2a78',{at:[0,0,.034],scale:[1,1,.4]});}
 else if(mode==='save')b.add(extrude(heart(.075),.015,.004),w,{at:[0,0,.02],kind:'glow'});
 else{b.add(box(.032,.09,.015,.007),w,{at:[0,.025,.025],kind:'glow'});b.add(orb(.02,8,6),w,{at:[0,-.05,.025],scale:[1,1,.5],kind:'glow'});}},{cast:false});}
const angle=(k:number,n:number)=>k===0?.34:n<3?Math.PI:1.2+(k-1)/(n-2)*(TAU-2.15);
interface Seat{g:THREE.Group;log:THREE.Object3D;stone:THREE.Group;face:THREE.Mesh;text:string;votes:THREE.Object3D[];up:number}
/** The sky, sun and grade of the current world, so night can fall on whichever place the party chose. */
class Sky{
 private hemi?:THREE.HemisphereLight;private sun?:THREE.DirectionalLight;private key?:THREE.SpotLight;private dome?:THREE.ShaderMaterial;private was:any;private at=-1;
 constructor(public world:World,private t:any){
  for(const o of world.children){if(o instanceof THREE.HemisphereLight)this.hemi=o;else if(o instanceof THREE.DirectionalLight)this.sun=o;else if(o instanceof THREE.SpotLight)this.key=o;else if((o as THREE.Mesh).material instanceof THREE.ShaderMaterial&&((o as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.st)this.dome=(o as THREE.Mesh).material as THREE.ShaderMaterial;}
  const {e}=t,s=e.scene,g=e.grade.uniforms,d=this.dome?.uniforms;this.was={hemi:this.hemi&&[this.hemi.intensity,this.hemi.color.clone(),this.hemi.groundColor.clone()],sun:this.sun&&[this.sun.intensity,this.sun.color.clone()],key:this.key?.intensity,dome:d&&[d.a.value.clone(),d.b.value.clone(),d.c.value.clone(),d.d.value.clone(),d.st.value],fog:s.fog?.color.clone(),bg:s.background instanceof THREE.Color?s.background.clone():undefined,env:s.environmentIntensity,vig:g.uVignette.value,tint:g.uTint.value.clone(),sat:g.uSat.value,bloom:e.bloom.strength};
 }
 /** 0 is the world as it is, 1 is deep night. */
 set(k:number,shut=0){
  const key=k+shut*7;if(Math.abs(key-this.at)<.0004)return;this.at=key;const w=this.was,{e}=this.t,s=e.scene,g=e.grade.uniforms,L=THREE.MathUtils.lerp;
  if(this.hemi){this.hemi.intensity=L(w.hemi[0],Math.min(w.hemi[0],.72),k);this.hemi.color.copy(w.hemi[1]).lerp(nights.hemi,k);this.hemi.groundColor.copy(w.hemi[2]).lerp(nights.ground,k);}if(this.sun){this.sun.intensity=L(w.sun[0],Math.min(w.sun[0],.85),k);this.sun.color.copy(w.sun[1]).lerp(nights.moon,k);}if(this.key)this.key.intensity=w.key*(1-.9*k);
  if(this.dome){const d=this.dome.uniforms;d.a.value.copy(w.dome[0]).lerp(nights.a,k);d.b.value.copy(w.dome[1]).lerp(nights.b,k);d.c.value.copy(w.dome[2]).lerp(nights.c,k);d.d.value.copy(w.dome[3]).lerp(nights.disc,k);d.st.value=L(w.dome[4],1,k);}
  if(w.fog)(s.fog as THREE.Fog).color.copy(w.fog).lerp(nights.fog,k);if(w.bg)(s.background as THREE.Color).copy(w.bg).lerp(nights.fog,k);s.environmentIntensity=L(w.env,Math.min(w.env,.16),k);g.uVignette.value=L(w.vig,w.vig+.08,k)+shut*.42;g.uTint.value.copy(w.tint).lerp(nights.tint,k);g.uSat.value=L(w.sat,w.sat*1.05,k);e.bloom.strength=L(w.bloom,w.bloom+.22,k);
 }
}
const nights={hemi:new THREE.Color('#6f86d6'),ground:new THREE.Color('#2a2440'),moon:new THREE.Color('#9db4ff'),a:new THREE.Color('#050920'),b:new THREE.Color('#25305f'),c:new THREE.Color('#0d1228'),disc:new THREE.Color('#eef2ff'),fog:new THREE.Color('#141b38'),tint:new THREE.Color('#f7f3fb')};
/** A camp at the edge of the woods. Night really falls, everyone sleeps, and something wakes up. */
export class WerewolfView extends PartyView{
 private flames:THREE.Mesh[]=[];private light!:THREE.PointLight;private embers!:THREE.Points;private flare=0;private eyes!:THREE.MeshBasicMaterial;
 private seats:Seat[]=[];private sky?:Sky;private night=0;private want=0;private shut=0;private phase='';private day=0;private fell=false;private guard?:{id:string;day:number};
 private card=new THREE.Group();private cardFace!:THREE.Mesh;private cardRole='';private lamp!:THREE.PointLight;private peek=0;private peekUntil=0;private rest=new THREE.Vector3(-.62,.375,1.32);private dealt=1;
 private pins=new Map<string,{g:THREE.Group;ring:THREE.Mesh;key:string;hot:boolean;s:number}>();private ears=new Map<string,THREE.Group>();private badges=new Map<string,THREE.Group>();private voted=new Set<string>();private haunted=new Set<string>();
 build(){
  this.add(model(b=>{const r=rng(12);
   b.add(cyl(2.42,2.5,.016,40,.004),'#6b5a43',{at:[0,.006,0],jitter:.05});b.add(cyl(1.02,1.1,.014,26,.004),'#4a3f35',{at:[0,.018,0],jitter:.06});for(let i=0;i<46;i++){const a=r()*TAU,d=2.2+r()*.42;b.add(cone(.02+r()*.018,.09+r()*.11,3),['#6f8f4b','#587a42','#86a156'][i%3],{at:[Math.cos(a)*d,.05,Math.sin(a)*d],rot:[(r()-.5)*.6,r()*3,(r()-.5)*.6]});}
   for(let i=0;i<13;i++){const a=i/13*TAU;b.add(blob(.085+r()*.03,1,.16,i+2,.8),['#8d8a87','#a19c95','#77757a'][i%3],{at:[Math.cos(a)*.44,.055,Math.sin(a)*.44],rot:[r(),r()*3,0]});}
   for(let i=0;i<5;i++){const a=i/5*TAU+.3;b.add(cyl(.042,.05,.52,7,.006),i%2?'#6a4630':'#7d5438',{at:[Math.cos(a)*.13,.17,Math.sin(a)*.13],rot:[Math.sin(a)*-1.02,0,Math.cos(a)*1.02]});}b.add(blob(.2,1,.2,4,.3),glow('#ff7a2c',1.6),{at:[0,.05,0],kind:'glow'});
   for(const [x,z,s] of[[-1.05,-2.3,1],[-.9,-2.42,.7],[1.32,-2.2,.85]] as const){b.add(cyl(.022*s,.03*s,.1*s,7),'#f1e6cf',{at:[x,.05*s,z]});b.add(new THREE.SphereGeometry(.07*s,9,5,0,TAU,0,Math.PI/2),'#c8433d',{at:[x,.09*s,z]});for(let k=0;k<4;k++)b.add(ball(.012*s,0),'#fff3e0',{at:[x+Math.cos(k*1.6)*.04*s,.135*s,z+Math.sin(k*1.6)*.04*s]});}
   // Stump that holds your card.
   b.add(cyl(.27,.31,.33,11,.012),'#6b4a33',{at:[-.62,.165,1.32],jitter:.05});b.add(cyl(.25,.25,.018,11,.004),'#c79a66',{at:[-.62,.338,1.32]});for(const q of[.08,.15,.21])b.add(torus(q,.004,4,18),'#a87b4c',{at:[-.62,.348,1.32],rot:[Math.PI/2,0,0]});
   // Old totem watching over the camp.
   b.add(cyl(.13,.17,1.42,8,.02),'#6d4c36',{at:[0,.7,-2.62],jitter:.05});for(const [y,c] of[[.4,'#a4452f'],[.68,'#3e6b72'],[.94,'#c08a3a']] as const)b.add(cyl(.165,.165,.07,8,.01),c,{at:[0,y,-2.62]});for(const s of[-1,1])b.add(blob(.16,1,.16,s+5,.8),'#85827f',{at:[s*.24,.09,-2.58]});}));
  const wolf=emblem('werewolf');wolf.position.set(0,1.52,-2.5);wolf.scale.setScalar(1.55);this.add(wolf);this.eyes=new THREE.MeshBasicMaterial({color:'#ffcf4a'});
  for(let i=0;i<9;i++){const m=new THREE.Mesh(flameGeo,new THREE.MeshBasicMaterial({color:[glow('#ffb62e',1.75),glow('#ff7d1c',1.55),glow('#f03c0c',1.3)][i%3],transparent:true,opacity:.93}));const a=i/9*TAU,d=i%3*.055+.02;m.position.set(Math.cos(a)*d,.06,Math.sin(a)*d);m.raycast=()=>{};this.flames.push(m);this.add(m);}
  this.light=new THREE.PointLight('#ff9142',8,11,1.25);this.light.position.set(0,.95,0);if(this.live){this.light.castShadow=true;this.light.shadow.mapSize.set(512,512);this.light.shadow.camera.near=.3;this.light.shadow.camera.far=8;this.light.shadow.bias=-.004;this.light.shadow.normalBias=.03;this.light.shadow.radius=4;}this.add(this.light);
  const n=26,p=new Float32Array(n*3),g=new THREE.BufferGeometry();for(let i=0;i<n;i++)p.set([0,-i/n*1.9,0],i*3);g.setAttribute('position',new THREE.BufferAttribute(p,3));this.embers=new THREE.Points(g,new THREE.PointsMaterial({color:glow('#ffb35c',2),size:.022,transparent:true,opacity:.9,depthWrite:false}));this.embers.frustumCulled=false;this.embers.raycast=()=>{};this.add(this.embers);
  this.makeCard();if(!this.live){for(let i=0;i<6;i++)this.seat(i,6);this.placeCard(0);return;}
  this.lamp=new THREE.PointLight('#fff2dc',0,2.2,1.4);this.add(this.lamp);
 }
 // --- the camp --------------------------------------------------------------------------
 private seat(i:number,n:number){
  const a=angle(i,n),g=new THREE.Group(),log=model(b=>{const c=['#7a5439','#6d4a34','#866044'][i%3];b.add(cyl(.185,.195,.86,10,.012),c,{at:[0,.185,0],rot:[0,0,Math.PI/2],jitter:.05,seed:i+1});for(const s of[-1,1]){b.add(cyl(.16,.16,.012,10),'#d3a676',{at:[s*.436,.185,0],rot:[0,0,Math.PI/2]});b.add(torus(.085,.006,4,14),'#b08252',{at:[s*.444,.185,0],rot:[0,Math.PI/2,0]});}b.add(cyl(.035,.045,.13,6),c,{at:[i%2?.3:-.3,.33,-.1],rot:[-.8,0,.2]});b.add(blob(.09,1,.2,i,.35),'#6f8f4b',{at:[i%2?-.25:.22,.36,-.06]});});
  const stone=new THREE.Group();stone.add(model(b=>{const pts:[number,number][]=[[-.25,0],[.25,0],[.25,.42]];for(let k=1;k<10;k++)pts.push([Math.cos(k/10*Math.PI)*.25,.42+Math.sin(k/10*Math.PI)*.22]);pts.push([-.25,.42]);b.add(extrude(pts,.13,.02),'#7f8499',{at:[0,0,-.065],jitter:.04});b.add(blob(.3,1,.12,i+3,.2),'#6a5842',{at:[0,.02,.16]});for(let k=0;k<5;k++)b.add(cone(.018,.1,3),'#6f8f4b',{at:[-.26+k*.13,.05,.1+k%2*.12],rot:[.2,k,0]});b.add(cyl(.03,.034,.09,8),'#efe6d2',{at:[.33,.05,.12]});b.add(cone(.017,.06,5),glow('#86c8ff',2.4),{at:[.33,.13,.12],kind:'glow'});}));
  const face=new THREE.Mesh(new THREE.PlaneGeometry(.44,.3),new THREE.MeshBasicMaterial({transparent:true,color:'#ffffff'}));face.position.set(0,.385,.092);face.raycast=()=>{};stone.add(face);stone.rotation.y=-a+Math.atan2(-Math.sin(a)*R,4.4-Math.cos(a)*R);stone.visible=false;
  const votes=Array.from({length:7},(_,k)=>{const m=model(b=>{b.add(cyl(.026,.03,.1,7,.004),'#f3e3c2',{at:[0,.05,0]});b.add(cone(.018,.065,5),glow('#ffb347',2.4),{at:[0,.14,0],kind:'glow'});},{cast:false});m.position.set(((k+1)>>1)*(k%2?1:-1)*.1,.02,.5);m.visible=false;g.add(m);return m;});
  g.add(log,stone);g.position.set(Math.sin(a)*R,0,Math.cos(a)*R);g.rotation.y=a+Math.PI;stone.rotation.y=Math.atan2(-Math.sin(a)*R,4.4-Math.cos(a)*R)-g.rotation.y;this.add(g);this.seats.push({g,log,stone,face,text:'',votes,up:0});
 }
 private makeCard(){
  const w=.56,h=.82;this.card.add(model(b=>b.add(box(w,h,.016,.007,2),'#f3e6c8')));const back=new THREE.Mesh(new THREE.PlaneGeometry(w-.05,h-.05),new THREE.MeshBasicMaterial({map:canvas(320,480,(c,W,H)=>{const q=c.createLinearGradient(0,0,0,H);q.addColorStop(0,'#1c2450');q.addColorStop(1,'#3a2a5c');c.fillStyle=q;c.fillRect(0,0,W,H);c.strokeStyle='#e4bd6a';c.lineWidth=7;c.strokeRect(16,16,W-32,H-32);c.fillStyle='#f4dfa4';c.beginPath();c.arc(W/2,H/2,74,0,TAU);c.fill();c.fillStyle='#262a56';c.beginPath();c.arc(W/2+34,H/2-14,62,0,TAU);c.fill();c.fillStyle='#f4dfa4';for(const [x,y,s] of[[70,90,7],[250,110,9],[90,390,9],[246,380,6],[210,70,5],[60,250,5],[262,250,6]])for(const k of[0,1]){c.save();c.translate(x,y);c.rotate(k*Math.PI/2);c.beginPath();c.ellipse(0,0,s*1.7,s*.42,0,0,TAU);c.fill();c.restore();}}),toneMapped:false}));back.rotation.y=Math.PI;back.position.z=-.0095;
  this.cardFace=new THREE.Mesh(new THREE.PlaneGeometry(w-.05,h-.05),new THREE.MeshBasicMaterial({toneMapped:false,color:'#3e6b48'}));this.cardFace.position.z=.0095;this.card.add(back,this.cardFace);const hit=new THREE.Mesh(new THREE.BoxGeometry(w*1.25,h*1.1,.2),new THREE.MeshBasicMaterial({visible:false}));this.card.add(hit);if(this.live)this.card.userData.pick={cursor:'pointer',tip:'Your secret role',enabled:()=>!!this.me,click:()=>this.toggleCard()};this.add(this.card);
 }
 private dress(role:Role){
  if(this.cardRole===role)return;this.cardRole=role;const q=about[role],m=this.cardFace.material as THREE.MeshBasicMaterial;m.color.set('#ffffff');m.map?.dispose();m.map=canvas(510,770,(c,W,H)=>{const base=new THREE.Color(q.color),g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,'#'+tone(base,.12).getHexString());g.addColorStop(1,'#'+tone(base,-.07).getHexString());c.fillStyle=g;c.fillRect(0,0,W,H);const glowAt=c.createRadialGradient(W/2,270,20,W/2,270,240);glowAt.addColorStop(0,'rgba(255,240,205,.42)');glowAt.addColorStop(1,'rgba(255,240,205,0)');c.fillStyle=glowAt;c.fillRect(0,0,W,H);c.strokeStyle='#efcd84';c.lineWidth=9;c.beginPath();c.roundRect(24,24,W-48,H-48,34);c.stroke();c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff3d6';c.font=`820 74px ${FONT}`;c.fillText(q.name,W/2,536);c.font=`600 32px ${FONT}`;c.fillStyle='rgba(255,243,214,.92)';wrap(c,q.line,W-110).forEach((l,i)=>c.fillText(l,W/2,606+i*42));});m.needsUpdate=true;
  const old=this.card.getObjectByName('emblem');old?.removeFromParent();const e=emblem(role);e.name='emblem';e.position.set(0,.13,.045);e.scale.setScalar(.92);this.card.add(e);
 }
 private toggleCard(on=this.peek<.5||performance.now()>this.peekUntil){this.peekUntil=on?performance.now()+5200:0;this.t.sfx.play(on?'flip':'slide',{gain:.5});if(on)void this.char(this.id)?.play('peek');}
 private flat=new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI/2-.16,0,.22));private v=new THREE.Vector3();private w=new THREE.Vector3();
 private placeCard(k:number){
  this.v.copy(this.rest);if(this.dealt<1){const u=ease.inOut(clamp(this.dealt,0,1));this.v.set(this.rest.x*u,this.rest.y+Math.sin(u*Math.PI)*.75+(1-u)*.6,this.rest.z*u);}this.card.quaternion.copy(this.flat);this.card.scale.setScalar(.62+.38*k);if(this.dealt<1)this.card.rotateY((1-this.dealt)*TAU*1.5);
  if(k>.001){const cam=this.t.e.camera as THREE.PerspectiveCamera,tan=Math.tan(cam.fov*Math.PI/360),d=Math.max(.82/.6/2/tan,.56/.74/2/(tan*cam.aspect));cam.getWorldDirection(this.w).multiplyScalar(d).add(cam.position);this.w.y-=.02;this.v.lerp(this.w,k);this.card.quaternion.slerp(cam.quaternion,k);}
  const e=this.card.getObjectByName('emblem');if(e)e.visible=k>.06;this.card.position.copy(this.v);
 }
 // --- what can I do -----------------------------------------------------------------------
 private get wolf(){return this.live?this.r?.werewolf:undefined;}
 private get mode():Mode|undefined{
  const w=this.wolf;if(!w||this.r.phase!=='playing'||!this.me||!w.alive.includes(this.id)||w.ownSkipped)return;if(w.phase==='vote')return w.ownVote===undefined?'vote':undefined;if(w.phase!=='night'||w.role==='villager')return;if(w.role==='werewolf')return'bite';return w.ownTarget===undefined?w.role==='seer'?'see':'save':undefined;
 }
 private targets(m=this.mode){const w=this.wolf;if(!m||!w)return[];return w.alive.filter(id=>m==='bite'?!w.allies.includes(id):m==='save'?this.r.rules.wolfRepeatSave||this.guard?.id!==id||this.guard.day>=w.day:id!==this.id);}
 private choose(id:string){const m=this.mode;if(!m||this.wolf!.ends<=this.t.net.now())return;this.t.sfx.play(m==='bite'?'knock':m==='see'?'magic':m==='save'?'heal':'tap',{gain:.6});this.act(m==='vote'?'wolfVote':'wolfNight',{target:id});if(m==='vote'||id===this.id)return;const c=this.char(this.id);void c?.play(m==='bite'?'point':m==='see'?'think':'yes');}
 radial(id:string):RadialItem[]{const m=this.mode;if(!m||id===this.id||!this.targets(m).includes(id))return[];const q=verbs[m],on=m==='bite'&&this.wolf!.ownTarget===id;return[{label:on?'Your prey':q.label,icon:q.icon,tone:m==='save'?'good':m==='see'?'main':'bad',disabled:on,onClick:()=>this.choose(id)}];}
 key(e:KeyboardEvent){if(e.key.toLowerCase()==='c'&&this.me&&this.wolf){this.toggleCard();return true;}}
 // --- state ---------------------------------------------------------------------------------
 sync(r:View){
  const w=r.werewolf;if(!w)return;const first=!this.phase,n=r.players.length,over=r.phase!=='playing';
  if(!this.sky||this.sky.world!==this.t.world)this.sky=new Sky(this.t.world,this.t);
  if(this.seats.length!==n){this.seats.forEach(s=>s.g.removeFromParent());this.seats=[];for(let i=0;i<n;i++)this.seat(i,n);}
  this.want=over?0:w.phase==='night'?1:w.phase==='vote'?.42:0;if(first){this.night=this.want;if(this.me&&w.day===1&&w.phase==='night'&&!w.lastResult.includes('survived')){this.dealt=0;this.peekUntil=performance.now()+5600;this.t.sfx.play('card');}}
  if(w.phase!==this.phase||w.day!==this.day){this.phase=w.phase;this.day=w.day;this.voted.clear();}
  if(w.role==='doctor'&&w.phase==='night'&&w.ownTarget&&this.guard?.day!==w.day)this.guard={id:w.ownTarget,day:w.day};
  if(this.me&&w.role){this.dress(w.role);this.card.visible=true;}else this.card.visible=false;
  r.players.forEach((p,i)=>{const k=this.ringIndex(i,n),s=this.seats[k],dead=!w.alive.includes(p.id),c=this.char(p.id);if(!s)return;
   if(dead){const role=w.revealed[p.id],text=p.name+'|'+(role??'');if(s.text!==text){s.text=text;this.carve(s,p.name,role);}}else s.text='';s.log.visible=!dead;s.stone.visible=dead;const v=w.phase==='vote'&&!over?w.voteCounts[p.id]??0:0;s.votes.forEach((m,j)=>{const on=j<v;if(on&&!m.visible){m.scale.setScalar(.01);this.t.e.tween(300,u=>m.scale.setScalar(Math.max(.01,u)),{ease:ease.back});}m.visible=on;});
   if(!c)return;const pack=w.role==='werewolf'&&w.allies.includes(p.id),mine=p.id===this.id,awake=pack||mine&&!!this.mode;c.asleep=!over&&w.phase==='night'&&!dead&&!awake;
   this.fur(p.id,w.revealed[p.id]==='werewolf'||pack&&(w.phase==='night'||over));});
  this.pinUp();const prey=w.phase==='night'?w.ownTarget:w.ownVote;const me=this.char(this.id);if(me)me.gaze=prey&&prey!==this.id&&!over?()=>this.char(prey)?.face3():undefined;
  if(over){if(!this.badges.size)r.players.forEach((p,i)=>{const role=w.revealed[p.id];if(!role)return;const g=emblem(role);g.scale.setScalar(.01);this.badges.set(p.id,g);this.add(g);this.t.e.tween(520,u=>g.scale.setScalar(Math.max(.01,u*.82)),{delay:300+i*180,ease:ease.back});});return;}
  if(this.badges.size){this.badges.forEach(g=>g.removeFromParent());this.badges.clear();}
  this.words(r);
 }
 private words(r:View){
  const w=r.werewolf!,{hud}=this.t,alive=!!this.me&&w.alive.includes(this.id),total=w.phase==='night'?r.rules.wolfNightSeconds:w.phase==='day'?r.rules.wolfDaySeconds:r.rules.wolfVoteSeconds,m=this.mode,nm=(id?:string)=>id===this.id?'yourself':this.name(id);let title='',sub='',tone:'main'|'plain'|'bad'='plain';
  if(w.phase==='night'){
   title=`Night ${w.day}`;sub=alive?'The village sleeps. Wait for morning.':this.me?'You are a ghost now. Watch quietly.':'The village sleeps';
   if(alive&&w.role==='werewolf'){const pack=w.allies.filter(id=>id!==this.id&&w.alive.includes(id)),said=pack.filter(id=>w.wolfTargets?.[id]).map(id=>`${this.name(id)} wants ${this.name(w.wolfTargets![id])}`);title=w.ownTarget?`You hunt ${nm(w.ownTarget)} tonight`:'Who will you hunt tonight?';sub=said.join(', ')||(w.ownTarget?'You can still change your mind':pack.length?`You hunt with ${pack.map(id=>this.name(id)).join(' and ')}`:'You hunt alone');tone='bad';}
   else if(alive&&w.role==='seer'){const k=w.knowledge.find(x=>x.day===w.day);title=k?`${this.name(k.player)} is ${k.wolf?'a werewolf!':'not a werewolf'}`:'Whose secret will you see?';sub=k?'Keep it to yourself, or not':'Click someone to look into them';tone=k?.wolf?'bad':'main';}
   else if(alive&&w.role==='doctor'){title=w.ownTarget?`You watch over ${nm(w.ownTarget)}`:'Who will you protect tonight?';sub=w.ownTarget?'Nothing to do until morning':this.guard&&!r.rules.wolfRepeatSave?`Not ${nm(this.guard.id)} again`:'Click someone to protect them';tone='main';}
   if(w.ownSkipped&&alive)sub='You miss this night';
  }else if(w.phase==='day'){title=r.rules.wolfCount>1?'Who are the werewolves?':'Who is the werewolf?';sub=/private/.test(w.lastResult)?'Talk it over':/survived/.test(w.lastResult)?'Everyone survived the night':w.lastResult.replace('was eliminated during','was taken in');const mine=this.me?.name+' was ';if(sub.startsWith(mine))sub='You were '+sub.slice(mine.length);}
  else{const v=w.ownVote;title=!alive?'The village votes':m?'Who should leave the village?':v?`You voted for ${this.name(v)}`:'You abstained';const all=Object.values(w.voteCounts).reduce((a,b)=>a+b,0),against=w.voteCounts[this.id]??0;sub=alive&&m?against?`${against} against you already`:'Click someone to vote':`${all} ${all===1?'vote':'votes'} so far${against?`, ${against} against you`:''}`;tone=m?'main':'plain';}
  hud.status({title,sub,ends:w.ends,total,tone});
  hud.actions([...(m==='vote'?[{id:'abstain',label:'Abstain',icon:'pass',onClick:()=>this.act('wolfVote',{target:''})}]:[]),...(m==='save'&&this.targets(m).includes(this.id)?[{id:'self',label:'Protect yourself',icon:'shield',onClick:()=>this.choose(this.id)}]:[]),...(this.me?[{id:'card',label:'My card',icon:'cards',key:'c',onClick:()=>this.toggleCard()}]:[])]);
  hud.hint(undefined);
 }
 private carve(s:Seat,name:string,role?:Role){
  const m=s.face.material as THREE.MeshBasicMaterial;m.map?.dispose();m.map=canvas(352,240,(c,W)=>{c.textAlign='center';c.textBaseline='middle';c.fillStyle='#f3efe2';let z=82;do{c.font=`800 ${z}px ${FONT}`;z*=.94;}while(c.measureText(name).width>W-24&&z>20);c.fillText(name,W/2,92);c.font=`650 42px ${FONT}`;c.fillStyle='#d5d9ea';c.fillText(role?about[role].name:'Rest well',W/2,168);});m.needsUpdate=true;s.up=0;
 }
 /** Ears and yellow eyes, seen only by those who know. */
 private fur(id:string,on:boolean){
  const c=this.char(id),had=this.ears.get(id);if(!on||!c){if(had){this.ears.delete(id);had.removeFromParent();}return;}if(had?.parent===c.head)return;had?.removeFromParent();const col=tone(c.looks.hair,-.03);
  const g=model(b=>{for(const s of[-1,1]){b.add(cone(.066,.17,4),col,{at:[s*.115,.385,.0],rot:[0,Math.PI/4,-s*.2],scale:[1,1,.7]});b.add(cone(.036,.11,4),'#d98f98',{at:[s*.112,.372,.026],rot:[0,Math.PI/4,-s*.2],scale:[1,1,.6]});b.add(orb(.022,10,8),glow('#ffd23f',2.1),{at:[s*.062,.183,.152],scale:[1,1.2,.22],kind:'glow'});b.add(orb(.007,8,6),'#1d1a20',{at:[s*.062,.183,.157],scale:[1,2.4,.4]});}},{cast:false});
  g.traverse(o=>{o.raycast=()=>{};});c.head.add(g);this.ears.set(id,g);g.scale.setScalar(.01);this.t.e.tween(420,u=>g.scale.setScalar(Math.max(.01,u)),{delay:500,ease:ease.back});
 }
 private haunt(id:string,on:boolean){
  const c=this.char(id);if(!c){this.haunted.delete(id);return;}if(on===this.haunted.has(id))return;if(on)this.haunted.add(id);else this.haunted.delete(id);
  c.traverse(o=>{const m=o as THREE.Mesh;if(!m.isMesh||Array.isArray(m.material))return;if(on){if(m.userData.solid)return;m.userData.solid={m:m.material,cast:m.castShadow};m.material=spirit(m.material);m.castShadow=false;}else if(m.userData.solid){m.material=m.userData.solid.m;m.castShadow=m.userData.solid.cast;delete m.userData.solid;}});
 }
 private pinUp(){
  const m=this.mode,w=this.wolf,list=new Set(this.targets(m).filter(id=>id!==this.id)),chosen=w?.phase==='night'?w.ownTarget:w?.phase==='vote'?w.ownVote:undefined,own:Mode=w?.phase==='vote'?'vote':w?.role==='seer'?'see':w?.role==='doctor'?'save':'bite';if(chosen&&this.r.phase==='playing')list.add(chosen);
  for(const [id,p] of this.pins)if(!list.has(id)||p.key!==own){this.pins.delete(id);const {g,ring}=p;this.t.e.tween(200,u=>g.scale.setScalar(Math.max(.01,(1-u)*p.s)),{done:()=>{g.removeFromParent();ring.removeFromParent();}});}
  for(const id of list){if(this.pins.has(id))continue;const g=pin(own),ring=new THREE.Mesh(ringGeo,new THREE.MeshBasicMaterial({color:glow(verbs[own].color,1.7),transparent:true,opacity:.75,depthWrite:false}));ring.rotation.x=-Math.PI/2;ring.raycast=()=>{};const hit=new THREE.Mesh(hitGeo,new THREE.MeshBasicMaterial({visible:false}));g.add(hit);const entry={g,ring,key:own as string,hot:false,s:.01};g.userData.pick={cursor:'pointer',tip:verbs[own].tip(this.name(id)),enabled:()=>!!this.mode&&this.targets().includes(id),hover:(on:boolean)=>{entry.hot=on;if(on)this.t.sfx.play('hover',{gain:.4});},click:()=>this.choose(id)};this.pins.set(id,entry);g.scale.setScalar(.01);this.add(g,ring);}
 }
 event(ev:GameEvent){
  const {sfx,hud,fx}=this.t,d=ev.data as any;
  if(ev.kind==='wolfPhase'){
   if(d.phase==='night'){sfx.play('night');sfx.play('howl',{gain:.55});if(d.day>1)hud.banner(this.fell?`Night ${d.day}`:'Nobody was voted out',{sub:this.fell?undefined:`Night ${d.day} begins`});}
   else if(d.phase==='day'){sfx.play('day');for(const p of this.r.players)if(this.r.werewolf?.alive.includes(p.id))this.t.e.after(500+Math.random()*900,()=>{void this.char(p.id)?.play('stretch');});if(!this.fell)hud.banner('Everyone survived the night',{tone:'good'});}
   else{sfx.play('bell');hud.banner('Time to vote',{tone:'warm'});}this.fell=false;
  }
  if(ev.kind==='wolfEliminated'&&ev.actor){
   this.fell=true;const role=d?.revealed as Role|undefined,you=ev.actor===this.id,n=this.name(ev.actor),night=this.phase==='night';sfx.play('ghost');hud.banner(night?`${n} ${you?'were':'was'} taken in the night`:`${n} ${you?'were':'was'} voted out`,{sub:role?`${you?'You were':'They were'} ${role==='villager'?'a villager':role==='werewolf'?'a werewolf':'the '+role}`:undefined,tone:role==='werewolf'?'good':'bad',ms:3600});
   const p=this.char(ev.actor)?.position;if(p){fx.puff([p.x,.7,p.z]);fx.sparks([p.x,1,p.z],'#a9d4ff',26);}for(const q of this.r.players)if(q.id!==ev.actor&&this.r.werewolf?.alive.includes(q.id))void this.char(q.id)?.play('gasp');
  }
  if(ev.kind==='wolfVote'&&ev.actor){this.voted.add(ev.actor);sfx.play('fire',{gain:.35});this.flare=1;fx.sparks([0,.5,0],'#ffb347',16);if(ev.actor!==this.id)void this.char(ev.actor)?.play('throwOver');}
  if(ev.kind==='win')sfx.play('howl',{gain:.5});
 }
 /** Your own vote is a finger pointed at them; everyone else only shows that they have voted. */
 private aim:Clip=(_t,p,c)=>{const q=this.wolf?.ownVote,o=this.char(q)?.face3();if(!o)return;const v=c.reach(o),y=v[1]-1,l=Math.hypot(v[0]+.16,y,v[2])||1;p.r=[-.16+(v[0]+.16)/l*.5,.98+y/l*.5,v[2]/l*.5];p.rc=.25;p.body=[p.body[0],p.body[1]+clamp(v[0],-1,1)*.3,p.body[2]];};
 private hush=0;private crackle=2;private far=16;
 frame(dt:number,t:number){
  super.frame(dt,t);this.flare=Math.max(0,this.flare-dt*1.3);const big=1+this.night*.22+this.flare*.55;
  this.flames.forEach((f,i)=>{const s=.78+.3*Math.sin(t*(8+i*1.3)+i*2.1)+.14*Math.sin(t*21+i);f.scale.set(big*(1.12-s*.12),big*s*(1.12-i*.055),big*(1.12-s*.12));f.rotation.set(Math.sin(t*4.7+i)*.13,t*1.1+i,Math.cos(t*4.1+i)*.13);});this.light.intensity=(6+20*this.night+this.flare*14)*(.9+.07*Math.sin(t*12)+.05*Math.sin(t*27));this.light.position.set(Math.sin(t*7)*.03,.95,Math.cos(t*6)*.03);
  const a=this.embers.geometry.attributes.position;for(let i=0;i<a.count;i++){let y=a.getY(i)+dt*(.35+(i%5)*.09);if(y>1.9)y=.12;a.setXYZ(i,Math.sin(y*3.1+i*2.4)*(.06+y*.13),y,Math.cos(y*2.7+i*1.7)*(.06+y*.13));}a.needsUpdate=true;
  if(!this.live)return;const r=this.r,w=this.wolf;if(!r||!w)return;const playing=r.phase==='playing',asleep=!!this.char(this.id)?.asleep;
  this.night+=(this.want-this.night)*damp(1.5,dt);if(Math.abs(this.want-this.night)<.002)this.night=this.want;this.shut+=((asleep&&playing?1:0)-this.shut)*damp(1.6,dt);if(this.shut<.002)this.shut=0;const shown=this.group.visible;this.sky?.set(shown?this.night:0,shown?this.shut:0);
  if(this.dealt<1)this.dealt=Math.min(1,this.dealt+dt*1.05);const up=this.card.visible&&this.dealt>=1&&performance.now()<this.peekUntil&&playing?1:0;this.peek+=(up-this.peek)*damp(7,dt);if(this.peek<.002)this.peek=0;this.placeCard(this.peek);this.w.copy(this.t.e.camera.position).lerp(this.card.position,.55);this.lamp.position.copy(this.w).setY(this.w.y+.25);this.lamp.intensity=this.peek*2.4;
  for(const p of r.players){
   const c=this.char(p.id);if(!c)continue;const dead=!w.alive.includes(p.id)&&shown;this.haunt(p.id,dead);if(dead&&!c.travelling)c.position.y=HOVER+Math.sin(t*1.6+c.position.x*3)*.035;
   const want=playing&&w.phase==='vote'&&!dead?p.id===this.id&&w.ownVote?this.aim:this.voted.has(p.id)&&p.id!==this.id?folded:undefined:undefined;if(want!==c.overlay&&(want||c.overlay===this.aim||c.overlay===folded))c.set(c.stance,want);
   const b=this.badges.get(p.id);if(b){const v=this.near(p,.5);if(v){b.position.copy(v);b.rotation.y=Math.sin(t*1.3+v.x)*.35;}}
  }
  for(const s of this.seats)if(s.stone.visible&&s.up<1){s.up=Math.min(1,s.up+dt*1.6);const u=ease.back(s.up);s.stone.position.y=-.7*(1-u);}
  const cam=this.t.e.camera,chosen=w.phase==='night'?w.ownTarget:w.ownVote;for(const [id,p] of this.pins){const v=this.near(id,.44),c=this.char(id);if(!v||!c){p.g.visible=p.ring.visible=false;continue;}p.g.visible=p.ring.visible=true;const mine=id===chosen,s=mine?1.22:p.hot?1.3:chosen?.72:1;p.s+=(s-p.s)*damp(9,dt);p.g.scale.setScalar(p.s);p.g.position.copy(v);p.g.position.y+=Math.sin(t*2.6+v.x*2)*.025;p.g.quaternion.copy(cam.quaternion);p.ring.position.set(c.position.x,.035,c.position.z);p.ring.scale.setScalar(mine?1.05+Math.sin(t*5)*.05:p.hot?1.05:.9);(p.ring.material as THREE.MeshBasicMaterial).opacity=mine||p.hot?.95:.4;}
  if(!playing||!shown)return;if((this.crackle-=dt)<0){this.crackle=2.5+Math.random()*4;this.t.sfx.play('fire',{gain:.045});}
  if(w.phase==='night'){if((this.hush-=dt)<0){this.hush=.9+Math.random()*.9;const z=r.players.filter(p=>this.char(p.id)?.asleep);const v=this.near(z[Math.floor(Math.random()*z.length)],-.08);if(v)this.t.fx.text('z',v,{color:'#cfdcff',size:.13});}if((this.far-=dt)<0){this.far=22+Math.random()*18;this.t.sfx.play('howl',{gain:.1});}}
 }
 spot(i:number,n:number,p:PublicPlayer):Spot|undefined{
  const k=this.ringIndex(i,n),a=angle(k,n),w=this.wolf;
  // Ghosts drift behind the circle, where they never stand between the camera and the fire.
  if(w&&!w.alive.includes(p.id)){let x=k===0?.95:n<3?0:2.3-4.6*(k-1)/(n-2);const mid=Math.abs(x)<.4;if(mid)x=.42;return{at:[x,HOVER,k===0||mid?-3.15:-2.5],yaw:Math.atan2(-x,2.6),pose:'stand'};}
  const x=Math.sin(a)*R,z=Math.cos(a)*R;if(!this.live){const s=this.mini;return{at:[x*s*1.42,0,z*s*1.42],yaw:a+Math.PI,pose:'stand'};}return{at:[x,0,z],yaw:a+Math.PI,pose:'sit',chair:false,seatY:SEAT,rest:{l:[.13,.58,.31],r:[-.13,.58,.31]}};
 }
 shot():Shot{if(this.tall){const d=this.away(4.05,4);return{pos:[0,1.72,d],look:[0,.72,0],fov:40,free:.3};}return{pos:[0,2.45,4.55],look:[0,.82,-.25],fov:40,free:.4};}
 wide():Shot{return{pos:[0,4.4,4.9],look:[0,.5,0],fov:42,free:.6};}
 portrait():Shot{return this.small({pos:[2.1,2.1,3.5],look:[0,.85,-.45],fov:42});}
 winding(){return 2800;}
 badge(p:PublicPlayer){const w=this.wolf;if(!w)return;const v=w.voteCounts[p.id];if(w.phase==='vote'&&v&&this.r.phase==='playing')return`${v} ${v===1?'vote':'votes'}`;return w.alive.includes(p.id)||this.r.phase!=='playing'?undefined:'Ghost';}
 mark(p:PublicPlayer){const w=this.wolf;if(!w)return;const role=w.revealed[p.id];if(role)return about[role].name;if(w.role==='werewolf'&&p.id!==this.id&&w.allies.includes(p.id))return'Your pack';const k=w.knowledge.find(x=>x.player===p.id);return k?k.wolf?'Werewolf!':'Not a wolf':undefined;}
 isTurn(p:PublicPlayer){return this.mode!==undefined&&p.id===this.id;}
 close(){
  for(const id of Array.from(this.haunted))this.haunt(id,false);this.ears.forEach(g=>g.removeFromParent());this.ears.clear();for(const a of this.t.stage.actors.values())a.char.asleep=false;if(this.sky&&this.sky.world===this.t.world)this.sky.set(0,0);super.close();
 }
}
/** Arms crossed: this one has made up their mind. */
const folded:Clip=(_t,p)=>{p.l=[-.1,.86,.24];p.r=[.1,.8,.27];p.lc=p.rc=.7;};
const spirits=new WeakMap<THREE.Material,THREE.Material>();
function spirit(m:THREE.Material){let s=spirits.get(m);if(!s){s=m.clone();s.userData={shared:true};s.transparent=true;s.opacity=.4;const q=s as THREE.MeshStandardMaterial;if(q.color)q.color=q.color.clone().lerp(new THREE.Color('#a9c9ff'),.55);if(q.emissive){q.emissive=new THREE.Color('#4f7fd6');q.emissiveIntensity=.42;}spirits.set(m,s);}return s;}
const flameGeo=sharedGeo(new THREE.ConeGeometry(.1,.5,5).translate(0,.25,0)),ringGeo=sharedGeo(new THREE.RingGeometry(.34,.4,40)),hitGeo=sharedGeo(new THREE.BoxGeometry(.38,.5,.16).translate(0,-.03,0));
