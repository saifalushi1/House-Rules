import {test} from 'node:test';import assert from 'node:assert/strict';
import {act,makeRoom,player,start,tick,view,validateRules} from '../server/engine.js';
import {defaults,type Room,type Card,type Rules,type Suit} from '../shared/types.js';
import {jackBurnTarget,jackMoves,jackSimulate,jackHome,jackCell,jackControlled,jackPoint,jackPath,JACK_GATE,JACK_HOME,JACK_TRACK,type JackMove} from '../shared/jackaroo.js';
import {skipJackaroo} from '../server/jackaroo.js';import {chaosPenalty} from '../server/chaos.js';
import {chaosUnavailable} from '../shared/chaos-policy.js';
function setup(extra:Partial<Rules>={}){const r=makeRoom('JACK','p0');r.rules={...defaults,game:'jackaroo',rooftopAntics:false,soreLoser:false,...extra};r.players=Array.from({length:4},(_,i)=>player('p'+i,'Player '+i,i));start(r);r.busyUntil=0;r.turn=0;return r;}
const ids=(r:Room)=>r.players.map(p=>p.id),marble=(r:Room,id='p0:0')=>r.jackaroo!.marbles.find(m=>m.id===id)!;
function card(rank:number,suit:Suit='♠'):Card{return{id:'test-'+rank+suit,rank,suit};}
function target(r:Room,actor:string){return jackBurnTarget(r.players,actor,r.rules.reverseTurns!==!!r.chaos?.reversed,r.chaos?.order,p=>p.hand.length>0);}
function moves(r:Room,c:Card,actor='p0'){return jackMoves(r.jackaroo!,ids(r),r.rules,actor,c,!!target(r,actor));}
function hand(r:Room,c:Card){r.players[0].hand=[c,card(3,'♥')];r.turn=0;r.busyUntil=0;r.jackaroo!.ends=Date.now()+60000;}
function play(r:Room,c:Card,m:JackMove){hand(r,c);act(r,'p0',{type:'jackarooPlay',gameInstance:r.gameInstance,hand:r.jackaroo!.handNumber,card:c.id,move:m.key,...(m.kind==='burn'?{target:target(r,'p0')!.id,slot:0}:{})});}

