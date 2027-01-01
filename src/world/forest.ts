import * as THREE from 'three';
import {ball,Batch,blob,box,clamp,cone,cyl,extrude,glow,lerp,mix,model,part,rng,scatter,smooth,taper,tone,torus,tube,type Place,type V3} from '../core/kit';
import {cloud,drift,fire,follow,noise2,stringLights,terrain,water,World,type Mood} from './base';
import {beast,butterfly,deer,duck,flock,fox,hopper,motes,rabbit,wander} from './critters';

const pine=(b:Batch,shade=0)=>{b.add(cyl(.07,.12,.9,7),'#5e4230',{at:[0,.4,0]});for(let i=0;i<5;i++){const r=1.02-i*.175,y=.85+i*.5;b.add(cone(r,.92-i*.07,8),mix(['#2f6a4a','#357551','#3d8258','#478f60','#54a06a'][i],'#1d4b44',shade),{at:[Math.sin(i*2)*.03,y,Math.cos(i*3)*.03],rot:[0,i*.7,0],kind:'leaf',top:mix(['#3d8258','#478f60','#54a06a','#62ad72','#7dc082'][i],'#1d4b44',shade),jitter:.09});}};
const oak=(b:Batch,c:string,hi:string,seed:number)=>{b.add(tube([[0,0,0],[.03,.6,.02],[-.05,1.2,0],[.05,1.75,.05]],.11,7,8),'#6b4a33');b.add(tube([[-.03,1.1,0],[.3,1.5,.1],[.55,1.85,.1]],.05,5,5),'#6b4a33');b.add(tube([[0,1.2,0],[-.32,1.6,-.12],[-.5,1.95,-.1]],.05,5,5),'#6b4a33');const r=rng(seed);for(const [x,y,z,s] of[[0,2.55,0,.9],[.65,2.15,.2,.64],[-.6,2.2,-.15,.68],[.1,2.2,.6,.6],[-.1,2.15,-.62,.62],[.3,3.05,-.15,.55]] as const)b.add(blob(s,1,.13,seed+Math.floor(r()*99),.86),c,{at:[x,y,z],kind:'leaf',top:hi,jitter:.09});};
const birch=(b:Batch)=>{b.add(cyl(.05,.075,2.3,7),'#eee9dc',{at:[0,1.1,0]});for(let i=0;i<7;i++)b.add(box(.06,.025,.03,.006),'#4a4541',{at:[Math.sin(i*2.1)*.055,.3+i*.27,Math.cos(i*2.1)*.055],rot:[0,i*2.1,0]});for(const [x,y,z,s] of[[0,2.6,0,.62],[.28,2.15,.14,.44],[-.28,2.2,-.12,.46],[0,3.1,.03,.42]] as const)b.add(blob(s,1,.14,Math.floor(y*91),1.05),'#d9a441',{at:[x,y,z],kind:'leaf',top:'#f0c961',jitter:.1});};

export class Forest extends World{
 ambience='forest';
 palette={wood:'#a9744a',dark:'#6e4830',metal:'#c79a55',felt:'#3f7a5c',seat:'#c4703f',accent:'#e9c27a'};
 mood:Mood={sky:['#3f7fc0','#ffdcae','#cfe0b6'],sun:[-.62,.52,.42],sunColor:'#ffd9a0',sunPower:3.1,disc:'#ffe9bd',ambient:['#bcd9ff','#6a7f4e',1.15],fog:'#f0d9b4',fogNear:14,fogFar:72,key:{color:'#ffe2b0',power:9},tint:'#fffaf0',sat:1.1,bloom:.38,env:.45};
 build(){
  const n=noise2(21),r=rng(77),stream=(x:number)=>-9.5+Math.sin(x*.24)*1.9+Math.sin(x*.09+1)*1.4;
  const height=(x:number,z:number,R:number)=>{const flat=smooth((R-5.4)/6),hill=(n(x*.11+9,z*.11+4)-.35)*2.6+(n(x*.32,z*.32)-.5)*.5;let y=flat*hill+smooth((R-24)/28)*7*(n(x*.05+3,z*.05+8)+.25);const d=Math.abs(z-stream(x));if(Math.abs(x)<34)y=lerp(-.42,y,smooth((d-.8)/1.8));return y+(R<5.4?(n(x*1.3,z*1.3)-.5)*.02:0);};
  const path=(x:number,z:number)=>Math.abs(x-Math.sin(z*.35)*1.1)<.62+n(x*2,z*2)*.4&&z>3.2;
  this.add(terrain({size:62,seg:50,height,color:(x,z,y,R)=>{const v=n(x*.4+3,z*.4+7);if(Math.abs(z-stream(x))<1.15&&Math.abs(x)<34)return mix('#c9b283','#a08a62',v);if(R<2.9+v*.7)return mix('#c7a271','#b08a5b',v);if(path(x,z))return mix('#cda877','#b8925f',v);const g=mix('#6f9d4c','#8fb457',v);return y>3?mix(g,'#5d8a55',.6):g;},jitter:.12}));
  const s=water({size:[62,5.6],seg:[70,9],deep:'#2d7f93',shallow:'#6cc3c2',wave:.05,speed:1.5});s.mesh.position.set(0,-.17,-9.5);const p=s.mesh.geometry.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,p.getZ(i)*.62+stream(p.getX(i))+9.5);s.mesh.geometry.computeVertexNormals();this.add(s.mesh);this.every((_d,t)=>s.frame(t));

