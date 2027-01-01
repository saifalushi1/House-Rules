import {test} from 'node:test';
import assert from 'node:assert/strict';
import {act,makeRoom,player,tick} from '../server/engine.js';
import {defaults,type Game,type Room,type Rules} from '../shared/types.js';
function table(game:Game,n=4,rules:Partial<Rules>={}){const r=makeRoom('AWAY','p0');r.players=Array.from({length:n},(_,i)=>player('p'+i,'P'+i,i));r.triviaMaster='p1';if(game==='rpg')r.rpgDm='p0';act(r,'p0',{type:'start',rules:{...defaults,game,...rules}});return r;}
function clock(t:{mock:any}){let now=1_000_000;t.mock.method(Date,'now',()=>now);return(r:Room,seconds:number)=>{for(let i=0;i<seconds*2;i++){now+=500;tick(r);}};}
const place=(r:Room)=>[r.turn,r.round,r.trivia?.phase,r.trivia?.index].join();
test('a table does not wait for good for someone who dropped out',t=>{
 const wait=clock(t);for(const game of ['bluff','tarneeb','cards','property','life'] as Game[]){const r=table(game);wait(r,8);const p=r.players[r.turn],before=place(r);p.connected=false;wait(r,10);assert.equal(place(r),before,game+' gives them time to come back');wait(r,30);assert.notEqual(place(r),before,game);assert.equal(p.connected,false);}
});
test('someone who comes back in time keeps their turn',t=>{const wait=clock(t),r=table('cards'),p=r.players[r.turn],before=place(r);p.connected=false;wait(r,15);p.connected=true;wait(r,1);p.connected=false;wait(r,15);assert.equal(place(r),before);});
test('a full Tarneeb hand and an absent trivia master both carry on',t=>{
 const wait=clock(t),r=table('tarneeb');for(const p of r.players.slice(1))p.connected=false;for(let i=0;i<400&&r.round===1;i++){if(r.turn===0){const led=r.trick[0]?.card.suit,mine=r.players[0].hand,ok=mine.filter(c=>c.suit===led);try{act(r,'p0',r.tarneebPhase==='bid'?{type:'bid',value:r.bid<7?7:0}:r.tarneebPhase==='trump'?{type:'trump',suit:'♠'}:r.tarneebPhase==='handEnd'?{type:'nextHand'}:{type:'play',cards:[(ok.length?ok:mine)[0].id]});}catch{}}wait(r,2);}assert.ok(r.round>1);
 const q=table('trivia',3,{triviaHostMode:'master',triviaQuestions:3,triviaSeconds:10});q.players[1].connected=false;wait(q,240);assert.equal(q.phase,'finished');
});
test('a missing host is replaced, after a refresh would have finished',t=>{const wait=clock(t),r=table('cards');r.players[0].connected=false;wait(r,10);assert.equal(r.host,'p0');wait(r,15);assert.equal(r.host,'p1');});
