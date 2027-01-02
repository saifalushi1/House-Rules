import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Everything in the world is modelled here in code: no downloaded meshes or textures. */
export const FONT='"Segoe UI Variable Display","SF Pro Rounded","Segoe UI",ui-rounded,system-ui,sans-serif';
export type V3=[number,number,number];
export const TAU=Math.PI*2;
export const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v));
export const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
export const smooth=(t:number)=>{t=clamp(t);return t*t*(3-2*t);};
/** Frame-rate independent approach factor. */
export const damp=(k:number,dt:number)=>1-Math.exp(-k*dt);
export const ease={
 linear:(t:number)=>t,
 in:(t:number)=>t*t*t,
 out:(t:number)=>1-(1-t)**3,
 inOut:(t:number)=>t<.5?4*t*t*t:1-(-2*t+2)**3/2,
 back:(t:number)=>1+2.7*(t-1)**3+1.7*(t-1)**2,
 bounce:(t:number)=>{const n=7.5625,d=2.75;if(t<1/d)return n*t*t;if(t<2/d)return n*(t-=1.5/d)*t+.75;if(t<2.5/d)return n*(t-=2.25/d)*t+.9375;return n*(t-=2.625/d)*t+.984375;},
 elastic:(t:number)=>t===0||t===1?t:2**(-10*t)*Math.sin((t*10-.75)*TAU/3)+1,
};
/** Seeded random stream, so scenery is identical for every player at the table. */
export function rng(seed:number){let a=seed>>>0;return()=>{a=a+0x6d2b79f5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
export function hash(text:string){let h=2166136261;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);return h>>>0;}

export type Kind='matte'|'gloss'|'metal'|'glow'|'glass'|'leaf';
const std=(o:THREE.MeshStandardMaterialParameters)=>new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,...o});
export const wind={value:0};
function leafMaterial(){
 const m=std({roughness:.9});
 m.onBeforeCompile=s=>{s.uniforms.uWind=wind;
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float uWind;').replace('#include <begin_vertex>',`#include <begin_vertex>
  vec4 wp=vec4(position,1.);
  #ifdef USE_INSTANCING
  wp=instanceMatrix*wp;
  #endif
  wp=modelMatrix*wp;
  float sway=smoothstep(.15,5.,wp.y);
  transformed.x+=(sin(uWind*1.3+wp.x*.6+wp.z*.4)+.5*sin(uWind*3.1+wp.x*2.+wp.y))*sway*.09;
  transformed.z+=cos(uWind*1.1+wp.z*.7+wp.x*.3)*sway*.07;`);};
 return m;
}
/** Shared materials: colour lives in the vertices, so scenes merge into very few draw calls. */
export const mats:Record<Kind,THREE.Material>={
 matte:std({roughness:.82}),gloss:std({roughness:.28}),metal:std({roughness:.32,metalness:.85}),
 glow:new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}),
 glass:std({roughness:.08,transparent:true,opacity:.32,depthWrite:false}),
 leaf:leafMaterial(),
};
Object.values(mats).forEach(m=>m.userData.shared=true);
const veils=new Map<string,THREE.Material>();
/** A see-through twin of a shared material. Opacity moves in eighths, so a handful of twins serve everybody. */
export function veiled(m:THREE.Material,opacity:number){const step=Math.round(opacity*8),key=m.uuid+step;let v=veils.get(key);if(!v){v=m.clone();v.transparent=true;v.opacity=step/8;v.depthWrite=true;v.userData.shared=true;veils.set(key,v);}return v;}

const c1=new THREE.Color(),c2=new THREE.Color();
export const tone=(c:THREE.ColorRepresentation,l:number)=>{c1.set(c);const h={h:0,s:0,l:0};c1.getHSL(h);return new THREE.Color().setHSL(h.h,h.s,clamp(h.l+l));};
export const mix=(a:THREE.ColorRepresentation,b:THREE.ColorRepresentation,t:number)=>new THREE.Color(a).lerp(c2.set(b),t);
/** An emissive colour: values above 1 bloom. */
export const glow=(c:THREE.ColorRepresentation,power=2.2)=>new THREE.Color(c).multiplyScalar(power);

/** Paint a geometry per facet. Slight facet variation is what makes low poly look hand-cut instead of flat. */
export function paint(g:THREE.BufferGeometry,color:THREE.ColorRepresentation,o:{jitter?:number;top?:THREE.ColorRepresentation;seed?:number}={}){
 let geo=g.index?g.toNonIndexed():g;if(geo!==g)g.dispose();
 for(const key of Object.keys(geo.attributes))if(!['position','normal'].includes(key))geo.deleteAttribute(key);
 geo.morphAttributes={};
 const pos=geo.attributes.position,n=pos.count,col=new Float32Array(n*3),base=new THREE.Color(color),top=o.top!==undefined?new THREE.Color(o.top):undefined;
 const r=rng(o.seed??Math.floor(n*7+pos.getX(0)*991)),j=o.jitter??.055;
 let min=Infinity,max=-Infinity;if(top)for(let i=0;i<n;i++){const y=pos.getY(i);if(y<min)min=y;if(y>max)max=y;}
 for(let i=0;i<n;i+=3){const f=1+(r()-.5)*2*j;for(let k=0;k<3;k++){const v=i+k;c1.copy(base);if(top)c1.lerp(top,(pos.getY(v)-min)/Math.max(.0001,max-min));col[v*3]=c1.r*f;col[v*3+1]=c1.g*f;col[v*3+2]=c1.b*f;}}
 geo.setAttribute('color',new THREE.BufferAttribute(col,3));geo.computeVertexNormals();return geo;
}

// --- shapes -----------------------------------------------------------------
export const box=(w:number,h:number,d:number,r=Math.min(w,h,d)*.14,seg=1):THREE.BufferGeometry=>r>.0005?new RoundedBoxGeometry(w,h,d,seg,r):new THREE.BoxGeometry(w,h,d);
/** A box that narrows toward the top; useful for torsos, pots, roofs. */
export function taper(w1:number,d1:number,w2:number,d2:number,h:number,r=.02,seg=1){const g=box(1,h,1,.0001);g.dispose();const b=new RoundedBoxGeometry(w1,h,d1,seg,Math.min(r,w1*.45,d1*.45,h*.45)),p=b.attributes.position;for(let i=0;i<p.count;i++){const t=p.getY(i)/h+.5;p.setX(i,p.getX(i)*lerp(1,w2/w1,t));p.setZ(i,p.getZ(i)*lerp(1,d2/d1,t));}return b as THREE.BufferGeometry;}
/** Chamfered cylinder: the bevel catches light the way a real edge does. */
export function cyl(rt:number,rb:number,h:number,seg=10,bevel=Math.min(rt,rb,h)*.12){
 const b=Math.min(bevel,rt*.9||bevel,h*.45),pts=[new THREE.Vector2(0,-h/2),new THREE.Vector2(Math.max(0,rb-b),-h/2),new THREE.Vector2(rb,-h/2+b),new THREE.Vector2(rt,h/2-b),new THREE.Vector2(Math.max(0,rt-b),h/2),new THREE.Vector2(0,h/2)];
 return new THREE.LatheGeometry(pts,seg);}
export const lathe=(points:[number,number][],seg=12)=>new THREE.LatheGeometry(points.map(p=>new THREE.Vector2(p[0],p[1])),seg);
export const cone=(r:number,h:number,seg=7)=>new THREE.ConeGeometry(r,h,seg);
export const ball=(r:number,detail=1)=>new THREE.IcosahedronGeometry(r,detail);
export const orb=(r:number,w=14,h=10)=>new THREE.SphereGeometry(r,w,h);
export const torus=(r:number,t:number,s=6,seg=20,arc=TAU)=>new THREE.TorusGeometry(r,t,s,seg,arc);
/** Lumpy organic shape for foliage, rock, cloud. */
export function blob(r:number,detail=1,amount=.18,seed=1,squash=1){
 const g=new THREE.IcosahedronGeometry(r,detail),p=g.attributes.position,rand=rng(seed),memo=new Map<string,number>();
 for(let i=0;i<p.count;i++){const key=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>v.toFixed(3)).join();let k=memo.get(key);if(k===undefined){k=1+(rand()-.5)*2*amount;memo.set(key,k);}p.setXYZ(i,p.getX(i)*k,p.getY(i)*k*squash,p.getZ(i)*k);}
 g.computeVertexNormals();return g;}
export function extrude(points:[number,number][],depth:number,bevel=0){const s=new THREE.Shape(points.map(p=>new THREE.Vector2(p[0],p[1])));const g=new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1,curveSegments:6});g.translate(0,0,-depth/2);return g;}
export function tube(points:V3[],r:number,seg=5,steps=points.length*4){return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),steps,r,seg);}
export function roundedRect(w:number,h:number,r:number){const s=new THREE.Shape(),x=-w/2,y=-h/2;s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);return s;}

export interface Place{at?:V3;rot?:V3;scale?:number|V3;kind?:Kind;top?:THREE.ColorRepresentation;jitter?:number;seed?:number}
const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),vs=new THREE.Vector3(),vp=new THREE.Vector3();
export function matrix(p:Place,out=new THREE.Matrix4()){const s=p.scale??1;return out.compose(vp.set(...(p.at||[0,0,0])),q.setFromEuler(e.set(...(p.rot||[0,0,0]))),typeof s==='number'?vs.set(s,s,s):vs.set(...s));}
/** Collects painted shapes and bakes them to one mesh per material. */
export class Batch{
 private parts=new Map<Kind,THREE.BufferGeometry[]>();private stack:THREE.Matrix4[]=[new THREE.Matrix4()];private n=0;
 add(g:THREE.BufferGeometry,color:THREE.ColorRepresentation,p:Place={}){const geo=paint(g,color,{top:p.top,jitter:p.jitter,seed:p.seed??++this.n*37});geo.applyMatrix4(m4.multiplyMatrices(this.stack[this.stack.length-1],matrix(p,new THREE.Matrix4())));const kind=p.kind||'matte';if(!this.parts.has(kind))this.parts.set(kind,[]);this.parts.get(kind)!.push(geo);return this;}
 /** Everything added inside `build` shares this transform. */
 at(p:Place,build:(b:this)=>void){this.stack.push(new THREE.Matrix4().multiplyMatrices(this.stack[this.stack.length-1],matrix(p,new THREE.Matrix4())));build(this);this.stack.pop();return this;}
 geometry(kind:Kind='matte'){const list=this.parts.get(kind);return list?mergeGeometries(list)!:new THREE.BufferGeometry();}
 bake(o:{cast?:boolean;receive?:boolean}={}){const g=new THREE.Group();for(const [kind,list] of this.parts){const geo=mergeGeometries(list)!;list.forEach(x=>x.dispose());const mesh=new THREE.Mesh(geo,mats[kind]);mesh.castShadow=(o.cast??true)&&kind!=='glow'&&kind!=='glass';mesh.receiveShadow=(o.receive??true)&&kind!=='glow';if(kind==='glass')mesh.renderOrder=2;g.add(mesh);}this.parts.clear();return g;}
}
export const model=(build:(b:Batch)=>void,o?:{cast?:boolean;receive?:boolean})=>{const b=new Batch();build(b);return b.bake(o);};
/** One painted mesh, for pieces that move by themselves. */
export function part(g:THREE.BufferGeometry,color:THREE.ColorRepresentation,p:Place={}){const m=new THREE.Mesh(paint(g,color,p),mats[p.kind||'matte']);if(p.at)m.position.set(...p.at);if(p.rot)m.rotation.set(...p.rot);if(p.scale!==undefined)typeof p.scale==='number'?m.scale.setScalar(p.scale):m.scale.set(...p.scale);m.castShadow=p.kind!=='glow'&&p.kind!=='glass';m.receiveShadow=p.kind!=='glow';return m;}
/** Many copies in one draw call. */
export function scatter(build:(b:Batch)=>void,places:Place[],o:{cast?:boolean;tint?:number;seed?:number}={}){
 const g=new THREE.Group(),src=model(build),r=rng(o.seed??5);
 for(const child of [...src.children] as THREE.Mesh[]){const inst=new THREE.InstancedMesh(child.geometry,child.material,places.length);places.forEach((p,i)=>inst.setMatrixAt(i,matrix(p,m4)));if(o.tint){const t=o.tint;const r2=rng((o.seed??5)+1);places.forEach((_,i)=>{const f=1+(r2()-.5)*2*t;inst.setColorAt(i,c1.setRGB(f*(1+(r()-.5)*t),f,f*(1+(r()-.5)*t)));});}inst.castShadow=o.cast??true;inst.receiveShadow=true;inst.computeBoundingSphere();g.add(inst);}
 return g;
}
export function dispose(o:THREE.Object3D){o.removeFromParent();o.traverse(x=>{const m=x as THREE.Mesh;if(!m.isMesh&&!(x as THREE.Points).isPoints&&!(x as THREE.Sprite).isSprite)return;if(!m.geometry?.userData.shared)m.geometry?.dispose();for(const mat of Array.isArray(m.material)?m.material:[m.material]){if(!mat||mat.userData.shared)continue;const map=(mat as THREE.MeshBasicMaterial).map;if(map&&!map.userData?.shared)map.dispose();mat.dispose();}(m as unknown as THREE.InstancedMesh).isInstancedMesh&&(m as unknown as THREE.InstancedMesh).dispose();});}
export function clear(g:THREE.Object3D){for(const c of [...g.children])dispose(c);}

// --- canvas text ------------------------------------------------------------
export function canvas(w:number,h:number,draw:(c:CanvasRenderingContext2D,w:number,h:number)=>void){const el=document.createElement('canvas');el.width=w;el.height=h;draw(el.getContext('2d')!,w,h);const t=new THREE.CanvasTexture(el);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;}
export function wrap(c:CanvasRenderingContext2D,text:string,width:number){const out:string[]=[];for(const para of text.split('\n')){let line='';for(const word of para.split(/\s+/)){const next=line?line+' '+word:word;if(c.measureText(next).width>width&&line){out.push(line);line=word;}else line=next;}out.push(line);}return out;}
export interface TextOptions{width?:number;height?:number;size?:number;color?:string;weight?:number;align?:CanvasTextAlign;px?:number;bg?:string;radius?:number;glow?:number;shadow?:string;lit?:boolean;side?:THREE.Side;lineHeight?:number;font?:string}
/** Text on a plane, sized in metres. */
export class Label extends THREE.Mesh<THREE.PlaneGeometry,THREE.MeshBasicMaterial>{
 private el:HTMLCanvasElement;private last='';
 constructor(text:string,public o:TextOptions={}){
  const w=o.width??1,h=o.height??.25,px=o.px??320,el=document.createElement('canvas');el.width=Math.round(w*px);el.height=Math.round(h*px);
  const map=new THREE.CanvasTexture(el);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
  const material=new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:o.side??THREE.FrontSide,toneMapped:!o.glow});if(o.glow)material.color.setScalar(o.glow);
  super(new THREE.PlaneGeometry(w,h),material);this.el=el;this.renderOrder=3;this.set(text);
 }
 set(text:string,color=this.o.color){
  const key=text+'|'+color;if(key===this.last)return;this.last=key;this.o.color=color;
  const c=this.el.getContext('2d')!,w=this.el.width,h=this.el.height,px=this.o.px??320;c.clearRect(0,0,w,h);
  if(this.o.bg){c.fillStyle=this.o.bg;c.beginPath();c.roundRect(0,0,w,h,(this.o.radius??.04)*px);c.fill();}
  let size=(this.o.size??(this.o.height??.25)*.62)*px,lines:string[]=[];const lh=this.o.lineHeight??1.14,pad=w*.04;
  for(let n=0;n<24;n++){c.font=`${this.o.weight??700} ${size}px ${this.o.font??FONT}`;lines=wrap(c,text,w-pad*2);if(lines.length*size*lh<=h&&lines.every(l=>c.measureText(l).width<=w-pad))break;size*=.92;}
  c.textAlign=this.o.align??'center';c.textBaseline='middle';c.fillStyle=color??'#fff';if(this.o.shadow){c.shadowColor=this.o.shadow;c.shadowBlur=size*.18;c.shadowOffsetY=size*.04;}
  const x=c.textAlign==='left'?pad:c.textAlign==='right'?w-pad:w/2;lines.forEach((l,i)=>c.fillText(l,x,h/2+(i-(lines.length-1)/2)*size*lh+size*.04));
  this.material.map!.needsUpdate=true;
 }
}
