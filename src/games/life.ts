import * as THREE from 'three';
import type {GameEvent,PublicPlayer,Tile,View} from '../../shared/types';
import {ball,blob,box,cone,cyl,ease,extrude,glow,Label,mix,model,rng,TAU,tone,torus,type Batch,type V3} from '../core/kit';
import {roundTable} from '../core/props';
import {ringSpot} from '../core/stage';
import {el,esc} from '../ui/hud';
import {icon} from '../ui/icons';
import {GameView,type Shot,type Spot} from './base';
import {cash,coins,DiceHand,dust,money,replate,TOP,keepClear,letGo} from './boardkit';

const BASE=TOP+.05,kinds=['start','luck','luck','luck','luck','fork'] as const;
/** What a square does in this game: forks stop you with a choice, everything else is luck. */
const kindOf=(t:Tile|undefined,i:number):typeof kinds[number]=>i===0?'start':t?.type==='event'||t?.type==='rest'?'fork':'luck';
const sample=Array.from({length:24},(_,i)=>({type:i===0?'start':i%6===0?'rest':i%5===0?'event':'property'}) as Tile);
const forks={career:{title:'Choose your career',boards:[['Maker','+$100 now','#4f9fd8','rules'],['Explorer','+$50 now','#e0873f','map']]},crossroads:{title:'A fork in the road',boards:[['Steady path','+$100 for sure','#4fa872','shield'],['Take a chance','+$350 or −$150','#d95a6a','dice']]}} as const;
/**
 * Life. One winding road over a little island: drive your car, stop at the forks,
 * and pick a signpost when the road splits.
 */
