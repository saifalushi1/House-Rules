import * as THREE from 'three';
import type {PublicPlayer,View} from '../../shared/types';
import type {Clip} from '../core/character';
import {Batch,ball,blob,box,canvas,cone,cyl,FONT,glow,mats,model,orb,paint,rng,scatter,TAU,tone,torus,tube,type Place,type V3} from '../core/kit';
import type {Shot,Spot} from './base';
import {GameView} from './base';
import {el} from '../ui/hud';
import {icon} from '../ui/icons';
import '../ui/games-party.css';

/** Hands typing on something that floats at chest height; works seated and standing. */
export const typingAir:Clip=(t,p)=>{const y=p.hip[1]+.25;p.l=[.1+Math.sin(t*9)*.045,y+Math.abs(Math.sin(t*15))*.028,.34];p.r=[-.1+Math.cos(t*8)*.045,y+Math.abs(Math.cos(t*13))*.028,.34];p.lc=p.rc=.3;p.lr=p.rr=[-.5,0,0];p.head=[p.head[0]+.06,p.head[1],p.head[2]];p.k=26;};

/** One frosted line to type on. It is created once per game and never rebuilt, so typing survives every state update. */
export class Ask{
 node=el('form','ask') as HTMLFormElement;input=el('input','field big') as HTMLInputElement;private go:HTMLButtonElement;onSend?:(text:string)=>void;
 constructor(o:{placeholder:string;max:number;icon?:string;label?:string;typed?:(n:number)=>void;keep?:boolean}){
  const i=this.input;i.maxLength=o.max;i.placeholder=o.placeholder;i.autocomplete='off';i.spellcheck=false;i.setAttribute('aria-label',o.label??o.placeholder);i.setAttribute('enterkeyhint','send');this.go=el('button','round big ask-go',icon(o.icon??'send',24)) as HTMLButtonElement;this.go.type='submit';this.go.setAttribute('aria-label','Send');this.node.append(i,this.go);
  this.node.onsubmit=e=>{e.preventDefault();const text=i.value.trim();if(!text||i.disabled)return;this.onSend?.(text);if(o.keep)i.select();else i.value='';i.focus();};i.oninput=()=>o.typed?.(i.value.length);i.onkeydown=e=>{if(e.key==='Escape')i.blur();};
 }
 set(placeholder:string,on=true){if(this.input.placeholder!==placeholder)this.input.placeholder=placeholder;if(this.input.disabled===on){this.input.disabled=!on;this.go.disabled=!on;}this.node.classList.toggle('off',!on);}
 /** Put the caret in the field, but never pop up a phone keyboard uninvited. */
 focus(){if(this.input.disabled||document.activeElement===this.input||matchMedia('(pointer:coarse)').matches)return;const a=document.activeElement as HTMLElement|null;if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))return;this.input.focus({preventScroll:true});}
 shake(){this.node.animate([{transform:'none'},{transform:'translateX(-9px)'},{transform:'translateX(8px)'},{transform:'translateX(-4px)'},{transform:'none'}],{duration:330});}
}

