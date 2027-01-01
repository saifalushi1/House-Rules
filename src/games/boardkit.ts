import * as THREE from 'three';
import '../ui/games-boards.css';
import {shakeDice} from '../core/clips';
import {ball,blob,box,cone,cyl,ease,extrude,model,orb,part,taper,tone,torus,type Batch,type V3} from '../core/kit';
import {Die,halo,TABLE_Y} from '../core/props';
import {el} from '../ui/hud';
import type {GameView,Table} from './base';
import type {View} from '../../shared/types';

export const TOP=TABLE_Y+.009;
export const money=(n:number)=>(n<0?'−$':'$')+Math.abs(Math.round(n)).toLocaleString('en-US');
/** Refresh nameplates between server states, once an animation has delivered the money. */
export function replate(t:Table,v:GameView,r:View){if(r.phase!=='playing')return;for(const p of r.players)t.hud.plate(p.id,{name:p.name,color:p.color,host:false,ready:false,offline:!p.connected,turn:v.isTurn(p),badge:v.badge(p),mark:v.mark(p)});}
/** A frosted card tied to a place in the world that always stays fully on screen. */
export class Pin{
 el:HTMLElement;private off:()=>void;
 constructor(t:Table,cls:string,at:()=>THREE.Vector3|undefined,o:{dy?:number;low?:number}={}){
  const e=t.e,n=this.el=el('div','pin glass '+cls),top=()=>innerWidth<=760?128:92;t.hud.root.append(n);
  const place=()=>{const p=at();if(!p){n.style.visibility='hidden';return;}n.style.visibility='';const s=e.screen(p),W=e.el.clientWidth,H=e.el.clientHeight,w=n.offsetWidth,h=n.offsetHeight,beside=W>760&&s.y-(o.dy??26)-h<top()-20,x=Math.max(w/2+10,Math.min(W-w/2-10,beside?s.x+(s.x<W/2?1:-1)*(w/2+52):s.x)),y=Math.max(h+top(),Math.min(H-(o.low??96),s.y-(o.dy??26)));n.style.transform=`translate(${(x-w/2).toFixed(1)}px,${(y-h).toFixed(1)}px)`;n.classList.toggle('beside',beside);n.style.setProperty('--tail',Math.max(22,Math.min(w-22,s.x-x+w/2)).toFixed(1)+'px');};
  place();this.off=e.onFrame(place);n.animate([{opacity:0,scale:'.86'},{opacity:1,scale:'1'}],{duration:240,easing:'cubic-bezier(.2,1.35,.4,1)'});
 }
 close(){this.off();this.el.remove();}
}
/** Dice you pick up, shake for as long as you like, and throw. The server decides what they show. */
export class DiceHand{
 dice:Die[]=[];ring=halo(.115,'#ffd98a');mode:'idle'|'hold'|'wait'|'roll'='idle';button=el('button','pill large tone-main','<span>Hold to shake, let go to throw</span><kbd>space</kbd>');
 private t0=0;private tick=0;private drag=false;private remote='';private until=0;private off:(()=>void)[]=[];private at=new THREE.Vector3();
 constructor(private t:Table,parent:THREE.Object3D,private o:{n:number;sides?:number;size?:number;color?:string;ink?:string;rest:()=>V3;land:()=>V3;can:()=>boolean;throw:()=>void;id:()=>string}){
  for(let i=0;i<o.n;i++){const d=new Die(o.sides??6,o.size??.05,o.color??'#f7f1e3',o.ink??'#23283a');d.show(i?5:3,i*.7+.3);d.userData.pick={enabled:()=>this.ready(),cursor:'grab',tip:'Hold to shake',grab:()=>{this.start(true);return{move:()=>{},up:()=>this.release(),cancel:()=>this.release()};}};this.dice.push(d);parent.add(d);}
  parent.add(this.ring);this.ring.visible=false;this.idle(1);
  const b=this.button;b.onpointerdown=e=>{if(this.ready()){b.setPointerCapture(e.pointerId);this.start(false);}};b.onpointerup=b.onpointercancel=()=>this.release();b.onclick=e=>{if(e.detail===0&&this.ready()){this.start(false);this.release();}};
  const up=(e:KeyboardEvent)=>{if(e.key===' ')this.release();};addEventListener('keyup',up);this.off.push(()=>removeEventListener('keyup',up),t.e.onFrame((dt,now)=>this.frame(dt,now)));
 }
 private ready(){return this.mode==='idle'&&this.o.can();}
 key(e:KeyboardEvent){if(e.key!==' ')return false;if(this.mode==='hold')return true;if(e.repeat||!this.ready())return false;this.start(false);return true;}
 private slot(i:number,at:V3):V3{const n=this.dice.length;return[at[0]+(i-(n-1)/2)*(this.o.size??.05)*1.9,TOP+this.dice[i].height,at[2]+(i%2?.012:-.008)];}
 private idle(k:number,lift=0){const at=this.o.rest();this.dice.forEach((d,i)=>{const p=this.slot(i,at);p[1]+=lift*(i%2?.45:1);d.position.lerp(new THREE.Vector3(...p),k);d.rotation.set(0,0,0);});this.ring.position.set(at[0],TOP+.004,at[2]);}
 private start(drag:boolean){if(!this.ready())return;this.mode='hold';this.drag=drag;this.t0=performance.now();this.at.copy(this.dice[0].position);const c=this.t.stage.char(this.o.id());c?.set(c.stance,shakeDice);this.t.net.gesture('aim',{shake:1});this.button.classList.add('holding');}
 private release(){if(this.mode!=='hold')return;this.mode='wait';this.button.classList.remove('holding');const wait=Math.max(0,430-(performance.now()-this.t0));this.until=performance.now()+wait+2600;this.t.e.after(wait,()=>this.o.throw());}
 private calm(id:string){const c=this.t.stage.char(id);if(c?.overlay===shakeDice)c.set(c.stance);}
 /** Someone else is rattling the dice. */
 watch(from:string){if(this.mode==='roll')return;this.remote=from;this.until=performance.now()+6000;const c=this.t.stage.char(from);c?.set(c.stance,shakeDice);}
 /** Throw to the server's result. */
 land(id:string,values:number[],o:{ms?:number;done?:()=>void}={}){
  const {e,sfx,fx}=this.t,mine=id===this.o.id()&&this.mode==='wait',c=this.t.stage.char(id),to=this.o.land();this.calm(id);this.calm(this.remote);this.remote='';this.mode='roll';void c?.play('throwDice');sfx.play('diceRoll');const spin=Math.random()*6;
  this.dice.forEach((d,i)=>{const from=mine?d.position.clone():(c?.hand('r')??new THREE.Vector3(0,1,0)).add(new THREE.Vector3(i*.04,.02,0)),n=this.dice.length,a=spin+i*Math.PI,r=n>1?.055+Math.random()*.025:.02,p=new THREE.Vector3(to[0]+Math.cos(a)*r,TOP,to[2]+Math.sin(a)*r);d.rotation.set(0,0,0);
   d.roll(e,from,p,values[i]??1,{ms:(o.ms??900)-i*60,bounce:()=>sfx.play('dice',{gain:.5,rate:.9+Math.random()*.3}),done:()=>{if(i===0){this.mode='idle';this.fresh=performance.now()+700;fx.ring([to[0],TOP+.006,to[2]],'#ffe3a8',.3,420);o.done?.();}}});});
 }
 private fresh=0;
 /** Show a settled result without animation. */
 rest(values:number[]){const at=this.o.land();this.dice.forEach((d,i)=>{d.show(values[i]??1,.4+i);d.position.set(...this.slot(i,at));});}
 private frame(dt:number,t:number){
  const now=performance.now(),ready=this.ready()&&now>this.fresh;this.ring.visible=ready;this.button.classList.toggle('off',!ready&&this.mode!=='hold');
  if(this.mode==='roll')return;if(this.mode==='wait'&&now>this.until){this.mode='idle';this.calm(this.o.id());}
  if(this.remote&&now>this.until){this.calm(this.remote);this.remote='';}
  const who=this.mode==='hold'||this.mode==='wait'?this.o.id():this.remote;
  if(who){const c=this.t.stage.char(who);let to=c?.hand('r').add(c.hand('l')).multiplyScalar(.5)??new THREE.Vector3(0,1,0);to.y+=.05;if(this.mode==='hold'&&this.drag){const p=this.t.e.onPlane(TOP+.24);if(p){p.x=Math.max(-1.2,Math.min(1.2,p.x));p.z=Math.max(-1.1,Math.min(1.3,p.z));to=p;}}else if(this.mode==='wait'&&this.drag)to=this.at;this.at.lerp(to,Math.min(1,dt*18));
   this.dice.forEach((d,i)=>{const a=t*21+i*Math.PI,r=this.dice.length>1?.036:.012;d.position.set(this.at.x+Math.cos(a)*r,this.at.y+Math.sin(t*37+i*2)*.024,this.at.z+Math.sin(a)*r);d.rotation.set(t*13+i,t*17,t*11);});
   if((this.tick-=dt)<0){this.tick=.13;this.t.sfx.play('rattle',{gain:who===this.o.id()?.5:.25,rate:.9+Math.random()*.25});}return;}
  if(ready)this.idle(Math.min(1,dt*9),Math.max(0,Math.sin(t*5))*.02);
 }
 close(){this.off.forEach(f=>f());this.calm(this.o.id());this.calm(this.remote);this.button.remove();}
}
/** Money gained or lost, floating over a player; your own appears at your edge of the table. */
export function cash(t:Table,own:boolean,at:THREE.Vector3,n:number){if(n)t.fx.text((n>0?'+':'')+money(n),own?new THREE.Vector3(0,TOP+.1,1.02):at,{color:n>0?'#a5f3bf':'#ffb4a8',size:own?.085:.13});}
/** A puff at board scale. */
export const dust=(t:Table,at:THREE.Vector3|V3,color:string,n=6,size=.009)=>t.fx.burst(at,{n,color,size,speed:.14,up:.55,life:.7,gravity:-.12,drag:2.2,grow:.9});
/** Gold coins hop from one place to another. */
export function coins(t:Table,from:THREE.Vector3,to:THREE.Vector3,n:number,done?:()=>void){
 n=Math.max(3,Math.min(12,n));for(let i=0;i<n;i++){const c=part(cyl(.026,.026,.008,12,.002),'#f4c24d',{kind:'metal'}),a=from.clone().add(new THREE.Vector3((Math.random()-.5)*.08,Math.random()*.04,(Math.random()-.5)*.08)),b=to.clone().add(new THREE.Vector3((Math.random()-.5)*.1,0,(Math.random()-.5)*.1));c.visible=false;t.fx.add(c);c.position.copy(a);t.e.after(i*55,()=>{c.visible=true;t.fx.toss(c,a,b,560,.34+Math.random()*.12,()=>{c.removeFromParent();c.geometry.dispose();t.sfx.play('coin',{gain:.35,rate:.9+Math.random()*.4});if(i===n-1)done?.();});});}
}
/** Board pieces, one silhouette per seat. All stand about 8 cm tall and face +X. */
export const pieceNames=['Racer','Top hat','Tugboat','Rocket','Teapot','Duck','Crown','Boot'];
export function piece(i:number,color:string){
 const c=color,d=tone(c,-.13).getStyle(),l=tone(c,.16).getStyle(),dark='#262a36',cream='#f6efe0';
 const shapes:((b:Batch)=>void)[]=[
  b=>{b.add(box(.1,.026,.048,.011),c,{at:[0,.024,0],kind:'gloss'});b.add(taper(.048,.04,.028,.032,.022,.007),l,{at:[-.008,.045,0],kind:'gloss'});b.add(box(.024,.007,.056,.002),d,{at:[-.046,.047,0],kind:'gloss'});for(const x of[-.031,.031])for(const z of[-.027,.027]){b.add(cyl(.015,.015,.014,10),dark,{at:[x,.015,z],rot:[Math.PI/2,0,0]});b.add(cyl(.007,.007,.016,8),cream,{at:[x,.015,z],rot:[Math.PI/2,0,0]});}b.add(ball(.012,1),cream,{at:[-.006,.06,0]});},
  b=>{b.add(cyl(.046,.046,.009,16,.003),c,{at:[0,.006,0]});b.add(cyl(.032,.026,.062,14,.004),c,{at:[0,.04,0]});b.add(cyl(.0275,.0268,.013,14,.001),cream,{at:[0,.018,0]});},
  b=>{b.add(extrude([[-.052,.03],[.056,.036],[.036,0],[-.042,0]],.044,.004),c,{at:[0,.004,0],kind:'gloss'});b.add(box(.044,.024,.032,.006),cream,{at:[-.012,.05,0]});b.add(cyl(.009,.011,.032,8),d,{at:[-.018,.076,0]});b.add(cyl(.0095,.0095,.008,8),cream,{at:[-.018,.082,0]});b.add(torus(.01,.0036,5,10),l,{at:[.02,.028,.026]});},
  b=>{b.add(cyl(.013,.02,.056,10,.004),cream,{at:[0,.045,0]});b.add(cone(.0145,.028,10),c,{at:[0,.086,0],kind:'gloss'});for(let k=0;k<3;k++){const a=k*2.094;b.add(box(.02,.032,.005,.002),c,{at:[Math.cos(a)*.022,.022,-Math.sin(a)*.022],rot:[0,a,0],kind:'gloss'});}b.add(orb(.008,8,6),'#7fc6ee',{at:[.014,.054,0],kind:'gloss'});b.add(cyl(.012,.009,.01,8),dark,{at:[0,.014,0]});},
  b=>{b.add(blob(.034,2,.02,3,.86),c,{at:[0,.035,0],kind:'gloss'});b.add(cyl(.018,.02,.007,12),d,{at:[0,.064,0]});b.add(ball(.007,1),cream,{at:[0,.071,0]});b.add(cyl(.006,.01,.036,7),c,{at:[.043,.045,0],rot:[0,0,-.8],kind:'gloss'});b.add(torus(.017,.005,5,12),d,{at:[-.036,.037,0]});b.add(cyl(.022,.024,.008,12),d,{at:[0,.005,0]});},
  b=>{b.add(blob(.034,2,.03,5,.74),c,{at:[-.004,.026,0]});b.add(ball(.021,2),c,{at:[.02,.062,0]});b.add(box(.02,.007,.018,.003),'#f09a35',{at:[.045,.06,0]});b.add(cone(.012,.026,6),c,{at:[-.036,.04,0],rot:[0,0,1]});for(const z of[-1,1]){b.add(ball(.0036,1),dark,{at:[.033,.068,z*.012]});b.add(blob(.018,1,.05,2,.7),d,{at:[-.006,.03,z*.028],scale:[1.1,.8,.4]});}},
  b=>{b.add(cyl(.036,.034,.026,16,.003),c,{at:[0,.015,0],kind:'metal'});for(let k=0;k<6;k++){const a=k/6*Math.PI*2;b.add(cone(.0125,.036,5),c,{at:[Math.cos(a)*.027,.044,Math.sin(a)*.027],kind:'metal'});b.add(ball(.0052,1),k%2?cream:'#ef5d6b',{at:[Math.cos(a)*.027,.064,Math.sin(a)*.027],kind:'gloss'});}},
  b=>{b.add(box(.078,.022,.036,.01),c,{at:[.008,.016,0]});b.add(taper(.04,.036,.044,.038,.05,.01),c,{at:[-.014,.047,0]});b.add(cyl(.0245,.0245,.012,12),cream,{at:[-.014,.073,0]});b.add(box(.084,.007,.04,.003),dark,{at:[.008,.004,0]});for(let k=0;k<3;k++)b.add(box(.004,.004,.026,.001),cream,{at:[.013-k*.004,.031+k*.013,0]});},
 ];
 return model(shapes[i%shapes.length]);
}
/** Hop an object along points, one beat per point. */
export function hop(t:Table,o:THREE.Object3D,path:THREE.Vector3[],ms:number,opt:{lift?:number;step?:(i:number)=>void;done?:()=>void;turn?:boolean}={}){
 const from=o.position.clone();let last=-1;const pts=[from,...path];if(!path.length){opt.done?.();return()=>{};}
 return t.e.tween(ms*path.length,u=>{const x=Math.min(path.length-1e-6,u*path.length),i=Math.floor(x),f=x-i,a=pts[i],b=pts[i+1];if(i!==last){if(last>=0)opt.step?.(last);last=i;}const m=ease.inOut(f);o.position.lerpVectors(a,b,m);o.position.y+=Math.sin(f*Math.PI)*(opt.lift??.07);const sq=1-Math.max(0,Math.cos(f*Math.PI*2))*.12;o.scale.set(2-sq>1?1+(1-sq)*.5:1,sq,1+(1-sq)*.5);if(opt.turn&&(Math.abs(b.x-a.x)+Math.abs(b.z-a.z))>.001){const want=Math.atan2(-(b.z-a.z),b.x-a.x);let d=want-o.rotation.y;d=Math.atan2(Math.sin(d),Math.cos(d));o.rotation.y+=d*.25;}},{ease:ease.linear,done:()=>{o.position.copy(path[path.length-1]);o.scale.set(1,1,1);opt.step?.(path.length-1);opt.done?.();}});
}