test('Jackaroo validates its preset, exact four players and all house parameters',()=>{assert.equal(validateRules({...defaults,game:'jackaroo',decks:3,maxPlayers:8}).maxPlayers,4);assert.equal(validateRules({...defaults,game:'jackaroo',decks:3}).decks,1);for(const n of [1,2,3,5]){const r=makeRoom('BAD','p0');r.rules={...defaults,game:'jackaroo'};r.players=Array.from({length:n},(_,i)=>player('p'+i,'P'+i,i));assert.throws(()=>start(r),/four players/i);assert.equal(r.phase,'lobby');}for(const change of [{jackarooSeconds:1},{jackarooSeconds:20.5},{jackarooKingSweep:'yes'}])assert.throws(()=>validateRules({...defaults,game:'jackaroo',...change}));});
test('deal cycles 4–4–5, conserves one deck and rotates dealer after the deck is exhausted',()=>{const r=setup(),dealer=r.jackaroo!.dealer;assert.ok(r.players.every(p=>p.hand.length===4));for(const count of [4,5,4]){let old=r.jackaroo!.handNumber;while(r.jackaroo!.handNumber===old){r.busyUntil=0;skipJackaroo(r,r.players[r.turn].id);}assert.ok(r.players.every(p=>p.hand.length===count));assert.equal(new Set([...r.deck,...r.pile,...r.players.flatMap(p=>p.hand)].map(c=>c.id)).size,52);}assert.equal(r.jackaroo!.dealer,(dealer+1)%4);assert.equal(r.round,4);});
test('wire views contain only the recipient’s cards and no undealt stock',()=>{const r=setup();for(const p of r.players){const v=view(r,p.id),text=JSON.stringify(v);assert.equal(v.hand.length,4);assert.equal('deck' in v,false);for(const other of r.players.filter(o=>o.id!==p.id))for(const c of other.hand)assert.equal(text.includes(c.id),false);assert.equal(v.jackaroo!.marbles.length,16);}});
test('Ace and King enter reserve marbles; ordinary cards cannot enter',()=>{const r=setup();for(const rank of [1,13])assert.equal(moves(r,card(rank)).filter(m=>m.kind==='enter').length,4);assert.equal(moves(r,card(2)).length,0);const c=card(1);play(r,c,moves(r,c)[0]);assert.equal(marble(r).pos,0);assert.equal(r.players[0].hand.length,1);assert.equal(r.pile.at(-1)!.id,c.id);});
test('Ace offers one or eleven and four moves backwards from base as a shortcut',()=>{const r=setup();marble(r).pos=0;assert.deepEqual(moves(r,card(1)).filter(m=>m.kind==='move').map(m=>m.steps[0].count),[1,11]);const c=card(4);play(r,c,moves(r,c)[0]);assert.equal(marble(r).pos,72);});
test('protected starts block passing, capture and Jack exchanges; the house toggle can disable this',()=>{const r=setup();marble(r).pos=17;marble(r,'p3:0').pos=0;assert.equal(moves(r,card(3)).length,0);assert.equal(moves(r,card(2)).length,0);assert.equal(moves(r,card(11)).length,0);r.rules.jackarooProtectedStart=false;assert.ok(moves(r,card(2)).length);});
test('ordinary moves jump over a teammate’s marble everywhere, its protected start included, but never over their own',()=>{
 const r=setup();marble(r).pos=36;marble(r,'p2:0').pos=0;assert.equal(jackCell(marble(r,'p2:0'),ids(r)),38);
 assert.equal(moves(r,card(2)).length,0,'nobody lands on a protected start');
 const m=moves(r,card(3)).find(m=>m.steps[0].marble==='p0:0')!;assert.ok(m);play(r,card(3),m);assert.equal(marble(r).pos,39);assert.equal(marble(r,'p2:0').pos,0);
 const k=setup();marble(k).pos=36;marble(k,'p2:0').pos=0;assert.ok(!moves(k,card(13)).some(m=>m.kind==='move'),'even a teammate’s start stops the king');
 const t=setup();marble(t).pos=36;marble(t,'p2:0').pos=2;assert.ok(moves(t,card(6)).some(m=>m.steps[0].marble==='p0:0'));
 const own=setup();marble(own).pos=36;marble(own,'p0:1').pos=38;assert.ok(!moves(own,card(3)).some(m=>m.steps[0].marble==='p0:0'));
});
test('ordinary landing captures an opposing marble and records an atomic capture event',()=>{const r=setup();marble(r).pos=18;marble(r,'p3:0').pos=2;const c=card(3);play(r,c,moves(r,c)[0]);assert.equal(marble(r).pos,21);assert.equal(marble(r,'p3:0').pos,-1);assert.ok(r.events.some(e=>e.kind==='jackarooCapture'&&e.target==='p3'));});
test('own marbles block movement; King sweep removes own and opponent marbles along the path',()=>{const r=setup();marble(r).pos=20;marble(r,'p0:1').pos=22;marble(r,'p3:0').pos=5;assert.ok(!moves(r,card(3)).some(m=>m.steps[0].marble==='p0:0'));const c=card(13),m=moves(r,c).find(m=>m.kind==='move'&&m.steps[0].marble==='p0:0')!;assert.ok(m);play(r,c,m);assert.equal(marble(r).pos,33);assert.equal(marble(r,'p0:1').pos,-1);assert.equal(marble(r,'p3:0').pos,-1);});
test('failed King paths do not partially capture earlier marbles',()=>{const r=setup();marble(r).pos=10;marble(r,'p0:1').pos=12;marble(r,'p3:0').pos=0;const before=structuredClone(r.jackaroo);assert.ok(!moves(r,card(13)).some(m=>m.kind==='move'&&m.steps[0].marble==='p0:0'));assert.deepEqual(r.jackaroo,before);});
test('safety entry requires exact available slots, with no jumping or backwards escape',()=>{const r=setup();marble(r).pos=JACK_GATE;assert.ok(moves(r,card(4)).length);assert.ok(moves(r,card(3)).some(m=>m.steps[0].count===3));marble(r,'p0:1').pos=JACK_HOME+1;assert.ok(!moves(r,card(3)).some(m=>m.steps[0].marble==='p0:0'));marble(r).pos=JACK_HOME+3;assert.ok(!moves(r,card(1)).some(m=>m.steps[0].marble==='p0:0'));assert.ok(!moves(r,card(4)).some(m=>m.steps[0].marble==='p0:0'));});
test('Jack swaps unprotected different colors while keeping ownership and progress coordinates',()=>{const r=setup();marble(r).pos=2;marble(r,'p3:0').pos=8;const c=card(11),m=moves(r,c).find(m=>m.target==='p3:0')!;play(r,c,m);assert.equal(jackCell(marble(r),ids(r)),27);assert.equal(jackCell(marble(r,'p3:0'),ids(r)),2);assert.equal(marble(r).owner,'p0');});
test('five can move another track marble, but not a protected start; disabling it restricts control',()=>{const r=setup();marble(r,'p3:0').pos=8;assert.ok(moves(r,card(5)).some(m=>m.steps[0].marble==='p3:0'));r.rules.jackarooFiveAny=false;assert.equal(moves(r,card(5)).length,0);r.rules.jackarooFiveAny=true;marble(r,'p3:0').pos=0;assert.equal(moves(r,card(5)).length,0);});
test('seven can split exactly seven between distinct marbles and respects the house toggle',()=>{const r=setup();marble(r).pos=3;marble(r,'p0:1').pos=20;const c=card(7),m=moves(r,c).find(m=>m.steps.length===2&&m.steps[0].count===2&&m.steps[0].marble==='p0:0')!;assert.ok(m);play(r,c,m);assert.equal(marble(r).pos,5);assert.equal(marble(r,'p0:1').pos,25);r.rules.jackarooSplitSeven=false;assert.ok(moves(r,c).every(m=>m.steps.length===1));});
test('split seven may finish the last own marble then spend its remainder on the partner',()=>{const r=setup();for(let i=0;i<4;i++)marble(r,'p0:'+i).pos=i?JACK_HOME+4-i:JACK_GATE;marble(r,'p2:0').pos=20;const c=card(7),m=moves(r,c).find(m=>m.steps[0].marble==='p0:0'&&m.steps[0].count===1&&m.steps[1]?.marble==='p2:0')!;assert.ok(m);play(r,c,m);assert.equal(jackHome(r.jackaroo!,'p0'),4);assert.equal(marble(r,'p2:0').pos,26);assert.equal(jackControlled(r.jackaroo!,ids(r),'p0'),'p2');});
test('every Queen moves twelve in all suits, including legacy imported Queen-burn rules',()=>{for(const suit of ['♠','♥','♦','♣'] as Suit[]){const r=setup(validateRules({...defaults,game:'jackaroo',jackarooRedQueenBurn:true}));marble(r).pos=1;const c=card(12,suit),options=moves(r,c);assert.equal('jackarooRedQueenBurn' in r.rules,false);assert.equal(options.length,1);assert.equal(options[0].kind,'move');assert.equal(options[0].steps[0].count,12);play(r,c,options[0]);assert.equal(marble(r).pos,13);assert.equal(Object.keys(r.jackaroo!.burns).length,0);assert.equal(r.turn,1);}});
test('ten offers movement or a forced burn, with a house toggle for movement only',()=>{const r=setup();marble(r).pos=1;assert.ok(moves(r,card(10)).some(m=>m.kind==='burn'));assert.ok(moves(r,card(10)).some(m=>m.kind==='move'&&m.steps[0].count===10));r.rules.jackarooTenBurn=false;assert.ok(moves(r,card(10)).every(m=>m.kind==='move'));});
test('forced burns consume one card on the next turn and cannot be bypassed by playing',()=>{const r=setup(),c=card(10);play(r,c,moves(r,c)[0]);assert.equal(r.turn,1);assert.equal(r.jackaroo!.burns.p1,1);r.busyUntil=0;const size=r.players[1].hand.length;assert.throws(()=>act(r,'p1',{type:'jackarooPlay',gameInstance:r.gameInstance,hand:r.jackaroo!.handNumber,card:r.players[1].hand[0].id,move:'burn:'}),/burned/);tick(r);assert.equal(r.players[1].hand.length,size-1);assert.equal(r.turn,2);});
test('players must use any legal card; a genuinely stuck hand can discard exactly one',()=>{const r=setup();r.players[0].hand=[card(1),card(2)];assert.throws(()=>act(r,'p0',{type:'jackarooDiscard',gameInstance:r.gameInstance,hand:r.jackaroo!.handNumber}),/legal move/);r.players[0].hand=[card(2),card(3)];act(r,'p0',{type:'jackarooDiscard',gameInstance:r.gameInstance,hand:r.jackaroo!.handNumber,card:card(2).id});assert.equal(r.players[0].hand[0].rank,3);assert.equal(r.players[0].hand.length,1);assert.equal(r.turn,1);});
test('illegal, foreign, stale and out-of-turn actions cannot change cards or marbles',()=>{const r=setup(),c=card(1);hand(r,c);const before=JSON.stringify([r.jackaroo,r.players.map(p=>p.hand)]);for(const a of [{type:'jackarooPlay',card:c.id,move:'forged'},{type:'jackarooPlay',card:'foreign',move:'enter:p0:0/0'},{type:'jackarooPlay',card:c.id,move:'enter:p0:0/0',hand:999}])assert.throws(()=>act(r,'p0',{gameInstance:r.gameInstance,hand:r.jackaroo!.handNumber,...a}));assert.throws(()=>act(r,'p1',{type:'jackarooDiscard',gameInstance:r.gameInstance,hand:r.jackaroo!.handNumber}));assert.equal(JSON.stringify([r.jackaroo,r.players.map(p=>p.hand)]),before);});
test('a timer plays a legal card, or discards when stuck; empty active hands advance',()=>{const r=setup();r.players[0].hand=[card(1),card(3)];r.jackaroo!.ends=1;tick(r);assert.ok(r.jackaroo!.marbles.some(m=>m.owner==='p0'&&m.pos===0));r.turn=0;r.busyUntil=0;r.players[0].hand=[];tick(r);assert.notEqual(r.turn,0);});
test('all eight allied safe marbles win; one completed player alone only gains partner control',()=>{const r=setup();for(const owner of ['p0','p2'])for(let i=0;i<4;i++)marble(r,owner+':'+i).pos=JACK_HOME+i;marble(r).pos=JACK_GATE;const c=card(1);play(r,c,moves(r,c).find(m=>m.kind==='move'&&m.steps[0].count===1)!);assert.equal(r.phase,'finished');assert.ok(r.winner!.startsWith('Team 1'));assert.equal(jackHome(r.jackaroo!,'p0'),4);assert.equal(jackHome(r.jackaroo!,'p2'),4);assert.equal(r.jackaroo!.ends,0);});
test('shared peeking rejects teammates, delays opponent cards and increments cooldown progress per play',()=>{const r=setup({allowPeeking:true});assert.throws(()=>act(r,'p0',{type:'peek',target:'p2'}),/teammate/);act(r,'p0',{type:'peek',target:'p1'});assert.equal(view(r,'p0').peek,undefined);act(r,'p1',{type:'catch',target:'p0'});assert.equal(r.players[0].peekBlockedUntil,8);skipJackaroo(r,'p0');assert.equal(r.bluffPlays,1);});
test('Jackaroo chaos uses real hands, safe-marble standings and card burns while hiding incompatible effects',()=>{const r=setup({chaosHotPotato:true,chaosCyclone:true,chaosBanned:true,chaosWarp:true,chaosTableFlip:true});for(const k of ['chaosDouble','chaosSeatRoulette','chaosDie','chaosRobin','chaosBlackout'] as const)assert.ok(chaosUnavailable(k,r.rules));const n=r.players[0].hand.length;r.chaos!.hot!.player='p0';r.chaos!.hot!.ends=1;tick(r);assert.equal(r.players[0].hand.length,n-1);r.busyUntil=0;chaosPenalty(r,'p1','word');tick(r);assert.equal(r.players[1].hand.length,3);});
test('Time Warp restores Jackaroo state and cards; only the host may restart or end',()=>{const r=setup({chaosWarp:true}),c=card(1);play(r,c,moves(r,c)[0]);r.busyUntil=0;act(r,'p1',{type:'chaosRequestWarp'});act(r,'p2',{type:'chaosVote',yes:true});act(r,'p3',{type:'chaosVote',yes:true});assert.equal(marble(r).pos,-1);assert.ok(r.players[0].hand.some(x=>x.id===c.id));assert.throws(()=>act(r,'p1',{type:'endGame'}));act(r,'p0',{type:'endGame'});assert.equal(r.winner,undefined);act(r,'p0',{type:'restart'});assert.ok(r.jackaroo!.marbles.every(m=>m.pos===-1));assert.equal(r.jackaroo!.handNumber,1);});
test('random legal play preserves deck, marble identity and board occupancy over hundreds of turns',()=>{const r=setup();for(let turn=0;turn<600&&r.phase==='playing';turn++){r.busyUntil=0;const p=r.players[r.turn];if(!p.hand.length||r.jackaroo!.burns[p.id]){tick(r);continue;}const options=p.hand.flatMap(c=>moves(r,c,p.id).map(m=>({c,m})));if(options.length){const {c,m}=options[turn%options.length];act(r,p.id,{type:'jackarooPlay',gameInstance:r.gameInstance,hand:r.jackaroo!.handNumber,card:c.id,move:m.key,...(m.kind==='burn'?{target:target(r,p.id)!.id,slot:0}:{})});}else act(r,p.id,{type:'jackarooDiscard',gameInstance:r.gameInstance,hand:r.jackaroo!.handNumber});const deck=[...r.deck,...r.pile,...r.players.flatMap(p=>p.hand)];assert.equal(deck.length,52);assert.equal(new Set(deck.map(c=>c.id)).size,52);assert.equal(r.jackaroo!.marbles.length,16);const occupied=new Set<number>();for(const m of r.jackaroo!.marbles){assert.ok(m.pos>=-1&&m.pos<=JACK_HOME+3);const at=jackCell(m,ids(r));if(at>=0){assert.ok(!occupied.has(at));occupied.add(at);}}}});

