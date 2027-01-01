import {blackjackOptions,blackjackTotal,type BlackjackView} from '../shared/club';
import type {Card,View} from '../shared/types';

export function blackjackPlay(
 r:View,b:BlackjackView,id:string,
 name:(id:string)=>string,cards:(list:(Card|null)[])=>string,
 button:(label:string,type:string,disabled?:boolean)=>string,
){
 const player=r.players.find(p=>p.id===id);
 const seat=b.seats.find(s=>s.id===id);
 if(!player||!seat)return '';
 const dealing=b.phase==='playing'&&r.busyUntil>Date.now();
 const mine=b.phase==='playing'&&r.players[r.turn]?.id===id&&seat.status==='playing'&&!dealing&&!b.revealPending;
 const options=blackjackOptions(seat,player.cash);
 const title=b.phase==='betting'?'Place your bet':b.phase==='result'?'Hand settled':b.phase==='dealer'?'Dealer’s turn':dealing?'Dealer is dealing':mine?'Your move':name(r.players[r.turn].id)+'’s move';
 const hands=seat.hands.map((hand,i)=>`<div class="bj-hand"><small>${seat.hands.length===1?'YOUR HAND':'HAND '+(i+1)} · ${blackjackTotal(hand.cards).total} · ${hand.bet} chips${mine&&seat.activeHand===i?' · <strong>Active</strong>':''}</small><div>${cards(hand.cards)}</div><small>${hand.outcome||hand.status}</small></div>`).join('');
 const roster=b.seats.map(s=>`<span><strong>${name(s.id)} · ${r.players.find(p=>p.id===s.id)!.cash} chips</strong><small>${s.hands.length?s.hands.map(h=>h.outcome||`${blackjackTotal(h.cards).total} · ${h.bet} chips`).join(' / '):s.status}</small></span>`).join('');
 let controls='';
 if(b.phase==='betting'&&seat.status==='betting'){
  controls=`<label>Bet<input id="bj-bet" type="number" min="${r.rules.blackjackMin}" max="${Math.min(r.rules.blackjackMax,Math.floor(player.cash))}" value="${r.rules.blackjackMin}"></label>${button('Lock bet','bjBet')}${button('Sit out','bjSitOut')}`;
 }else if(b.phase==='playing'){
  controls=button('Hit','bjHit',!mine)+button('Stand','bjStand',!mine)+button('Double','bjDouble',!mine||!options.double)+button('Split','bjSplit',!mine||!options.split);
 }
 const hidden=b.dealer.includes(null);
 const dealerText=hidden?' · hole card hidden':b.dealer.length?' · '+blackjackTotal(b.dealer.filter((c):c is Card=>!!c)).total:'';
 return `<section class="club-panel bj-panel"><div class="club-top"><div><small class="eyebrow">BLACKJACK · HAND ${b.round} / ${r.rules.blackjackRounds}</small><h3>${title}</h3></div><span data-countdown="${b.ends}"></span></div><div class="bj-table"><div><small>DEALER${dealerText}</small><div>${cards(b.dealer)||'Awaiting bets'}</div></div><div><small>${player.cash} CHIPS</small>${hands||`<div>${seat.openingBet?`${seat.openingBet} chips locked`:'No cards dealt'}</div>`}</div></div>${controls?`<div class="club-actions">${controls}</div>`:''}<div class="club-roster">${roster}</div></section>`;
}
