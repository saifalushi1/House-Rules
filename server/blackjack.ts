import {randomInt,randomUUID} from 'node:crypto';
import {blackjackMotion,blackjackOptions,blackjackTotal,type BlackjackHand,type BlackjackSeat,type BlackjackView} from '../shared/club.js';
import type {Action,Card,Room,Suit} from '../shared/types.js';
import {chaosGain} from './chaos.js';
import {emit} from './interactions.js';
import {recordMessage} from './messages.js';

function need(ok:unknown,text:string):asserts ok{if(!ok)throw Error(text);}

function shoe(r:Room){
 const tag=randomUUID();
 r.deck=Array.from({length:r.rules.blackjackDecks},(_,d)=>(['♠','♥','♦','♣'] as Suit[]).flatMap(suit=>Array.from({length:13},(_,i)=>({id:`bj-${tag}-${d}-${suit}-${i}`,rank:i+1,suit})))).flat();
 for(let i=r.deck.length-1;i>0;i--){const j=randomInt(i+1);[r.deck[i],r.deck[j]]=[r.deck[j],r.deck[i]];}
 emit(r,'bjShuffle');
}

function draw(r:Room):Card{
 // A long single-deck hand can empty the shoe. Never recycle live cards.
 if(!r.deck.length)shoe(r);
 return r.deck.pop()!;
}

function clock(r:Room,seconds=r.rules.blackjackSeconds){r.blackjack!.ends=Math.max(Date.now(),r.busyUntil)+seconds*1000;}

function finish(r:Room){
 const best=Math.max(...r.players.map(p=>p.cash));
 r.winner=r.players.filter(p=>p.cash===best).map(p=>p.name).join(' + ');
 r.phase='finished';
 emit(r,'win',undefined,undefined,{winner:r.winner});
}

function begin(r:Room,round:number){
 if(round>r.rules.blackjackRounds||r.players.every(p=>p.cash<r.rules.blackjackMin)){finish(r);return;}
 if(r.deck.length<Math.min(104,r.rules.blackjackDecks*52))shoe(r);
 r.round=round;
 r.blackjack={phase:'betting',round,ends:0,dealer:[],seats:r.players.map(p=>({
  id:p.id,openingBet:0,hands:[],activeHand:0,status:p.cash>=r.rules.blackjackMin?'betting':'sitout',startCash:p.cash,
 }))};
 clock(r);
 r.turn=0;
 emit(r,'bjBetting');
}

export function initBlackjack(r:Room){
 r.players.forEach(p=>p.cash=r.rules.pokerStack);
 shoe(r);
 begin(r,1);
}

function payout(hand:BlackjackHand,dealer:number,natural:boolean):[number,string]{
 const {status,bet,cards}=hand,total=blackjackTotal(cards).total;
 if(status==='forfeit')return [0,'Forfeit'];
 if(total>21)return [0,'Bust'];
 if(status==='natural')return natural?[bet,'Push']:[bet*2.5,'Blackjack · 3:2'];
 if(natural)return [0,'Dealer blackjack'];
 if(dealer>21||total>dealer)return [bet*2,dealer>21?'Dealer bust':'Win'];
 if(total===dealer)return [bet,'Push'];
 return [0,'Lose'];
}

function settle(r:Room){
 const b=r.blackjack!,dealer=blackjackTotal(b.dealer).total,natural=b.dealer.length===2&&dealer===21;
 for(const s of b.seats){
  if(!s.hands.length)continue;
  const p=r.players.find(p=>p.id===s.id)!;
  for(const hand of s.hands){
   const [returned,outcome]=payout(hand,dealer,natural);
   Object.assign(hand,{returned,outcome});
   p.cash+=returned;
  }
  s.status='done';
  const profit=Math.max(0,p.cash-s.startCash),adjusted=chaosGain(r,p.id,profit,'blackjack');
  p.cash+=adjusted-profit;
  p.score=p.cash-r.rules.pokerStack;
  const result=s.hands.map(hand=>hand.outcome).join(' / ')+(adjusted===profit?'':' · chaos profit '+adjusted);
  recordMessage(r,`${p.name}: ${result} · ${p.cash} chips.`);
 }
 b.phase='result';
 clock(r,5);
 emit(r,'bjResult',undefined,undefined,{dealer});
}

