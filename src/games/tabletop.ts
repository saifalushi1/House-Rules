import * as THREE from 'three';
import type {Suit} from '../../shared/types';
import type {Engine,Pick} from '../core/engine';
import {box,cyl,damp,ease,extrude,FONT,Label,model,TAU,torus,type V3} from '../core/kit';

/** Furniture shared by the card and chip games: floating choices, cut suit gems, engraved plaques. */
export const suitTint:Record<Suit,string>={'♠':'#4d5da8','♥':'#ee4a62','♦':'#ff8a3c','♣':'#35b985'};
export const suitNames:Record<Suit,string>={'♠':'Spades','♥':'Hearts','♦':'Diamonds','♣':'Clubs'};
const octagon=(x:number,y:number,r:number):[number,number][]=>Array.from({length:8},(_,i)=>[x+Math.cos(i*TAU/8+.39)*r,y+Math.sin(i*TAU/8+.39)*r]);
const heart=(f:number):[number,number][]=>([[0,.46],[-.3,.82],[-.68,.82],[-.95,.5],[-.9,.06],[0,-.93],[.9,.06],[.95,.5],[.68,.82],[.3,.82]] as [number,number][]).map(([x,y])=>[x,y*f+(f<0?.1:0)]);
/** A suit cut like a stone. About `r` in radius, facing +Z. */
export function suitGem(s:Suit,r=.07){
 const g=new THREE.Group(),c=new THREE.Color(suitTint[s]),m=new THREE.MeshStandardMaterial({color:c,roughness:.16,metalness:.12,flatShading:true,emissive:c,emissiveIntensity:.32}),add=(p:[number,number][],w=.2)=>{const x=new THREE.Mesh(extrude(p,.16,w),m);x.castShadow=true;g.add(x);};
 if(s==='♦')add([[0,.92],[-.62,0],[0,-.92],[.62,0]],.16);
 else if(s==='♣'){add(octagon(0,.46,.32),.14);add(octagon(-.48,-.2,.32),.14);add(octagon(.48,-.2,.32),.14);add(octagon(0,0,.2),.06);add([[-.07,0],[-.26,-.9],[.26,-.9],[.07,0]],.05);}
 else{const f=s==='♥'?1:-1;add(heart(f).map(([x,y])=>[x*.8,y*.8]),.16);if(f<0)add([[-.07,-.25],[-.28,-.92],[.28,-.92],[.07,-.25]],.05);}
 g.scale.setScalar(r);return g;
}

export interface Token{id:string;/** Big text on the coin. */text?:string;/** Or a small model instead of a coin. */gem?:THREE.Object3D;label?:string;color?:string;disabled?:boolean;click:()=>void}
/** Big choices that hover between you and the table in an arc. They live in view space so they fit every screen. */
export class Tokens extends THREE.Group{
 private items:{t:Token;g:THREE.Group;hover:boolean;s:number;at:number;label?:Label}[]=[];private key='';private off:()=>void;
 /** Height of the arc in the view, -0.5 (bottom) to 0.5. */height=-.02;/** Tall screens have free room between the table and your hand. */tall=-.08;
 /** On a tall screen: the element the row must float clear above. */over?:()=>Element|null;private top=0;private seenH=0;private look=0;
 constructor(private e:Engine){super();e.camera.add(this);this.off=e.onFrame((dt,t)=>this.frame(dt,t));}
 set(list:Token[]){
  const key=list.map(t=>t.id+(t.disabled?0:1)+(t.label??'')).join();if(key===this.key){list.forEach((t,i)=>this.items[i].t.click=t.click);return;}this.key=key;if(!list.length||!this.items.length)this.top=0;
  const was=new Set(this.items.map(i=>i.t.id));for(const i of this.items)this.drop(i.g);
  this.items=list.map((t,n)=>{const g=new THREE.Group(),off=!!t.disabled;
   if(t.gem)g.add(t.gem);else{const c=t.color??'#f0b34a';g.add(model(b=>{b.add(cyl(1,1,.2,26,.06),off?'#59606f':'#fff3d6',{rot:[Math.PI/2,0,0],kind:off?'matte':'gloss',jitter:.02});b.add(cyl(.86,.86,.24,26,.04),off?'#3f4553':c,{rot:[Math.PI/2,0,0],kind:off?'matte':'gloss',jitter:.03});},{cast:false,receive:false}));const l=new Label(t.text??'',{width:1.6,height:1.1,size:(t.text?.length??0)>2?.6:.98,weight:820,color:off?'#8b93a3':'#fff',px:110,shadow:off?undefined:'rgba(60,30,0,.45)'});l.position.z=.128;g.add(l);}
   let label:Label|undefined;if(t.label){label=new Label(t.label,{width:3.2,height:.62,size:.44,weight:680,color:'#fff',px:90,shadow:'rgba(0,0,0,.75)'});label.position.y=-1.42;g.add(label);}
   g.traverse(o=>{o.renderOrder=8;o.castShadow=false;o.receiveShadow=false;});g.scale.setScalar(.0001);this.add(g);const item={t,g,hover:false,s:was.has(t.id)?1:0,at:this.e.now+(was.has(t.id)?0:n*45),label};
   g.userData.pick={enabled:()=>!item.t.disabled,hover:on=>{item.hover=on;},click:()=>{if(!item.t.disabled)item.t.click();},cursor:'pointer'} satisfies Pick;return item;});
 }
 get count(){return this.items.length;}
 private drop(g:THREE.Object3D){g.userData.pick=undefined;const s=g.scale.x;this.e.tween(170,t=>g.scale.setScalar(Math.max(.0001,s*(1-t))),{done:()=>g.removeFromParent()});}
 private frame(dt:number,t:number){
  const cam=this.e.camera,h=Math.tan(cam.fov*Math.PI/360)*2,w=h*cam.aspect,n=this.items.length;if(!n)return;const narrow=cam.aspect<.85&&n>5,per=narrow?Math.ceil(n/2):n,r=Math.min(h*.05,w*.86/per/2.5),gap=r*2.34;let base=h*(cam.aspect<.85?this.tall:this.height);
  // It only ever moves up while it is out: chips that slide away under a thumb get the wrong one tapped.
  if(cam.aspect<.85&&this.over){const H=innerHeight;if(H!==this.seenH){this.seenH=H;this.top=0;}if(t>=this.look||!this.top){this.look=t+.12;const y=this.over()?.getBoundingClientRect().top;if(y)this.top=Math.min(this.top||H,y);}if(this.top)base=h*(.5-(this.top-10)/H)+r*(1.12+(per>4?1:.35))+(narrow?gap*1.12:0);}
  this.items.forEach((it,i)=>{if(this.e.now<it.at)return;const row=narrow?Math.floor(i/per):0,inRow=narrow&&row===1?n-per:per,k=(i%per)-(inRow-1)/2,x=k*gap,y=base-(k/Math.max(1,(inRow-1)/2))**2*r*(inRow>4?1:.35)-row*gap*1.12;
   it.s+=((it.hover&&!it.t.disabled?1.2:1)-it.s)*damp(it.s<.9?9:16,dt);it.g.scale.setScalar(Math.max(.0001,r*it.s));it.g.position.set(x,y+Math.sin(t*1.8+i*.8)*r*.05+(it.hover?r*.16:0),-1);it.g.rotation.set(-.1,it.t.gem?Math.sin(t*1.1+i*1.4)*.5:-k*.045,0);});
 }
 close(){this.off();this.items.forEach(i=>i.g.removeFromParent());this.items=[];this.removeFromParent();}
}