test('Cyclone passes actual Jackaroo hands without changing marbles or partnership seats',()=>{const r=setup({chaosCyclone:true});const hands=r.players.map(p=>p.hand),board=structuredClone(r.jackaroo!.marbles);r.chaos!.pendingCyclone=true;tick(r);assert.deepEqual(r.players.map(p=>p.hand),[hands[1],hands[2],hands[3],hands[0]]);assert.deepEqual(r.jackaroo!.marbles,board);assert.deepEqual(ids(r),['p0','p1','p2','p3']);});
test('Jackaroo Table Flip uses allied safe-marble totals and ends without a winner',()=>{const r=setup({chaosTableFlip:true});marble(r,'p0:0').pos=JACK_HOME+3;assert.throws(()=>act(r,'p0',{type:'chaosFlip'}),/lowest/);act(r,'p1',{type:'chaosFlip'});assert.equal(r.phase,'finished');assert.equal(r.winner,undefined);assert.equal(r.endReason,'tableFlip');});
test('Jackaroo capture spins a dare for the captured owner, and opposing boxing swaps real hands',()=>{const r=setup({chaosDare:true,chaosRaid:true,chaosDares:'Wave'});marble(r).pos=18;marble(r,'p3:0').pos=2;const c=card(3);play(r,c,moves(r,c)[0]);assert.equal(r.chaos!.dares!.p3,'Wave');act(r,'p3',{type:'chaosCompleteDare'});r.busyUntil=0;assert.throws(()=>act(r,'p0',{type:'raidOffer',target:'p2'}),/partner/);const a=r.players[0].hand,b=r.players[1].hand;act(r,'p0',{type:'raidOffer',target:'p1'});act(r,'p1',{type:'raidAccept'});for(let i=0;i<3;i++){r.raid!.ends=1;tick(r);act(r,'p0',{type:'raidMove',move:'jab'});act(r,'p1',{type:'raidMove',move:'hook'});r.raid!.ends=1;tick(r);}assert.deepEqual(r.players[0].hand,b);assert.deepEqual(r.players[1].hand,a);});
test('a complete Jackaroo turn has marble motion and capture sounds with no hidden card data in its event',()=>{const r=setup();marble(r).pos=6;const c=card(2);play(r,c,moves(r,c)[0]);const e=r.events.find(e=>e.kind==='jackarooMove')!;assert.equal(e.data.rank,2);assert.equal(e.data.suit,'♠');assert.deepEqual((e.data.changed as {from:number;to:number}[]).map(m=>[m.from,m.to]),[[6,8]]);for(const other of r.players.slice(1))for(const card of other.hand)assert.equal(JSON.stringify(e).includes(card.id),false);});
test('the board gives all sixteen marbles a finite spot of their own and deals private hands',()=>{
 const r=setup(),spots=r.jackaroo!.marbles.map(m=>jackPoint(m,ids(r)));
 assert.equal(spots.length,16);
 for(const at of spots)assert.ok(Number.isFinite(at.x)&&Number.isFinite(at.z));
 assert.equal(new Set(spots.map(p=>p.x.toFixed(3)+','+p.z.toFixed(3))).size,16);
 assert.equal(view(r,'p0').hand.length,4);
});
test('the track matches a real board: 76 holes in one ring, 19 per player, lanes opening two holes before the start',()=>{
 const r=setup(),at=(owner:string,pos:number,index=0)=>jackPoint({id:'',owner,index,pos},ids(r)),far=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
 assert.equal(JACK_TRACK,76);const ring=Array.from({length:JACK_TRACK},(_,p)=>at('p0',p));
 for(let p=0;p<JACK_TRACK;p++){const gap=far(ring[p],ring[(p+1)%JACK_TRACK]);assert.ok(gap>1.2&&gap<1.5,'hole '+p+' is '+gap+' from the next');}
 for(const owner of ids(r)){const holes=Array.from({length:4},(_,i)=>at(owner,JACK_HOME+i)),gate=at(owner,JACK_GATE);
  assert.ok(far(gate,holes[0])<far(at(owner,0),holes[0]),'the lane opens at the turn, not at the start');
  for(const h of holes)for(const t of ring)assert.ok(far(h,t)>1.3);
  for(let i=0;i<4;i++)for(const t of ring)assert.ok(far(at(owner,-1,i),t)>1.2,'the waiting square keeps clear of the track');}
 // Every square of waiting marbles lies on its owner's side of the board.
 assert.ok(at('p0',-1).z>10);assert.ok(at('p1',-1).x>10);assert.ok(at('p2',-1).z<-10);assert.ok(at('p3',-1).x<-10);
});
test('a marble standing on its own start never keeps the others from coming home',()=>{const r=setup();marble(r).pos=0;marble(r,'p0:1').pos=JACK_GATE-1;const m=moves(r,card(3)).find(m=>m.steps[0].marble==='p0:1')!;assert.ok(m);play(r,card(3),m);assert.equal(marble(r,'p0:1').pos,JACK_HOME+1);assert.equal(marble(r).pos,0);assert.equal(r.players[0].score,1);});
test('a marble that is home is never forced to move, but may still make room',()=>{
 const r=setup();marble(r).pos=JACK_HOME;const two=card(2);r.players[0].hand=[two];r.turn=0;r.busyUntil=0;r.jackaroo!.ends=Date.now()+60000;
 assert.equal(moves(r,two).length,1);act(r,'p0',{type:'jackarooDiscard',gameInstance:r.gameInstance,hand:r.jackaroo!.handNumber,card:two.id});assert.equal(marble(r).pos,JACK_HOME);
 const q=setup();marble(q).pos=JACK_HOME;play(q,card(2),moves(q,card(2))[0]);assert.equal(marble(q).pos,JACK_HOME+2);
 const t=setup();marble(t).pos=JACK_HOME;t.players[0].hand=[card(2)];t.jackaroo!.ends=1;tick(t);assert.equal(marble(t).pos,JACK_HOME,'the clock leaves it alone too');
 const f=setup();marble(f).pos=JACK_HOME;marble(f,'p0:1').pos=5;f.players[0].hand=[card(2)];assert.throws(()=>act(f,'p0',{type:'jackarooDiscard',gameInstance:f.gameInstance,hand:f.jackaroo!.handNumber,card:card(2).id}),/legal move/);
});
test('three rounds without a marble out allow burning any card to bring one out',()=>{
 const r=setup(),round=()=>{r.busyUntil=0;r.turn=0;r.players[0].hand=[card(2),card(9),card(3)];r.jackaroo!.ends=Date.now()+60000;};
 for(let n=0;n<3;n++){round();assert.equal(moves(r,card(9)).length,0);act(r,'p0',{type:'jackarooDiscard',gameInstance:r.gameInstance,hand:r.jackaroo!.handNumber,card:card(2).id});}
 round();const out=moves(r,card(9));assert.equal(out.length,4);assert.ok(out.every(m=>m.kind==='enter'&&m.burnout));
 act(r,'p0',{type:'jackarooDiscard',gameInstance:r.gameInstance,hand:r.jackaroo!.handNumber,card:card(2).id});round();
 act(r,'p0',{type:'jackarooPlay',gameInstance:r.gameInstance,hand:r.jackaroo!.handNumber,card:card(9).id,move:moves(r,card(9))[2].key});
 assert.equal(marble(r,'p0:2').pos,0);assert.equal(r.pile.at(-1)!.rank,9);assert.equal(r.jackaroo!.stuck.p0,0);assert.equal(r.events.at(-1)!.data.burned,true);assert.ok(moves(r,card(9)).every(m=>m.kind==='move'));
 const off=setup({jackarooStuckRounds:0});off.jackaroo!.stuck.p0=50;assert.equal(moves(off,card(9)).length,0);
 const slow=setup();slow.jackaroo!.stuck.p0=3;slow.players[0].hand=[card(9)];slow.jackaroo!.ends=1;tick(slow);assert.equal(slow.jackaroo!.marbles.filter(m=>m.owner==='p0'&&m.pos===0).length,1,'the clock takes the offer');
});
test('a five played by someone else pushes a marble past its lane instead of into it',()=>{const r=setup();marble(r,'p3:0').pos=JACK_GATE-1;const m=moves(r,card(5)).find(m=>m.steps[0].marble==='p3:0')!;assert.ok(m);play(r,card(5),m);assert.equal(marble(r,'p3:0').pos,2);});
test('an enemy five knocks a marble out of scoring range from every hole before its lane, while its owner would score',()=>{
 for(const [from,to] of [[71,0],[72,1],[73,2],[JACK_GATE,3]]){const r=setup();marble(r,'p1:0').pos=from;const m=moves(r,card(5)).find(m=>m.steps[0].marble==='p1:0')!;assert.ok(m,'from '+from);play(r,card(5),m);assert.equal(marble(r,'p1:0').pos,to);assert.equal(jackHome(r.jackaroo!,'p1'),0);}
 const own=setup();marble(own).pos=72;const m=moves(own,card(5))[0];play(own,card(5),m);assert.equal(marble(own).pos,JACK_HOME+2);
});
test('the drawn path of a marble crosses exactly the holes it was played',()=>{assert.deepEqual(jackPath(73,JACK_HOME+1),[74,76,77]);assert.deepEqual(jackPath(75,1),[0,1]);assert.deepEqual(jackPath(2,74,true),[1,0,75,74]);assert.deepEqual(jackPath(JACK_HOME,JACK_HOME+2),[77,78]);});
test('an ace or king offers every waiting marble next to the marble on the track',()=>{const r=setup();marble(r).pos=5;for(const rank of[1,13]){const all=moves(r,card(rank));assert.equal(all.filter(m=>m.kind==='enter').length,3);assert.ok(all.some(m=>m.kind==='move'));}});