function nextPlayer(r:Room){
 const b=r.blackjack!,order=r.chaos?.order||r.players.map(p=>p.id);
 const pending=order.map(id=>b.seats.find(s=>s.id===id)).find(s=>s?.status==='playing');
 if(pending){r.turn=r.players.findIndex(p=>p.id===pending.id);clock(r);return;}
 b.phase='dealer';
 clock(r,1);
 emit(r,'bjDealer');
 if(b.seats.every(s=>s.hands.every(h=>h.status!=='stand')))settle(r);
}

function finishHand(r:Room,s:BlackjackSeat){
 const next=s.hands.findIndex(h=>h.status==='playing');
 if(next<0){s.status='done';nextPlayer(r);}
 else{s.activeHand=next;if(r.players[r.turn]?.id===s.id)clock(r);}
}

function deal(r:Room){
 const b=r.blackjack!,active=b.seats.filter(s=>s.openingBet>0);
 if(!active.length){b.phase='result';clock(r,4);recordMessage(r,'No bets this hand. Preparing the next betting window.');return;}
 for(const s of active)s.hands=[{bet:s.openingBet,cards:[],status:'playing'}];
 for(let pass=0;pass<2;pass++){
  for(const s of active)s.hands[0].cards.push(draw(r));
  b.dealer.push(draw(r));
 }
 for(const s of active){
  const hand=s.hands[0];
  if(blackjackTotal(hand.cards).total===21)hand.status='natural';
  s.status=hand.status==='natural'?'done':'playing';
 }
 b.phase='playing';
 const count=(active.length+1)*2;
 r.busyUntil=Date.now()+(count-1)*blackjackMotion.interval+blackjackMotion.slide;
 emit(r,'bjDeal',undefined,undefined,{count});
 if(blackjackTotal(b.dealer).total===21||active.every(s=>s.status==='done')){
  b.revealPending=true;
  b.ends=r.busyUntil;
 }else nextPlayer(r);
}

export function blackjackView(r:Room):BlackjackView|undefined{
 const b=r.blackjack;
 if(!b)return;
 return {...b,seats:b.seats.map(({startCash,...s})=>s),dealer:b.dealer.map((c,i)=>i===1&&b.phase==='playing'?null:c)};
}

export function abortBlackjack(r:Room){
 const b=r.blackjack;
 if(!b||b.phase==='result')return;
 for(const s of b.seats){
  const p=r.players.find(p=>p.id===s.id)!;
  p.cash+=s.hands.length?s.hands.reduce((sum,hand)=>sum+hand.bet,0):s.openingBet;
  s.openingBet=0;
 }
 b.phase='result';
 b.ends=0;
}

export function forfeitBlackjack(r:Room,id:string){
 const b=r.blackjack!,s=b.seats.find(s=>s.id===id);
 if(!s)return;
 if(b.phase==='betting'){
  r.players.find(p=>p.id===id)!.cash+=s.openingBet;
  s.openingBet=0;
  s.status='sitout';
  if(b.seats.every(s=>s.status!=='betting'))deal(r);
 }else if(b.phase==='playing'&&s.status==='playing'&&!b.revealPending){
  s.hands[s.activeHand].status='forfeit';
  finishHand(r,s);
 }
 emit(r,'bjForfeit',id);
}