  // Trees: three species in instanced groves, thinning toward the clearing.
  const spots:{pine:Place[];dark:Place[];oak:Place[];red:Place[];birch:Place[]}={pine:[],dark:[],oak:[],red:[],birch:[]};
  for(let i=0;i<520;i++){const a=r()*Math.PI*2,R=6.6+Math.pow(r(),.8)*40,x=Math.cos(a)*R,z=Math.sin(a)*R;if(Math.abs(z-stream(x))<2||path(x,z)&&R<26||z>4&&Math.abs(x)<2.6&&R<13||R<9&&r()<.6)continue;const k=r(),sc=.85+r()*.75,at:V3=[x,height(x,z,R)-.06,z],pl:Place={at,rot:[0,r()*6,0],scale:[sc,sc*(.9+r()*.3),sc]};(R>22?(k<.75?spots.dark:spots.oak):k<.42?spots.pine:k<.62?spots.oak:k<.78?spots.birch:k<.88?spots.red:spots.pine).push(pl);}
  this.add(scatter(b=>pine(b),spots.pine,{tint:.12}),scatter(b=>pine(b,.45),spots.dark,{tint:.14,cast:false}),scatter(b=>oak(b,'#5d9a4a','#9cc85c',4),spots.oak,{tint:.13}),scatter(b=>oak(b,'#c8622f','#efa348',9),spots.red,{tint:.12}),scatter(birch,spots.birch,{tint:.08}));

  const ring=(n:number,a:number,b:number,ok:(x:number,z:number)=>boolean=()=>true)=>{const out:Place[]=[];while(out.length<n){const t=r()*Math.PI*2,R=a+Math.sqrt(r())*(b-a),x=Math.cos(t)*R,z=Math.sin(t)*R;if(Math.abs(z-stream(x))<1.2||!ok(x,z)){if(r()<.02)break;continue;}const q=.6+r()*.9;out.push({at:[x,height(x,z,R),z],rot:[0,r()*6,0],scale:q});}return out;};
  this.add(scatter(b=>{for(let i=0;i<5;i++){const a=i*1.257;b.add(cone(.022,.2+(i%3)*.06,3),'#6d9f48',{at:[Math.cos(a)*.045,.1,Math.sin(a)*.045],rot:[Math.sin(a)*.32,0,-Math.cos(a)*.32],kind:'leaf',top:'#b5d26c'});}},ring(1500,3.1,21,(x,z)=>!path(x,z)),{cast:false,tint:.16}));
  for(const [c,k] of[['#f4f0e4',1],['#f2b43c',2],['#c96bb0',3],['#5f86d8',4]] as const)this.add(scatter(b=>{b.add(cyl(.007,.009,.17,4,0),'#5f8f45',{at:[0,.085,0],kind:'leaf'});for(let i=0;i<5;i++){const a=i*1.257;b.add(blob(.026,0,.1,i,.5),c,{at:[Math.cos(a)*.028,.18,Math.sin(a)*.028],kind:'leaf'});}b.add(ball(.017,0),k===1?'#f2b43c':'#fff2c4',{at:[0,.188,0],kind:'leaf'});},ring(60,3.3,14,(x,z)=>!path(x,z)),{cast:false,tint:.06}));
  this.add(scatter(b=>b.add(blob(.3,1,.24,5,.72),'#8e938f',{top:'#b4b8ac'}),ring(70,5.2,24),{tint:.1}));
  this.add(scatter(b=>{b.add(cyl(.02,.028,.09,7),'#f0e6d2',{at:[0,.045,0]});b.add(new THREE.SphereGeometry(.065,9,5,0,6.3,0,1.6),'#d3493d',{at:[0,.08,0],scale:[1,.8,1]});for(let i=0;i<5;i++)b.add(ball(.011,0),'#fff4e2',{at:[Math.cos(i*1.26)*.042,.118,Math.sin(i*1.26)*.042]});},ring(46,4.9,12),{tint:.05}));
  this.add(scatter(b=>{for(let i=0;i<7;i++){const a=i*.9;b.add(taper(.05,.012,.012,.008,.42,.004),'#3f8a55',{at:[Math.cos(a)*.13,.17,Math.sin(a)*.13],rot:[Math.sin(a)*.85,-a,-Math.cos(a)*.85],kind:'leaf',top:'#74b765'});}},ring(110,5.4,20),{tint:.12,cast:false}));

