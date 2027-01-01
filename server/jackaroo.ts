import {clearPeeks} from './peek.js';
import {randomInt,randomUUID} from 'node:crypto';
import type {Room,Action,Card,Suit} from '../shared/types.js';
import {jackBurnTarget,type JackarooState,jackHome,jackMoves,jackOptional,jackSimulate,jackStuck,type JackMove} from '../shared/jackaroo.js';
import {emit} from './interactions.js';import {recordMessage} from './messages.js';
const need=(ok:unknown,text:string)=>{if(!ok)throw Error(text);};
function shuffle<T>(a:T[]){for(let i=a.length-1;i>0;i--){const k=randomInt(i+1);[a[i],a[k]]=[a[k],a[i]];}return a;}
function clock(r:Room){r.jackaroo!.ends=Math.max(Date.now(),r.busyUntil)+r.rules.jackarooSeconds*1000;}
// Only the server knows which card a face-down slot represents.
const picked=new WeakMap<JackarooState,Map<string,string>>();
function victim(r:Room,id:string){
 return jackBurnTarget(r.players,id,r.rules.reverseTurns!==!!r.chaos?.reversed,r.chaos?.order,p=>p.hand.length>0);
}
function deal(r:Room){clearPeeks(r);picked.delete(r.jackaroo!);const j=r.jackaroo!;if(r.deck.length<16){r.deck=shuffle([...r.deck,...r.pile]);r.pile=[];j.deal=0;j.dealer=(j.dealer+1)%4;}const size=j.deal===2?5:4;j.deal=(j.deal+1)%3;j.handNumber++;r.round=j.handNumber;for(const p of r.players)p.hand=r.deck.splice(0,size);r.turn=(j.dealer+1)%4;r.busyUntil=Date.now()+2200;clock(r);emit(r,'jackarooDeal',undefined,undefined,{count:size,ends:r.busyUntil});recordMessage(r,'Jackaroo · hand '+j.handNumber+' · '+size+' cards each.');}
export function initJackaroo(r:Room){r.deck=shuffle((['♠','♥','♦','♣'] as Suit[]).flatMap(suit=>Array.from({length:13},(_,i)=>({id:'jack-'+randomUUID(),rank:i+1,suit}))));r.jackaroo={marbles:r.players.flatMap(p=>Array.from({length:4},(_,index)=>({id:p.id+':'+index,owner:p.id,index,pos:-1}))),dealer:randomInt(4),deal:0,handNumber:0,ends:0,burns:{},stuck:{}};deal(r);}
function advance(r:Room){if(!r.players.some(p=>p.hand.length)){deal(r);return;}const order=r.chaos?.order||r.players.map(p=>p.id),dir=r.rules.reverseTurns!==!!r.chaos?.reversed?-1:1;let at=order.indexOf(r.players[r.turn].id);for(let n=0;n<4;n++){at=(at+dir+4)%4;const i=r.players.findIndex(p=>p.id===order[at]);if(r.players[i].hand.length){r.turn=i;break;}}clock(r);}
/** Count the rounds a player has gone without a marble on the track. */
function stuck(r:Room,id:string){const j=r.jackaroo!;j.stuck[id]=jackStuck(j,r.players.map(p=>p.id),id)?(j.stuck[id]||0)+1:0;}
/** Every move of a hand, split into those that must be played and those that are only offered. */
function choices(r:Room,id:string){const j=r.jackaroo!,all=r.players.find(p=>p.id===id)!.hand.flatMap(c=>jackMoves(j,r.players.map(p=>p.id),r.rules,id,c,!!victim(r,id)).map(move=>({c,move}))),free=(o:{move:JackMove})=>jackOptional(j,o.move);return{must:all.filter(o=>!free(o)),may:all.filter(free)};}
export function skipJackaroo(r:Room,id:string,reason='Turn forfeited',cardId?:string){const p=r.players.find(p=>p.id===id)!;if(r.players[r.turn]?.id!==id||!p.hand.length)return;const at=cardId===undefined?randomInt(p.hand.length):p.hand.findIndex(c=>c.id===cardId);need(at>=0,'Choose a card from your hand to discard.');r.pile.push(p.hand.splice(at,1)[0]);r.bluffPlays++;emit(r,'jackarooDiscard',id,undefined,{text:reason});r.busyUntil=Date.now()+500;stuck(r,id);advance(r);}
function won(r:Room){const j=r.jackaroo!;for(let team=0;team<2;team++){const members=r.players.filter((_,i)=>i%2===team);if(members.every(p=>jackHome(j,p.id)===4)){r.phase='finished';r.winner='Team '+(team+1)+' · '+members.map(p=>p.name).join(' & ');j.ends=0;emit(r,'win',undefined,undefined,{winner:r.winner});return true;}}return false;}
function play(r:Room,id:string,card:Card,key:string,pick?:Action){const j=r.jackaroo!,ids=r.players.map(p=>p.id),p=r.players.find(p=>p.id===id)!,move=jackMoves(j,ids,r.rules,id,card,!!victim(r,id)).find(m=>m.key===key);need(move,'Choose a current legal move.');
 if(move!.kind==='burn'){
  const target=victim(r,id)!;
  const slot=pick?pick.slot:randomInt(target.hand.length);
  need(!pick||pick.target===target.id,'The next player has changed.');
  need(typeof slot==='number'&&Number.isInteger(slot)&&slot>=0&&slot<target.hand.length,'Pick a face-down card.');
  const pending=picked.get(j)??new Map<string,string>();
  pending.set(target.id,target.hand[slot as number].id);
  picked.set(j,pending);
  j.burns[target.id]=(j.burns[target.id]||0)+1;
 }
 const next=jackSimulate(j,ids,r.rules,move!,card,id)!;const before=j.marbles.map(m=>({...m}));j.marbles=next.marbles;r.pile.push(p.hand.splice(p.hand.findIndex(c=>c.id===card.id),1)[0]);r.bluffPlays++;

 const changed=j.marbles.filter(m=>m.pos!==before.find(b=>b.id===m.id)!.pos).map(m=>({id:m.id,owner:m.owner,index:m.index,from:before.find(b=>b.id===m.id)!.pos,to:m.pos}));
 for(const m of changed.filter(m=>m.to===-1))emit(r,'jackarooCapture',id,m.owner,{marble:m.id,text:'Marble sent to reserve'});
 for(const q of r.players)q.score=jackHome(j,q.id);
 r.busyUntil=Date.now()+1100;emit(r,'jackarooMove',id,undefined,{changed,rank:card.rank,suit:card.suit,text:move!.label,burned:!!move!.burnout});stuck(r,id);recordMessage(r,p.name+' · '+card.rank+card.suit+' · '+move!.label);if(!won(r))advance(r);
}
export function tickJackaroo(r:Room){const j=r.jackaroo;if(r.rules.game!=='jackaroo'||!j||r.phase!=='playing'||r.busyUntil>Date.now()||r.raid)return false;const p=r.players[r.turn];if(!p.hand.length){advance(r);return true;}if(j.burns[p.id]){j.burns[p.id]--;
 const chosen=picked.get(j)?.get(p.id);
 picked.get(j)?.delete(p.id);
 skipJackaroo(r,p.id,'Forced card burn',p.hand.some(c=>c.id===chosen)?chosen:undefined);return true;}if(Date.now()<j.ends)return false;const {must,may}=choices(r,p.id),list=must.length?must:may.filter(o=>o.move.burnout);if(list.length){const {c,move}=list[randomInt(list.length)];play(r,p.id,c,move.key);return true;}skipJackaroo(r,p.id,'No legal move · timer burn');return true;}
export function handleJackaroo(r:Room,id:string,a:Action){if(!a.type.startsWith('jackaroo'))return false;need(r.rules.game==='jackaroo'&&r.jackaroo&&r.phase==='playing','Start Jackaroo first.');const j=r.jackaroo!,p=r.players[r.turn];need(p.id===id&&r.busyUntil<=Date.now()&&Date.now()<j.ends,'Wait for your Jackaroo turn.');need(a.gameInstance===r.gameInstance&&a.hand===j.handNumber,'That hand has changed.');need(!j.burns[id],'Your next card must be burned.');if(a.type==='jackarooDiscard'){need(!choices(r,id).must.length,'You have a legal move and must play.');skipJackaroo(r,id,'No legal move · card discarded',typeof a.card==='string'?a.card:undefined);return true;}need(a.type==='jackarooPlay','Unknown Jackaroo action.');const card=p.hand.find(c=>c.id===a.card);need(card,'Select a card from your hand.');play(r,id,card!,String(a.move),a);return true;}
