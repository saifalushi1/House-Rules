import * as THREE from 'three';
import type {Card,GameEvent,PublicPlayer,View} from '../../shared/types';
import {blackjackMotion,blackjackOptions,blackjackTotal,type BlackjackHand,type BlackjackView as State} from '../../shared/club';
import {Character,lookFor} from '../core/character';
import type {Drag} from '../core/engine';
import {CardMesh,CT,flat,fly} from '../core/cards';
import {box,canvas,cyl,FONT,lerp,model,TAU,torus,type V3} from '../core/kit';
import {chip,chipsFor,ChipStack,halo,TABLE_Y} from '../core/props';
import {GameView,type ActionButton,type RadialItem,type Shot,type Spot} from './base';
import {TOP} from './cardbase';
import {Bank,COLORS,Tag} from './chips';
import {jitter} from './tabletop';

const R=1.32,CZ=-.44,BACK=-.6,SEAT=.36,SHOE:V3=[.56,TOP+.09,-.42],TRAY:V3=[0,TOP+.02,-.5],DISCARD:V3=[-.5,TOP,-.44],HOLE='hole';
/** Seat angles for the longest side of the table: wide next to you, so nobody blocks your view. */
const ARC:Record<number,number[]>={1:[0,.86],2:[0,.76,1.27],3:[0,.53,.94,1.31],4:[0,.38,.71,1.03,1.34]};
interface Placed{mesh:CardMesh;to:V3;yaw:number;up:boolean;s:number;card?:Card}
interface Hand{ring:THREE.Mesh;chips:ChipStack;stake:Tag;total:Tag;won:Tag;lost:Tag;bet:number}
/** Everyone against one dealer, who really deals, turns the hole card and pays. */
export class BlackjackView extends GameView{
 private dealer!:Character;private cards=new Map<string,Placed>();private hands=new Map<string,Hand>();private stacks=new Map<string,ChipStack>();private bank!:Bank;private dealerTag=new Tag(.26,.08);private zone=new THREE.Group();private zoneTag=new Tag(.24,.062,'rgba(0,0,0,0)','#fff3cf');private hit=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));private turn=halo(.15,'#ffd98a');private seen=false;private dealing=false;private asked='';private readyAt=0;private paidRound=0;private last=0;private waited=0;private shoe=new THREE.Group();private speech?:()=>void;private watch?:string;private sign?:THREE.Mesh;
 // --- the room ---------------------------------------------------------------------------
 private angle(i:number,n:number){const k=this.ringIndex(i,n),mid=Math.floor(n/2),off=(k+mid)%n-mid;return Math.sign(off)*(ARC[mid]?.[Math.abs(off)]??0);}
 private angleOf(id:string){const n=this.r.players.length,i=this.r.players.findIndex(p=>p.id===id);return this.angle(Math.max(0,i),n);}
 /** A point in front of a seat: `d` in from the rim, `side` to that player's right. */
 private at(id:string,d:number,side=0):V3{const a=this.angleOf(id),r=R-d,x=Math.sin(a),z=Math.cos(a);return[x*r+z*side,TOP,CZ+z*r-x*side];}
 spot(i:number,n:number,_p:PublicPlayer):Spot{const a=this.angle(i,n),r=R+SEAT+(this.live&&!this.ringIndex(i,n)?.08:0);return{at:[Math.sin(a)*r,0,CZ+Math.cos(a)*r],yaw:a+Math.PI,pose:'sit'};}
 shot():Shot{return this.t.e.portrait?this.camKey?{pos:[0,3.95,2.5],look:[0,.76,.13],fov:30}:{pos:[0,4.6,3.7],look:[0,.7,.35],fov:52}:{pos:[0,2.6,2.5],look:[0,.75,-.3],fov:48};}
 wide():Shot{return{pos:[0,4.2,3.5],look:[0,.6,-.1],fov:42};}
 portrait():Shot{return{pos:[1.5,2.0,2.55],look:[-.02,.82,-.22],fov:35};}
 build(){
  const p=this.t.world.palette,half=(r:number,back:number)=>{const s=new THREE.Shape(),n=30;for(let i=0;i<=n;i++){const a=-Math.PI/2+i/n*Math.PI;s[i?'lineTo':'moveTo'](Math.sin(a)*r,-Math.cos(a)*r);}s.lineTo(r,back);s.lineTo(-r,back);s.closePath();return s;},slab=(r:number,back:number,h:number,bevel=.012)=>{const g=new THREE.ExtrudeGeometry(half(r,back),{depth:h,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1,curveSegments:4});g.rotateX(-Math.PI/2);return g;};
  this.add(model(b=>{const y=TABLE_Y,back=CZ-BACK;b.add(slab(R-.012,back,.05),p.wood,{at:[0,y-.07,CZ],jitter:.05});b.add(slab(R-.085,back-.05,.012,.004),'#7d2f3f',{at:[0,y-.013,CZ],jitter:.02});
   b.add(torus(R-.035,.034,7,46,Math.PI),'#2f2130',{at:[0,TOP-.004,CZ],rot:[Math.PI/2,0,0],kind:'gloss',jitter:.04});for(const s of[-1,1])b.add(cyl(.034,.034,back+.02,7),'#2f2130',{at:[s*(R-.035),TOP-.004,CZ-back/2],rot:[Math.PI/2,0,0],kind:'gloss'});
   for(const [x,z] of[[-.95,-.42],[.95,-.42],[-.62,.42],[.62,.42]] as const){b.add(cyl(.05,.075,y-.09,8,.01),p.dark,{at:[x,(y-.09)/2,z]});b.add(cyl(.06,.07,.03,8),'#d8b15e',{at:[x,.015,z],kind:'metal'});}
   // The house's own chips, lying in a brass rack.
   b.add(box(.66,.02,.13,.006),'#d8b15e',{at:[0,TOP+.006,TRAY[2]],kind:'metal',jitter:.03});b.add(box(.62,.012,.1,.004),'#2a2230',{at:[0,TOP+.014,TRAY[2]]});
   b.add(box(.24,.012,.3,.006),'#4a1f2b',{at:[DISCARD[0],TOP+.002,DISCARD[2]]});for(const s of[-1,1])b.add(box(.012,.07,.3,.004),'#cfe0e8',{at:[DISCARD[0]+s*.12,TOP+.036,DISCARD[2]],kind:'gloss'});b.add(box(.24,.07,.012,.004),'#cfe0e8',{at:[DISCARD[0],TOP+.036,DISCARD[2]-.15],kind:'gloss'});}));
  const rack=[1000,500,100,50,25,10,5];rack.forEach((v,i)=>{for(let k=0;k<7;k++){const c=chip(COLORS[v]);c.rotation.set(Math.PI/2,0,0);c.position.set((i-3)*.088,TOP+.036,TRAY[2]-.036+k*.0118);c.castShadow=k===6;this.add(c);}});
  // The shoe, tilted towards the dealer, with a card waiting at its lip.
  this.shoe.position.set(SHOE[0],TOP,SHOE[2]);this.shoe.rotation.y=-.5;this.shoe.add(model(b=>{b.add(box(.22,.15,.4,.02),'#241d2c',{at:[0,.075,-.02],kind:'gloss',jitter:.03});b.add(box(.2,.012,.3,.004),'#d8b15e',{at:[0,.152,-.05],kind:'metal'});b.add(box(.19,.11,.02,.004),'#3c3148',{at:[0,.07,.185],rot:[-.5,0,0],kind:'gloss'});}));const lip=new CardMesh();lip.position.set(0,.052,.225);lip.rotation.set(1.02,Math.PI,0);this.shoe.add(lip);this.add(this.shoe);
  this.print();
  this.dealer=new Character({...lookFor('The House','#2b2734'),style:7,outfit:3,extra:0,legs:'#23222c',shoes:'#1d1c24',height:1.04,hair:'#241a17',beard:1,glasses:0});this.dealer.place([0,0,BACK-.36],0);this.dealer.set('stand');this.dealer.rest={l:[.24,.8,.33],r:[-.24,.8,.33]};this.dealer.gaze=()=>{const id=this.watch;return id?this.t.stage.above(id)?.setY(1.15):new THREE.Vector3(0,TOP,.4);};this.add(this.dealer);
  this.dealer.torso.add(model(b=>{// Waistcoat and bow tie: nobody mistakes them for a player.
   b.add(box(.1,.034,.03,.008),'#8f2438',{at:[0,.415,.118],kind:'gloss'});}));
  this.dealerTag.position.set(0,TOP+.05,0);this.zoneTag.rotation.x=-1.1;this.zoneTag.position.set(0,.03,.0);const felt=new THREE.Mesh(new THREE.CircleGeometry(.105,28),new THREE.MeshBasicMaterial({color:'#fff0c8',transparent:true,opacity:.15,depthWrite:false}));felt.rotation.x=-Math.PI/2;felt.position.y=.002;const ring=halo(.105,'#ffe0a0');ring.position.y=.003;const reach=new THREE.Mesh(new THREE.PlaneGeometry(1.02,.7),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));reach.rotation.x=-Math.PI/2;reach.position.set(-.27,.001,-.02);this.zone.add(reach,felt,ring,this.zoneTag);this.zone.visible=false;
  this.hit.rotation.x=-Math.PI/2;this.hit.visible=false;this.turn.visible=false;this.add(this.dealerTag,this.zone,this.hit,this.turn);
  const touch={enabled:()=>this.can(),grab:(_h:unknown,ev:PointerEvent)=>this.touch(ev,false),cursor:'pointer'};this.zone.userData.pick={...touch,tip:'Tap to hit, sweep sideways to stand',hover:(on:boolean)=>{(felt.material as THREE.MeshBasicMaterial).opacity=on?.36:.15;}};this.hit.userData.pick={...touch,tip:'Your options',grab:(_h:unknown,ev:PointerEvent)=>this.touch(ev,true)};
  this.bank=new Bank(this.t,{home:[.42,TOP,.7],pile:[-.33,TOP,.5],tag:[-.26,.03,.01],enabled:()=>this.betting(),cash:()=>this.purse,room:v=>{const max=this.r.rules.blackjackMax-this.bank.pushed;if(max<=0)this.t.hud.toast(`${this.r.rules.blackjackMax} is the most you can bet here.`);return Math.min(v,max);},amounts:()=>[this.purse,this.r.rules.blackjackMin],label:n=>String(n),changed:()=>this.controls(),shove:()=>{const n=Math.min(this.purse,this.r.rules.blackjackMax);this.bank.add1(n-this.bank.pushed);this.bet();},shoveText:'bet the maximum'});this.add(this.bank);
  if(!this.live)this.preview();
 }
 /** The house rules, printed on the felt in an arc. */
 private print(){const text='BLACKJACK PAYS 3 TO 2',small=`DEALER ${this.r?.rules.blackjackHitSoft17?'HITS SOFT 17':'STANDS ON 17'}`,tex=canvas(1400,700,(c,w)=>{const arc=(t:string,rad:number,size:number,gap:number,color:string)=>{c.font=`800 ${size}px ${FONT}`;c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';const total=[...t].reduce((n,k)=>n+c.measureText(k).width+gap,0);let a=total/rad/2;for(const k of t){const kw=(c.measureText(k).width+gap)/rad;a-=kw/2;c.save();c.translate(w/2-Math.sin(a)*rad,-420+Math.cos(a)*rad);c.rotate(a);c.fillText(k,0,0);c.restore();a-=kw/2;}};arc(text,900,66,10,'rgba(255,221,150,.82)');arc(small,985,34,8,'rgba(255,236,205,.55)');c.strokeStyle='rgba(255,221,150,.4)';c.lineWidth=4;for(const rad of[845,1024]){c.beginPath();c.arc(w/2,-420,rad,Math.PI*.29,Math.PI*.71);c.stroke();}});tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;this.sign?.removeFromParent();const m=this.sign=new THREE.Mesh(new THREE.PlaneGeometry(1.5,.75),new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,color:'#d8d2c8'}));m.rotation.x=-Math.PI/2;m.position.set(0,TOP-.0015,.13);m.renderOrder=1;this.add(m);}
 private preview(){const c=(rank:number,suit:Card['suit']):Card=>({id:suit+rank,rank,suit}),lay=(card:Card|undefined,x:number,z:number,a:number,s=1.2,k=0)=>{const m=new CardMesh(card);m.position.set(x,TOP+.003+k*CT,z);m.rotation.set(...flat(a,!!card));m.scale.setScalar(s);this.add(m);};lay(c(13,'♥'),-.11,-.22,0,1.35);lay(undefined,.11,-.22,0,1.35);
  for(const [a,x,y] of[[-1,c(9,'♣'),c(2,'♦')],[-.36,c(1,'♠'),c(11,'♥')],[.36,c(8,'♦'),c(8,'♠')],[1,c(10,'♣'),c(6,'♥')]] as const){const px=Math.sin(a)*.78,pz=CZ+Math.cos(a)*.78;lay(x,px,pz,a*.6);lay(y,px+.06,pz+.045,a*.6,1.2,1);const s=new ChipStack();s.set(Math.round(60+a*35));s.position.set(Math.sin(a)*1.02,TOP,CZ+Math.cos(a)*1.02);this.add(s);}}
 // --- state helpers ----------------------------------------------------------------------
 private get b():State{return this.r.blackjack!;}
 private seat(id?:string){return this.r.blackjack?.seats.find(s=>s.id===id);}
 private get settled(){return this.t.e.now>=this.readyAt;}
 /** Whole chips only: a 3 to 2 payout can leave you with half a chip that cannot be bet. */
 private get purse(){return Math.floor(this.me?.cash??0);}
 private betting(){const s=this.seat(this.id);return this.live&&this.r.phase==='playing'&&this.b.phase==='betting'&&s?.status==='betting'&&!!this.me;}
 private can(){const s=this.seat(this.id);return this.live&&this.r.phase==='playing'&&this.b.phase==='playing'&&this.myTurn&&s?.status==='playing'&&this.r.busyUntil<=this.t.net.now()&&this.settled;}
 private options(){const s=this.seat(this.id);return s&&this.can()?blackjackOptions(s,this.me?.cash??0):{double:false,split:false};}
 // --- your moves ------------------------------------------------------------------------
 private bet(){const n=this.bank.pushed;if(this.betting()&&n>=this.r.rules.blackjackMin){this.last=n;this.act('bjBet',{bet:n});}}
 private do(move:'bjHit'|'bjStand'|'bjDouble'|'bjSplit'){if(!this.can())return;const o=this.options();if(move==='bjDouble'&&!o.double||move==='bjSplit'&&!o.split)return;this.act(move);}
 /** Tap the felt for a card, sweep a flat hand over it to stand. */
 private touch(ev:PointerEvent,cards:boolean):Drag{const x=ev.clientX,y=ev.clientY;let far=0;return{move:e=>{far=Math.max(far,Math.abs(e.clientX-x));this.t.hud.hint(far>70?'Let go to stand':undefined);},up:e=>{if(far>70){this.do('bjStand');return;}if(cards&&Math.hypot(e.clientX-x,e.clientY-y)<16)this.menu();else if(!cards&&far<24)this.do('bjHit');else this.controls();}};}
 private menu(){const o=this.options(),h=this.seat(this.id)?.hands[this.seat(this.id)!.activeHand];if(!h)return;const items:RadialItem[]=[{label:'Hit',icon:'plus',onClick:()=>this.do('bjHit')},{label:'Stand',icon:'check',onClick:()=>this.do('bjStand')}];if(o.double)items.push({label:'Double',icon:'chip',note:`${h.bet} more`,onClick:()=>this.do('bjDouble')});if(o.split)items.push({label:'Split',icon:'cards',onClick:()=>this.do('bjSplit')});this.t.hud.radial(()=>new THREE.Vector3(...this.handAt(this.id,this.seat(this.id)!.activeHand)),items,{title:this.sum(h),onClose:()=>{this.asked='';}});this.asked=this.moment;}
 /** Changes whenever the choices in an open menu would be out of date. */
 private get moment(){const s=this.seat(this.id);return[this.r.blackjack?.phase,this.current?.id,s?.activeHand,s?.hands[s.activeHand]?.cards.length].join();}
 key(e:KeyboardEvent){if(e.key==='Backspace'&&this.betting()&&this.bank.count){this.bank.back();return true;}if(e.key===' '&&this.can()){this.do('bjHit');return true;}}
 // --- places on the felt ------------------------------------------------------------------
 private split(id:string){return(this.seat(id)?.hands.length??0)>1;}
 private handAt(id:string,h:number):V3{const off=this.split(id)?(h?1:-1)*(id===this.id?.2:.16):0;return id===this.id?[off,TOP,this.split(id)?.17:.12]:this.at(id,.6,off);}
 private betAt(id:string,h=0):V3{const off=this.split(id)?(h?1:-1)*.12:0;return id===this.id?[-.33+(this.split(id)?(h?.1:-.1):0),TOP,.5]:this.at(id,.31,off-.1);}
 private home(id:string):V3{return id===this.id?[.52,TOP,.7]:this.at(id,.16,.2);}
 private hand(id:string,h:number){const key=id+':'+h;let x=this.hands.get(key);if(!x){const ring=new THREE.Mesh(new THREE.RingGeometry(.094,.103,36),new THREE.MeshBasicMaterial({color:'#ffdd96',transparent:true,opacity:.7,depthWrite:false}));ring.rotation.x=-Math.PI/2;x={ring,chips:new ChipStack(22,7),stake:new Tag(.15,.052,'rgba(18,22,34,.6)','#ffe7b0'),total:new Tag(.2,.062),won:new Tag(.4,.07,'#2f9b63'),lost:new Tag(.3,.07,'rgba(150,40,55,.92)'),bet:0};this.hands.set(key,x);this.add(ring,x.chips,x.stake,x.total,x.won,x.lost);}
  const b=this.betAt(id,h),c=this.handAt(id,h),mine=id===this.id;x.ring.position.set(b[0],TOP+.0015,b[2]);x.chips.position.set(...b);if(mine)x.stake.position.set(b[0]+(this.split(id)?0:-.18),TOP+.02,b[2]+(this.split(id)?-.13:.01));else{const a=this.angleOf(id);x.stake.position.set(b[0]+Math.sin(a)*.13,TOP+.02,b[2]+Math.cos(a)*.13);}const over=c[2]-.165,wide=.17+.05*Math.min(5,this.seat(id)?.hands[h]?.cards.length??2);const out=mine?0:Math.abs(this.angleOf(id))>.9?Math.sign(this.angleOf(id))*.09:.03;const wideOpen=mine&&!this.split(id);x.total.position.set(wideOpen?c[0]-wide:c[0]+out,TOP+.03,wideOpen?c[2]+.02:over);x.won.position.set(c[0]+out,TOP+.05,wideOpen?c[2]-.17:over-.075);x.lost.position.copy(x.won.position);return x;}
 private sum(h:BlackjackHand|undefined){if(!h?.cards.length)return'';const t=blackjackTotal(h.cards);return h.status==='natural'?'Blackjack':t.soft&&t.total<21?`${t.total-10} or ${t.total}`:String(t.total);}
 private toss(from:V3,to:V3,amount:number,delay=0,done?:()=>void){const list=chipsFor(amount,8),{e,sfx}=this.t;if(!list.length){done?.();return;}e.after(delay,()=>sfx.play(list.length>2?'chips':'chip'));list.forEach((c,i)=>{const m=chip(c);m.position.set(from[0]+jitter(.04),TOP+.02+i*.009,from[2]+jitter(.04));m.visible=false;this.add(m);e.after(delay+i*30,()=>{m.visible=true;});fly(e,m,[to[0]+jitter(.03),TOP+.01+i*.009,to[2]+jitter(.03)],[0,Math.random()*TAU,0],{ms:390,delay:delay+i*30,lift:.12,done:()=>{m.removeFromParent();if(i===list.length-1)done?.();}});});}
 private say(text:string,ms=2200){this.speech?.();const wrap=document.createElement('div'),b=document.createElement('div');wrap.className='bubble-wrap';b.className='bubble tone-main';b.textContent=text;wrap.append(b);const at=new THREE.Vector3(.32,1.72,BACK-.36),off=this.t.hud.anchor(wrap,()=>at,0),end=()=>{off();if(this.speech===end)this.speech=undefined;};this.speech=end;this.t.e.after(ms,()=>{if(this.speech===end)end();});}
 // --- keeping up with the server ------------------------------------------------------------
 /** Compare the felt with what the server says is on it, and move only what differs. */
 private lay(r:View){
  const b=this.b,{e,sfx}=this.t,want=new Map<string,Omit<Placed,'mesh'>&{order:number;dealer?:boolean}>(),active=b.seats.filter(s=>s.hands.length),n=active.length,small=r.players.length>5;
  active.forEach((s,k)=>{const yaw=s.id===this.id?0:this.angleOf(s.id)*.55,cs=Math.cos(yaw),sn=Math.sin(yaw);s.hands.forEach((h,hi)=>{const c=this.handAt(s.id,hi),mine=s.id===this.id,sc=mine?1.42:small?1.02:1.18,m=h.cards.length,gx=(mine?s.hands.length>1?.066*(m>3?3/m:1):.078:.056)*(m>5?5/m:1),gz=mine?.018:.03;h.cards.forEach((card,i)=>{const x=(i-(m-1)/2)*gx,z=(i-(m-1)/2)*gz;want.set(card.id,{card,to:[c[0]+x*cs+z*sn,TOP+.003+i*CT*1.4,c[2]-x*sn+z*cs],yaw:-yaw,up:true,s:sc,order:i*(n+1)+k});});});});
  const count=b.dealer.length;b.dealer.forEach((card,i)=>{const gap=count>5?.9/count:.205;want.set(card?.id??HOLE,{card:card??undefined,to:[(i-(count-1)/2)*gap,TOP+.003+(gap<.2?i*CT*1.4:0),-.235],yaw:0,up:!!card,s:1.38,order:i*(n+1)+n,dealer:true});});
  const animate=this.seen;let ready=0,delay=0;
  // The hole card is the same piece of paper before and after it is turned.
  const hole=this.cards.get(HOLE),turned=b.dealer[1];if(hole&&turned&&!this.cards.has(turned.id)){this.cards.delete(HOLE);hole.mesh.set(turned);hole.card=turned;this.cards.set(turned.id,hole);}
  for(const [id,c] of this.cards)if(!want.has(id)){this.cards.delete(id);if(!animate){c.mesh.removeFromParent();continue;}const i=delay++%14;fly(e,c.mesh,[DISCARD[0],TOP+.01+i*CT,DISCARD[2]],flat(jitter(.2),false),{ms:430,delay:i*22,lift:.1,done:()=>{c.mesh.removeFromParent();}});if(!i)sfx.play('slide');}
  const fresh=[...want].filter(([id])=>!this.cards.has(id)).sort((x,y)=>x[1].order-y[1].order),flip=!!hole&&!!turned;let own=0;const yours=fresh.filter(([,w])=>!w.dealer).length;
  for(const [id,w] of want){const c=this.cards.get(id);if(!c)continue;const moved=Math.hypot(c.to[0]-w.to[0],c.to[2]-w.to[2])>.002||c.up!==w.up||c.s!==w.s;if(!moved){Object.assign(c,{to:w.to});continue;}const turnUp=w.up&&!c.up;Object.assign(c,{to:w.to,yaw:w.yaw,up:w.up,s:w.s});if(!animate){this.put(c);continue;}const wait=turnUp&&yours?620:turnUp?180:0;fly(e,c.mesh,w.to,flat(w.yaw,w.up),{ms:turnUp?520:260,delay:wait,lift:turnUp?.16:.01,done:turnUp?()=>sfx.play('flip'):undefined});if(turnUp){e.after(Math.max(0,wait-150),()=>void this.dealer.play('placeCard'));ready=Math.max(ready,wait+560);}}
  for(const [id,w] of fresh){const mesh=new CardMesh(w.card),c:Placed={mesh,...w};this.cards.set(id,c);this.add(mesh);if(!animate){this.put(c);continue;}
   const at=this.dealing?w.order*blackjackMotion.interval:w.dealer?(flip?(yours?1250:780):120):own++*blackjackMotion.interval;mesh.position.set(SHOE[0]-.12,SHOE[1],SHOE[2]+.12);mesh.rotation.set(...flat(-.6,false));mesh.scale.setScalar(1.1);mesh.visible=false;e.after(at,()=>{mesh.visible=true;});fly(e,mesh,w.to,flat(w.yaw,w.up),{ms:blackjackMotion.slide,delay:at,lift:.14,done:()=>sfx.play(w.up?'flip':'card')});e.tween(blackjackMotion.slide,t=>mesh.scale.setScalar(lerp(1.1,w.s,t)),{delay:at});ready=Math.max(ready,at+blackjackMotion.slide+40);}
  if(this.dealing&&fresh.length){for(let i=0;i<4;i++)e.after(i*fresh.length*blackjackMotion.interval/4,()=>void this.dealer.play('placeCard'));}else if(fresh.length&&animate)void this.dealer.play('placeCard');
  this.dealing=false;if(ready)this.readyAt=Math.max(this.readyAt,e.now+ready);
 }
 private put(c:Placed){c.mesh.position.set(...c.to);c.mesh.rotation.set(...flat(c.yaw,c.up));c.mesh.scale.setScalar(c.s);}
 sync(r:View){
  if(!this.live||!r.blackjack)return;const {e}=this.t;this.camKey=this.t.e.portrait&&r.blackjack.phase!=='betting'?'cards':'';if(this.asked&&this.asked!==this.moment)this.t.hud.closeRadial();this.lay(r);this.seen=true;
  if(this.settled)this.finish(r);else{this.controls();const at=this.readyAt;e.after(at-e.now+20,()=>{if(this.readyAt===at&&this.t.net.room?.blackjack)this.finish(this.r);});}
  if(r.busyUntil>this.t.net.now()&&this.waited!==r.busyUntil){this.waited=r.busyUntil;e.after(r.busyUntil-this.t.net.now()+40,()=>{if(this.t.net.room?.blackjack)this.controls();});}
 }
 /** Everything that waits until the cards lie still: totals, bets, results, pay. */
 private finish(r:View){
  const b=this.b,done=b.phase==='result',live=new Set<string>(),pay=done&&this.paidRound!==b.round&&this.paidRound!==0;if(done&&!pay&&!this.paidRound)this.paidRound=b.round;
  for(const s of b.seats){const list=s.hands.length?s.hands:[undefined],who=this.player(s.id);
   list.forEach((h,i)=>{const key=s.id+':'+i;live.add(key);const x=this.hand(s.id,i),bet=h?h.bet:s.openingBet;if(!pay&&!(done&&this.paidRound===b.round)&&x.bet!==bet){x.bet=bet;x.chips.set(bet);}x.ring.visible=s.status!=='sitout'||bet>0;x.stake.show(bet&&!done?String(bet):undefined);const sum=this.sum(h);x.total.show(sum||undefined);
    const back=h?.returned??0,out=done?h?.outcome:undefined,win=h&&out?back-h.bet:0;x.won.show(out&&win>=0?win?`${/^Blackjack/.test(out)?'Blackjack':'Win'} +${win}`:'Push':undefined);x.lost.show(out&&win<0?`${/^Dealer/.test(out)?'Lose':out} −${-win}`:undefined);
    if(!pay||!h)return;const at=this.betAt(s.id,i),home=this.home(s.id),n=h.bet;
    if(win<0){x.bet=0;x.chips.set(0);this.toss(at,TRAY,n,250);}
    else{if(win)this.toss(TRAY,[at[0]+.09,0,at[2]],win,450);this.t.e.after(win?1500:700,()=>{x.bet=0;x.chips.set(0);this.toss(at,home,n+win,0,()=>this.stock(r));});}});
   if(pay&&s.hands.length&&who){const gain=s.hands.reduce((t,h)=>t+(h.returned??0)-h.bet,0),c=this.char(s.id);void c?.play(gain>0?'cheer':gain<0?(Math.random()<.5?'facepalm':'shrug'):'nodAlong');c?.express(gain>0?1:gain<0?-.8:.2,.2,3);if(s.id===this.id){this.t.sfx.play(gain>0?'correct':gain<0?'wrong':'coin');if(gain>0)this.t.fx.confetti([0,TOP+.1,.3],40);}}}
  for(const [k,x] of this.hands)if(!live.has(k)){for(const o of[x.ring,x.chips,x.stake,x.total,x.won,x.lost])o.removeFromParent();this.hands.delete(k);}
  if(pay){this.paidRound=b.round;const d=blackjackTotal(b.dealer.filter((c):c is Card=>!!c)).total,any=b.seats.some(s=>s.hands.length);if(any){void this.dealer.play('rake');this.say(d>21?`Dealer busts with ${d}`:d===21&&b.dealer.length===2?'Dealer has blackjack':`Dealer has ${d}`,3200);}}
  const up=b.dealer.filter((c):c is Card=>!!c),t=blackjackTotal(up);this.dealerTag.show(up.length?b.dealer.length>up.length?String(t.total):t.total>21?`${t.total} · bust`:t.total===21&&up.length===2?'Blackjack':t.soft&&t.total<17?`${t.total-10} or ${t.total}`:String(t.total):undefined);this.dealerTag.position.set(0,TOP+.05,-.375);
  if(b.phase==='betting'&&!this.paidRound)this.paidRound=-1;if(!pay)this.stock(r);
  if(b.phase!=='betting'||this.seat(this.id)?.status!=='betting')this.bank.clearPush();this.controls();
 }
 private stock(r:View){for(const p of r.players)if(p.id!==this.id){let s=this.stacks.get(p.id);if(!s){s=new ChipStack(24,8);this.stacks.set(p.id,s);this.add(s);}s.position.set(...this.home(p.id));s.set(this.player(p.id)?.cash??0);}for(const [id,s] of this.stacks)if(!r.players.some(p=>p.id===id)){s.removeFromParent();this.stacks.delete(id);}this.bank.stock();}
 private controls(){
  const r=this.r,b=r?.blackjack,{hud}=this.t;if(!b)return;const s=this.seat(this.id),can=this.can(),bet=this.betting(),n=this.bank.pushed,min=r.rules.blackjackMin,cur=b.phase==='playing'?this.current:undefined,total=r.rules.blackjackSeconds;this.bank.wake();
  this.watch=cur?.id;this.turn.visible=!!cur&&cur.id!==this.id&&this.settled;if(cur&&this.turn.visible){const at=this.betAt(cur.id,this.seat(cur.id)?.activeHand);this.turn.position.set(at[0],TOP+.002,at[2]);}
  const h=s?.hands[s.activeHand];this.zone.visible=can;this.hit.visible=can;if(can&&s){const at=this.handAt(this.id,s.activeHand);this.zone.position.set(.3,TOP,.37);this.zoneTag.show('Hit');this.hit.position.set(at[0],TOP+.02,at[2]);this.hit.scale.set(.34,.36,1);}
  for(const [k,x] of this.hands){const active=b.phase==='playing'&&cur&&k===cur.id+':'+(this.seat(cur.id)?.activeHand??0);(x.ring.material as THREE.MeshBasicMaterial).opacity=active?1:.55;}
  if(r.phase!=='playing')return;const sub=`Hand ${b.round} of ${r.rules.blackjackRounds}`;
  if(b.phase==='betting'){const waiting=b.seats.filter(x=>x.status==='betting').length;hud.status({title:bet?'Place your bet':'Bets are open',sub:bet?`${sub} · ${min} to ${r.rules.blackjackMax}`:`${sub} · waiting for ${waiting}`,ends:b.ends,total,tone:bet?'main':'plain'});
   if(!bet){hud.actions([]);hud.hint(r.spectating||!s?undefined:s.status==='sitout'?(this.me?.cash??0)<min?'You are out of chips':'You sit this one out':'Your bet is in');return;}
   const again=Math.min(this.last,this.purse,r.rules.blackjackMax),list:ActionButton[]=[];if(n)list.push({id:'bet',label:n<min?`${min-n} more to bet`:`Bet ${n}`,icon:'chip',tone:n<min?'plain':'main',disabled:n<min,key:'Enter',onClick:()=>this.bet()},{id:'back',label:'Take back',icon:'undo',key:'Backspace',onClick:()=>{this.bank.clearPush();this.t.sfx.play('chips',{gain:.6});this.bank.stock();this.controls();}});
   else list.push({id:'min',label:again>min?`Same again, ${again}`:`Bet ${min}`,icon:'chip',tone:'main',key:'Enter',onClick:()=>{this.bank.add1(again>min?again:min);this.bet();}});
   list.push({id:'out',label:'Sit out',icon:'close',onClick:()=>this.act('bjSitOut')});hud.actions(list);hud.hint(n?'Tap the pile to take a chip back':b.round<3?'Tap your chips to push them onto your circle':undefined);return;}
  if(b.phase==='playing'){const mine=cur?.id===this.id;if(!this.settled||r.busyUntil>this.t.net.now()&&!h){hud.status({title:'The dealer deals',sub});hud.actions([]);hud.hint();return;}
   hud.status({title:mine?`You have ${this.sum(h)}`:cur?`${this.name(cur.id)} is deciding`:'The dealer checks',sub:mine&&s!.hands.length>1?`${sub} · hand ${s!.activeHand+1} of ${s!.hands.length}`:sub,ends:cur?b.ends:undefined,total,tone:mine?'main':'plain'});
   if(!can){hud.actions([]);hud.hint(s?.status==='done'&&h?h.status==='bust'?'Bust. Wait for the next hand':h.status==='natural'?'Blackjack!':`You stand on ${this.sum(h)}`:undefined);return;}
   const o=this.options(),list:ActionButton[]=[{id:'hit',label:'Hit',icon:'plus',tone:'main',key:'h',onClick:()=>this.do('bjHit')},{id:'stand',label:'Stand',icon:'check',key:'s',onClick:()=>this.do('bjStand')}];if(o.double)list.push({id:'double',label:`Double ${h!.bet*2}`,icon:'chip',tone:'warm',key:'d',onClick:()=>this.do('bjDouble')});if(o.split)list.push({id:'split',label:'Split',icon:'cards',tone:'warm',key:'p',onClick:()=>this.do('bjSplit')});hud.actions(list);hud.hint(b.round<3?'Tap the table to hit, sweep across it to stand':undefined);return;}
  hud.actions([]);if(b.phase==='dealer'||!this.settled){hud.status({title:'Dealer plays',sub});hud.hint();return;}
  const gain=s?.hands.length?s.hands.reduce((t,x)=>t+(x.returned??0)-x.bet,0):undefined;hud.status({title:gain===undefined?'Hand over':gain>0?`You win ${gain}`:gain<0?`You lose ${-gain}`:'Push, your bet comes back',sub:b.round<r.rules.blackjackRounds?'Next hand soon':'That was the last hand',ends:b.ends||undefined,total:5,tone:gain?gain>0?'good':'bad':'plain'});hud.hint();
 }
 event(ev:GameEvent){
  const id=ev.actor,{sfx,hud,e}=this.t,d=ev.data as any,b=this.r.blackjack;if(!b)return;
  if(ev.kind==='bjBetting'){this.seen=true;e.after(500,()=>{if(this.r?.blackjack?.phase==='betting')this.say(this.b.round===this.r.rules.blackjackRounds?'Last hand. Bets, please':'Place your bets',2600);});}
  if(ev.kind==='bjShuffle'){this.seen=true;sfx.play('shuffle');const y=this.shoe.rotation.y;e.tween(700,t=>{this.shoe.rotation.y=y+Math.sin(t*Math.PI*6)*.06*(1-t);},{done:()=>{this.shoe.rotation.y=y;}});if(b.round>1)this.say('New shoe',1600);}
  if(ev.kind==='bjBet'&&id){const n=this.seat(id)?.openingBet||this.seat(id)?.hands[0]?.bet||0,x=this.hand(id,0);void this.char(id)?.play('pushChips');x.bet=n;x.stake.show(String(n));if(id===this.id&&this.bank.count){this.bank.clearPush();x.chips.set(n);sfx.play('chips');}else{x.chips.set(0);this.toss(this.home(id),this.betAt(id),n,0,()=>x.chips.set(n));}if(id!==this.id)hud.say(id,`${n}`,{ms:1300});}
  if(ev.kind==='bjDeal'){this.seen=true;this.dealing=true;}
  if(ev.kind==='bjHit'&&id){const s=this.seat(id),h=s?.hands[Number(d.hand)||0],x=this.hand(id,Number(d.hand)||0),more=h?h.bet-x.bet:0;void this.char(id)?.play('tap');if(more>0){const base=x.bet;this.toss(this.home(id),this.betAt(id,Number(d.hand)||0),more,0,()=>x.chips.set(base+more));x.bet=h!.bet;}if(id!==this.id)hud.say(id,more>0?'Double':'Hit',{ms:1200,tone:more>0?'warm':'plain'});if(h?.status==='bust')e.after(760,()=>{hud.say(id,`Bust, ${blackjackTotal(h.cards).total}`,{tone:'bad',ms:1700});this.char(id)?.express(-1,.6,2.5);sfx.play('wrong',{gain:.5});});}
  if(ev.kind==='bjStand'&&id){void this.char(id)?.play('waveOff');if(id!==this.id)hud.say(id,'Stand',{ms:1200});sfx.play('slide',{gain:.5});}
  if(ev.kind==='bjSplit'&&id){void this.char(id)?.play('pushChips');hud.say(id,'Split',{ms:1500,tone:'warm'});const n=this.seat(id)?.hands[1]?.bet??0,x=this.hand(id,1);x.bet=n;this.toss(this.home(id),this.betAt(id,1),n,0,()=>x.chips.set(n));}
  if(ev.kind==='bjForfeit'&&id)hud.say(id,'Leaves the hand',{ms:1500});
 }
 frame(dt:number,t:number){this.dealer.update(dt,t);this.bank.tick(dt);this.names(!!this.camKey&&this.group.visible&&this.t.e.portrait&&this.r?.phase==='playing');}
 private near=false;
 /** Up close on a phone the neighbours are out of frame and their names would stick to the edge, over their own cards. */
 private names(near:boolean){const {hud}=this.t;if(!near&&!this.near)return;this.near=near;for(const id of hud.plateIds())if(id!==this.id)hud.hidePlate(id,near&&!hud.plateVideo(id)?.firstChild);}
 close(){this.names(false);this.speech?.();this.bank.close();super.close();}
 winding(){return Math.max(0,this.readyAt-this.t.e.now)+1200;}
 isTurn(p:PublicPlayer){const b=this.r.blackjack;return b?.phase==='playing'?this.current?.id===p.id:b?.phase==='betting'&&this.seat(p.id)?.status==='betting';}
 badge(p:PublicPlayer){return String(p.cash);}
 mark(p:PublicPlayer){const s=this.seat(p.id);return s?.status==='sitout'?'Sitting out':undefined;}
}
