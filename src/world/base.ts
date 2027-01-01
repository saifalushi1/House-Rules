import * as THREE from 'three';
import {Batch,blob,clamp,cyl,damp,dispose,glow,lerp,mats,model,rng,smooth,torus,type V3} from '../core/kit';
import type {Engine} from '../core/engine';
import type {Palette} from '../core/props';
import {Character,lookFor} from '../core/character';

export interface Mood{
 sky:[string,string,string];/** Sun or moon direction. */sun:V3;sunColor:string;sunPower:number;disc?:string;discSize?:number;
 ambient:[string,string,number];fog:string;fogNear:number;fogFar:number;stars?:number;
 /** Warm pool over the table so the play area always reads first. */
 key?:{color:string;power:number;y?:number;/** Where the lamp hangs over the table, x and z. */at?:[number,number];/** Ends the light early, so the table and faces get it and the floor hardly does. */reach?:number;decay?:number};tint?:string;sat?:number;vignette?:number;bloom?:number;env?:number;exposure?:number;
}
/** Every location: scenery, lighting and a set of living things that never stop. */
export abstract class World extends THREE.Group{
 abstract palette:Palette;abstract mood:Mood;abstract ambience:string;
 protected live:((dt:number,t:number)=>void)[]=[];folk:Character[]=[];
 /** Where people come in and go out. */
 door:V3=[-2.6,0,-6.4];
 private sun?:THREE.DirectionalLight;private env?:THREE.Texture;
 constructor(protected e:Engine){super();}
 abstract build():void;
 /** Scenery inside this radius belongs to the game. */
 static CLEAR=4.6;
 open(){this.build();this.light();return this;}
 protected add2<T extends THREE.Object3D>(o:T,at?:V3,yaw=0,scale=1){if(at)o.position.set(...at);if(yaw)o.rotation.y=yaw;if(scale!==1)o.scale.setScalar(scale);this.add(o);return o;}
 /** Cut the scenery out of a space, all the way to the camera, so a large set can stand there. Ground stays. */
 clearing(space?:{half:number;back:number}){
  for(const [m,was] of this.cut){(Array.isArray(m.material)?m.material:[m.material]).forEach(x=>x.dispose());m.material=was;}this.cut.clear();if(!space)return;
  const v=THREE.Vector3,planes=[new THREE.Plane(new v(0,-1,0),.1),new THREE.Plane(new v(1,0,0),-space.half),new THREE.Plane(new v(-1,0,0),-space.half),new THREE.Plane(new v(0,0,-1),-space.back)],made=new Map<THREE.Material,THREE.Material>();
  const copy=(x:THREE.Material)=>{let c=made.get(x);if(!c){c=x.clone();c.onBeforeCompile=x.onBeforeCompile;c.customProgramCacheKey=x.customProgramCacheKey;c.clippingPlanes=planes;c.clipIntersection=true;c.clipShadows=true;made.set(x,c);}return c;};
  const visit=(o:THREE.Object3D)=>{if(o instanceof Character)return;const m=o as THREE.Mesh;if(m.isMesh&&!(m.material as THREE.ShaderMaterial).isShaderMaterial){this.cut.set(m,m.material);m.material=Array.isArray(m.material)?m.material.map(copy):copy(m.material);}o.children.forEach(visit);};this.children.forEach(visit);
 }
 private cut=new Map<THREE.Mesh,THREE.Material|THREE.Material[]>();
 every(f:(dt:number,t:number)=>void){this.live.push(f);}
 frame(dt:number,t:number){for(const f of this.live)f(dt,t);for(const c of this.folk)c.update(dt,t);}
 /** A resident of the world with a job to do. */
 person(name:string,color:string,at:V3,yaw:number,stance:'sit'|'stand'='stand'){const c=new Character(lookFor(name,color));c.place(at,yaw);c.set(stance);this.add(c);this.folk.push(c);return c;}
 private light(){
  const m=this.mood,e=this.e,s=e.scene;const sky=skyDome(m);this.add(sky);
  s.background=new THREE.Color(m.fog);s.fog=new THREE.Fog(m.fog,m.fogNear,m.fogFar);
  this.add(new THREE.HemisphereLight(m.ambient[0],m.ambient[1],m.ambient[2]));
  const sun=this.sun=new THREE.DirectionalLight(m.sunColor,m.sunPower);sun.position.set(...m.sun).normalize().multiplyScalar(18);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);const c=sun.shadow.camera;c.left=-7;c.right=7;c.top=7;c.bottom=-7;c.near=2;c.far=40;sun.shadow.bias=-.0004;sun.shadow.normalBias=.018;sun.shadow.radius=3;this.add(sun,sun.target);
  if(m.key){const k=new THREE.SpotLight(m.key.color,m.key.power,m.key.reach??9,.85,.9,m.key.decay??1.4),[x,z]=m.key.at??[.5,.8];k.position.set(x,m.key.y??4.2,z);k.target.position.set(0,.6,0);this.add(k,k.target);}
  const pm=new THREE.PMREMGenerator(e.renderer),es=new THREE.Scene();es.add(skyDome(m));const lamp=new THREE.Mesh(new THREE.BoxGeometry(5,.2,5),new THREE.MeshBasicMaterial({color:glow(m.key?.color??'#ffffff',3)}));lamp.position.y=7;es.add(lamp);this.env=pm.fromScene(es,.04).texture;pm.dispose();s.environment=this.env;s.environmentIntensity=m.env??.5;
  e.renderer.toneMappingExposure=m.exposure??1;e.bloom.strength=m.bloom??.4;e.grade.uniforms.uVignette.value=m.vignette??.34;(e.grade.uniforms.uTint.value as THREE.Color).set(m.tint??'#ffffff');e.grade.uniforms.uSat.value=m.sat??1.06;
 }
 close(){this.e.scene.environment=null;this.env?.dispose();this.sun?.shadow.map?.dispose();dispose(this);}
}
export function skyDome(m:Mood){
 const g=new THREE.SphereGeometry(110,32,20),mat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:{a:{value:new THREE.Color(m.sky[0])},b:{value:new THREE.Color(m.sky[1])},c:{value:new THREE.Color(m.sky[2])},s:{value:new THREE.Vector3(...m.sun).normalize()},d:{value:new THREE.Color(m.disc??m.sunColor)},z:{value:m.discSize??.9992},st:{value:m.stars??0}},
  vertexShader:'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 v;uniform vec3 a,b,c,s,d;uniform float z,st;float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,45.1)))*43758.5);}
  void main(){vec3 n=normalize(v);float y=n.y;vec3 col=y>0.?mix(b,a,smoothstep(0.,.62,y)):mix(b,c,smoothstep(0.,-.25,y));col=mix(col,b*1.04,exp(-abs(y)*9.)*.4);float k=dot(n,s);col+=d*(pow(max(k,0.),260.)*.55+pow(max(k,0.),14.)*.16);col=mix(col,d*2.1,smoothstep(z-.0004,z+.0002,k));
  if(st>0.&&y>.02){vec3 q=floor(n*170.);float r=h(q);vec3 f=fract(n*170.)-.5;col+=step(.9965,r)*smoothstep(.42,.05,length(f))*st*(.4+r*fract(r*991.))*2.*smoothstep(.02,.3,y);}gl_FragColor=vec4(col,1.);}`});
 const mesh=new THREE.Mesh(g,mat);mesh.renderOrder=-10;mesh.raycast=()=>{};mesh.frustumCulled=false;return mesh;
}
export function noise2(seed:number){const r=rng(seed),p=Array.from({length:256},()=>r());const at=(x:number,y:number)=>p[(x*57+y*131+((x*y)&7)*13&255+256)&255];return(x:number,y:number)=>{const xi=Math.floor(x),yi=Math.floor(y),u=smooth(x-xi),v=smooth(y-yi);return lerp(lerp(at(xi,yi),at(xi+1,yi),u),lerp(at(xi,yi+1),at(xi+1,yi+1),u),v);};}
/** Faceted terrain disc: flat where people play, shaped beyond it. */
export function terrain(o:{size:number;seg?:number;height:(x:number,z:number,r:number)=>number;color:(x:number,z:number,y:number,r:number)=>THREE.ColorRepresentation;jitter?:number;seed?:number}){
 const rings=o.seg??44,pts:V3[][]=[],r=rng(o.seed??11);
 for(let i=0;i<=rings;i++){const R=o.size*Math.pow(i/rings,1.55),n=Math.max(1,Math.min(96,Math.round(6+i*3.1))),row:V3[]=[];for(let k=0;k<(i?n:1);k++){const a=k/n*Math.PI*2+(i%2?Math.PI/n:0),j=i>2&&i<rings?.28*o.size/rings*Math.pow(i/rings,.55):0,x=Math.cos(a)*R+(r()-.5)*j,z=Math.sin(a)*R+(r()-.5)*j;row.push([x,o.height(x,z,Math.hypot(x,z)),z]);}pts.push(row);}
 const pos:number[]=[],col:number[]=[],c=new THREE.Color();const tri=(a:V3,b:V3,d:V3)=>{const x=(a[0]+b[0]+d[0])/3,y=(a[1]+b[1]+d[1])/3,z=(a[2]+b[2]+d[2])/3;c.set(o.color(x,z,y,Math.hypot(x,z)));const f=1+(r()-.5)*(o.jitter??.1);for(const p of[a,b,d]){pos.push(...p);col.push(c.r*f,c.g*f,c.b*f);}};
 for(let i=0;i<rings;i++){const a=pts[i],b=pts[i+1];if(a.length===1){for(let k=0;k<b.length;k++)tri(a[0],b[(k+1)%b.length],b[k]);continue;}let ia=0,ib=0;while(ia<a.length||ib<b.length){const ta=(ia+1)/a.length,tb=(ib+1)/b.length;if(ib<b.length&&(tb<=ta||ia>=a.length)){tri(a[ia%a.length],b[(ib+1)%b.length],b[ib%b.length]);ib++;}else{tri(a[ia%a.length],a[(ia+1)%a.length],b[ib%b.length]);ia++;}}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeVertexNormals();const m=new THREE.Mesh(g,mats.matte);m.receiveShadow=true;return m;
}
/** Low-poly water: faceted, moving, with a bright edge toward the light. */
export function water(o:{size:[number,number];seg?:[number,number];deep:string;shallow:string;foam?:string;wave?:number;speed?:number;opacity?:number}){
 const g=new THREE.PlaneGeometry(o.size[0],o.size[1],...(o.seg??[40,28])).toNonIndexed();g.rotateX(-Math.PI/2);
 const m=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.18,metalness:.05,flatShading:true,transparent:(o.opacity??1)<1,opacity:o.opacity??1}),u={uT:{value:0},uD:{value:new THREE.Color(o.deep)},uS:{value:new THREE.Color(o.shallow)},uF:{value:new THREE.Color(o.foam??'#ffffff')},uW:{value:o.wave??.12}};
 m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float uT,uW;varying float vH;').replace('#include <begin_vertex>',`vec3 transformed=vec3(position);vec4 wq=modelMatrix*vec4(position,1.);float h=sin(wq.x*.55+uT*.9)*.5+sin(wq.z*.8-uT*1.2+wq.x*.3)*.35+sin(wq.x*1.7+wq.z*1.3+uT*1.9)*.2;transformed.y+=h*uW;vH=h;`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform vec3 uD,uS,uF;varying float vH;').replace('#include <color_fragment>','diffuseColor.rgb=mix(uD,uS,smoothstep(-.9,.8,vH));diffuseColor.rgb=mix(diffuseColor.rgb,uF,smoothstep(.78,1.02,vH)*.55);');};
 const mesh=new THREE.Mesh(g,m);mesh.receiveShadow=true;return{mesh,frame:(t:number)=>{u.uT.value=t*(o.speed??1);}};
}
export function cloud(seed:number,color='#ffffff'){const r=rng(seed);return model(b=>{const n=4+Math.floor(r()*4);for(let i=0;i<n;i++)b.add(blob(.8+r()*.9,1,.14,seed*7+i,.62),color,{at:[(i-n/2)*.95+r()*.4,r()*.35-(i%2)*.1,(r()-.5)*.9],jitter:.03});},{cast:false,receive:false});}
export function drift(w:World,o:THREE.Object3D,speed:number,span:number){w.every(dt=>{o.position.x+=speed*dt;if(Math.abs(o.position.x)>span)o.position.x=-Math.sign(speed)*span;});}
/** Hanging bulbs between points: the simplest way to make somewhere feel lived in. */
export function stringLights(w:World,points:V3[],o:{colors?:string[];sag?:number;per?:number;power?:number}={}){
 const colors=o.colors??['#ffd38a'],per=o.per??8,b=new Batch(),bulbs:{m:THREE.Mesh;p:number}[]=[];
 for(let i=0;i<points.length-1;i++){const A=new THREE.Vector3(...points[i]),B=new THREE.Vector3(...points[i+1]),mid=A.clone().lerp(B,.5);mid.y-=o.sag??.45;const curve=new THREE.QuadraticBezierCurve3(A,mid,B);b.add(new THREE.TubeGeometry(curve,12,.008,4),'#2a2723',{jitter:0});for(let k=1;k<per;k++){const p=curve.getPoint(k/per),c=colors[(i*per+k)%colors.length];b.add(cyl(.013,.016,.035,6),'#2a2723',{at:[p.x,p.y-.018,p.z]});b.add(new THREE.IcosahedronGeometry(.034,1),glow(c,o.power??2.3),{at:[p.x,p.y-.062,p.z],kind:'glow',jitter:0});}}
 const g=b.bake({cast:false});w.add(g);return g;
}
/** Animated low-poly flame with embers and a flickering light. */
export function fire(w:World,at:V3,scale=1,o:{color?:string;light?:number;logs?:boolean}={}){
 const g=new THREE.Group();g.position.set(...at);g.scale.setScalar(scale);w.add(g);if(o.logs!==false)g.add(model(b=>{for(let i=0;i<5;i++){const a=i*1.257;b.add(cyl(.05,.055,.5,7),'#5b3c26',{at:[Math.cos(a)*.13,.09,Math.sin(a)*.13],rot:[Math.sin(a)*1.05,0,-Math.cos(a)*1.05]});}for(let i=0;i<9;i++){const a=i*.698;b.add(blob(.095,0,.2,i+3,.75),'#7d7b78',{at:[Math.cos(a)*.38,.045,Math.sin(a)*.38]});}b.add(blob(.2,0,.2,2,.3),glow('#ff7a2a',1.6),{at:[0,.05,0],kind:'glow'});}));
 const flames:THREE.Mesh[]=[];const cols=o.color?[glow(o.color,2.6),glow(o.color,1.8),glow(o.color,1.2)]:[glow('#ffdd7a',2.6),glow('#ff9a35',2.1),glow('#f2551f',1.6)];for(let i=0;i<7;i++){const m=new THREE.Mesh(new THREE.ConeGeometry(.11-(i%3)*.018,.44,5),new THREE.MeshBasicMaterial({color:cols[i%3],transparent:true,opacity:.92}));m.geometry.translate(0,.2,0);m.position.set(Math.cos(i*2.4)*.07*(i%3),.07,Math.sin(i*2.4)*.07*(i%3));g.add(m);flames.push(m);}
 const l=new THREE.PointLight(o.color??'#ff9a4a',(o.light??7)*scale,7*scale,1.6);l.position.y=.55;g.add(l);const seed=at[0]*3+at[2];let ember=0;
 w.every((dt,t)=>{flames.forEach((f,i)=>{const s=.75+.35*Math.sin(t*(9+i*1.7)+i*2+seed)+.15*Math.sin(t*23+i);f.scale.set(1-.2*s+.2,s*(1-i*.05),1);f.rotation.set(Math.sin(t*5+i)*.12,t*1.5+i,Math.cos(t*4.3+i)*.12);});l.intensity=(o.light??7)*scale*(.86+.1*Math.sin(t*13+seed)+.07*Math.sin(t*29));if((ember-=dt)<0){ember=.22+Math.random()*.3;w.emit?.([at[0],at[1]+.4*scale,at[2]],o.color??'#ffa04a');}});return g;
}
export interface World{emit?:(at:V3,color:string)=>void}
/** Follow a closed path forever. */
export function follow(w:World,o:THREE.Object3D,path:V3[],speed:number,o2:{closed?:boolean;bob?:number;offset?:number;tilt?:boolean}={}){const c=new THREE.CatmullRomCurve3(path.map(p=>new THREE.Vector3(...p)),o2.closed??true),len=c.getLength();let u=o2.offset??0;const p=new THREE.Vector3(),d=new THREE.Vector3();w.every((dt,t)=>{u=(u+speed*dt/len)%1;c.getPointAt(u,p);c.getTangentAt(u,d);o.position.copy(p);if(o2.bob)o.position.y+=Math.sin(t*6)*o2.bob;o.rotation.y=Math.atan2(d.x,d.z);if(o2.tilt)o.rotation.x=-Math.asin(clamp(d.y,-1,1));});return c;}
export {damp};