  // Camp: fire, log seats, tent, lantern posts and two friends who never quite stop talking.
  const cx=-5.4,cz=-3.4,cy=height(cx,cz,6.4);fire(this,[cx,cy,cz],1);this.add2(model(b=>{for(const [x,z,ry] of[[-1.05,.15,.3],[.2,-1.1,1.6]] as const){b.add(cyl(.17,.18,1.15,9),'#7a5439',{at:[x,.17,z],rot:[Math.PI/2,0,ry]});b.add(cyl(.145,.145,1.17,9,0),'#d2a878',{at:[x,.17,z],rot:[Math.PI/2,0,ry]});}}),[cx,cy,cz]);
  this.add2(model(b=>{b.add(extrude([[-1.05,0],[1.05,0],[0,1.35]],1.9),'#e08a3e',{top:'#f1b15e'});b.add(extrude([[-.4,0],[.4,0],[0,.95]],.05),'#5a3524',{at:[0,0,.955]});b.add(extrude([[.42,0],[.1,.95],[.62,.12]],.03),'#f3c078',{at:[.0,0,1]});for(const s of[-1,1])b.add(cyl(.02,.02,1.5,5),'#e9ddc3',{at:[0,.72,s*.97]});}),[-7.9,height(-7.9,-2.4,8.2),-2.4],1.05);
  const g1=this.person('Juniper','#4a8f8a',[cx-1.05,cy-.12,cz+.15],1.35,'sit'),g2=this.person('Rowan','#c25f4b',[cx+.2,cy-.12,cz-1.1],-.15,'sit');for(const g of[g1,g2]){g.seatY=.44;g.rest={l:[.14,.62,.22],r:[-.14,.62,.22]};}g1.gaze=()=>g2.top(new THREE.Vector3());g2.gaze=()=>g1.top(new THREE.Vector3());
  const guitar=model(b=>{b.add(blob(.15,1,.03,3,1),'#c98a45',{scale:[1,1.05,.32],at:[0,-.1,0]});b.add(blob(.11,1,.03,4,1),'#c98a45',{scale:[1,1,.34],at:[0,.08,0]});b.add(cyl(.035,.035,.01,10),'#3a2418',{at:[0,-.01,.048],rot:[Math.PI/2,0,0]});b.add(box(.035,.46,.025,.006),'#5b3a26',{at:[0,.36,.02]});b.add(box(.055,.09,.022,.006),'#3a2418',{at:[0,.62,.015]});});g1.add(guitar);guitar.position.set(-.02,.72,.24);guitar.rotation.set(.1,.1,-1.15);g1.set('sit',(t,p)=>{p.l=[.33,.86,.3];p.lc=.8;p.r=[-.08+Math.sin(t*9)*.05,.68,.33];p.rc=.5;p.head=[p.head[0]+Math.sin(t*4.5)*.06,p.head[1],p.head[2]+Math.sin(t*2.2)*.08];p.smile=.8;p.k=22;});
  let chat=4;this.every(dt=>{if((chat-=dt)<0){chat=6+Math.random()*7;const g=Math.random()<.6?g2:g1;g.talk(1.6+Math.random()*1.6);if(g===g2)void g.play(Math.random()<.5?'laugh':'nodAlong');}});