test('Kings may reach but never cross another start, even empty or with protection off',()=>{
 for(const base of [19,38,57])for(const sweep of [true,false]){
  const r=setup({jackarooKingSweep:sweep,jackarooProtectedStart:false});
  const canMove=()=>moves(r,card(13)).some(m=>m.kind==='move');
  marble(r).pos=base-13;assert.ok(canMove());
  marble(r).pos=base-12;assert.ok(!canMove());
  marble(r).pos=base-1;assert.ok(!canMove());
  assert.ok(moves(r,card(3)).some(m=>m.kind==='move'));
  marble(r).pos=base;assert.ok(canMove());
 }
});

test('ten burns the selected hidden card and rejects invalid picks before spending the ten',()=>{
 const r=setup({reverseTurns:true}),c=card(10);
 hand(r,c);r.players[3].hand=[];
 const opponent=r.players[2],chosen=opponent.hand[2];
 const action={type:'jackarooPlay',gameInstance:r.gameInstance,hand:r.jackaroo!.handNumber,card:c.id,move:'burn:',target:opponent.id,slot:2};
 for(const slot of [-1,0.5,undefined,'1',opponent.hand.length])assert.throws(()=>act(r,'p0',{...action,slot}),/face-down/);
 assert.throws(()=>act(r,'p0',{...action,target:'p1'}),/next player/);
 assert.equal(r.players[0].hand[0].id,c.id);
 act(r,'p0',action);
 assert.equal(r.turn,2);
 assert.ok(!JSON.stringify(view(r,'p0')).includes(chosen.id));
 r.busyUntil=0;tick(r);
 assert.equal(r.pile.at(-1)?.id,chosen.id);
 assert.equal(r.turn,1);
});
