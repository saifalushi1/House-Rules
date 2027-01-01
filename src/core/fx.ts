import * as THREE from 'three';
import {clamp,ease,glow,Label,lerp,rng,type V3} from './kit';
import type {Engine} from './engine';
interface P{x:number;y:number;z:number;vx:number;vy:number;vz:number;life:number;max:number;size:number;g:number;drag:number;spin:number;rx:number;ry:number;grow:number;flat:boolean}
const N=900,dummy=new THREE.Object3D(),col=new THREE.Color();
export interface Burst{n?:number;color?:THREE.ColorRepresentation|THREE.ColorRepresentation[];speed?:number;up?:number;size?:number;life?:number;gravity?:number;spread?:number;glow?:number;drag?:number;grow?:number;flat?:boolean;dir?:V3}
/** Pooled facet particles plus a handful of one-shot flourishes. */
export class Fx extends THREE.Group{
 private solid:THREE.InstancedMesh;private lit:THREE.InstancedMesh;private ps:{solid:(P|undefined)[];lit:(P|undefined)[]}={solid:[],lit:[]};private cursor={solid:0,lit:0};
 constructor(private e:Engine){super();
  const make=(m:THREE.Material)=>{const i=new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1,0),m,N);i.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(N*3).fill(1),3);i.frustumCulled=false;i.raycast=()=>{};dummy.scale.setScalar(0);dummy.updateMatrix();for(let k=0;k<N;k++)i.setMatrixAt(k,dummy.matrix);this.add(i);return i;};
  this.solid=make(new THREE.MeshStandardMaterial({roughness:.8,flatShading:true}));this.lit=make(new THREE.MeshBasicMaterial());e.onFrame(dt=>this.frame(dt));}
 burst(at:THREE.Vector3|V3,o:Burst={}){
  const p=Array.isArray(at)?new THREE.Vector3(...at):at,kind=o.glow?'lit':'solid',mesh=this[kind],colors=Array.isArray(o.color)?o.color:[o.color??'#ffffff'];
  for(let i=0;i<(o.n??16);i++){const k=this.cursor[kind]=(this.cursor[kind]+1)%N,a=Math.random()*Math.PI*2,e=Math.random()*(o.spread??1),s=(o.speed??1)*(.45+Math.random()*.8),d=o.dir??[0,0,0];this.ps[kind][k]={x:p.x,y:p.y,z:p.z,vx:Math.cos(a)*s*e+d[0]*s,vy:(o.up??1)*s*(.5+Math.random()*.7)+d[1]*s,vz:Math.sin(a)*s*e+d[2]*s,life:0,max:(o.life??1)*(.6+Math.random()*.7),size:(o.size??.02)*(.6+Math.random()*.9),g:o.gravity??3,drag:o.drag??.6,spin:(Math.random()-.5)*16,rx:Math.random()*6,ry:Math.random()*6,grow:o.grow??0,flat:!!o.flat};col.set(colors[Math.floor(Math.random()*colors.length)] as THREE.ColorRepresentation);if(o.glow)col.multiplyScalar(o.glow);mesh.setColorAt(k,col);}mesh.instanceColor!.needsUpdate=true;
 }
 confetti(at:THREE.Vector3|V3,n=90){this.burst(at,{n,color:['#f2c14e','#e4596a','#56b6c2','#7bc67b','#9d7be0','#ffffff'],speed:2.6,up:1.6,size:.026,life:2.6,gravity:2.1,drag:1.5,flat:true});}
 puff(at:THREE.Vector3|V3,color:THREE.ColorRepresentation='#e9e2d4',n=10){this.burst(at,{n,color,speed:.5,up:.5,size:.045,life:.8,gravity:-.3,drag:2.4,grow:1.2});}
 sparks(at:THREE.Vector3|V3,color:THREE.ColorRepresentation='#ffc765',n=22){this.burst(at,{n,color,speed:1.9,up:1.1,size:.013,life:.7,gravity:4,glow:3});}
 splash(at:THREE.Vector3|V3,color:THREE.ColorRepresentation,n=26){this.burst(at,{n,color,speed:1.5,up:1.3,size:.022,life:.9,gravity:6.5});}
 /** An expanding ring on the table or floor. */
 ring(at:V3,color:THREE.ColorRepresentation='#ffd98a',size=.5,ms=620){const m=new THREE.Mesh(new THREE.RingGeometry(.86,1,40),new THREE.MeshBasicMaterial({color:glow(color,1.6),transparent:true,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.set(...at);m.scale.setScalar(.05);m.raycast=()=>{};this.add(m);this.e.tween(ms,t=>{m.scale.setScalar(.05+size*t);m.material.opacity=1-t;},{ease:ease.out,done:()=>{m.removeFromParent();m.geometry.dispose();m.material.dispose();}});}
 /** Text that pops out of the world and floats up. */
 text(text:string,at:THREE.Vector3|V3,o:{color?:string;size?:number;ms?:number;rise?:number}={}){const p=Array.isArray(at)?new THREE.Vector3(...at):at.clone(),h=o.size??.13,l=new Label(text,{width:Math.max(.5,text.length*h*.68),height:h*1.5,size:h,color:o.color??'#ffffff',weight:800,shadow:'rgba(0,0,0,.55)',px:260});l.material.depthTest=false;l.renderOrder=20;l.raycast=()=>{};l.position.copy(p);this.add(l);const y=p.y;this.e.tween(o.ms??1500,t=>{l.position.y=y+(o.rise??.28)*ease.out(t);l.quaternion.copy(this.e.camera.quaternion);l.scale.setScalar(t<.18?ease.back(t/.18):1);l.material.opacity=t>.7?1-(t-.7)/.3:1;},{ease:ease.linear,done:()=>{l.removeFromParent();l.material.map?.dispose();l.material.dispose();l.geometry.dispose();}});}
 /** Throw any object along an arc, then hand it back. */
 toss(o:THREE.Object3D,from:THREE.Vector3,to:THREE.Vector3,ms:number,lift:number,done?:()=>void,spin=7){this.add(o);o.position.copy(from);this.e.tween(ms,t=>{o.position.lerpVectors(from,to,t);o.position.y+=Math.sin(t*Math.PI)*lift;o.rotation.x+=spin*.016;o.rotation.z+=spin*.011;},{ease:ease.linear,done});return o;}
 private frame(dt:number){for(const kind of['solid','lit'] as const){const mesh=this[kind],list=this.ps[kind];let any=false;for(let i=0;i<N;i++){const p=list[i];if(!p)continue;any=true;p.life+=dt;if(p.life>=p.max){list[i]=undefined;dummy.scale.setScalar(0);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);continue;}const f=Math.exp(-p.drag*dt);p.vx*=f;p.vz*=f;p.vy=p.vy*f-p.g*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;if(p.y<.012&&p.vy<0){p.y=.012;p.vy*=-.25;p.vx*=.6;p.vz*=.6;}const u=p.life/p.max,s=p.size*(1+p.grow*u*2)*(u<.1?u*10:u>.6?(1-u)/.4:1);dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(p.rx+=p.spin*dt,p.ry+=p.spin*.7*dt,0);dummy.scale.set(s,p.flat?s*.12:s,s);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);}if(any)mesh.instanceMatrix.needsUpdate=true;}}
}