/** Shared behaviour of the word and party games: a set at the back, friends on both sides, nothing in front of it. */
export abstract class PartyView extends GameView{
 protected palette(){return this.t.world.palette;}
 /** In the lobby the set is a smaller model, so all of it fits the shared table view. */
 protected mini=.66;private root=new THREE.Group();
 protected add(...o:THREE.Object3D[]){if(!this.root.parent){this.group.add(this.root);this.root.scale.setScalar(this.live?1:this.mini);}this.root.add(...o);return o[0];}
 protected small(s:Shot):Shot{const k=this.mini,f=(v:V3):V3=>[v[0]*k,v[1]*k,v[2]*k];return{...s,pos:f(s.pos),look:f(s.look)};}
 /** Distance from which a w×h area fills the frame on any screen shape. */
 protected away(w:number,h:number,fov=40){const a=this.t.e.camera.aspect,t=Math.tan(fov*(a<1?1+(1-a)*.75:1)*Math.PI/360);return Math.max(h/2/t,w/2/(t*a));}
 protected get tall(){return this.t.e.portrait;}
 /** Two rows of seats beside the set. The local player is always the first seat on the right. */
 protected flank(k:number,o:{x?:number;z?:number;dx?:number;dz?:number;turn?:number;pose?:'sit'|'stand'}={}):Spot{const side=k%2?-1:1,row=Math.floor(k/2),x=side*((o.x??2.3)+row*(o.dx??.08)),z=(o.z??-.55)-row*(o.dz??.68);return{at:[x,0,z],yaw:-side*(o.turn??1.95),pose:o.pose??'sit'};}
 // --- guesses that others typed --------------------------------------------------
 private heard=-1;
 /** Calls back once for every new "<name> guesses: …" line in the room log. */
 protected guesses(r:View,f:(id:string,text:string)=>void){
  const last=r.messages.at(-1)?.id??0;if(this.heard<0){this.heard=last;return;}
  for(const m of r.messages)if(m.id>this.heard){const who=r.players.find(p=>m.text.startsWith(p.name+' guesses: '));if(who)f(who.id,m.text.slice(who.name.length+10));}this.heard=Math.max(this.heard,last);
 }
 // --- typing you can see from across the room --------------------------------------
 private typers=new Map<string,number>();
 protected tell(n:number){this.t.net.gesture('type',{n},130);this.nowTyping(this.id);}
 protected nowTyping(id:string){const c=this.char(id);if(!c)return;this.typers.set(id,performance.now()+1100);if(c.overlay!==typingAir)c.set(c.stance,typingAir);}
 protected settleTypers(){for(const [id,until] of this.typers)if(performance.now()>until){this.typers.delete(id);const c=this.char(id);if(c?.overlay===typingAir)c.set(c.stance,undefined);}}
 gesture(from:string,kind:string,_d:any){if(kind==='type'&&this.live)this.nowTyping(from);}
 /** On a phone the set fills the screen, so people stand outside it. Names and scores then move into one row under the status. */
 protected crowd=false;private strip?:HTMLElement;private stripKey='';
 private crowdUp(){
  const {hud}=this.t,r=this.r,on=this.crowd&&this.live&&this.tall&&this.group.visible&&r?.phase==='playing';if(!on){if(this.strip){this.strip.remove();this.strip=undefined;this.stripKey='';for(const id of hud.plateIds())if(id!==this.id)hud.hidePlate(id,false);}return;}
  if(!this.strip){this.strip=document.createElement('div');this.strip.className='crowd';hud.top.append(this.strip);}for(const p of r.players)hud.hidePlate(p.id,true);
  const list=r.players.map(p=>({c:p.color,n:p.id===this.id?'You':p.name,b:(this.badge(p)??'').replace(/ pts?/,''),t:this.isTurn(p),off:!p.connected})),key=JSON.stringify(list);if(key===this.stripKey)return;this.stripKey=key;
  this.strip.replaceChildren(...list.map(x=>{const chip=document.createElement('span'),dot=document.createElement('i'),name=document.createElement('em'),b=document.createElement('b');chip.className='who'+(x.t?' turn':'')+(x.off?' off':'');dot.style.background=x.c;name.textContent=x.n;b.textContent=x.b;chip.append(dot,name,b);return chip;}));
 }
 frame(_dt:number,_t:number){this.settleTypers();this.crowdUp();}
 protected near(p:PublicPlayer|string|undefined,dy=.1){const id=typeof p==='string'?p:p?.id,v=id?this.t.stage.above(id):undefined;if(v)v.y+=dy;return v;}
 close(){this.crowd=false;this.crowdUp();for(const p of this.t.stage.actors.values()){p.char.set(p.char.stance,undefined);p.char.gaze=undefined;}super.close();}
}
export type {Shot,Spot};