type Draw=(c:CanvasRenderingContext2D,w:number,h:number)=>void;
/** Engraved slate in a brass frame, leaning back so it reads from the seat. */
export class Plaque extends THREE.Group{
 private el=document.createElement('canvas');private map:THREE.CanvasTexture;private key='';
 constructor(public w:number,public h:number,o:{lean?:number;frame?:string;px?:number}={}){
  super();const px=o.px??1100,lean=o.lean??.62;this.el.width=Math.round(w*px);this.el.height=Math.round(h*px);this.map=new THREE.CanvasTexture(this.el);this.map.colorSpace=THREE.SRGBColorSpace;this.map.anisotropy=8;
  const tilt=new THREE.Group(),y=Math.sin(lean)*h/2+.014;tilt.position.y=y;tilt.rotation.x=lean-Math.PI/2;this.add(tilt);
  tilt.add(model(b=>{b.add(box(w+.03,h+.03,.018,.008),o.frame??'#c79a55',{kind:'metal',jitter:.04});b.add(box(w+.004,h+.004,.022,.003),'#1d2431');}));
  const face=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:this.map,color:'#e9e9ee'}));face.position.z=.0122;tilt.add(face);
  this.add(model(b=>{b.add(box(w*.72,.016,Math.cos(lean)*h*.8+.04,.005),'#4a3324',{at:[0,.008,0]});}));
 }
 paint(key:string,draw:Draw){if(key===this.key)return;this.key=key;const c=this.el.getContext('2d')!,W=this.el.width,H=this.el.height,g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,'#2c3547');g.addColorStop(1,'#1f2635');c.fillStyle=g;c.fillRect(0,0,W,H);draw(c,W,H);this.map.needsUpdate=true;}
}
/** One line of canvas text that shrinks to fit. */
export function write(c:CanvasRenderingContext2D,text:string,x:number,y:number,size:number,o:{color?:string;weight?:number;align?:CanvasTextAlign;max?:number}={}){c.fillStyle=o.color??'#fff';c.textAlign=o.align??'center';c.textBaseline='middle';let s=size;for(let i=0;i<14;i++){c.font=`${o.weight??700} ${s}px ${FONT}`;if(!o.max||c.measureText(text).width<=o.max)break;s*=.92;}c.fillText(text,x,y+s*.04);}

/** Thin coloured inlay along the rim in front of a seat. */
export function rimArc(radius:number,angle:number,span:number,color:string){const m=model(b=>b.add(torus(radius,.012,5,22,span),color,{rot:[Math.PI/2,0,0],kind:'gloss',scale:[1,1,.6]}));m.rotation.y=angle-Math.PI/2+span/2;return m;}
export const jitter=(n:number)=>(Math.random()-.5)*n;
/** Grow a thing in from nothing. */
export function pop(e:Engine,o:THREE.Object3D,ms=320,delay=0){const s=o.scale.x||1;o.scale.setScalar(.001);e.tween(ms,t=>o.scale.setScalar(Math.max(.001,s*t)),{ease:ease.back,delay});}
export type {V3};
