import * as THREE from 'three';
import type {Card,Suit} from '../../shared/types';
import {canvas,clamp,damp,ease,lerp,rng,roundedRect,type V3} from './kit';
import type {Engine,Pick} from './engine';

export const CW=.13,CH=.182,CT=.0022;
const CELL_W=150,CELL_H=210,COLS=13,ROWS=5;
export const suitColor=(s:Suit)=>s==='♥'||s==='♦'?'#d23c4b':'#262a3b';
export const rankName=(n:number)=>n===1||n===14?'A':n===11?'J':n===12?'Q':n===13?'K':String(n);
export const cardName=(c:Card)=>rankName(c.rank)+c.suit;
const suits:Suit[]=['♠','♥','♦','♣'];

/** Suits are drawn as faceted gems rather than font glyphs, to match the world. */
export function drawSuit(c:CanvasRenderingContext2D,s:Suit,x:number,y:number,r:number){
 const base=suitColor(s),light=s==='♥'||s==='♦'?'#ef6672':'#454b66',dark=s==='♥'||s==='♦'?'#a92737':'#161926';c.save();c.translate(x,y);c.scale(r,r);
 const poly=(p:number[][],f:string)=>{c.fillStyle=f;c.beginPath();p.forEach(([a,b],i)=>i?c.lineTo(a,b):c.moveTo(a,b));c.closePath();c.fill();c.strokeStyle=f;c.lineWidth=.02;c.stroke();};
 if(s==='♦'){poly([[0,-1],[.72,0],[0,1],[-.72,0]],base);poly([[0,-1],[-.72,0],[-.1,-.1]],light);poly([[0,1],[.72,0],[.1,.1]],dark);}
 else if(s==='♥'||s==='♠'){const f=s==='♥'?1:-1,h=(p:number[][])=>p.map(([a,b])=>[a,b*f+(f<0?-.08:0)]);
  poly(h([[0,-.5],[.3,-.86],[.68,-.86],[.95,-.52],[.9,-.08],[0,.95],[-.9,-.08],[-.95,-.52],[-.68,-.86],[-.3,-.86]]),base);poly(h([[0,-.5],[-.3,-.86],[-.68,-.86],[-.95,-.52],[-.4,-.2]]),light);poly(h([[.9,-.08],[0,.95],[.05,.2]]),dark);if(s==='♠')poly([[-.08,.4],[.08,.4],[.34,.98],[-.34,.98]],base);}
 else{const hex=(cx:number,cy:number,q:number,f:string)=>poly(Array.from({length:8},(_,i)=>[cx+Math.cos(i*Math.PI/4+.39)*q,cy+Math.sin(i*Math.PI/4+.39)*q]),f);poly([[-.1,.1],[.1,.1],[.34,.98],[-.34,.98]],base);hex(0,-.5,.45,base);hex(-.48,.18,.45,base);hex(.48,.18,.45,base);hex(-.1,-.62,.2,light);hex(-.58,.06,.2,light);hex(.58,.32,.16,dark);}
 c.restore();
}
function court(c:CanvasRenderingContext2D,rank:number,s:Suit,w:number,h:number){
 const main=suitColor(s),gold='#e2ae45',goldD='#bf8a2c',skin='#f1c9a5',skinD='#dba87f',cloth=s==='♥'||s==='♦'?'#e4596a':'#3f4767',clothD=main,hair=rank===13?'#7b5236':rank===12?'#3d2a26':'#c58b46';
 const P=(p:number[][],f:string)=>{c.fillStyle=f;c.beginPath();p.forEach(([a,b],i)=>i?c.lineTo(a,b):c.moveTo(a,b));c.closePath();c.fill();c.strokeStyle=f;c.lineWidth=.8;c.stroke();};
 c.save();c.beginPath();c.roundRect(w*.2,h*.13,w*.6,h*.74,9);c.clip();c.fillStyle=s==='♥'||s==='♦'?'#fbe6e1':'#e4e8f1';c.fillRect(0,0,w,h);
 for(const flip of[0,1]){c.save();if(flip){c.translate(w,h);c.scale(-1,-1);}c.beginPath();c.moveTo(0,0);c.lineTo(w,0);c.lineTo(w,h*.44);c.lineTo(0,h*.56);c.closePath();c.clip();c.translate(w/2,h*.315);
  P([[-46,66],[-30,30],[0,22],[30,30],[46,66]],cloth);P([[0,22],[30,30],[46,66],[8,66]],clothD);P([[-9,20],[9,20],[0,48]],gold);P([[0,20],[9,20],[0,48]],goldD);
  if(rank===12){P([[-23,-14],[-27,26],[-12,30],[-12,0]],hair);P([[23,-14],[27,26],[12,30],[12,0]],hair);}
  P([[-16,-15],[16,-15],[17,6],[7,20],[-7,20],[-17,6]],skin);P([[2,-15],[16,-15],[17,6],[7,20],[2,20]],skinD);
  if(rank===13)P([[-17,3],[-6,7],[6,7],[17,3],[12,22],[0,31],[-12,22]],hair);
  P([[-17,-17],[17,-17],[17,-6],[4,-11],[-17,-4]],hair);
  if(rank===11){P([[-22,-17],[20,-22],[24,-35],[-6,-40],[-20,-30]],cloth);P([[2,-20],[20,-22],[24,-35],[8,-37]],clothD);P([[14,-30],[34,-48],[20,-26]],gold);}
  else{P([[-20,-16],[-24,-42],[-10,-29],[0,-47],[10,-29],[24,-42],[20,-16]],gold);P([[0,-16],[0,-47],[10,-29],[24,-42],[20,-16]],goldD);P([[-3,-24],[0,-29],[3,-24],[0,-19]],'#fff5d8');}
  c.fillStyle='#2a2126';for(const e of[-7,7]){c.beginPath();c.arc(e,-1,2.2,0,7);c.fill();}c.strokeStyle='#8f4b40';c.lineWidth=2;c.beginPath();if(rank!==13){c.arc(0,7,5,.35,2.8);}else{c.moveTo(-4,13);c.lineTo(4,13);}c.stroke();
  c.restore();}
 c.strokeStyle=gold;c.lineWidth=2.5;c.beginPath();c.moveTo(0,h*.56);c.lineTo(w,h*.44);c.stroke();c.restore();
}
function drawFace(c:CanvasRenderingContext2D,rank:number,s:Suit){
 const w=CELL_W,h=CELL_H,g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'#fbf8f0');g.addColorStop(1,'#ece6d8');c.fillStyle=g;c.fillRect(0,0,w,h);
 for(const f of[0,1]){c.save();if(f){c.translate(w,h);c.rotate(Math.PI);}c.fillStyle=suitColor(s);c.textAlign='center';c.textBaseline='middle';c.font='800 33px "Segoe UI Variable Display","SF Pro Rounded","Segoe UI",system-ui,sans-serif';c.fillText(rankName(rank),21,25);drawSuit(c,s,21,55,10);c.restore();}
 if(rank>10)return court(c,rank,s,w,h);
 if(rank===1){drawSuit(c,s,w/2,h/2,37);return;}
 const X=[w*.36,w*.5,w*.64],Y=(t:number)=>lerp(h*.2,h*.8,t),m:Record<number,[number,number][]>={2:[[1,0],[1,1]],3:[[1,0],[1,.5],[1,1]],4:[[0,0],[2,0],[0,1],[2,1]],5:[[0,0],[2,0],[1,.5],[0,1],[2,1]],6:[[0,0],[2,0],[0,.5],[2,.5],[0,1],[2,1]],7:[[0,0],[2,0],[1,.25],[0,.5],[2,.5],[0,1],[2,1]],8:[[0,0],[2,0],[1,.25],[0,.5],[2,.5],[1,.75],[0,1],[2,1]],9:[[0,0],[2,0],[0,.33],[2,.33],[1,.5],[0,.67],[2,.67],[0,1],[2,1]],10:[[0,0],[2,0],[1,.17],[0,.33],[2,.33],[0,.67],[2,.67],[1,.83],[0,1],[2,1]]};
 for(const [i,t] of m[rank]){c.save();c.translate(X[i],Y(t));if(t>.5)c.rotate(Math.PI);drawSuit(c,s,0,0,13);c.restore();}
}
function drawBack(c:CanvasRenderingContext2D,hue:number){
 const w=CELL_W,h=CELL_H,r=rng(hue+3);c.fillStyle='#f3ecdc';c.fillRect(0,0,w,h);c.save();c.beginPath();c.roundRect(9,9,w-18,h-18,10);c.clip();
 const cell=22,base=[[232,48,34],[262,34,38]][hue%2];for(let y=-1;y<h/cell+1;y++)for(let x=-1;x<w/cell+1;x++){const px=x*cell+(y%2?cell/2:0),py=y*cell;for(const f of[0,1]){c.fillStyle=`hsl(${base[0]+r()*22} ${base[1]}% ${base[2]-9+r()*12}%)`;c.beginPath();if(f){c.moveTo(px,py);c.lineTo(px+cell,py);c.lineTo(px+cell/2,py+cell);}else{c.moveTo(px+cell/2,py+cell);c.lineTo(px+cell*1.5,py+cell);c.lineTo(px+cell,py);}c.fill();}}
 c.restore();c.save();c.translate(w/2,h/2);c.fillStyle='#f2c14e';c.beginPath();c.moveTo(0,-40);c.lineTo(28,0);c.lineTo(0,40);c.lineTo(-28,0);c.fill();c.fillStyle='#d99a34';c.beginPath();c.moveTo(0,-40);c.lineTo(28,0);c.lineTo(0,40);c.fill();c.fillStyle='#28305c';c.beginPath();c.moveTo(0,-21);c.lineTo(15,-7);c.lineTo(15,15);c.lineTo(-15,15);c.lineTo(-15,-7);c.fill();c.fillStyle='#f2c14e';c.fillRect(-4,3,8,12);c.restore();
}
let atlas:THREE.CanvasTexture|undefined,tableMat:THREE.MeshStandardMaterial,handMat:THREE.MeshBasicMaterial;const geos=new Map<string,THREE.BufferGeometry>();
function setup(){if(atlas)return;atlas=canvas(CELL_W*COLS,CELL_H*ROWS,c=>{suits.forEach((s,row)=>{for(let rank=1;rank<=13;rank++){c.save();c.translate((rank-1)*CELL_W,row*CELL_H);c.beginPath();c.rect(0,0,CELL_W,CELL_H);c.clip();drawFace(c,rank,s);c.restore();}});for(let i=0;i<2;i++){c.save();c.translate(i*CELL_W,4*CELL_H);c.beginPath();c.rect(0,0,CELL_W,CELL_H);c.clip();drawBack(c,i);c.restore();}c.fillStyle='#ece6d8';c.fillRect(2*CELL_W,4*CELL_H,CELL_W,CELL_H);});
 atlas.generateMipmaps=true;atlas.userData={shared:true};tableMat=new THREE.MeshStandardMaterial({map:atlas,roughness:.7,color:'#a9a8a6',envMapIntensity:.5});handMat=new THREE.MeshBasicMaterial({map:atlas,color:'#f4f4f4',depthFunc:THREE.AlwaysDepth});tableMat.userData.shared=handMat.userData.shared=true;}