// --- letters ----------------------------------------------------------------------
const glyphs=new Map<string,THREE.MeshBasicMaterial>(),pane=new THREE.PlaneGeometry(1,1);pane.userData.shared=true;
/** One material per character and colour, shared by every tile that shows it. */
export function glyph(text:string,color='#ffffff',size=.72,weight=780){const key=[text,color,size,weight].join('|');let m=glyphs.get(key);if(!m){const map=canvas(192,192,(c,w,h)=>{let s=size*h;c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;do{c.font=`${weight} ${s}px ${FONT}`;s*=.92;}while(c.measureText(text).width>w*.94);c.fillText(text,w/2,h*.53);});map.userData={shared:true};m=new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false});m.userData.shared=true;glyphs.set(key,m);}return m;}
export function letter(text='',color='#ffffff',size=.72){const m=new THREE.Mesh(pane,glyph(text||' ',color,size));m.renderOrder=3;m.raycast=()=>{};return m;}
const skins=new Map<string,THREE.MeshStandardMaterial>();
/** Plain solid material by colour, shared: tiles and keys just swap which one they wear. */
export function skin(color:string,o:{rough?:number;glow?:number}={}){const key=color+(o.rough??'')+(o.glow??'');let m=skins.get(key);if(!m){m=new THREE.MeshStandardMaterial({color,roughness:o.rough??.42,flatShading:true});if(o.glow){m.emissive.set(color);m.emissiveIntensity=o.glow;}m.userData.shared=true;skins.set(key,m);}return m;}
export const sharedGeo=<T extends THREE.BufferGeometry>(g:T)=>{g.userData.shared=true;return g;};

// --- dressing ------------------------------------------------------------------------
/** Hanging cloth with real folds. The top is gathered, the hem flares. */
export function drape(w:number,h:number,folds:number,depth:number,color:THREE.ColorRepresentation,o:{hem?:THREE.ColorRepresentation;seed?:number;gather?:number;tie?:number;side?:number}={}){
 const nx=folds*6,ny=o.tie?14:7,g=new THREE.PlaneGeometry(w,h,nx,ny),p=g.attributes.position,r=rng(o.seed??3),phase=Array.from({length:folds+2},()=>r()*.9);
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),u=x/w+.5,v=.5-y/h,k=u*folds,f=Math.sin(k*TAU+phase[Math.max(0,Math.floor(k))]*.8);let nxv=x*(1-(o.gather??0)*(1-v)*.12);if(o.tie){const d=(v-o.tie)/(v<o.tie?o.tie:.62),pinch=Math.exp(-d*d*5)*.66;nxv=lerpTo(nxv,(o.side??0)*w*.42,pinch);}p.setXYZ(i,nxv,y+(v>.98?Math.sin(k*TAU)*.012:0),f*depth*(.55+.45*v));}
 const m=new THREE.Mesh(paint(g,o.hem??color,{top:color,jitter:.035,seed:o.seed}),cloth);m.castShadow=m.receiveShadow=true;return m;
}
const lerpTo=(a:number,b:number,t:number)=>a+(b-a)*t;
const cloth=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9,flatShading:true,side:THREE.DoubleSide});cloth.userData.shared=true;
/** Swag of fabric between two points. */
export function swag(b:Batch,from:V3,to:V3,sag:number,r:number,color:THREE.ColorRepresentation){for(let k=0;k<3;k++){const pts:V3[]=[];for(let i=0;i<=8;i++){const t=i/8;pts.push([from[0]+(to[0]-from[0])*t,from[1]+(to[1]-from[1])*t-Math.sin(t*Math.PI)*sag*(.62+k*.24),from[2]+(to[2]-from[2])*t+.02*k+Math.sin(t*Math.PI)*.05]);}b.add(tube(pts,r*(1-k*.16),6,18),tone(color,(k-1)*.035),{jitter:.05});}}
/** Round rug with rings of colour, to seat the set in any world. */
export function rug(r:number,colors:string[],at:V3=[0,0,0],squash=1){const g=model(b=>colors.forEach((c,i)=>b.add(cyl(r*(1-i/colors.length*.9),r*(1-i/colors.length*.9),.012+i*.004,44,.003),c,{at:[0,.006+i*.002,0],jitter:.03})),{cast:false});g.position.set(...at);g.scale.z=squash;return g;}
export {ball,blob,box,cone,cyl,glow,mats,model,orb,paint,scatter,TAU,tone,torus,tube};
export type {Place,V3};
