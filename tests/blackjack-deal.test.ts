import {test} from 'node:test';
import assert from 'node:assert/strict';
import {act,makeRoom,player,start,view} from '../server/engine.js';
import {blackjackMotion} from '../shared/club.js';

test('the hole card stays hidden from every seat until the dealer plays, and the deal leaves time to watch it',t=>{
 t.mock.timers.enable({apis:['Date'],now:10000});
 const r=makeRoom('DEAL','p0');
 r.players.push(player('p0','Player',0));
 r.rules.game='blackjack';
 start(r);
 act(r,'p0',{type:'bjBet',bet:20});
 // A natural leaves nothing to decide, so the hand ends right after the deal. Redeal until there is a decision.
 for(let i=0;i<200&&r.blackjack!.revealPending;i++){r.phase='lobby';start(r);act(r,'p0',{type:'bjBet',bet:20});}
 const table=view(r,'p0').blackjack!;
 assert.equal(r.blackjack!.revealPending??false,false);
 assert.equal(table.phase,'playing');
 assert.equal(table.dealer.filter(c=>c===null).length,1);
 assert.ok(table.ends-Date.now()>4*blackjackMotion.interval+blackjackMotion.slide);
});
