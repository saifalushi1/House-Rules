import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {Character,lookFor,type Clip,type Look} from '../core/character';
import {dispose,mats,type V3} from '../core/kit';
import type {World} from './base';

type Insides={parts:Record<string,THREE.Object3D>;hands:Record<'l'|'r',{g:THREE.Group}>};
export interface ExtraOptions{stance?:'sit'|'stand'|'lie';seatY?:number;/** Pose held for good; arms still swing from the shoulder. */pose?:Clip;look?:Partial<Look>;/** Hand things over before the figure is baked. */props?:(c:Character)=>void;scale?:number}
/**
 * A resident for the middle distance: the same body as a player, posed once and baked
 * into five meshes, so a room can hold a crowd for the price of one full character.
 */
export class Extra extends THREE.Group{
 body=new THREE.Group();head=new THREE.Group();armL=new THREE.Group();armR=new THREE.Group();legs=new THREE.Group();phase:number;private hip0=new THREE.Vector3();
 constructor(name:string,color:string,o:ExtraOptions={}){
  super();const c=new Character({...lookFor(name,color),...o.look}),x=c as unknown as Insides;c.fidgets=false;c.seatY=o.seatY??.47;c.rest={l:[.13,c.seatY+.17,.24],r:[-.13,c.seatY+.17,.24]};c.gaze=new THREE.Vector3(0,(o.stance==='sit'?c.seatY+.66:1.22)*c.scale.y,9);c.set(o.stance??'stand',o.pose);o.props?.(c);
  for(let i=0;i<90;i++)c.update(.05,1);c.updateMatrixWorld(true);
  const hip=c.torso.getWorldPosition(new THREE.Vector3()),neck=c.head.getWorldPosition(new THREE.Vector3()),sh=(s:number)=>c.torso.localToWorld(new THREE.Vector3(s*.178*c.looks.width,.335,0)),L=sh(1),R=sh(-1),{ul,ll,ur,lr,tl,tr,sl,sr,fl,fr}=x.parts;
  bake(this.head,[c.head],neck);c.head.removeFromParent();bake(this.body,[c.torso],hip);bake(this.armL,[ul,ll,x.hands.l.g],L);bake(this.armR,[ur,lr,x.hands.r.g],R);bake(this.legs,[tl,tr,sl,sr,fl,fr],new THREE.Vector3());dispose(c);dispose(c.head);
  this.body.position.copy(hip);this.hip0.copy(hip);this.head.position.copy(neck).sub(hip);this.armL.position.copy(L).sub(hip);this.armR.position.copy(R).sub(hip);this.body.add(this.head,this.armL,this.armR);this.add(this.body,this.legs);this.phase=(name.length*1.7+name.charCodeAt(0))%9;if(o.scale)this.scale.setScalar(o.scale);
 }
 /** Lift the upper body off its resting hip, for breathing and dancing. */
 bob(y:number,x=0){this.body.position.set(this.hip0.x+x,this.hip0.y+y,this.hip0.z);}
}
function bake(into:THREE.Group,from:THREE.Object3D[],pivot:THREE.Vector3){
 const lists=new Map<THREE.Material,THREE.BufferGeometry[]>();
 for(const o of from)o.traverse(n=>{const m=n as THREE.Mesh;if(!m.isMesh)return;const src=m.material as THREE.MeshStandardMaterial,mat=src===mats.glow||src===mats.glass?src:mats.matte,g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();if(!g.attributes.normal)g.computeVertexNormals();
  if(!src.vertexColors||!g.attributes.color){const n=g.attributes.position.count,col=new Float32Array(n*3);for(let i=0;i<n;i++)src.color.toArray(col,i*3);g.setAttribute('color',new THREE.BufferAttribute(col,3));}
  for(const k of Object.keys(g.attributes))if(!['position','normal','color'].includes(k))g.deleteAttribute(k);g.morphAttributes={};g.applyMatrix4(m.matrixWorld);g.translate(-pivot.x,-pivot.y,-pivot.z);if(!lists.has(mat))lists.set(mat,[]);lists.get(mat)!.push(g);});
 for(const [mat,l] of lists){const mesh=new THREE.Mesh(mergeGeometries(l)!,mat);l.forEach(g=>g.dispose());mesh.castShadow=mat!==mats.glow&&mat!==mats.glass;mesh.receiveShadow=true;into.add(mesh);}
}
export type Act=(x:Extra,t:number)=>void;
/** Put someone in the world and give them something to do for ever. */
export function extra(w:World,parent:THREE.Object3D,name:string,color:string,at:V3,yaw:number,act:Act,o:ExtraOptions={}){const x=new Extra(name,color,o);x.position.set(...at);x.rotation.y=yaw;parent.add(x);w.every((_d,t)=>{if(x.parent?.visible!==false)act(x,t+x.phase*3);});return x;}
const s=Math.sin;
export const acts={
 idle:((x,t)=>{x.body.rotation.set(s(t*1.6)*.012,s(t*.31)*.1,s(t*.43)*.02);x.head.rotation.set(s(t*.7)*.06,s(t*.37)*.45+s(t*.9)*.08,s(t*.5)*.05);x.armL.rotation.x=s(t*.9)*.03;x.armR.rotation.x=-s(t*.8)*.03;}) as Act,
 /** Talks in bursts, then listens. */
 chat:((x,t)=>{const on=Math.max(0,s(t*.45))*(s(t*.45)>.1?1:0);x.body.rotation.set(.03+s(t*2.1)*.02*on,s(t*.6)*.1,s(t*1.3)*.03*on);x.head.rotation.set(s(t*5.2)*.05*on+s(t*.7)*.04,s(t*.4)*.25,s(t*2.2)*.06*on);x.armR.rotation.x=-(.25+.2*s(t*3.1))*on;x.armR.rotation.z=-.15*s(t*2.3)*on;x.armL.rotation.x=-(.12*s(t*2.7+1))*on;}) as Act,
 sip:((x,t)=>{const u=(t*.09)%1,w=u<.12?Math.sin(u/.12*Math.PI)**.6:0;acts.idle(x,t);x.armR.rotation.x=-w*.55;x.armR.rotation.z=w*.12;x.head.rotation.x+=-w*.18;}) as Act,
 dance:((x,t)=>{const b=s(t*6.4),c=s(t*3.2);x.bob(Math.abs(b)*.035-.02,c*.045);x.body.rotation.set(.04,c*.34,-c*.12);x.head.rotation.set(Math.abs(b)*.12,-c*.2,c*.12);x.armL.rotation.set(-.5+b*.35,0,.25+c*.25);x.armR.rotation.set(-.5-b*.35,0,-.25+c*.25);x.legs.rotation.z=c*.03;x.legs.position.x=c*.012;}) as Act,
 nod:((x,t)=>{const b=Math.max(0,s(t*6.2));x.head.rotation.set(b*.16,s(t*.5)*.2,0);x.body.rotation.set(.03+b*.02,0,s(t*3.1)*.03);x.armL.rotation.x=-b*.06;x.armR.rotation.x=b*.05;}) as Act,
};
/** Poses to bake. Character space: right hand at -x. */
export const poses={
 glass:((_t,p)=>{p.r=[-.13,p.hip[1]+.29,.27];p.rc=.75;p.rr=[-.2,.2,0];}) as Clip,
 hips:((_t,p)=>{p.l=[.23,p.hip[1]+.09,.03];p.lr=[0,-.6,.6];p.lc=.7;}) as Clip,
 crossed:((_t,p)=>{p.l=[-.06,p.hip[1]+.26,.19];p.r=[.06,p.hip[1]+.22,.2];p.lc=p.rc=.4;}) as Clip,
 lounge:((_t,p)=>{p.body=[-.24,0,.04];p.l=[.36,p.hip[1]+.3,-.02];p.r=[-.14,p.hip[1]+.12,.24];p.fl=[.1,.05,.42];p.fr=[-.12,.05,.36];p.smile=.8;}) as Clip,
};