export class LifeView extends GameView{
 private curve!:THREE.CatmullRomCurve3;private cars=new Map<string,THREE.Group>();private dice!:DiceHand;private shown=new Map<string,number>();private careers=new Map<string,string|undefined>();private travelling='';private first=true;private waited=false;private trayKey='';private post=new THREE.Group();private postKey='';private clouds=new THREE.Group();private mill=new THREE.Group();private balloon=new THREE.Group();private smoke=0;private tiles3:THREE.Group[]=[];
 // --- the island ----------------------------------------------------------------
 private road(){const pts:V3[]=[[.02,0,.84],[-.33,.0,.8],[-.62,.01,.58],[-.5,.03,.29],[-.72,.06,.06],[-.76,.1,-.3],[-.5,.15,-.56],[-.24,.17,-.4],[-.1,.14,-.66],[.2,.1,-.8],[.52,.08,-.62],[.4,.06,-.34],[.62,.04,-.1],[.8,.02,.14],[.62,.0,.38],[.4,.0,.52],[.34,.0,.76]];return new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(p[0],p[1]+BASE,p[2])),true,'centripetal');}
 private at(i:number){return this.curve.getPointAt((((i%24)+24)%24)/24);}
 private yaw(i:number){const t=this.curve.getTangentAt((((i%24)+24)%24)/24);return Math.atan2(-t.z,t.x);}
 /** Ground height, so nothing floats and the road always lies on the land. */
 private ground(x:number,z:number){let h=0;const hill=(cx:number,cz:number,r:number,H:number)=>{const d=Math.hypot(x-cx,z-cz)/r;if(d<1)h=Math.max(h,H*(1-d*d)**1.4);};hill(-.42,-.62,.62,.2);hill(-.46,-.24,.3,.22);hill(.3,-.55,.4,.1);let near=9,y=0;for(const p of this.samples){const d=Math.hypot(p.x-x,p.z-z);if(d<near){near=d;y=p.y-BASE;}}const k=Math.max(0,Math.min(1,(near-.075)/.13));return y*(1-k)+h*k;}
 private samples:THREE.Vector3[]=[];
 build(){
  const P=this.t.world.palette;this.add(roundTable(1.36,P));this.curve=this.road();this.samples=this.curve.getSpacedPoints(150);
  // Faceted terrain with a sandy shore, sitting in a shallow painted sea.
  this.add(model(b=>{b.add(cyl(1.1,1.12,.02,56,.006),P.dark,{at:[0,TOP+.006,0]});b.add(cyl(1.075,1.075,.012,56,.002),'#4fb3cf',{at:[0,TOP+.014,0],kind:'gloss',jitter:.05});b.add(cyl(.99,1.03,.012,30,.003),'#8fdbe3',{at:[0,TOP+.018,0],kind:'gloss',jitter:.04});}));
  this.add(this.land());
  const tar=this.ribbon(.062,.0065,'#59586a'),edge=this.ribbon(.075,.003,'#f3e6c6');this.add(edge,tar);
  this.add(model(b=>{for(let i=0;i<72;i++){const u=(i+.5)/72,p=this.curve.getPointAt(u),t=this.curve.getTangentAt(u);b.add(box(.018,.0015,.005,.0004),'#fff3cf',{at:[p.x,p.y+.0078,p.z],rot:[0,Math.atan2(-t.z,t.x),0]});}},{cast:false}));
  const tiles=this.live&&this.r?.tiles?.length?this.r.tiles:sample;tiles.forEach((t,i)=>this.stop(t,i));this.add(this.scenery(),this.clouds,this.mill,this.balloon,this.post);this.moving();
  this.dice=new DiceHand(this.t,this.group,{n:1,size:.07,color:'#fff6e4',ink:'#d0465a',rest:()=>[0,TOP,1.19],land:()=>[.26,TOP,1.13],can:()=>this.canRoll(),throw:()=>this.act('roll'),id:()=>this.id});
  if(!this.live){['#e4596a','#3f8fd6','#4fae67','#efae3a'].forEach((c,i)=>{const g=this.car(c);this.park(g,[2,8,14,20][i],i);this.add(g);});}
 }
 spot(i:number,n:number,_p:PublicPlayer):Spot|undefined{const k=this.ringIndex(i,n);return ringSpot(k,n,k||this.myIndex<0?1.7:2.1);}
 shot():Shot{const r=this.r,f=r?.pendingLife;if(this.live&&f&&f.player===this.id&&!this.travelling){const p=this.at(this.me?.position??0);return{pos:[p.x*.75,2.05,p.z*.72+1.55],look:[p.x*.86,.95,p.z*.86-.04],fov:this.t.e.portrait?42:36};}if(this.t.e.portrait)return{pos:[0,3.45,3.15],look:[0,.74,.2],fov:42};return{pos:[0,3.0,2.62],look:[0,.74,.2],fov:38};}
 wide():Shot{return{pos:[0,3.9,2.5],look:[0,.7,.1],fov:41};}
 portrait():Shot{return{pos:[1.0,1.95,2.05],look:[-.02,.76,.02],fov:34};}
 private land(){
  const seg=46,R=1.0,r=rng(8),pos:number[]=[],col:number[]=[],c=new THREE.Color(),P:V3[][]=[];
  for(let i=0;i<=seg;i++){const row:V3[]=[];for(let k=0;k<=seg;k++){let x=(i/seg*2-1),z=(k/seg*2-1);const m=Math.max(Math.abs(x),Math.abs(z)),d=Math.hypot(x,z)||1;x=x/d*m*R;z=z/d*m*R;const q=Math.hypot(x,z);if(q<.93){x+=(r()-.5)*.018;z+=(r()-.5)*.018;}const shore=q>.9?-(q-.9)*.55:0;row.push([x,BASE-.004+this.ground(x,z)+shore+(q<.9?(r()-.5)*.006:0),z]);}P.push(row);}
  let q=0;const tri=(a:V3,b:V3,d:V3)=>{const y=(a[1]+b[1]+d[1])/3-BASE;c.set(q>.93?'#f2dca2':y>.17?'#e9efe6':y>.12?'#9ab07a':y>.05?'#7fbf66':'#8ecb6c');const f=.95+r()*.1;for(const v of[a,b,d]){pos.push(...v);col.push(c.r*f,c.g*f,c.b*f);}};
  for(let i=0;i<seg;i++)for(let k=0;k<seg;k++){q=Math.max(Math.abs(i+.5-seg/2),Math.abs(k+.5-seg/2))/(seg/2);tri(P[i][k],P[i][k+1],P[i+1][k]);tri(P[i+1][k],P[i][k+1],P[i+1][k+1]);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeVertexNormals();const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.9}));m.receiveShadow=true;m.castShadow=true;return m;
 }
 private ribbon(w:number,h:number,color:string){const n=220,pos:number[]=[],up=new THREE.Vector3(0,1,0),rows=Array.from({length:n+1},(_,i)=>{const p=this.curve.getPointAt(i/n%1),t=this.curve.getTangentAt(i/n%1),s=new THREE.Vector3().crossVectors(t,up).normalize().multiplyScalar(w);return[p.clone().add(s).setY(p.y+h),p.clone().sub(s).setY(p.y+h)];});for(let i=0;i<n;i++){const [a,b]=rows[i],[c,d]=rows[i+1];for(const v of[a,b,c,c,b,d])pos.push(v.x,v.y,v.z);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color,roughness:.85,side:THREE.DoubleSide}));m.receiveShadow=true;return m;}
 /** One square of the road. */
 private stop(t:Tile,i:number){
  const k=kindOf(t,i),p=this.at(i),g=new THREE.Group();g.position.copy(p);g.rotation.y=this.yaw(i);const c=k==='start'?'#ffd15c':k==='fork'?'#ef6f7e':['#7fc8ea','#f7b567','#a7d67a','#c79be6'][i%4];
  g.add(model(b=>{b.add(cyl(.054,.058,.011,k==='fork'?4:14,.003),c,{at:[0,.01,0],rot:[0,k==='fork'?0:.2,0],kind:'gloss'});b.add(cyl(.044,.044,.003,k==='fork'?4:14,.001),mix(c,'#ffffff',.55),{at:[0,.0165,0]});if(k==='start')b.add(extrude([[-.02,-.004],[0,.02],[.02,-.004],[.012,-.004],[.012,-.02],[-.012,-.02],[-.012,-.004]],.003),'#b5502f',{at:[0,.019,0],rot:[-Math.PI/2,0,-Math.PI/2]});}));
  if(k!=='start'){const l=new Label(k==='fork'?'?':['★','$','!','$'][i%4],{width:.07,height:.07,size:.052,weight:800,color:k==='fork'?'#a32c42':'#4a4560',px:700});l.rotation.set(-Math.PI/2,0,-Math.PI/2-this.yaw(i)+Math.PI/2);l.position.y=.0185;l.raycast=()=>{};g.add(l);}
  g.userData.pick={enabled:()=>this.live,click:()=>this.about(i),tip:k==='start'?'Payday':k==='fork'?'A fork in the road':'Luck, good or bad'};this.tiles3.push(g);this.add(g);
 }
 private about(i:number){const r=this.r,k=kindOf(r.tiles[i],i),here=r.players.filter(p=>p.position===i&&!p.bankrupt).map(p=>this.name(p.id)).join(', ');this.t.hud.toast((k==='start'?`Payday: ${money(r.rules.salary)} every time you pass.`:k==='fork'?'Stop here and choose: a safe $100, or a gamble.':'Something happens: anything from −$100 to +$250.')+(here?` Here now: ${here}.`:''));}
 /** The town, the hills and the people-sized details around the road. */
 private scenery(){
  const b2=(f:(b:Batch)=>void)=>model(f),y=(x:number,z:number)=>BASE+this.ground(x,z)-.002,wood='#8a5b3a',cream='#fbf0dc',roof=(b:Batch,w:number,d:number,h:number,at:V3,c:string,rot=0)=>b.add(extrude([[-w/2,0],[w/2,0],[0,h]],d,.002),c,{at,rot:[0,rot,0]}),win=(b:Batch,x:number,yy:number,z:number,s=.012)=>b.add(box(s,s*1.2,.003,.001),glow('#ffdf9a',1.3),{at:[x,yy,z],kind:'glow'});
  return b2(b=>{
   const house=(x:number,z:number,rot:number,wall:string,c:string,s=1)=>b.at({at:[x,y(x,z),z],rot:[0,rot,0],scale:s},b=>{b.add(box(.08,.052,.062,.003),wall,{at:[0,.024,0]});roof(b,.096,.074,.04,[0,.05,0],c);b.add(box(.012,.03,.012,.002),'#b5654b',{at:[.022,.08,-.01]});b.add(box(.015,.028,.004,.001),wood,{at:[.014,.014,.032]});win(b,-.018,.028,.032,.015);b.add(box(.05,.004,.03,.001),'#e9d9b4',{at:[.014,.0,.05]});});
   house(.12,.6,.1,cream,'#e4596a',1.15);house(-.14,.56,-.25,'#ffe1b8','#4f8fc4',1.05);house(-.3,.55,.35,'#e4f1e2','#e7a03c');house(.02,.4,.2,'#fbdcd2','#5b9c6c',.95);
   // School: bell cupola, clock and a yard.
   b.at({at:[-.18,y(-.18,.12),.12],rot:[0,.35,0],scale:1.1},b=>{b.add(box(.18,.066,.076,.003),'#e98a5c',{at:[0,.032,0]});roof(b,.082,.2,.03,[0,.064,0],'#7b4a3b',Math.PI/2);b.add(box(.044,.1,.05,.003),'#f3a071',{at:[0,.05,.022]});b.add(cone(.036,.034,4),'#7b4a3b',{at:[0,.116,.022],rot:[0,Math.PI/4,0]});b.add(cyl(.013,.013,.004,12),cream,{at:[0,.08,.048],rot:[Math.PI/2,0,0]});b.add(box(.002,.009,.002,.0004),'#333',{at:[0,.083,.051]});b.add(box(.016,.028,.004,.001),'#5b3a26',{at:[0,.014,.049]});for(const x of[-.07,-.045,.045,.07])win(b,x,.036,.0395,.014);b.add(cyl(.0022,.0022,.12,5),cream,{at:[.105,.06,.04]});b.add(extrude([[0,0],[.034,.004],[.034,.022],[0,.024]],.002),'#4f8fc4',{at:[.106,.094,.04]});});
   // Town hall with a columned porch.
   b.at({at:[.13,y(.13,-.12),-.12],rot:[0,-.25,0],scale:1.15},b=>{b.add(box(.17,.01,.11,.003),'#d8d1c2',{at:[0,.004,0]});b.add(box(.14,.066,.074,.003),cream,{at:[0,.042,-.006]});for(let k=0;k<5;k++)b.add(cyl(.0055,.0065,.058,7),'#ffffff',{at:[-.05+k*.025,.038,.042]});roof(b,.15,.108,.03,[0,.074,.002],'#6fa6a0');b.add(cyl(.022,.024,.03,10),cream,{at:[0,.11,-.006]});b.add(new THREE.SphereGeometry(.024,10,5,0,TAU,0,Math.PI/2),'#6fa6a0',{at:[0,.124,-.006]});b.add(cyl(.0016,.0016,.03,5),'#f4c24d',{at:[0,.16,-.006],kind:'metal'});});
   // Office blocks for the careers.
   ([[.36,.12,.16,'#6f8fd0'],[.3,.06,.11,'#e8a14a'],[.44,.06,.09,'#67b2a4']] as const).forEach(([x,z,h,c])=>b.at({at:[x,y(x,z),z],rot:[0,-.3,0]},b=>{b.add(box(.054,h,.05,.004),c,{at:[0,h/2,0],kind:'gloss'});for(let yy=.02;yy<h-.015;yy+=.02)for(const xx of[-.015,0,.015])win(b,xx,yy,.0258,.008);b.add(box(.02,.012,.02,.002),'#d8d4cc',{at:[.008,h+.005,0]})}));
   // Farm.
   b.at({at:[.66,y(.66,-.36),-.36],rot:[0,-.7,0]},b=>{b.add(box(.074,.05,.056,.003),'#c9483f',{at:[0,.024,0]});b.add(extrude([[-.042,0],[-.03,.02],[0,.034],[.03,.02],[.042,0]],.064,.002),'#7d3b34',{at:[0,.048,0]});b.add(box(.026,.034,.003,.001),cream,{at:[0,.018,.03]});b.add(cyl(.018,.018,.075,10),'#cfd6d9',{at:[.064,.037,0]});b.add(ball(.0185,1),'#9fb0b6',{at:[.064,.075,0]});});
   for(let k=0;k<4;k++)b.add(box(.012,.007,.12,.003),k%2?'#d9b850':'#86b24d',{at:[.71+k*.022,y(.74,-.2)+.002,-.2],rot:[0,-.3,0]});
   for(const [x,z] of[[.56,-.44],[.6,-.5],[.52,-.5]])b.at({at:[x,y(x,z),z],rot:[0,x*9,0],scale:.8},b=>{b.add(blob(.018,1,.12,3,.8),'#ffffff',{at:[0,.02,0]});b.add(ball(.009,1),'#3a3540',{at:[.02,.024,0]});for(const [a,c] of[[-.01,-.007],[-.01,.007],[.009,-.007],[.009,.007]])b.add(cyl(.002,.002,.012,4),'#3a3540',{at:[a,.006,c]});});
   // Pond, pier, beach things.
   b.add(cyl(.11,.115,.004,14,.001),'#5fc0dc',{at:[-.27,y(-.27,.32)+.004,.32],kind:'gloss',scale:[1,1,.66],jitter:.06});for(const [x,z,s] of[[-.3,.33,1],[-.24,.3,.8]])b.at({at:[x,y(-.27,.32)+.008,z],rot:[0,s*4,0],scale:s*.7},b=>{b.add(blob(.014,1,.05,2,.7),'#ffffff',{at:[0,.006,0]});b.add(ball(.007,1),'#ffffff',{at:[.012,.018,0]});b.add(box(.007,.003,.005,.001),'#f09a35',{at:[.02,.017,0]});});
   b.add(box(.045,.006,.19,.002),wood,{at:[.86,BASE-.004,.42],rot:[0,.9,0]});b.at({at:[.83,TOP+.024,.63],rot:[0,.4,0]},b=>{b.add(extrude([[-.05,.02],[.056,.024],[.036,0],[-.038,0]],.036,.003),'#e4596a',{kind:'gloss'});b.add(cyl(.002,.002,.1,5),wood,{at:[0,.066,0]});b.add(extrude([[0,0],[.05,.004],[0,.08]],.002),'#fff6e4',{at:[.002,.03,0]});});
   ([[.68,.62,'#e4596a'],[.6,.7,'#4f8fc4']] as const).forEach(([x,z,c])=>b.at({at:[x,BASE-.002,z],rot:[.12,x*7,.1]},b=>{b.add(cyl(.002,.002,.07,5),cream,{at:[0,.03,0]});b.add(cone(.04,.02,8),c,{at:[0,.07,0]});b.add(box(.024,.003,.05,.001),mix(c,'#ffffff',.6),{at:[.045,.0,0]});}));
   // A tunnel of rock, a waterfall and trees over the hills.
   for(const [x,z,s] of[[-.62,-.42,.7],[-.34,-.7,.85],[-.9,-.12,.6],[.72,-.62,.5],[-.12,-.24,.5],[.9,-.14,.42]])b.add(blob(.075*s,1,.24,Math.round(x*90)+99,.85),'#a49a92',{at:[x,y(x,z)+.012,z],top:'#c3bbb0',jitter:.08});
   const r=rng(31),tree=(x:number,z:number,s:number)=>{const Y=y(x,z),pine=Y-BASE>.045||r()<.3;b.add(cyl(.004*s,.0055*s,.03*s,5),wood,{at:[x,Y+.014*s,z]});if(pine)for(let k=0;k<3;k++)b.add(cone((.026-k*.006)*s,.036*s,7),k%2?'#4d9268':'#3f7f5b',{at:[x,Y+(.036+k*.021)*s,z],rot:[0,k+x*9,0]});else b.add(blob(.026*s,1,.16,Math.floor(r()*90),.95),r()<.16?'#efa446':r()<.5?'#6bb068':'#84c169',{at:[x,Y+.05*s,z]});};
   let n=0;for(let i=0;i<900&&n<92;i++){const a=r()*TAU,q=Math.sqrt(r())*.88,x=Math.cos(a)*q,z=Math.sin(a)*q;if(this.samples.some(p=>Math.hypot(p.x-x,p.z-z)<.105))continue;if([[.12,.6,.09],[-.14,.56,.09],[-.3,.55,.09],[.02,.4,.09],[-.18,.12,.16],[.13,-.12,.15],[.36,.1,.13],[.66,-.36,.11],[-.27,.32,.13],[.74,-.2,.09],[-.5,-.24,.1],[.56,-.48,.07]].some(([cx,cz,d])=>Math.hypot(x-cx,z-cz)<d))continue;tree(x,z,.75+r()*.6);n++;}
   for(let i=0;i<70;i++){const a=r()*TAU,q=Math.sqrt(r())*.86,x=Math.cos(a)*q,z=Math.sin(a)*q;if(this.samples.some(p=>Math.hypot(p.x-x,p.z-z)<.085))continue;b.add(ball(.0045,0),['#ffffff','#ffd86b','#f28ba0','#b79bea'][i%4],{at:[x,y(x,z)+.006,z]});}
  });
 }
 private moving(){
  const Y=(x:number,z:number)=>BASE+this.ground(x,z);this.mill.position.set(-.5,Y(-.5,-.24)-.004,-.24);this.mill.rotation.y=.5;this.mill.add(model(b=>{b.add(cyl(.022,.034,.12,8,.002),'#fbf0dc',{at:[0,.058,0]});b.add(cone(.03,.034,8),'#c9574a',{at:[0,.134,0]});b.add(box(.014,.026,.004,.001),'#8a5b3a',{at:[0,.014,.033]});}));const sail=model(b=>{for(let k=0;k<4;k++)b.at({rot:[0,0,k*Math.PI/2+.4]},b=>{b.add(box(.004,.085,.004,.001),'#8a5b3a',{at:[0,.042,0]});b.add(box(.022,.06,.002,.0005),'#fff6e4',{at:[.012,.05,0]});});b.add(ball(.007,1),'#8a5b3a');});sail.position.set(0,.112,.036);sail.name='sail';this.mill.add(sail);
  for(let i=0;i<4;i++){const c=model(b=>{b.add(blob(.05,1,.14,i+2,.6),'#ffffff',{at:[0,0,0]});b.add(blob(.036,1,.14,i+7,.62),'#ffffff',{at:[.05,-.006,.01]});b.add(blob(.034,1,.14,i+9,.6),'#f4f7fb',{at:[-.046,-.008,-.006]});});c.position.set(Math.cos(i*1.7)*.72,BASE+.4+i*.025,Math.sin(i*1.7)*.62-.2);c.scale.setScalar(.6+i%2*.25);this.clouds.add(c);}
  this.balloon.add(model(b=>{b.add(blob(.055,2,0,1,1.15),'#e4596a',{at:[0,.1,0],kind:'gloss'});for(let k=0;k<6;k++)b.add(torus(.0555,.004,4,16,Math.PI),'#ffd98f',{at:[0,.1,0],rot:[0,k*TAU/6,Math.PI/2],scale:[1.15,1,1]});b.add(box(.024,.018,.024,.003),'#a5653c',{at:[0,.008,0]});for(const [x,z] of[[-.01,-.01],[.01,.01],[-.01,.01],[.01,-.01]])b.add(cyl(.0008,.0008,.04,4),'#5b3a26',{at:[x,.034,z]});}));
 }
 private car(color:string){const g=new THREE.Group(),d=tone(color,-.13).getStyle();g.add(model(b=>{b.add(box(.092,.026,.05,.012),color,{at:[0,.024,0],kind:'gloss'});b.add(box(.034,.017,.044,.006),color,{at:[.022,.04,0],kind:'gloss',rot:[0,0,-.14]});b.add(box(.004,.022,.042,.001),'#cfeefa',{at:[.006,.05,0],rot:[0,0,.45],kind:'gloss'});b.add(box(.036,.008,.036,.003),d,{at:[-.018,.036,0]});b.add(cyl(.0075,.0095,.024,8),'#fff3da',{at:[-.014,.052,0]});b.add(ball(.0095,1),'#f0c39c',{at:[-.014,.07,0]});b.add(cyl(.0105,.0105,.004,10),color,{at:[-.014,.0765,0]});for(const x of[-.028,.03])for(const z of[-.026,.026]){b.add(cyl(.0145,.0145,.013,12),'#2a2d38',{at:[x,.0145,z],rot:[Math.PI/2,0,0]});b.add(cyl(.0065,.0065,.015,8),'#f6efe0',{at:[x,.0145,z],rot:[Math.PI/2,0,0]});}for(const z of[-.015,.015])b.add(ball(.0052,1),glow('#fff0bd',1.5),{at:[.045,.027,z],kind:'glow'});}));return g;}
 /** Two lanes, and a row further back for every pair of cars. */
 private side(slot:number){return(slot%2?-1:1)*.029;}
 private back(slot:number){return(.5-Math.floor(slot/2))*.1/this.length;}
 private get length(){return this.long||=this.curve.getLength();}private long=0;
 private park(g:THREE.Object3D,i:number,slot:number){this.drop(g,i/24+this.back(slot),this.side(slot));}
 private drop(g:THREE.Object3D,u:number,s:number,lift=0){u=((u%1)+1)%1;const p=this.curve.getPointAt(u),t=this.curve.getTangentAt(u),y=Math.atan2(-t.z,t.x);g.position.set(p.x+Math.sin(y)*s,p.y+.018+lift,p.z+Math.cos(y)*s);g.rotation.y=y;g.rotation.z=Math.asin(Math.max(-1,Math.min(1,t.y)));return{p,t};}
 private slot(id:string){return Math.max(0,this.r.players.findIndex(p=>p.id===id));}
 private person(id:string,y=.95){return this.t.stage.above(id)?.setY(y)??new THREE.Vector3(0,1,0);}
 // --- the fork --------------------------------------------------------------------------
 private signpost(){
  const r=this.r,f=r.pendingLife,key=f&&!this.travelling?f.player+f.kind+(f.player===this.id):'';if(key===this.postKey)return;this.postKey=key;for(const c of [...this.post.children]){c.removeFromParent();}if(!f||!key)return;
  const p=this.player(f.player)!,at=this.at(p.position),mine=f.player===this.id,set=forks[f.kind],look=new THREE.Vector3(0,2.9,2.6).sub(at);this.post.position.copy(at).add(new THREE.Vector3(0,0,-.085));this.post.rotation.y=Math.atan2(look.x,look.z)*.8;
  this.post.add(model(b=>{b.add(cyl(.0085,.0105,.34,8),'#8a5b3a',{at:[0,.17,0]});b.add(ball(.014,1),'#f4c24d',{at:[0,.348,0],kind:'metal'});b.add(blob(.03,1,.2,4,.5),'#a49a92',{at:[0,.006,0]});}));
  set.boards.forEach(([text,sub,color],i)=>{const s=i?1:-1,g=new THREE.Group();g.add(model(b=>{b.add(extrude(s>0?[[0,-.036],[.2,-.036],[.244,0],[.2,.036],[0,.036]]:[[0,.036],[-.2,.036],[-.244,0],[-.2,-.036],[0,-.036]],.014,.003),color,{kind:'gloss'});for(const y of[-.022,.022])b.add(ball(.0035,0),'#fff3da',{at:[s*.012,y,.011]});}));const l=new Label(text,{width:.19,height:.036,size:.029,weight:800,color:'#ffffff',px:1500}),k=new Label(sub,{width:.19,height:.024,size:.0185,weight:640,color:'#fff6dc',px:1500});l.position.set(s*.11,.0105,.0115);k.position.set(s*.11,-.0175,.0115);l.raycast=k.raycast=()=>{};g.add(l,k);g.position.set(s*.004,.285-i*.088,.012);g.rotation.y=-s*.1;let on=false;
   g.userData.pick={enabled:()=>this.choice(),click:()=>this.choose(i as 0|1),hover:(v:boolean)=>{on=v;}};g.userData.sway=(t:number)=>{const k=on?1.13:mine?1.02+Math.sin(t*3+i*2)*.02:1;g.scale.setScalar(g.scale.x+(k-g.scale.x)*.2);};this.post.add(g);});
  this.post.scale.setScalar(.01);this.t.e.tween(620,t=>this.post.scale.setScalar(Math.max(.01,t)),{ease:ease.elastic});this.t.sfx.play('reveal');
 }
 private choice(){return this.live&&this.r.phase==='playing'&&this.r.pendingLife?.player===this.id&&!this.travelling;}
 private choose(i:0|1){if(this.choice())this.act('lifeChoice',{choice:i});}
 // --- state ----------------------------------------------------------------------------
 private busy(){return this.r.busyUntil>this.t.net.now()||!!this.travelling;}
 private canRoll(){return this.live&&this.r?.phase==='playing'&&this.myTurn&&!this.r.rolled&&!this.r.pendingLife&&!this.busy()&&!this.me?.bankrupt;}
 key(e:KeyboardEvent){if(this.choice()&&(e.key==='1'||e.key==='2')){this.choose(e.key==='1'?0:1);return true;}return this.dice.key(e);}
 sync(r:View){
  if(!this.live)return;for(const p of r.players){let g=this.cars.get(p.id);if(!g){g=this.car(p.color);this.cars.set(p.id,g);this.add(g);}if(p.id!==this.travelling){this.park(g,p.position,this.slot(p.id));this.shown.set(p.id,p.cash);this.careers.set(p.id,p.career);if(p.bankrupt)g.rotation.x=Math.PI*.94;}}
  for(const [id,g] of this.cars)if(!r.players.some(p=>p.id===id)){g.removeFromParent();this.cars.delete(id);}
  if(this.first&&r.rolled&&r.rollDice)this.dice.rest(r.rollDice);this.first=false;this.controls();
 }
 private controls(){
  const r=this.r,{hud}=this.t;if(!this.live||!r)return;this.waited=this.busy();this.signpost();const f=this.travelling?undefined:r.pendingLife,mine=f?.player===this.id,fork=f&&forks[f.kind];this.camKey=mine?'fork'+f!.kind:'';
  const roll=this.canRoll()||this.dice.mode==='hold'||this.dice.mode==='wait'&&this.myTurn&&!r.rolled,key=(mine&&r.phase==='playing'?f!.kind:'')+roll;
  if(key!==this.trayKey){this.trayKey=key;if(mine&&fork&&r.phase==='playing'&&innerWidth<=760){const w=el('div','fork');fork.boards.forEach(([text,sub,color,ic],i)=>{const b=el('button','pill',`${icon(ic)}<span>${esc(text)}</span><em>${esc(sub)}</em>`);b.style.background=`linear-gradient(180deg,color-mix(in srgb,${color} 88%,#fff),${color})`;b.onclick=()=>this.choose(i as 0|1);w.append(b);});hud.tray(w);}else hud.tray(roll?this.dice.button:undefined);}
  if(r.phase!=='playing')return;const cur=this.current,me=this.me,sub=(me?money(this.shown.get(me.id)??me.cash)+' · ':'')+`Year ${Math.min(r.round,r.rules.roundLimit)} of ${r.rules.roundLimit}`;
  if(me?.bankrupt){hud.status({title:'Your car broke down',sub});hud.actions([]);hud.hint('Out of money, out of the race. Stay and watch');return;}
  if(fork&&f){hud.status({title:mine?fork.title:`${this.name(f.player)} ${f.kind==='career'?'is choosing a career':'is at a fork in the road'}`,sub,tone:mine?'main':'plain'});hud.actions([]);hud.hint(mine?'Click the sign you want to follow':undefined);return;}
  if(!this.myTurn||!me){hud.status({title:cur?this.travelling||r.rolled?`${cur.name} is on the road`:`${cur.name} is about to roll`:'',sub});hud.actions([]);hud.hint();return;}
  if(this.canRoll()){hud.status({title:'Your turn',sub,tone:'main'});hud.actions([]);hud.hint('Pick the die up off the table and shake it');return;}
  if(this.busy()||!r.rolled){hud.status({title:r.rolled?`You rolled ${r.lastRoll}`:'Your turn',sub,tone:'main'});hud.actions([]);hud.hint();return;}
  const debt=me.cash<0;hud.status({title:debt?`You owe ${money(-me.cash)}`:'All done here',sub,tone:debt?'bad':'main'});hud.actions([{id:'end',label:debt?'Give up':'End turn',icon:'end',tone:debt?'bad':'main',key:'Enter',onClick:()=>{if(debt)void hud.confirm('Out of money','Ending your turn in debt takes you out of the game.','End it').then(y=>{if(y)this.act('endTurn');});else this.act('endTurn');}}]);hud.hint();
 }
 private bank(id:string,n:number){this.shown.set(id,(this.shown.get(id)??0)+n);cash(this.t,id===this.id,this.person(id,1.3),n);replate(this.t,this,this.r);}
 event(e:GameEvent){
  const {sfx,fx,hud}=this.t,E=this.t.e,d=(e.data??{}) as any,id=e.actor!;
  if(e.kind==='roll'&&id)this.drive(id,d.dice??[1],Number(d.from),Number(d.steps));
  if(e.kind==='lifeChoice'&&id){const p=this.player(id)!,diff=p.cash-(this.shown.get(id)??p.cash),car=this.cars.get(id),job=p.career&&!this.careers.get(id);this.careers.set(id,p.career);if(car){const at=car.position.clone();coins(this.t,diff>=0?at.setY(at.y+.2):this.person(id),diff>=0?this.person(id):car.position.clone(),diff>=300?12:6);fx.confetti([car.position.x,car.position.y+.2,car.position.z],diff<0?0:diff>=300?60:20);}this.bank(id,diff);
   if(job){hud.banner(p.career!,{sub:`${this.name(id)} ${id===this.id?'have':'has'} a career`,tone:'good',ms:1700});sfx.play('correct');void this.char(id)?.play('cheer');}else if(diff>=300){hud.banner('It paid off!',{sub:`${this.name(id)} ${id===this.id?'win':'wins'} ${money(diff)}`,tone:'good',ms:1700});sfx.play('win');void this.char(id)?.play('dance');}else if(diff<0){hud.banner('It did not pay off',{sub:`${this.name(id)} ${id===this.id?'lose':'loses'} ${money(-diff)}`,tone:'bad',ms:1700});sfx.play('wrong');void this.char(id)?.play('facepalm');}else{sfx.play('cash');void this.char(id)?.play('yes');}}
  if(e.kind==='endTurn'&&id){const p=this.player(id);if(p?.bankrupt){sfx.play('lose');hud.banner(id===this.id?'You are out!':`${p.name} is out!`,{sub:'Out of money, off the road',tone:'bad'});void this.char(id)?.play('collapse');const g=this.cars.get(id);if(g){dust(this.t,g.position,'#77727c',22,.012);E.tween(700,t=>{g.rotation.x=t*Math.PI*.94;},{ease:ease.bounce});}}}
 }
 private drive(id:string,dice:number[],from:number,steps:number){
  const {sfx,fx,hud,stage}=this.t,E=this.t.e,g=this.cars.get(id),s=this.side(this.slot(id));if(!g)return;this.travelling=id;this.signpost();this.park(g,from,this.slot(id));this.dice.land(id,dice,{ms:880,done:()=>fx.text(String(dice[0]),[.26,TOP+.24,1.13],{size:.14,ms:1000})});stage.gazeAll(()=>g.position);
  // Drive along the road itself rather than jumping square to square.
  let last=0,home=false;E.after(950,()=>{sfx.play('whoosh',{gain:.3,rate:.7});E.tween(170*steps,t=>{const x=from+steps*t,{p,t:tan}=this.drop(g,x/24+this.back(this.slot(id)),s,Math.abs(Math.sin(x*9))*.004),k=Math.floor(x-from);g.rotation.x=Math.sin(x*7)*.03;
   if(k>last){last=k;sfx.play('step',{gain:.4,rate:1+k*.03});if(Math.random()<.8)dust(this.t,[p.x-tan.x*.06,p.y+.02,p.z-tan.z*.06],'#efe4cc',3);if(!home&&from+k>=24){home=true;sfx.play('cash');coins(this.t,this.at(0).setY(BASE+.2),this.person(id),6);this.bank(id,this.r.rules.salary);}}},{ease:ease.inOut,done:()=>{
    const to=(from+steps)%24,p=this.r.players.find(p=>p.id===id);g.rotation.x=0;this.travelling='';stage.gazeAll(undefined);if(!p)return;if(!home&&from+steps>=24)this.bank(id,this.r.rules.salary);const diff=p.cash-(this.shown.get(id)??p.cash),at=this.at(to);fx.ring([at.x,at.y+.03,at.z],'#ffd37a',.24,520);
    if(diff&&!this.r.pendingLife){const good=diff>0;hud.banner(good?'Good fortune!':'An unexpected bill',{sub:`${this.name(id)} ${good?id===this.id?'gain':'gains':id===this.id?'pay':'pays'} ${money(Math.abs(diff))}`,tone:good?'good':'bad',ms:1500});sfx.play(good?'correct':'wrong');coins(this.t,good?at.clone().setY(at.y+.2):this.person(id),good?this.person(id):at,7);this.bank(id,diff);void this.char(id)?.play(good?'cheer':'shrug');}
    this.sync(this.r);replate(this.t,this,this.r);}});});
 }
 gesture(from:string,kind:string,data:any){if(kind==='aim'&&data?.shake&&from!==this.id)this.dice.watch(from);}
 badge(p:PublicPlayer){return p.bankrupt?undefined:money(this.shown.get(p.id)??p.cash);}
 mark(p:PublicPlayer){return this.t.e.portrait?undefined:p.bankrupt?'out':this.live?this.careers.get(p.id):undefined;}
 frame(dt:number,t:number){if(this.live)keepClear(this.t);
  const sail=this.mill.getObjectByName('sail');if(sail)sail.rotation.z=t*.9;this.clouds.children.forEach((c,i)=>{const a=t*.035+i*1.7;c.position.x=Math.cos(a)*.78;c.position.z=Math.sin(a)*.62-.22;});this.balloon.position.set(.52+Math.sin(t*.2)*.1,BASE+.34+Math.sin(t*.7)*.02,-.24+Math.cos(t*.17)*.12);
  for(const c of this.post.children)(c.userData.sway as ((t:number)=>void)|undefined)?.(t);
  if(!this.live||!this.r)return;if(this.waited&&!this.busy())this.controls();const cur=this.current,g=cur&&this.cars.get(cur.id);if(g&&this.travelling!==cur.id&&this.r.phase==='playing'&&!cur.bankrupt){g.children[0].position.y=Math.abs(Math.sin(t*14))*.0015;if((this.smoke-=dt)<0){this.smoke=.7;dust(this.t,[g.position.x-Math.cos(g.rotation.y)*.055,g.position.y+.02,g.position.z+Math.sin(g.rotation.y)*.055],'#e8e6ee',2,.006);}}
 }
 close(){if(this.live)letGo(this.t);this.dice.close();this.t.hud.tray();super.close();}
}