function cardGeo(rank:number,suit:Suit|undefined){
 const key=rank+(suit??'');if(geos.has(key))return geos.get(key)!;
 const shape=roundedRect(CW,CH,.011),front=new THREE.ShapeGeometry(shape,3),n=front.attributes.position.count,pos:number[]=[],uv:number[]=[],nor:number[]=[],idx:number[]=[],P=front.attributes.position,col=suit?rank-1:0,row=suit?suits.indexOf(suit):4,pad=.012;
 const cell=(c:number,r:number,x:number,y:number)=>[(c+pad+(x/CW+.5)*(1-pad*2))/COLS,1-(r+pad+(.5-y/CH)*(1-pad*2))/ROWS];
 for(let i=0;i<n;i++){const x=P.getX(i),y=P.getY(i);pos.push(x,y,CT/2);nor.push(0,0,1);uv.push(...cell(col,row,x,y));}
 for(let i=0;i<n;i++){const x=P.getX(i),y=P.getY(i);pos.push(x,y,-CT/2);nor.push(0,0,-1);uv.push(...cell(0,4,-x,y));}
 const I=front.index!;for(let i=0;i<I.count;i+=3){idx.push(I.getX(i),I.getX(i+1),I.getX(i+2));idx.push(I.getX(i+2)+n,I.getX(i+1)+n,I.getX(i)+n);}
 const edge=shape.getPoints(3),eb=pos.length/3;edge.forEach(p=>{for(const z of[1,-1]){pos.push(p.x,p.y,z*CT/2);nor.push(p.x/CW,p.y/CH,0);uv.push((2.5)/COLS,1-4.5/ROWS);}});for(let i=0;i<edge.length;i++){const a=eb+i*2,b=eb+((i+1)%edge.length)*2;idx.push(a,a+1,b,b,a+1,b+1);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.userData.shared=true;geos.set(key,g);front.dispose();return g;
}
/** A card. +Z is its face, +Y its top edge. Pass undefined for an unknown card. */
export class CardMesh extends THREE.Mesh<THREE.BufferGeometry,THREE.Material>{
 constructor(public card?:Card,hand=false){setup();super(cardGeo(card?.rank??0,card?.suit),hand?handMat:tableMat);this.castShadow=!hand;this.receiveShadow=!hand;}
 /** Learn (or forget) what the card is, for example when it is revealed. */
 set(card?:Card){this.card=card;this.geometry=cardGeo(card?.rank??0,card?.suit);return this;}
}
/** Euler for a card lying flat; `up` shows its face. */
export const flat=(yaw=0,up=true):V3=>up?[-Math.PI/2,0,yaw]:[Math.PI/2,0,-yaw];
const q1=new THREE.Quaternion(),q2=new THREE.Quaternion(),eu=new THREE.Euler();
/** Arc an object to a new place. The object must already be under its final parent. */
export function fly(e:Engine,o:THREE.Object3D,to:V3,rot:V3,o2:{ms?:number;lift?:number;delay?:number;spin?:number;done?:()=>void;ease?:(t:number)=>number}={}){
 const from=o.position.clone(),qa=o.quaternion.clone(),qb=new THREE.Quaternion().setFromEuler(eu.set(...rot)),lift=o2.lift??.16;(o.userData.stopFly as (()=>void)|undefined)?.();
 o.userData.stopFly=e.tween(o2.ms??480,t=>{o.position.set(lerp(from.x,to[0],t),lerp(from.y,to[1],t)+Math.sin(t*Math.PI)*lift,lerp(from.z,to[2],t));q1.copy(qa).slerp(qb,t);if(o2.spin)q1.premultiply(q2.setFromAxisAngle(yAxis,(1-t)*o2.spin));o.quaternion.copy(q1);},{delay:o2.delay,ease:o2.ease??ease.inOut,done:()=>{o.userData.stopFly=undefined;o2.done?.();}});
 return o;
}
const yAxis=new THREE.Vector3(0,1,0);
/** Move an object to a new parent without it jumping on screen. */
export function reparent(o:THREE.Object3D,parent:THREE.Object3D){parent.attach(o);return o;}

/** The fan of face-down cards in another player's hand. */
export class BackFan extends THREE.Group{
 private n=-1;
 set(count:number,cards?:Card[]){const key=count+(cards?1000:0);if(key===this.n)return;this.n=key;this.clear();const shown=Math.min(count,14),spread=Math.min(.15,1.25/Math.max(1,shown));for(let i=0;i<shown;i++){const c=new CardMesh(cards?.[i]);c.scale.setScalar(.72);const a=(i-(shown-1)/2)*spread;c.position.set(Math.sin(a)*.16,Math.cos(a)*.16-.09,-i*.0024);c.rotation.z=-a;c.castShadow=i===0||i===shown-1||i%3===0;this.add(c);}}
}
/** Your own cards: held in front of the camera, picked with hover, click or drag. */
export class Hand extends THREE.Group{
 cards:{id:string;mesh:CardMesh;x:number;y:number;rot:number;lift:number;at:number;drag?:{x:number;y:number}}[]=[];
 selected=new Set<string>();enabled=true;dim?:(c:Card)=>boolean;
 onClick?:(c:Card)=>void;/** Called when a card is dragged out of the fan and released. */onDrop?:(c:Card,screen:{x:number;y:number})=>void;
 private hover?:string;lowered=0;private low=0;scaleTo=1;
 constructor(private e:Engine){super();e.camera.add(this);}
 set(cards:Card[],from?:THREE.Vector3){
  const old=new Map(this.cards.map(c=>[c.id,c]));let fresh=0;
  this.cards=cards.map(c=>{const was=old.get(c.id);if(was){old.delete(c.id);return was;}const mesh=new CardMesh(c,true);const start=from?this.worldToLocal(from.clone()):new THREE.Vector3(0,.1,-.9);mesh.position.copy(start);mesh.scale.setScalar(.4);this.add(mesh);const entry={id:c.id,mesh,x:start.x,y:start.y,rot:0,lift:0,at:performance.now()+fresh++*70};
   mesh.userData.pick={enabled:()=>this.enabled,hover:on=>{if(on)this.hover=c.id;else if(this.hover===c.id)this.hover=undefined;},grab:(_h,ev)=>this.grab(entry,ev),cursor:'pointer'} satisfies Pick;return entry;});
  for(const gone of old.values()){this.remove(gone.mesh);this.selected.delete(gone.id);}
 }
 /** World-space pose of a card, for handing it over to the table. */
 take(id:string){const c=this.cards.find(c=>c.id===id);if(!c)return;const p=new THREE.Vector3(),q=new THREE.Quaternion(),s=new THREE.Vector3();c.mesh.updateWorldMatrix(true,false);c.mesh.matrixWorld.decompose(p,q,s);return{p,q,s:s.x};}
 private grab(c:Hand['cards'][number],ev:PointerEvent){const sx=ev.clientX,sy=ev.clientY;let moved=false;return{move:(e:PointerEvent)=>{if(Math.hypot(e.clientX-sx,e.clientY-sy)>10)moved=true;if(moved)c.drag={x:e.clientX,y:e.clientY};},up:(e:PointerEvent)=>{const d=c.drag;c.drag=undefined;const card=c.mesh.card!;if(d&&sy-e.clientY>70&&this.onDrop)this.onDrop(card,{x:e.clientX,y:e.clientY});else if(!moved)this.onClick?.(card);},cancel:()=>{c.drag=undefined;}};}
 frame(dt:number){
  const cam=this.e.camera,h=Math.tan(cam.fov*Math.PI/360)*2,w=h*cam.aspect,z=-1,n=this.cards.length;if(!n)return;
  this.low+=(this.lowered-this.low)*damp(8,dt);
  // Size relative to the view, never the world, so cards are readable on every screen.
  // A phone held upright gets bigger cards in two rows, so every card stays thumb-sized.
  const tall=cam.aspect<.85,size=clamp(h*.25/CH,.2,w*(tall?.255:.2)/CW)*this.scaleTo,cw=CW*size,rows=tall&&n>7?2:1,back=rows>1?Math.floor(n/2):0,k=damp(15,dt),now=performance.now();
  this.cards.forEach((c,i)=>{const m=c.mesh;if(now<c.at)return;const behind=i<back,row=rows>1?behind?back:n-back:n,j=behind?i:i-back,u=row>1?j/(row-1)-.5:0,gap=row>1?Math.min(cw*.72,(w*(cam.aspect<1?.94:.62)-cw)/(row-1)):0,sel=this.selected.has(c.id),hov=this.hover===c.id&&this.enabled;c.lift+=((sel?.26:0)+(hov?.2:0)-c.lift)*k;
   let x=u*gap*(row-1),y=-h/2+CH*size*(.36-this.low*.75)-u*u*cw*Math.min(1,row/8)+c.lift*CH*size+(behind?CH*size*.4:0),rot=-u*Math.min(.34,row*.034),zz=z+i*(rows>1?.0034:.0022)-(behind?.03:0)+(hov?.03:0),s=size*(hov?1.08:1);
   if(c.drag){const b=this.e.renderer.domElement.getBoundingClientRect();x=((c.drag.x-b.left)/b.width-.5)*w;y=(.5-(c.drag.y-b.top)/b.height)*h;rot=0;zz=z+.08;s=size*.9;}
   c.x+=(x-c.x)*k;c.y+=(y-c.y)*k;c.rot+=(rot-c.rot)*k;m.position.set(c.x,c.y,lerp(m.position.z,zz,k));m.rotation.set(-.12,0,c.rot);m.scale.setScalar(lerp(m.scale.x,s,k));
   const dim=this.dim?.(m.card!)&&!hov;m.material=dim?dimMat():handMat;m.renderOrder=10+i;});
 }
}
let dimmed:THREE.MeshBasicMaterial|undefined;function dimMat(){if(!dimmed){dimmed=new THREE.MeshBasicMaterial({map:atlas,color:'#8d8c94',depthFunc:THREE.AlwaysDepth});dimmed.userData.shared=true;}return dimmed;}
