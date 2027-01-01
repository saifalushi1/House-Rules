import * as THREE from 'three';
import type {Drag} from '../core/engine';
import {fly} from '../core/cards';
import {clamp,damp,Label,type V3} from '../core/kit';
import {chip} from '../core/props';
import type {Table} from './base';
import {TOP} from './cardbase';
import {jitter,Tokens} from './tabletop';

/** Your own chips: columns you tap to push, a pile you tap to take back, and a shove for everything. */
export const VALUES=[1000,500,100,50,25,10,5,1],COLORS:Record<number,string>={1000:'#2b2f3d',500:'#7a4fb0',100:'#23272f',50:'#d98a2b',25:'#2f8f5b',10:'#3373c4',5:'#cf3f45',1:'#e9e3d6'};
export const coins=(n:number)=>{const out:number[]=[];for(const v of VALUES)while(n>=v){out.push(v);n-=v;}return out;};
/** A small readable amount that leans back beside a pile of chips. */
export class Tag extends Label{constructor(w=.26,h=.066,bg='rgba(18,22,34,.78)',color='#fff'){super('',{width:w,height:h,size:h*.7,weight:760,color,bg,radius:h/2,px:620});this.rotation.x=-.95;this.visible=false;}show(text?:string){this.visible=!!text;if(text)this.set(text);}}
interface Column{value:number;g:THREE.Group;n:number}
export interface BankOptions{
 /** Middle of the first column; more follow to the right. */home:V3;pile:V3;/** Where the amount sits beside the pile. */tag?:V3;enabled:()=>boolean;
 /** Chips you own that are not on the table yet, the pushed ones included. */cash:()=>number;
 /** How much of the next chip may still be added; 0 refuses it. */room:(v:number)=>number;
 /** Amounts that must be payable exactly, to decide whether 1-chips are needed. */amounts:()=>number[];
 label:(pushed:number)=>string;changed:()=>void;shove?:()=>void;shoveText?:string;
}
export class Bank extends THREE.Group{
 private columns:Column[]=[];private rack=new THREE.Group();private key='';private push:{v:number;mesh:THREE.Mesh}[]=[];private pile=new THREE.Group();private tag=new Tag(.3);private far=0;private shoving=false;private sent=0;private tokens?:Tokens;
 constructor(private t:Table,private o:BankOptions){
  super();this.rack.position.y=TOP;this.pile.position.set(...o.pile);this.tag.position.set(...(o.tag??[.29,.03,0]));this.pile.add(this.tag);this.pile.userData.pick={enabled:()=>this.push.length>0&&o.enabled(),click:()=>this.back(),tip:'Take a chip back'};this.add(this.rack,this.pile);
 }
 get pushed(){return this.push.reduce((n,p)=>n+p.v,0);}
 get count(){return this.push.length;}
 private source(){return new THREE.Vector3(this.o.home[0]+.1,TOP+.08,this.o.home[2]);}
 private spot(i:number):V3{const c=Math.floor(i/8)%7;return[[0,.1,-.1,.05,-.05,.15,-.15][c],.006+(i%8)*.0128,[0,.01,.01,-.085,-.085,-.08,-.08][c]];}
 add1(v:number,from?:THREE.Vector3){
  if(!this.o.enabled())return;const room=Math.min(this.o.cash()-this.pushed,this.o.room(v));if(room<=0)return;v=Math.min(v,room);
  for(const c of coins(v)){const m=chip(COLORS[c]);m.scale.setScalar(1.3);const i=this.push.length;this.pile.add(m);this.pile.updateMatrixWorld(true);m.position.copy(this.pile.worldToLocal((from??this.source()).clone()));this.push.push({v:c,mesh:m});fly(this.t.e,m,this.spot(i),[0,Math.random()*6,0],{ms:290,lift:.1,delay:Math.min((i-this.push.length+1)*20,200),done:()=>this.t.sfx.play('chip')});}
  this.stock();this.o.changed();
 }
 back(){const p=this.push.pop();if(!p)return;this.t.sfx.play('chip');const h=this.pile.worldToLocal(this.source());fly(this.t.e,p.mesh,[h.x,h.y,h.z],[0,0,0],{ms:240,lift:.08,done:()=>p.mesh.removeFromParent()});this.stock();this.o.changed();}
 clearPush(){this.push.forEach(p=>p.mesh.removeFromParent());this.push=[];this.tag.show();}
 /** Lay the chips out as columns, always with small change at hand. */
 stock(){
  const total=Math.max(0,this.o.cash()-this.pushed),all=[...(this.o.amounts().some(n=>n%5)?[1]:[]),5,10,25,50,100,500,1000].filter(v=>v<=total);for(const drop of[50,10,500,5])if(all.length>5&&all.includes(drop))all.splice(all.indexOf(drop),1);
  let left=total;const count=new Map<number,number>();for(let i=all.length-1;i>=0;i--){const keep=all.slice(0,i).reduce((n,v)=>n+v*5,0),n=i?Math.max(0,Math.floor((left-keep)/all[i])):Math.floor(left/all[i]);count.set(all[i],n);left-=n*all[i];}
  const list=all.filter(v=>count.get(v)),key=list.map(v=>v+'x'+count.get(v)).join();this.tag.show(this.push.length?this.o.label(this.pushed):undefined);this.offer(list);if(key===this.key)return;this.key=key;this.rack.clear();
  this.columns=list.map((v,i)=>{const g=new THREE.Group(),n=Math.min(20,count.get(v)!);g.position.set(this.o.home[0]+i*.114,0,this.o.home[2]);for(let k=0;k<n;k++){const c=chip(COLORS[v]);c.scale.setScalar(1.3);c.position.set(jitter(.004),.0065+k*.0128,jitter(.004));c.rotation.y=Math.random()*6;c.castShadow=k===n-1||k%4===0;g.add(c);}
   const l=new Label(String(v),{width:.1,height:.05,size:.04,weight:800,color:'#fff2cf',px:760,shadow:'rgba(0,0,0,.7)'});l.rotation.x=-1.05;l.position.set(0,.018,.083);g.add(l);const h=.03+n*.0128,hit=new THREE.Mesh(new THREE.BoxGeometry(.108,h,.2),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));hit.position.set(0,h/2,.045);g.add(hit);
   const b={value:v,g,n};g.userData.pick={enabled:()=>this.o.enabled(),hover:(on:boolean)=>{g.userData.up=on;},grab:(_h:unknown,ev:PointerEvent)=>this.grab(b,ev),cursor:'pointer',tip:`Push ${v}`};this.rack.add(g);return b;});this.rack.updateMatrixWorld(true);
 }
 /** Columns are too small for a thumb on a phone, so the same chips also float up close. */
 private offer(list:number[]){if(!this.tokens){if(!this.t.e.portrait)return;this.tokens=new Tokens(this.t.e);this.tokens.over=()=>document.querySelector('.hud-bottom');}this.tokens.set(this.t.e.portrait&&this.o.enabled()?list.map(v=>({id:'c'+v,text:String(v),color:COLORS[v],click:()=>this.add1(v)})):[]);}
 /** Whether you may bet has changed, though your chips have not. */
 wake(){this.offer(this.columns.map(c=>c.value));}
 /** Click a column to push one chip. Shove it forward and everything goes. */
 private grab(b:Column,ev:PointerEvent):Drag{const y=ev.clientY,all=()=>!!this.o.shove&&this.far>.72;this.far=0;return{
  move:e=>{this.far=clamp((y-e.clientY)/170,0,1);if(this.o.shove&&this.far>.1&&!this.shoving){this.shoving=true;this.t.sfx.play('chips',{gain:.6});}if(this.shoving)this.t.hud.hint(all()?`Let go to ${this.o.shoveText??'go all in'}`:`Keep pushing to ${this.o.shoveText??'go all in'}`);},
  up:()=>{const go=this.shoving&&all();this.shoving=false;if(go){this.sent=this.t.e.now+900;this.o.shove!();}else if(this.far<=.1||!this.o.shove){const p=new THREE.Vector3();b.g.getWorldPosition(p);p.y+=b.n*.0128;this.add1(b.value,p);}this.o.changed();},cancel:()=>{this.shoving=false;}};}
 tick(dt:number){const want=this.shoving?this.far:this.t.e.now<this.sent?1:0;this.rack.position.z+=(-want*.3-this.rack.position.z)*damp(this.shoving?22:9,dt);for(const c of this.columns){const y=c.g.userData.up?.012:0;c.g.position.y+=(y-c.g.position.y)*damp(14,dt);}}
 close(){this.tokens?.close();}
}