  // Lantern posts ringing the clearing, joined with bulbs.
  const posts:V3[]=[];for(let i=0;i<7;i++){const a=i/7*Math.PI*2+.35,x=Math.cos(a)*5.1,z=Math.sin(a)*5.1;posts.push([x,2.62,z]);this.add2(model(b=>{b.add(cyl(.035,.05,2.7,6),'#6e4a33',{at:[0,1.32,0],rot:[Math.sin(i)*.03,0,Math.cos(i)*.03]});b.add(cyl(.06,.075,.12,6),'#5a3b28',{at:[0,.05,0]});}),[x,0,z]);}stringLights(this,[...posts,posts[0]],{per:9,sag:.55});
  // Little bridge, cabin with chimney smoke, signpost.
  const bx=3.6,bz=stream(3.6);this.add2(model(b=>{for(let i=0;i<9;i++){const u=i/8-.5;b.add(box(1.15,.06,.27,.012),i%2?'#a8774c':'#98693f',{at:[0,.12+Math.cos(u*2.6)*.26,u*2.7],rot:[-u*.55,0,0]});}for(const s of[-1,1]){b.add(tube([[s*.55,.42,-1.4],[s*.55,.78,-.5],[s*.55,.78,.5],[s*.55,.42,1.4]],.03,5,10),'#7a5237');for(let i=0;i<5;i++)b.add(cyl(.022,.022,.46,5),'#7a5237',{at:[s*.55,.38+Math.cos((i/4-.5)*2.6)*.18,(i/4-.5)*2.4]});}}),[bx,-.02,bz],.1);
  const hx=9.4,hz=-14.8,hy=height(hx,hz,17);this.add2(model(b=>{for(let i=0;i<6;i++)b.add(box(3.2,.3,2.6,.07),i%2?'#8d5f3f':'#99694a',{at:[0,.18+i*.28,0]});b.add(extrude([[-2,0],[2,0],[0,1.5]],3.1),'#7a4436',{at:[0,1.85,0],rot:[0,0,0],top:'#a35a45'});b.add(box(.72,1.25,.1,.03),'#4d3121',{at:[-.6,.65,1.31]});b.add(box(.8,.62,.08,.02),glow('#ffc36b',1.9),{at:[.75,1,1.31],kind:'glow'});b.add(box(.06,.64,.1,.01),'#4d3121',{at:[.75,1,1.33]});b.add(box(.82,.06,.1,.01),'#4d3121',{at:[.75,1,1.33]});b.add(box(.45,1.5,.45,.04),'#8e8a86',{at:[1,3,-.4]});}),[hx,hy,hz],-.35);
  const smoke:THREE.Mesh[]=[];for(let i=0;i<7;i++){const m=part(blob(.3,1,.14,i+2),'#ece6dc');(m.material as THREE.Material)=new THREE.MeshStandardMaterial({color:'#f3ece0',flatShading:true,transparent:true,roughness:1});m.castShadow=false;this.add(m);smoke.push(m);}this.every((_d,t)=>smoke.forEach((m,i)=>{const u=(t*.09+i/7)%1;m.position.set(hx+1.05+u*u*2.6+Math.sin(u*6+i)*.15,hy+3.8+u*3.6,hz-.7);m.scale.setScalar(.35+u*1.7);(m.material as THREE.MeshStandardMaterial).opacity=.72*(1-u)*Math.min(1,u*8);}));