export function tickBlackjack(r:Room){
 const b=r.blackjack;
 if(r.rules.game!=='blackjack'||r.phase!=='playing'||!b||r.busyUntil>Date.now())return false;
 const animationEnded=r.busyUntil>0;
 if(animationEnded)r.busyUntil=0;
 if(Date.now()<b.ends)return animationEnded;
 if(b.phase==='betting'){
  for(const s of b.seats)if(s.status==='betting')s.status='sitout';
  deal(r);
 }else if(b.phase==='playing'){
  if(b.revealPending){
   b.revealPending=false;
   emit(r,'bjDealer');
   settle(r);
  }else{
   const s=b.seats.find(s=>s.id===r.players[r.turn].id)!;
   s.hands[s.activeHand].status='stand';
   finishHand(r,s);
  }
 }else if(b.phase==='dealer'){
  const d=blackjackTotal(b.dealer);
  if(d.total<17||d.total===17&&d.soft&&r.rules.blackjackHitSoft17){
   b.dealer.push(draw(r));
   clock(r,1);
   emit(r,'bjDealerHit');
  }else settle(r);
 }else begin(r,b.round+1);
 return true;
}

export function handleBlackjack(r:Room,id:string,a:Action){
 if(!a.type.startsWith('bj'))return false;
 const b=r.blackjack,p=r.players.find(p=>p.id===id)!;
 need(r.phase==='playing'&&r.rules.game==='blackjack'&&b,'Start Blackjack first.');
 need(Date.now()<b.ends,'The decision window closed.');
 const s=b.seats.find(s=>s.id===id)!;
 if(a.type==='bjBet'||a.type==='bjSitOut'){
  need(b.phase==='betting'&&s.status==='betting','Your bet is already locked.');
  need(!a.pairBet&&!a.trioBet,'Only one opening bet is allowed.');
  const bet=a.type==='bjSitOut'?0:a.bet;
  need(typeof bet==='number'&&Number.isSafeInteger(bet),'Use a whole-chip bet.');
  need(a.type==='bjSitOut'||bet>=r.rules.blackjackMin&&bet<=r.rules.blackjackMax,'Choose a bet within the limits.');
  need(bet<=p.cash,'Not enough chips.');
  s.openingBet=bet;
  p.cash-=bet;
  s.status=bet?'waiting':'sitout';
  if(bet)emit(r,'bjBet',id);
  if(b.seats.every(s=>s.status!=='betting'))deal(r);
  return true;
 }
 need(b.phase==='playing'&&!b.revealPending&&r.players[r.turn].id===id&&s.status==='playing','Wait for your Blackjack turn.');
 need(r.busyUntil<=Date.now(),'Wait for the deal animation.');
 need(['bjHit','bjStand','bjDouble','bjSplit'].includes(a.type),'Choose hit, stand, double or split.');
 const hand=s.hands[s.activeHand],options=blackjackOptions(s,p.cash);
 if(a.type==='bjSplit'){
  need(options.split,'Split needs a matching pair and enough chips.');
  p.cash-=hand.bet;
  const second=hand.cards.pop()!,aces=second.rank===1;
  hand.cards.push(draw(r));
  s.hands.push({bet:hand.bet,cards:[second,draw(r)],status:'playing'});
  for(const splitHand of s.hands)if(aces||blackjackTotal(splitHand.cards).total===21)splitHand.status='stand';
  r.busyUntil=Date.now()+blackjackMotion.interval+blackjackMotion.slide;
  emit(r,'bjSplit',id);
  finishHand(r,s);
  return true;
 }
 if(a.type==='bjDouble'){
  need(options.double,'Double needs two cards and enough chips.');
  p.cash-=hand.bet;
  hand.bet*=2;
 }
 if(a.type==='bjStand')emit(r,'bjStand',id);
 else{
  hand.cards.push(draw(r));
  r.busyUntil=Date.now()+blackjackMotion.slide;
  emit(r,'bjHit',id,undefined,{hand:s.activeHand});
 }
 const total=blackjackTotal(hand.cards).total;
 if(total>21)hand.status='bust';
 else if(a.type==='bjStand'||a.type==='bjDouble'||total===21)hand.status='stand';
 if(hand.status!=='playing')finishHand(r,s);
 else clock(r);
 return true;
}
