import * as THREE from 'three';
import type {Card,GameEvent,PublicPlayer,Suit,View} from '../../shared/types';
import {CardMesh,CT,flat,fly} from '../core/cards';
import {box,cyl,ease,Label,model,TAU,torus,type V3} from '../core/kit';
import {halo} from '../core/props';
import type {Shot} from './base';
import {CardView,TOP} from './cardbase';
import {jitter,Plaque,rimArc,suitGem,suitNames,suitTint,Tokens,write,type Token} from './tabletop';

const suits:Suit[]=['♠','♥','♦','♣'];
/** Your team is always warm, the other side always blue, whoever is looking. */
const teamColor=['#f2b14e','#6fa8ff'],BIG=1.42;
type TrickCard=View['trick'][number];
interface Laid{card:Card;player:string;mesh:CardMesh}
/** Tarneeb: bid, name the trump, take tricks with the person across from you. */
export class TarneebView extends CardView{
 private laid:Laid[]=[];private piles:[THREE.Group[],THREE.Group[]]=[[],[]];private plaques:Plaque[]=[];private tokens?:Tokens;private gem?:THREE.Object3D;private gemSuit?:Suit;private cup=new THREE.Group();private sweeping=false;private first=true;private phase='';private waited=0;private sent?:{id:string;pose:{p:THREE.Vector3;q:THREE.Quaternion;s:number}};private lead=halo(.2,'#ffd98a');private sweepAt=0;
 protected felt(){return'#3b6480';}
 /** High enough to see over your own head, so your card in the trick is never hidden. */
 shot():Shot{return this.t.e.portrait?{pos:[0,4.9,3.5],look:[0,.7,.62],fov:50}:{pos:[0,2.98,2.5],look:[0,.7,.05],fov:43};}
 build(){
  super.build();
  // A four-pointed star inlaid in the felt: each point is where that player's card lands.
  this.add(model(b=>{for(let i=0;i<4;i++){const a=i*TAU/4;for(const s of[-1,1])b.add(new THREE.ConeGeometry(.105,.62,3,1),s<0?'#40627e':'#4c7391',{at:[Math.sin(a)*.31,TOP-.003,Math.cos(a)*.31],rot:[Math.PI/2,0,-a+(s<0?0:Math.PI)],scale:[1,1,.02],jitter:.01});}
   b.add(torus(.66,.0045,4,56),'#e6bd6e',{at:[0,TOP,0],rot:[Math.PI/2,0,0],kind:'metal'});b.add(torus(.128,.0045,4,30),'#e6bd6e',{at:[0,TOP+.002,0],rot:[Math.PI/2,0,0],kind:'metal'});}));
  this.cup.add(model(b=>{b.add(cyl(.066,.082,.014,16,.004),'#6e4830',{at:[0,TOP+.007,0]});b.add(cyl(.03,.05,.022,12,.004),'#d9a953',{at:[0,TOP+.024,0],kind:'metal'});b.add(torus(.034,.006,5,16),'#f0c878',{at:[0,TOP+.036,0],rot:[Math.PI/2,0,0],kind:'metal'});}));this.add(this.cup);
  for(let i=0;i<4;i++)this.add(this.at(rimArc(this.radius-.045,i*TAU/4,.62,teamColor[i%2]),[0,TOP+.012,0]));
  for(const t of[0,1]){const p=new Plaque(.46,.2);p.position.set(...this.plaquePos(t));p.rotation.y=t?0:0;this.plaques.push(p);this.add(p);}
  this.lead.visible=false;this.add(this.lead);
  if(this.live){this.tokens=new Tokens(this.t.e);this.tokens.height=.09;this.tokens.over=()=>document.querySelector('.hud-bottom');this.offs.push(()=>this.tokens?.close());
   this.hand.onClick=c=>this.play(c);this.hand.onDrop=c=>this.play(c);this.hand.dim=c=>this.myTurn&&this.r.tarneebPhase==='play'&&!this.legal(c);}
  else this.preview();
 }
 private at<T extends THREE.Object3D>(o:T,p:V3){o.position.set(...p);return o;}
 /** Side 0 is your team, near you; side 1 is across the table. */
 private plaquePos(side:number):V3{return side?[.62,TOP,-.52]:[-.67,TOP,.22];}
 private pilePos(side:number):V3{return side?[.68,TOP,-.2]:[-.55,TOP,.56];}
 private side(team:number){return(this.myIndex<0?0:this.myIndex)%2===team%2?0:1;}
 private preview(){
  const c=(rank:number,suit:Suit):Card=>({id:suit+rank,rank,suit});([c(1,'♥'),c(12,'♥'),c(5,'♠'),c(10,'♥')]).forEach((card,i)=>{const a=i*TAU/4,m=new CardMesh(card);m.position.set(Math.sin(a)*.3,TOP+.004+i*.003,Math.cos(a)*.3);m.rotation.set(...flat(a+.06*(i-1),true));m.scale.setScalar(BIG);this.add(m);});
  this.setGem('♠');for(let i=0;i<5;i++)this.stack(i<3?0:1);
  this.plaques.forEach((p,s)=>this.paint(p,s,s?'East & West':'North & South',s?2:3,s?0:8,s?14:21));
 }
 private setGem(s?:Suit,from?:THREE.Vector3){
  if(s===this.gemSuit)return;this.gemSuit=s;const old=this.gem;this.gem=undefined;if(old)this.t.e.tween(220,t=>old.scale.setScalar(Math.max(.001,.075*(1-t))),{done:()=>old.removeFromParent()});if(!s)return;
  const g=suitGem(s,.075);this.gem=g;this.add(g);const end=new THREE.Vector3(0,TOP+.145,0);g.position.copy(end);if(from){const a=from.clone();g.position.copy(a);g.userData.flying=true;this.t.e.tween(820,t=>{g.position.lerpVectors(a,end,t);g.position.y+=Math.sin(t*Math.PI)*.4;g.rotation.y=t*9;g.scale.setScalar(.075*(1+Math.sin(t*Math.PI)*1.1));},{ease:ease.inOut,done:()=>{g.userData.flying=false;this.t.sfx.play('magic');this.t.fx.ring([0,TOP+.02,0],suitTint[s],.6,700);this.t.fx.burst([0,TOP+.15,0],{n:16,color:suitTint[s],speed:.8,up:.7,size:.012,life:.7,glow:2});}});}
 }
 // --- tricks -------------------------------------------------------------------------
 private slot(player:string,i:number):[V3,V3]{const y=this.yawOf(player),s=this.t.stage.spot(player),a=s?Math.atan2(s.at[0],s.at[2]):i*TAU/4;return[[Math.sin(a)*.3,TOP+.004+i*.0034,Math.cos(a)*.3],flat(y+(((i*37)%10)/10-.5)*.14,true)];}
 private lay(t:TrickCard,i:number,animate:boolean){
  const [to,rot]=this.slot(t.player,i),denied=this.r.deniedTrumps.includes(t.card.id);let m:CardMesh;
  if(animate){const mine=this.sent?.id===t.card.id?this.sent.pose:undefined;this.sent=undefined;void this.char(t.player)?.play('placeCard');m=this.throwFrom(t.player,t.card,to,rot,{from:mine,delay:mine?0:230,ms:400,lift:.16,scale:BIG,done:()=>{this.t.sfx.play('card');const trump=t.card.suit===this.r.trump&&this.r.trick[0]?.card.suit!==this.r.trump;if(trump&&!denied){this.t.fx.burst([to[0],TOP+.05,to[2]],{n:12,color:suitTint[t.card.suit],speed:.7,up:.7,size:.012,life:.55,glow:2});this.t.sfx.play('step');}}});}
  else{m=new CardMesh(t.card);this.add(m);m.position.set(...to);m.rotation.set(...rot);m.scale.setScalar(BIG);}
  // A trump that lost its boxing match lies there but does not count.
  if(denied){const l=new Label('Denied',{width:.12,height:.035,size:.026,weight:800,color:'#fff',bg:'rgba(200,54,60,.92)',radius:.012,px:900});l.position.z=.003;l.rotation.z=.4;m.add(l);}
  this.laid.push({...t,mesh:m});
 }
 private syncTrick(r:View){
  const now=this.t.net.now(),collecting=!r.trick.length&&r.trickCollectUntil>now&&!!r.lastTrick,want=collecting?r.lastTrick!:r.trick;
  if(!this.sweeping||collecting)for(const l of [...this.laid])if(!want.some(w=>w.card.id===l.card.id)&&!this.sweeping){l.mesh.removeFromParent();this.laid=this.laid.filter(x=>x!==l);}
  want.forEach((w,i)=>{if(!this.laid.some(l=>l.card.id===w.card.id))this.lay(w,i,!this.first);});
  if(collecting&&this.sweepAt!==r.trickCollectUntil){this.sweepAt=r.trickCollectUntil;this.sweeping=true;const winner=r.players[r.turn]?.id,team=r.lastTrickTeam;this.t.e.after(Math.max(0,r.trickCollectUntil-now-620),()=>this.sweep(winner,team));}
  if(!this.sweeping)this.syncPiles(r);
 }
 private syncPiles(r:View){for(const team of[0,1]){const s=this.side(team),p=this.piles[s];while(p.length>r.tricks[team])p.pop()!.removeFromParent();while(p.length<r.tricks[team])this.stack(s);}}
 private packet(s:number,n:number):[V3,V3]{const p=this.pilePos(s);return[[p[0],TOP+.004+n*4.4*CT,p[2]],flat((n%2?.5:-.14)+(s?.2:-.3),false)];}
 /** Every trick won is a neat packet of four, alternately turned so they can be counted. */
 private stack(s:number){const g=new THREE.Group(),n=this.piles[s].length;for(let i=0;i<4;i++){const c=new CardMesh();c.position.z=-i*CT*1.05;g.add(c);}const [p,r]=this.packet(s,n);g.position.set(...p);g.rotation.set(...r);g.position.y+=CT*3;this.piles[s].push(g);this.add(g);}
 private sweep(winner:string|undefined,team:number){
  const E=this.t.e,cards=this.laid;this.laid=[];if(!cards.length){this.sweeping=false;if(this.r)this.syncPiles(this.r);return;}const s=this.side(team),[to,rot]=this.packet(s,this.piles[s].length);void this.char(winner)?.play('rake');this.t.sfx.play('slide');
  const w=winner?this.before(winner,.62):[0,TOP,0] as V3;cards.forEach((l,i)=>{fly(E,l.mesh,[w[0]*.6,TOP+.01+i*CT,w[2]*.6],flat(this.yawOf(winner??'')+jitter(.1),true),{ms:260,lift:.02});E.after(300,()=>{const a=l.mesh.scale.x;E.tween(420,t=>l.mesh.scale.setScalar(a+(1-a)*t));fly(E,l.mesh,[to[0],to[1]+i*CT,to[2]],rot,{ms:430,lift:.2,done:()=>{l.mesh.removeFromParent();if(i===3||i===cards.length-1){this.sweeping=false;this.t.sfx.play('flip');if(this.r){this.syncPiles(this.r);this.t.fx.ring([to[0],TOP+.01,to[2]],teamColor[s],.24,420);this.sync(this.r);}}}});});});
 }
 // --- your part ----------------------------------------------------------------------
 private busy(){return this.r.busyUntil>this.t.net.now()||this.isDealing();}
 private legal(c:Card){const led=this.r.trick[0]?.card.suit;return !this.r.rules.followSuit||!led||c.suit===led||!this.r.hand.some(x=>x.suit===led);}
 private play(c:Card){
  const r=this.r;if(!this.me||r.phase!=='playing')return;if(r.tarneebPhase!=='play'){this.t.hud.toast(r.tarneebPhase==='handEnd'?'This hand is over.':'Cards come after the bidding.');return;}
  if(!this.myTurn){this.t.hud.toast(`${this.name(this.current?.id)} plays first.`);return;}if(this.busy()||r.clash||r.duel)return;
  if(!this.legal(c)){this.t.sfx.play('wrong',{gain:.5});this.t.hud.toast(`Follow suit: you still have ${suitNames[r.trick[0].card.suit].toLowerCase()}.`,'bad');return;}
  const pose=this.hand.take(c.id);if(pose)this.sent={id:c.id,pose};this.act('play',{cards:[c.id]});
 }
 private bid(value:number){if(this.r.tarneebPhase==='bid'&&this.myTurn&&!this.busy()&&(value===0||value>this.r.bid))this.act('bid',{value});}
 private choices(r:View){
  const t=this.tokens;if(!t)return;if(!this.myTurn||r.phase!=='playing'||this.busy()||r.clash||r.duel){t.set([]);return;}
  if(r.tarneebPhase==='bid')t.set([...Array.from({length:7},(_,i):Token=>({id:'b'+(i+7),text:String(i+7),color:i+7===13?'#c8506e':'#e79a34',disabled:i+7<=r.bid,click:()=>this.bid(i+7)})),{id:'pass',text:'Pass',color:'#52607f',click:()=>this.bid(0)}]);
  else if(r.tarneebPhase==='trump')t.set(suits.map(s=>({id:s,gem:this.held(s),label:suitNames[s],click:()=>this.act('trump',{suit:s})})));else t.set([]);
 }
 private held(s:Suit){const g=new THREE.Group();g.add(suitGem(s,1.25));return g;}
 private controls(r:View){
  const {hud}=this.t,mine=this.myTurn,who=this.name(this.current?.id),holder=r.bidder?`${this.name(r.bidder)} ${r.bidder===this.id?'hold':'holds'} ${r.bid}`:'',busy=this.busy();
  this.hand.lowered=mine||busy||r.tarneebPhase!=='play'?0:.22;
  const led=r.trick[0]?.card.suit;this.lead.visible=!!this.me&&mine&&r.tarneebPhase==='play'&&!busy&&!r.clash;if(this.lead.visible){const [p]=this.slot(this.id,0);this.lead.position.set(p[0],TOP+.003,p[2]);}
  this.choices(r);if(r.phase!=='playing')return;
  if(this.isDealing()){hud.status({title:'Dealing',sub:'Thirteen cards each'});hud.actions([]);hud.hint();return;}
  if(r.tarneebPhase==='bid'){hud.status({title:mine?'Your bid':`${who} is bidding`,sub:holder||(mine?'How many of the 13 tricks?':'No bid yet'),tone:mine?'main':'plain'});hud.actions([]);hud.hint(mine?r.bidder?`Go above ${r.bid}, or pass`:'Seven is the lowest bid':undefined);return;}
  if(r.tarneebPhase==='trump'){hud.status({title:mine?'Name the trump':`${who} is naming the trump`,sub:`Contract: ${r.bid} tricks`,tone:mine?'main':'plain'});hud.actions([]);hud.hint(mine?'Touch the suit that will beat all others':undefined);return;}
  if(r.tarneebPhase==='handEnd'){const [team,made]=this.outcome(r);hud.status({title:made?'Contract made':'Contract missed',sub:`${this.teamName(r,team)}: ${r.tricks[team]} of ${r.bid} tricks`,tone:made?'good':'bad'});hud.actions(mine&&!busy?[{id:'next',label:'Deal the next hand',icon:'cards',tone:'main',key:'Enter',onClick:()=>this.act('nextHand')}]:[]);hud.hint(mine?undefined:`Waiting for ${who} to deal`);return;}
  hud.status({title:mine?'Your turn':`${who} is playing`,sub:r.trick.length?`${suitNames[led!]} led · ${suitNames[r.trump].toLowerCase()} are trump`:`${mine?'Lead any card':'Leading the trick'} · ${suitNames[r.trump].toLowerCase()} are trump`,tone:mine?'main':'plain'});
  hud.actions([]);hud.hint(mine&&!busy&&r.tricks[0]+r.tricks[1]<1?'Click a card, or drag it onto the table':undefined);
 }
 private outcome(r:View):[number,boolean]{const team=r.players.findIndex(p=>p.id===r.bidder)%2;return[team,r.tricks[team]>=r.bid];}
 private teamName(r:View,team:number){return r.players.filter((_,i)=>i%2===team).sort(a=>a.id===this.id?-1:1).map(p=>this.name(p.id)).join(' & ');}
 // --- reading the table --------------------------------------------------------------
 private paint(p:Plaque,side:number,name:string,tricks:number,target:number,score:number){
  p.paint([name,tricks,target,score].join('|'),(c,w,h)=>{const col=teamColor[side];c.fillStyle=col;c.fillRect(0,0,w*.022,h);write(c,name,w*.06,h*.2,h*.19,{align:'left',max:w*.56,weight:680,color:'#f3eee2'});
   // Thirteen pips, one per trick, with the contract marked by a notch.
   const x0=w*.065,gap=w*.0465,y=h*.77;for(let i=0;i<13;i++){c.fillStyle=i<tricks?col:'rgba(255,255,255,.13)';c.beginPath();c.roundRect(x0+i*gap,y-h*.1,gap*.72,h*.2,h*.035);c.fill();if(target&&i<target&&i>=tricks){c.strokeStyle=col;c.lineWidth=h*.014;c.stroke();}}
   write(c,target?`${tricks} of ${target}`:String(tricks),x0,h*.5,h*.25,{align:'left',weight:800,color:target&&tricks>=target?'#9ff0b6':'#fff'});if(!target)write(c,tricks===1?'trick':'tricks',x0+h*(tricks>9?.36:.24),h*.515,h*.15,{align:'left',color:'rgba(255,255,255,.6)',weight:600});
   c.fillStyle='rgba(255,255,255,.12)';c.fillRect(w*.7,h*.14,w*.004,h*.72);write(c,String(score),w*.85,h*.42,h*.46,{weight:820,max:w*.26,color:score<0?'#ff9c94':'#fff'});write(c,'points',w*.85,h*.8,h*.15,{weight:600,color:'rgba(255,255,255,.6)'});});
 }
 sync(r:View){
  if(!this.live)return;this.syncHands(r,{game:'tarneeb'});this.syncTrick(r);
  const bidTeam=r.bidder?r.players.findIndex(p=>p.id===r.bidder)%2:-1;for(const team of[0,1]){const s=this.side(team);this.paint(this.plaques[s],s,this.teamName(r,team),r.tricks[team],team===bidTeam?r.bid:0,r.teamScores[team]);}
  if(r.tarneebPhase==='play'||r.tarneebPhase==='handEnd'){if(!this.gem?.userData.flying)this.setGem(r.trump);}else this.setGem();
  if(this.phase&&this.phase!=='handEnd'&&r.tarneebPhase==='handEnd'&&r.phase==='playing')this.t.e.after(2100,()=>this.verdict());this.phase=r.tarneebPhase;this.first=false;
  this.controls(r);this.wake(r);
 }
 /** Come back when the table is free again: nothing else is sent at that moment. */
 private wake(r:View){if(r.busyUntil>this.t.net.now()&&this.waited!==r.busyUntil){this.waited=r.busyUntil;this.t.e.after(r.busyUntil-this.t.net.now()+40,()=>{if(this.r&&this.live&&this.t.net.room?.phase==='playing')this.sync(this.r);});}}
 private verdict(){const r=this.r;if(!r||r.phase!=='playing'||r.tarneebPhase!=='handEnd')return;const [team,made]=this.outcome(r),ours=this.side(team)===0,happy=made===ours,gain=made?(r.bid===13?26:r.tricks[team]===13?16:r.tricks[team]):r.bid;
  this.t.hud.banner(made?'Contract made!':'Contract missed!',{sub:`${this.teamName(r,team)}: ${made?'+':'−'}${gain} points`,tone:happy?'good':'bad',ms:2300});this.t.sfx.play(happy?'correct':'wrong');for(const [i,p] of r.players.entries())void this.char(p.id)?.play((i%2===team)===made?'cheer':made?'clap':'facepalm');}
 event(e:GameEvent){
  const {hud,sfx,stage,fx}=this.t,r=this.r;
  if(e.kind==='deal'){const everyone=this.phase==='bid';this.laid.forEach(l=>l.mesh.removeFromParent());this.laid=[];this.sweeping=false;for(const s of[0,1])while(this.piles[s].length)this.piles[s].pop()!.removeFromParent();if(everyone)hud.toast('Everyone passed. Fresh deal.');this.deal(13,r.players.map(p=>p.id));this.phase='';}
  if(e.kind==='bid'&&e.actor){hud.say(e.actor,r.bid===13?'All thirteen!':`${r.bid}!`,{big:true,ms:2400,tone:'warm'});sfx.play('chip');void this.char(e.actor)?.play(r.bid>9?'slam':'point');const at=stage.above(e.actor);stage.gazeAll(()=>stage.above(e.actor!)?.setY(1.1),e.actor);this.t.e.after(1500,()=>stage.gazeAll(undefined));if(at&&r.bid>9)fx.burst(at,{n:12,color:'#ffd27a',speed:.8,up:.6,size:.014,life:.6,glow:1.8});}
  if(e.kind==='bidPass'&&e.actor){hud.say(e.actor,'Pass',{ms:1700});sfx.play('tap');void this.char(e.actor)?.play('knock');}
  if(e.kind==='trump'&&e.actor){const from=stage.above(e.actor)??new THREE.Vector3(0,1.4,0);this.setGem(undefined);this.gemSuit=undefined;this.setGem(r.trump,from);hud.say(e.actor,suitNames[r.trump]+'!',{big:true,ms:2200});hud.banner(suitNames[r.trump],{sub:`${this.name(e.actor)} ${e.actor===this.id?'need':'needs'} ${r.bid} tricks`,tone:'warm',ms:1500});void this.char(e.actor)?.play('point');}
  if(e.kind==='trick'&&e.actor){const s=this.side(Number(e.data.team));this.t.e.after(700,()=>{sfx.play(s===0?'coin':'tap');hud.say(e.actor!,e.actor===this.id?'Mine':'Our trick',{ms:1300,tone:s===0?'good':'plain'});this.char(e.actor)?.express(1,.3,2);});}
 }
 frame(_dt:number,t:number){const g=this.gem;if(g&&!g.userData.flying){g.rotation.y=Math.sin(t*.7)*.75;g.position.y=TOP+.145+Math.sin(t*1.5)*.008;}}
 key(e:KeyboardEvent){if(!this.live||this.r?.tarneebPhase!=='bid'||!this.myTurn)return;const n=Number(e.key);if(n>=7&&n<=9){this.bid(n);return true;}if(e.key==='p'){this.bid(0);return true;}}
 badge(p:PublicPlayer){const r=this.r;if(r.tarneebPhase==='bid')return r.bidder===p.id?`Bid ${r.bid}`:r.bidPassed.includes(p.id)?'Pass':undefined;return r.bidder===p.id&&r.tarneebPhase!=='trump'?`${r.bid} ${r.trump}`:undefined;}
 mark(p:PublicPlayer){const i=this.r.players.findIndex(x=>x.id===p.id);if(!this.me)return'Team '+(i%2+1);return p.id!==this.id&&i%2===this.myIndex%2?'Partner':undefined;}
 isTurn(p:PublicPlayer){return !this.sweeping&&this.current?.id===p.id;}
}
