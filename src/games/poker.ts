import * as THREE from 'three';
import type {Card,GameEvent,PublicPlayer,View} from '../../shared/types';
import {compareHands,evaluateHand,handLabel,type PokerView as State} from '../../shared/poker';
import {CardMesh,CT,flat,fly} from '../core/cards';
import {box,cyl,ease,Label,model,torus,type V3} from '../core/kit';
import {chip,chipsFor,ChipStack,halo,slabTable} from '../core/props';
import type {ActionButton,Shot,Spot} from './base';
import {CardView,TOP} from './cardbase';
import {Bank,Tag} from './chips';
import {jitter} from './tabletop';

const W=2.7,D=1.64,R=D/2,STRAIGHT=W-D,SEAT=.36,BIG=1.38;
const POT:V3=[-.07,TOP,.085],DECK:V3=[.72,TOP,-.15],MUCK:V3=[-.72,TOP,-.15];
const streets:Record<string,string>={preflop:'Before the flop',flop:'Flop',turn:'Turn',river:'River',handEnd:'Showdown'};
/** Point and outward normal on the rim, evenly spaced along its length so nobody is squeezed. */
function rim(t:number){const L=STRAIGHT*2+Math.PI*2*R,h=STRAIGHT/2;let d=((t%1)+1)%1*L;const arc=(cx:number,a:number)=>({x:cx+Math.sin(a)*R,z:Math.cos(a)*R,nx:Math.sin(a),nz:Math.cos(a)});
 if(d<=h)return{x:d,z:R,nx:0,nz:1};d-=h;if(d<=Math.PI*R)return arc(h,d/R);d-=Math.PI*R;if(d<=STRAIGHT)return{x:h-d,z:-R,nx:0,nz:-1};d-=STRAIGHT;if(d<=Math.PI*R)return arc(-h,Math.PI+d/R);d-=Math.PI*R;return{x:-h+d,z:R,nx:0,nz:1};}