let beat=0;
/** Name plates float freely, so one can drift under the buttons in the top corner: slide it below them. One straight under the turn strip steps aside. */
export function keepClear(t:Table,strip?:HTMLElement){
 if(++beat%5)return;const bars=Array.from(t.hud.right.children).map(b=>b.getBoundingClientRect()),s=strip?.isConnected?strip.getBoundingClientRect():undefined;if(s)bars.push(s);bars.sort((a,b)=>a.bottom-b.bottom);
 for(const w of Array.from(t.hud.root.querySelectorAll<HTMLElement>('.plate-wrap'))){const p=w.querySelector('.plate')?.getBoundingClientRect();if(!p?.width)continue;const was=Number(w.dataset.down??0),top=p.top-was,mid=(p.left+p.right)/2;let down=0;
  for(const b of bars)if(b.width&&p.right>b.left-6&&p.left<b.right+6&&top+down<b.bottom+6&&top+down+p.height>b.top-6)down=b.bottom+8-top;
  const under=!!s&&down>0&&mid>s.left&&mid<s.right;w.classList.toggle('aside',under);if(under)down=0;if(Math.abs(down-was)>1){w.dataset.down=String(down);w.style.translate=down?`0 ${down}px`:'';}}
}
export function letGo(t:Table){for(const w of Array.from(t.hud.root.querySelectorAll<HTMLElement>('.plate-wrap'))){w.style.translate='';delete w.dataset.down;w.classList.remove('aside');}}