  // Distance: layered ridges and slow clouds.
  for(const [R,h,c,sd] of[[58,9,'#7fa58e',3],[74,15,'#9bb6b0',5],[92,23,'#c3cbc4',8]] as const){const q=rng(sd);this.add(model(b=>{for(let i=0;i<26;i++){const a=i/26*Math.PI*2+q()*.16,s=h*(.55+q()*.8);b.add(cone(s*1.25,s,6),c,{at:[Math.cos(a)*R,s*.36,Math.sin(a)*R],rot:[0,q()*6,0],jitter:.05,top:mix(c,'#fff3df',.35)});}},{cast:false,receive:false}));}
  for(let i=0;i<9;i++){const c=cloud(i+3,'#fff4e4');c.position.set(-60+i*15,19+(i%3)*5,-34-(i%4)*9+(i%2?70:0));c.scale.setScalar(2.1+(i%3)*.8);this.add(c);drift(this,c,.24+(i%3)*.1,72);}

  // Residents.
  flock(this,6,[2,9,-9],11,2.1,{color:'#4d5668',wing:'#363d4c',size:.8});flock(this,4,[-9,12,2],15,-1.7,{color:'#e6e0d2',wing:'#7f8aa0',seed:9});
  for(const [i,c] of['#f2a33c','#6fa8e0','#f3ead0','#d76a8f','#f2d04b'].entries())butterfly(this,[Math.cos(i*1.3)*3.7,.35,Math.sin(i*1.3)*3.7],c,i+2);
  const on=(x:number,z:number):V3=>[x,height(x,z,Math.hypot(x,z)),z];
  hopper(this,rabbit(),[on(4.4,3.2),on(5.6,1.2),on(4.6,-2.9),on(6.4,-.6),on(5.2,4.6)],3);hopper(this,rabbit('#9a8672'),[on(-4.7,2.6),on(-5.6,4.4),on(-3.9,4.7),on(-6.4,1.2)],8);
  wander(this,fox(),[on(6.8,-4.5),on(8.4,-1.5),on(8.2,3.2),on(6.2,5.8),on(9.8,.5)],{speed:.85,seed:5,wait:3});
  wander(this,deer(),[on(-4.5,-12.6),on(-1.2,-13.4),on(1.4,-12.8),on(-2.4,-15.2)],{speed:.45,graze:true,seed:2});const doe=beast({color:'#bd8c5d',belly:'#ecdcc2',body:[.24,.27,.64],leg:.52,neck:.32,head:[.155,.15,.2],tail:.09,ears:.15,snout:.14});wander(this,doe,[on(-6.5,-13.6),on(-3.4,-14.2),on(-7.6,-15)],{speed:.4,graze:true,seed:6});
  for(let i=0;i<3;i++){const d=duck();follow(this,d,Array.from({length:8},(_,k)=>{const a=k/8*Math.PI*2,x=-1.5+Math.cos(a)*2.4;return[x,-.16,stream(x)+Math.sin(a)*.42] as V3;}),.28,{offset:i*.055,bob:.012});this.add(d);}
  motes(this,46,[13,1.9,13],[0,.25,0],'#ffe28a',{size:.014,blink:true,speed:.6});motes(this,60,[16,3.4,16],[0,.2,0],'#fff3d2',{size:.007,rise:.05,power:1.3,speed:.4,seed:3});
  // Leaves let go of the maples now and then.
  const leaves=scatterLeaves(this);this.add(leaves);
 }
}
function scatterLeaves(w:World){const n=34,m=new THREE.InstancedMesh(new THREE.OctahedronGeometry(.045,0),new THREE.MeshStandardMaterial({flatShading:true,roughness:.9}),n),d=new THREE.Object3D(),r=rng(6),ps=Array.from({length:n},()=>({x:(r()-.5)*17,z:(r()-.5)*17,o:r(),s:.55+r()*.6}));ps.forEach((_,i)=>m.setColorAt(i,new THREE.Color(['#e08a3a','#efb14c','#c95a31','#a9b64e'][i%4])));m.frustumCulled=false;m.raycast=()=>{};w.every((_dt,t)=>{ps.forEach((p,i)=>{const u=(t*.055*p.s+p.o)%1;d.position.set(p.x+Math.sin(t*.8+i)*.6+u*2,4.6*(1-u)+.02,p.z+Math.cos(t*.7+i*2)*.5);d.rotation.set(t*p.s*2+i,t*p.s,i);d.scale.set(1,.12,.7);d.updateMatrix();m.setMatrixAt(i,d.matrix);});m.instanceMatrix.needsUpdate=true;});return m;}