interface Bet{g:THREE.Group;chips:ChipStack;tag:Tag;shown:number}
/** No-limit hold'em with chips you actually push. */
export class PokerView extends CardView{
 private bets=new Map<string,Bet>();private stacks=new Map<string,ChipStack>();private board:CardMesh[]=[];private laid=new Map<string,CardMesh[]>();private folded=new Set<string>();private pot=new ChipStack(56,8);private potTag=new Tag(.3,.07);private sideTag=new Tag(.5,.05);private button=new THREE.Group();private buttonAt='';private bank!:Bank;private pad=new THREE.Group();private padLabel?:Label;private padHalo=halo(.1,'#ffe0a0');private turnRing=halo(.17,'#ffd98a');private cursor=0;private settling=false;private hand0=0;private streetKey='';private waited=0;private gone=false;
 protected felt(){return'#2c6a52';}
 spot(i:number,n:number,_p:PublicPlayer):Spot{const k=this.ringIndex(i,n),p=rim(k/n),d=SEAT+(k||!this.live?0:.1);return{at:[p.x+p.nx*d,0,p.z+p.nz*d],yaw:Math.atan2(-p.nx,-p.nz),pose:'sit'};}
 shot():Shot{return this.t.e.portrait?{pos:[0,5.3,3.68],look:[0,.7,.8],fov:52}:{pos:[0,2.8,2.44],look:[0,.7,-.22],fov:46};}
 wide():Shot{return{pos:[0,4.4,3.4],look:[0,.6,0],fov:41};}
 portrait():Shot{return{pos:[1.75,2.15,2.75],look:[0,.66,.02],fov:33};}
 before(id:string,d=.3,side=0):V3{const s=this.t.stage.spot(id);if(!s)return[0,TOP,0];const fx=Math.sin(s.yaw),fz=Math.cos(s.yaw);return[s.at[0]+fx*(SEAT+d)-fz*side,TOP,s.at[2]+fz*(SEAT+d)+fx*side];}
 private slot(i:number):V3{return[(i-2)*.2,TOP+.003,-.15];}
 build(){
  this.add(slabTable(W,D,this.t.world.palette,{felt:this.felt(),round:R-.001}));
  this.add(model(b=>{// Betting line, five card places and a padded rail.
   for(const s of[-1,1]){b.add(box(STRAIGHT,.004,.007,.001),'#e6bd6e',{at:[0,TOP-.004,s*(R-.27)],kind:'metal'});b.add(torus(R-.27,.0035,4,30,Math.PI),'#e6bd6e',{at:[s*STRAIGHT/2,TOP-.004,0],rot:[Math.PI/2,0,s>0?-Math.PI/2:Math.PI/2],kind:'metal',scale:[1,1,.6]});
    b.add(torus(R-.03,.03,7,34,Math.PI),'#3a2620',{at:[s*STRAIGHT/2,TOP-.002,0],rot:[Math.PI/2,0,s>0?-Math.PI/2:Math.PI/2],kind:'gloss',jitter:.04});const bar=new THREE.CylinderGeometry(.03,.03,STRAIGHT,7);b.add(bar,'#3a2620',{at:[0,TOP-.002,s*(R-.03)],rot:[0,0,Math.PI/2],kind:'gloss',jitter:.04});}
   for(let i=0;i<5;i++){const [x,,z]=this.slot(i);b.add(box(.186,.003,.258,.001),'#3a7d62',{at:[x,TOP-.0035,z]});}
   b.add(box(.19,.003,.26,.001),'#255a45',{at:[DECK[0],TOP-.0035,DECK[2]]});b.add(box(.19,.003,.26,.001),'#255a45',{at:[MUCK[0],TOP-.0035,MUCK[2]]});}));
  for(let i=0;i<14;i++){const c=new CardMesh();c.position.set(DECK[0],TOP+(i+1)*CT,DECK[2]);c.rotation.set(...flat(jitter(.03),false));c.scale.setScalar(1.2);c.castShadow=i>11;this.add(c);}
  this.pot.position.set(...POT);this.pot.scale.setScalar(1.35);this.potTag.position.set(.17,TOP+.03,POT[2]);this.sideTag.position.set(.42,TOP+.03,POT[2]);this.add(this.pot,this.potTag,this.sideTag);
  this.button.add(model(b=>{b.add(cyl(.05,.05,.016,22,.004),'#f6f1e6',{at:[0,.008,0],kind:'gloss',jitter:.01});b.add(torus(.044,.003,4,22),'#c79a55',{at:[0,.0165,0],rot:[Math.PI/2,0,0],kind:'metal'});}));const d=new Label('D',{width:.07,height:.07,size:.056,weight:850,color:'#28304a',px:900});d.rotation.x=-Math.PI/2;d.position.y=.0178;this.button.add(d);this.button.position.set(.45,TOP,-.5);this.add(this.button);
  this.turnRing.visible=false;this.add(this.turnRing);
  // Your own corner of the table: chips to push, a patch to knock on.
  this.bank=new Bank(this.t,{home:this.mineAt(.17,.42),pile:this.mineAt(.42,-.25),enabled:()=>this.can(),cash:()=>this.me&&this.seat(this.id)?this.cash:0,room:v=>{if(!this.canRaise&&this.pushed+v>this.owed){this.t.hud.toast('The betting was not reopened. Call or fold.');return 0;}return v;},amounts:()=>[this.cash,this.r.rules.pokerBigBlind,this.r.rules.pokerSmallBlind,this.g.currentBet],label:n=>n>=this.cash?'All in':String((this.seat(this.id)?.bet??0)+n),changed:()=>this.controls(),shove:()=>this.allIn()});
  this.pad.position.set(...this.mineAt(.31,-.46));const felt=new THREE.Mesh(new THREE.CircleGeometry(.1,26),new THREE.MeshBasicMaterial({color:'#fff0c8',transparent:true,opacity:.13,depthWrite:false}));felt.rotation.x=-Math.PI/2;felt.position.y=.002;this.padHalo.position.y=.003;this.padLabel=new Label('',{width:.19,height:.12,size:.05,weight:780,color:'#fff',px:760,shadow:'rgba(0,0,0,.6)'});this.padLabel.rotation.x=-1.1;this.padLabel.position.y=.05;const touch=new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,.07,16),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));this.pad.add(felt,this.padHalo,this.padLabel,touch);this.pad.visible=false;this.pad.userData.pick={enabled:()=>this.can()&&!this.bank.count,hover:(on:boolean)=>{(felt.material as THREE.MeshBasicMaterial).opacity=on?.34:.13;},click:()=>this.meet(),cursor:'pointer'};
  this.add(this.bank,this.pad);
  if(this.live){this.hand.scaleTo=.92;this.hand.onClick=()=>this.t.sfx.play('card',{gain:.4});this.hand.onDrop=()=>{if(!this.can())return;if(this.owed>0)this.fold();else this.t.hud.toast('Checking is free. Use Fold if you really mean it.');};}
  else this.preview();
 }
 private mineAt(d:number,side:number):V3{return[side,TOP,R-d];}
 private preview(){const cs:Card[]=([[1,'♠'],[13,'♥'],[10,'♠'],[7,'♦']] as const).map(([rank,suit])=>({id:suit+rank,rank,suit}));cs.forEach((c,i)=>this.boardCard(c,i,false));this.pot.set(640);
  for(const [x,z,n] of[[-.55,.5,85],[.6,.48,120],[-.35,-.55,40],[.98,.05,160],[-.98,.1,260],[.2,-.6,75]] as const){const s=new ChipStack();s.set(n);s.position.set(x,TOP,z);this.add(s);}
  for(const [x,z,a] of[[.12,.6,0],[-.6,-.62,Math.PI],[-1.12,-.1,-Math.PI/2],[1.1,-.12,Math.PI/2],[.75,-.58,Math.PI]] as const)for(const s of[-1,1]){const c=new CardMesh();c.position.set(x+Math.cos(a)*s*.045,TOP+.003+(s>0?CT:0),z-Math.sin(a)*s*.045);c.rotation.set(...flat(a+s*.1,false));this.add(c);}
 }
 // --- state helpers --------------------------------------------------------------------
 private get g():State{return this.r.poker!;}
 private seat(id?:string){return this.r.poker?.seats.find(s=>s.id===id);}
 private get owed(){return Math.max(0,this.g.currentBet-(this.seat(this.id)?.bet??0));}
 private get cash(){return this.me?.cash??0;}
 private get pushed(){return this.bank.pushed;}
 private get least(){const g=this.g,bb=this.r.rules.pokerBigBlind;return Math.min(g.currentBet<bb?bb:g.currentBet+g.minRaise,(this.seat(this.id)?.bet??0)+this.cash);}
 private get canRaise(){const g=this.g,s=this.seat(this.id);if(!s||s.folded)return false;return g.seats.some(o=>o.id!==this.id&&!o.folded&&(this.player(o.id)?.cash??0)>0)&&(s.actedAt<0||g.currentBet-s.actedAt>=g.minRaise||s.actedAt===0&&g.currentBet<this.r.rules.pokerBigBlind)&&s.bet+this.cash>g.currentBet;}
 private get running(){return this.t.e.now<this.cursor;}
 /** Moments play one after another, however many arrive at once. */
 private q(ms:number,f:()=>void){const now=this.t.e.now,at=Math.max(now,this.cursor);this.cursor=at+ms;this.t.e.after(at-now,()=>{if(!this.gone)f();});}
 private can(){const s=this.seat(this.id);return this.live&&this.myTurn&&this.r.phase==='playing'&&this.g.street!=='handEnd'&&!!s&&!s.folded&&this.cash>0&&this.r.busyUntil<=this.t.net.now()&&!this.isDealing()&&!this.running;}
 // --- your moves -----------------------------------------------------------------------
 private move(move:string,amount?:number){if(!this.can())return;this.act('pokerAct',{move,hand:this.g.hand,street:this.g.street,...(amount!==undefined?{amount}:{})});}
 private fold(){this.move('fold');}
 private meet(){this.move(this.owed?'call':'check');}
 private confirm(){const s=this.seat(this.id);if(!s||!this.bank.count)return;const n=this.pushed,total=s.bet+n;if(n>=this.cash)this.move('allin');else if(total===this.g.currentBet)this.move('call');else if(total>=this.least&&total>this.g.currentBet)this.move('raise',total);}
 private allIn(){if(!this.can())return;if(this.canRaise||this.cash<=this.owed)this.move('allin');else this.t.hud.toast('The betting was not reopened. Call or fold.');}
 // --- pieces ---------------------------------------------------------------------------
 private bet(id:string){let b=this.bets.get(id);if(!b){b={g:new THREE.Group(),chips:new ChipStack(26,7),tag:new Tag(),shown:0};b.g.add(b.chips,b.tag);b.tag.position.set(0,.04,.115);this.bets.set(id,b);this.add(b.g);}if(id===this.id){b.g.position.set(...this.mineAt(.545,-.25));b.tag.position.set(.21,.03,0);}else b.g.position.set(...this.before(id,.37,0));return b;}
 private setBet(id:string,n:number){const b=this.bet(id);b.shown=n;b.chips.set(n);b.tag.show(n?String(n):undefined);}
 private stack(id:string){let s=this.stacks.get(id);if(!s){s=new ChipStack(26,8);this.stacks.set(id,s);this.add(s);}s.position.set(...this.before(id,.155,.27));return s;}
 private home(id:string):V3{return id===this.id?this.mineAt(.17,.5):this.before(id,.155,.27);}
 /** A handful of chips travelling together. */
 private toss(from:V3,to:V3,amount:number,done?:()=>void){const list=chipsFor(amount,9);if(!list.length){done?.();return;}list.forEach((c,i)=>{const m=chip(c);m.position.set(from[0]+jitter(.05),TOP+.03+i*.009,from[2]+jitter(.05));this.add(m);fly(this.t.e,m,[to[0]+jitter(.07),TOP+.012+i*.007,to[2]+jitter(.07)],[0,Math.random()*6,0],{ms:360,delay:i*26,lift:.1,done:()=>{m.removeFromParent();if(i===list.length-1)done?.();}});});this.t.sfx.play(list.length>2?'chips':'chip');}
 private boardCard(card:Card,i:number,animate:boolean){const m=new CardMesh(card),to=this.slot(i);m.scale.setScalar(BIG);this.add(m);this.board[i]=m;if(!animate){m.position.set(...to);m.rotation.set(...flat(0,true));return;}m.position.set(DECK[0],TOP+.04,DECK[2]);m.rotation.set(...flat(0,false));fly(this.t.e,m,[to[0],to[1],to[2]],flat(0,true),{ms:470,lift:.17,done:()=>{this.t.sfx.play('flip');this.t.fx.ring([to[0],TOP+.006,to[2]],'#ffe1a6',.17,380);}});}
 private setPot(n:number,r=this.r){this.pot.set(n);this.potTag.show(n?`Pot ${n}`:undefined);const g=r.poker;const sides=g&&g.street!=='handEnd'?this.sides(r):[];this.sideTag.show(sides.length>1?sides.map((s,i)=>`${i?'Side':'Main'} ${s}`).join(' · '):undefined);}
 /** Separate pots appear as soon as somebody is all in for less. */
 private sides(r:View){const g=r.poker!,caps=[...new Set(g.seats.filter(s=>!s.folded&&(this.player(s.id)?.cash??0)===0&&s.total>0).map(s=>s.total))].sort((a,b)=>a-b);if(!caps.length)return[];const top=Math.max(...g.seats.map(s=>s.total)),levels=caps.at(-1)!<top?[...caps,top]:caps;let prev=0;return levels.map(l=>{const n=g.seats.reduce((sum,s)=>sum+Math.max(0,Math.min(s.total,l)-prev),0);prev=l;return n;}).filter(Boolean);}
 private placeButton(r:View){const p=r.players[r.poker!.dealer];if(!p)return;const to=p.id===this.id?this.mineAt(.17,-.33):this.before(p.id,.2,-.25);if(this.buttonAt===p.id)return;const first=!this.buttonAt;this.buttonAt=p.id;if(first)this.button.position.set(...to);else{fly(this.t.e,this.button,to,[0,0,0],{ms:620,lift:.14});this.t.sfx.play('slide');}}
 private lay(id:string,cards:Card[],animate:boolean){
  if(this.laid.has(id))return;const yaw=this.yawOf(id),mine=id===this.id,list=cards.map((c,i)=>{const to=mine?this.mineAt(.5,-.36+(i-.5)*.21):this.before(id,.31,(i-.5)*.19),p:V3=[to[0],TOP+.004+i*CT,to[2]],rot=flat(Math.abs(yaw)<.01?0:0,true),from=mine?this.hand.take(c.id):undefined;if(animate)return this.throwFrom(id,c,p,rot,{from,scale:1.25,delay:i*110,ms:460,lift:.2,done:()=>this.t.sfx.play('flip')});const m=new CardMesh(c);m.position.set(...p);m.rotation.set(...rot);m.scale.setScalar(1.25);this.add(m);return m;});this.laid.set(id,list);}
 private wipe(){this.board.forEach(c=>c?.removeFromParent());this.board=[];this.laid.forEach(l=>l.forEach(c=>c.removeFromParent()));this.laid.clear();this.folded.clear();this.bank.clearPush();}
 /** Which five cards made the hand. */
 private best(cards:Card[]):Card[]{if(cards.length<5)return[];const want=evaluateHand(cards),out:Card[]=[];const pick=(k:number,from:number,set:Card[]):boolean=>{if(!k){if(compareHands(evaluateHand(set),want)===0){out.push(...set);return true;}return false;}for(let i=from;i<=cards.length-k;i++)if(pick(k-1,i+1,[...set,cards[i]]))return true;return false;};pick(5,0,[]);return out;}
 // --- keeping up with the server ----------------------------------------------------------
 sync(r:View){
  const g=r.poker;if(!this.live||!g)return;
  this.syncHands(r,{game:'poker',count:p=>{const s=g.seats.find(s=>s.id===p.id);return s&&!this.folded.has(p.id)&&!this.laid.has(p.id)?2:0;}});
  if(this.running||this.isDealing()){this.controls();if(!this.settling){this.settling=true;this.t.e.after(Math.max(60,this.cursor-this.t.e.now+30),()=>{this.settling=false;if(this.r?.poker)this.sync(this.r);});}return;}
  // Nothing is moving: make the table match exactly, whatever we missed.
  if(this.hand0!==g.hand){this.wipe();this.hand0=g.hand;}const folded=new Set(g.seats.filter(s=>s.folded).map(s=>s.id)),changed=folded.size!==this.folded.size;this.folded=folded;
  for(const s of g.seats)if(s.id!==this.id)this.stack(s.id).set(this.player(s.id)?.cash??0);for(const p of r.players)if(!g.seats.some(s=>s.id===p.id))this.stacks.get(p.id)?.set(0);if(this.id&&this.stacks.has(this.id))this.stacks.get(this.id)!.set(0);
  for(const s of g.seats)this.setBet(s.id,s.bet);for(const [id,b] of this.bets)if(!g.seats.some(s=>s.id===id)){b.g.removeFromParent();this.bets.delete(id);}
  this.setPot(g.pot-g.seats.reduce((n,s)=>n+s.bet,0),r);
  while(this.board.length>g.board.length)this.board.pop()?.removeFromParent();g.board.forEach((c,i)=>{if(this.board[i]?.card?.id!==c.id){this.board[i]?.removeFromParent();this.boardCard(c,i,false);}});
  if(g.street==='handEnd')for(const v of g.revealed)this.lay(v.player,v.cards,false);else if(this.laid.size){this.laid.forEach(l=>l.forEach(c=>c.removeFromParent()));this.laid.clear();}
  this.placeButton(r);const key=g.hand+g.street+r.turn+g.currentBet;if(key!==this.streetKey||!this.can()){this.streetKey=key;this.bank.clearPush();}if(changed||g.street==='handEnd')this.syncHands(r,{game:'poker',count:p=>g.seats.some(s=>s.id===p.id)&&!this.folded.has(p.id)&&!this.laid.has(p.id)?2:0});
  this.bank.stock();this.controls();
  if(r.busyUntil>this.t.net.now()&&this.waited!==r.busyUntil){this.waited=r.busyUntil;this.t.e.after(r.busyUntil-this.t.net.now()+40,()=>{if(this.t.net.room?.poker)this.controls();});}
 }
 private controls(){
  const r=this.r,g=r?.poker,{hud}=this.t;if(!g)return;const me=this.seat(this.id),can=this.can(),turn=g.street!=='handEnd'&&!this.running?this.current:undefined,n=this.pushed,owed=this.owed,ends=g.ends,total=r.rules.pokerSeconds;
  document.querySelector('.hud-bottom')?.classList.toggle('beside',!!me&&!me.folded&&!this.laid.has(this.id));document.querySelector('.hud-bottom')?.classList.add('two-cards');this.bank.wake();this.pad.visible=can&&!n;if(this.pad.visible)this.padLabel?.set(owed?`Call ${Math.min(owed,this.cash)}`:'Check');this.hand.lowered=can||g.street==='handEnd'||this.isDealing()?0:.16;
  this.turnRing.visible=!!turn&&turn.id!==this.id&&r.phase==='playing';if(turn&&this.turnRing.visible){const b=this.before(turn.id,.37);this.turnRing.position.set(b[0],TOP+.002,b[2]);}
  if(r.phase!=='playing')return;const pot=g.pot;
  if(this.isDealing()){hud.status({title:`Hand ${g.hand}`,sub:`Blinds ${r.rules.pokerSmallBlind} / ${r.rules.pokerBigBlind}`});hud.actions([]);hud.hint();return;}
  if(g.street==='handEnd'){if(this.running){hud.status({title:g.revealed.length>1?'Showdown':'Hand over',sub:g.lastPot?`${g.lastPot} in the middle`:undefined});hud.actions([]);hud.hint();return;}const won=new Map<string,{n:number;label:string}>();for(const p of g.payouts)if(!p.refund){const w=won.get(p.player);won.set(p.player,{n:(w?.n??0)+p.amount,label:p.label});}const list=[...won];
   hud.status({title:list.map(([id,w])=>`${this.name(id)} ${id===this.id?'win':'wins'} ${w.n}`).join(' · ')||'Bets returned',sub:new Set(g.pots.map(p=>p.winners.join())).size>1?g.pots.map((p,i)=>`${i?'Side':'Main'} pot ${p.amount}: ${p.winners.map(w=>this.name(w)).join(' + ')}`).join(' · '):list[0]?.[1].label,tone:won.has(this.id)?'good':'plain'});
   const host=r.host===this.id,busy=r.busyUntil>this.t.net.now();hud.actions(host?[{id:'next',label:'Deal the next hand',icon:'cards',tone:'main',key:'Enter',disabled:busy,onClick:()=>this.act('pokerNextHand')}]:[]);hud.hint(host?undefined:'Waiting for the host to deal');return;}
  const mine=!!turn&&turn.id===this.id;hud.status({title:mine?'Your move':turn?`${this.name(turn.id)} is thinking`:streets[g.street],sub:mine?owed?`${Math.min(owed,this.cash)} to call · pot ${pot}`:`Nothing to call · pot ${pot}`:`${streets[g.street]} · pot ${pot}`,ends:turn?ends:undefined,total,tone:mine?'main':'plain'});
  if(!can){hud.actions([]);hud.hint(me?.folded?'You folded this hand':me&&this.cash===0&&!me.folded?'You are all in. Your cards stay live':this.holding());return;}
  const list:ActionButton[]=[{id:'fold',label:'Fold',icon:'close',key:'f',onClick:()=>this.fold()}],raise=this.canRaise,to=(me?.bet??0)+n,least=this.least,bet=g.currentBet===0;
  if(!n)list.push({id:'go',label:owed?this.cash<=owed?`Call all in ${this.cash}`:`Call ${owed}`:'Check',icon:owed?'chip':'fist',tone:'main',key:'c',onClick:()=>this.meet()});
  else{const all=n>=this.cash,call=to===g.currentBet&&owed>0,ok=all||call||to>=least&&to>g.currentBet;list.push({id:'go',label:all?`All in ${this.cash}`:call?`Call ${owed}`:ok?bet?`Bet ${to}`:`Raise to ${to}`:to<g.currentBet?`${Math.min(owed,this.cash)-n} more to call`:`${least-to} more to ${bet?'bet':'raise'}`,icon:'chip',tone:ok?'main':'plain',disabled:!ok,key:'Enter',onClick:()=>this.confirm()});list.push({id:'back',label:'Take back',icon:'undo',key:'Backspace',onClick:()=>{this.bank.clearPush();this.t.sfx.play('chips',{gain:.6});this.bank.stock();this.controls();}});}
  if(raise&&to<least)list.push({id:'raise',label:bet?`Bet ${least}`:`Raise to ${least}`,icon:'plus',key:'r',onClick:()=>this.bank.add1(least-to)});else if(raise&&n<this.cash)list.push({id:'raise',label:`Add ${r.rules.pokerBigBlind}`,icon:'plus',key:'r',onClick:()=>this.bank.add1(r.rules.pokerBigBlind)});
  if((raise||n&&this.cash<=owed)&&n<this.cash)list.push({id:'all',label:'All in',icon:'spark',tone:'warm',key:'a',onClick:()=>this.allIn()});// A thumb-sized screen has the big chips instead of the smaller helpers.
  hud.actions(n&&this.t.e.portrait?list.filter(x=>x.id!=='fold'&&x.id!=='raise'):list);hud.hint(n?this.t.e.portrait?undefined:'Click the pile to take a chip back':this.holding()??(g.hand<3?this.t.e.portrait?'Tap chips to bet, drag cards up to fold':'Click your chips to push them out. Drag your cards onto the table to fold':undefined));
 }
 private holding(){const g=this.g,s=this.seat(this.id);if(!s||s.folded||g.board.length<3||!this.r.hand.length)return;const l=handLabel(evaluateHand([...this.r.hand,...g.board]));return`You have ${/^(One|Two|Three|Four|High)/.test(l)?l.toLowerCase():'a '+l.toLowerCase()}`;}
 event(e:GameEvent){
  const r=this.r,g=r.poker,{sfx,hud,fx,stage}=this.t,E=this.t.e,id=e.actor,d=e.data as any;if(!g)return;
  if(e.kind==='deal'){this.cursor=E.now;this.wipe();this.hand0=g.hand;for(const b of this.bets.keys())this.setBet(b,0);this.setPot(0);const order=[...g.seats.keys()].map(k=>r.players[(g.dealer+1+k)%r.players.length]?.id).filter(x=>g.seats.some(s=>s.id===x));this.placeButton(r);
   const blinds=([[g.smallBlind,'Small blind'],[g.bigBlind,'Big blind']] as const).map(([i,label])=>{const p=r.players[i];return{id:p?.id,label,bet:this.seat(p?.id)?.bet??0};});this.deal(2,order.length?order:g.seats.map(s=>s.id),{gap:120,then:()=>{for(const {id:who,label,bet} of blinds){if(!who||!bet)continue;this.q(260,()=>{this.toss(this.home(who),this.betAt(who),bet,()=>this.setBet(who,bet));if(who!==this.id)hud.say(who,`${label} ${bet}`,{ms:1500});void this.char(who)?.play('pushChips');});}this.q(300,()=>{});}});}
  if(e.kind==='pokerAction'&&id){const amount=Number(d.amount)||0,move=String(d.move),shown=(this.seat(id)?.lastAction??'');if(id!==this.id)this.bank.clearPush();
   this.q(move==='fold'?380:520,()=>{const c=this.char(id),b=this.bet(id);
    if(move==='fold'){void c?.play('fold');hud.say(id,'Fold',{ms:1400});const cards=id===this.id?r.hand.map(x=>this.hand.take(x.id)):[undefined,undefined];cards.forEach((from,i)=>{this.throwFrom(id,undefined,[MUCK[0]+jitter(.08),TOP+.004+i*CT,MUCK[2]+jitter(.08)],flat(jitter(5),false),{from,delay:i*70,ms:520,lift:.12,done:()=>sfx.play('card')}).userData.muck=true;});this.folded.add(id);if(this.r)this.syncHands(this.r,{game:'poker',count:p=>this.seat(p.id)&&!this.folded.has(p.id)&&!this.laid.has(p.id)?2:0});E.after(2600,()=>this.sweepMuck());return;}
    if(move==='check'){void c?.play('knock');if(id!==this.id)hud.say(id,'Check',{ms:1400});const at=id===this.id?this.mineAt(.31,-.46):this.before(id,.28);E.after(170,()=>{sfx.play('knock');fx.ring([at[0],TOP+.01,at[2]],'#ffe9b8',.2,420);E.after(150,()=>fx.ring([at[0],TOP+.01,at[2]],'#ffe9b8',.16,360));});return;}
    const all=(this.player(id)?.cash===0&&/All-in/.test(shown))||move==='allin';void c?.play(all?'rake':'pushChips');const target=b.shown+amount;if(id===this.id&&this.bank.count){this.bank.clearPush();this.setBet(id,target);sfx.play('chips');this.bank.stock();}else this.toss(this.home(id),this.betAt(id),amount,()=>this.setBet(id,target));if(id!==this.id)this.stack(id).set(this.player(id)?.cash??0);
    if(id!==this.id||all)hud.say(id,all?`All in · ${target}`:move==='call'?`Call ${amount}`:`${move==='raise'&&target===amount&&!this.anyBet(id)?'Bet':'Raise to'} ${target}`,{ms:1900,tone:all?'bad':move==='raise'?'warm':'plain',big:all});if(all){sfx.play('gasp');fx.burst([b.g.position.x,TOP+.08,b.g.position.z],{n:16,color:'#ffcf6b',speed:.9,up:1,size:.013,life:.7,glow:2});stage.gazeAll(()=>stage.above(id)?.setY(1.1),id);E.after(2200,()=>stage.gazeAll(undefined));}});}
  if(e.kind==='pokerStreet'){const count=Number(d.count),upTo=Number(d.boardCount);
   // Everyone is all in: the cards go face up before the board runs out.
   if(g.street==='handEnd'&&g.revealed.length>1&&!g.revealed.some(v=>this.laid.has(v.player)))this.q(900,()=>this.reveal(g.revealed));
   this.q(620,()=>this.gather());this.q(420+count*230,()=>{for(let i=upTo-count;i<upTo;i++){const c=g.board[i];if(c&&!this.board[i])E.after((i-upTo+count)*210,()=>this.boardCard(c,i,true));}});if(g.street==='handEnd')this.q(700,()=>{});}
  if(e.kind==='pokerWin'){const pays=g.payouts,show=g.revealed;this.q(560,()=>this.gather());if(show.length)this.q(1500,()=>this.reveal(show));
   this.q(1500,()=>{const wins=pays.filter(p=>!p.refund),ids=[...new Set(wins.map(w=>w.player))];
    for(const w of ids){const v=show.find(s=>s.player===w);if(!v)continue;const five=new Set(this.best([...v.cards,...g.board]).map(c=>c.id));for(const m of[...this.board,...(this.laid.get(w)??[])])if(m?.card&&five.has(m.card.id)){const y=m.position.y;E.tween(420,t=>{m.position.y=y+.035*t;},{ease:ease.back});fx.ring([m.position.x,TOP+.008,m.position.z],'#ffd77a',.18,900);}}
    if(ids.length){const sum=wins.reduce((n,w)=>n+(w.player===ids[0]?w.amount:0),0);hud.banner(ids.length>1?'Split pot':`${this.name(ids[0])} ${ids[0]===this.id?'win':'wins'} ${sum}`,{sub:wins[0].label,tone:ids.includes(this.id)?'warm':'main',ms:2100});sfx.play(ids.includes(this.id)?'correct':'coin');}
    this.setPot(0);for(const p of pays)this.toss(POT,this.home(p.player),p.amount,()=>{if(p.player!==this.id)this.stack(p.player).set(this.player(p.player)?.cash??0);else this.bank.stock();});for(const w of ids){void this.char(w)?.play('rake').then(()=>this.char(w)?.play('cheer'));this.char(w)?.express(1,.4,4);}for(const s of g.seats)if(!ids.includes(s.id)&&!s.folded){void this.char(s.id)?.play(Math.random()<.5?'facepalm':'clap');this.char(s.id)?.express(-.6,.2,3);}});}
 }
 private anyBet(except:string){for(const [id,b] of this.bets)if(id!==except&&b.shown)return true;return false;}
 private betAt(id:string):V3{const p=this.bet(id).g.position;return[p.x,TOP,p.z];}
 private gather(){let sum=this.pot.amount>0?this.pot.amount:0,moved=false;for(const [id,b] of this.bets){if(!b.shown)continue;moved=true;sum+=b.shown;const n=b.shown,at=this.betAt(id);this.setBet(id,0);this.toss(at,POT,n);}if(moved)this.t.e.after(470,()=>this.setPot(sum));}
 private reveal(list:State['revealed']){for(const [i,v] of list.entries()){this.lay(v.player,v.cards,true);this.t.e.after(420+i*160,()=>{if(this.g.street==='handEnd')this.t.hud.say(v.player,v.label,{ms:3600,tone:'warm'});});}if(this.r)this.syncHands(this.r,{game:'poker',count:p=>this.seat(p.id)&&!this.folded.has(p.id)&&!this.laid.has(p.id)?2:0});}
 private sweepMuck(){for(const o of[...this.group.children])if(o.userData.muck&&!o.userData.stopFly){o.userData.muck=false;const s=o.scale.x;this.t.e.tween(260,t=>o.scale.setScalar(Math.max(.01,s*(1-t))),{done:()=>o.removeFromParent()});}}
 frame(dt:number,t:number){
  this.bank.tick(dt);
  if(this.pad.visible&&this.padLabel)this.padLabel.position.y=.05+Math.sin(t*2.4)*.004;
  if(!this.live&&this.potTag.visible)this.potTag.visible=false;
 }
 key(e:KeyboardEvent){if(e.key==='Backspace'&&this.bank.count&&this.can()){this.bank.back();return true;}}
 isTurn(p:PublicPlayer){return this.r.poker?.street!=='handEnd'&&this.current?.id===p.id;}
 badge(p:PublicPlayer){return p.bankrupt?'Out':this.folded.has(p.id)&&this.r.poker?.street!=='handEnd'?`${p.cash} · folded`:String(p.cash);}
 mark(p:PublicPlayer){const g=this.r.poker,i=this.r.players.findIndex(x=>x.id===p.id);if(!g||!g.seats.some(s=>s.id===p.id))return;return i===g.dealer?i===g.smallBlind?'Dealer · small':'Dealer':i===g.smallBlind?'Small':i===g.bigBlind?'Big':undefined;}

 /** Let the last showdown finish before the podium. */
 winding(){return Math.max(0,this.cursor-this.t.e.now);}
 close(){this.gone=true;this.bank.close();document.querySelector('.hud-bottom')?.classList.remove('beside','two-cards');super.close();}
}
