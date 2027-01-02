import {test} from 'node:test';
import assert from 'node:assert/strict';
import {act,makeRoom,player,start,tick,validateRules,view} from '../server/engine.js';
import {IDEA_REST} from '../server/suggestions.js';
import {defaults} from '../shared/types.js';

function lobby(n=4){const r=makeRoom('IDEA','p0');r.rules=validateRules({...defaults,game:'bluff',background:'beach'});r.players=Array.from({length:n},(_,i)=>player('p'+i,'Guest '+i,i));return r;}
test('a guest suggests, friends join in, and the host says yes',()=>{
 const r=lobby();r.players[1].ready=true;
 act(r,'p1',{type:'idea',game:'miniGolf'});assert.deepEqual(view(r,'p3').ideas,[{by:'p1',game:'miniGolf',yes:['p1']}]);
 act(r,'p2',{type:'ideaJoin',by:'p1',game:'miniGolf'});act(r,'p3',{type:'ideaJoin',by:'p1',game:'miniGolf'});act(r,'p3',{type:'ideaJoin',by:'p1',game:'miniGolf'});
 assert.deepEqual(r.ideas![0].yes,['p1','p2']);assert.equal(r.rules.game,'bluff');
 act(r,'p0',{type:'ideaAnswer',by:'p1',game:'miniGolf',yes:true});
 assert.equal(r.rules.game,'miniGolf');assert.equal(r.rules.background,'beach');assert.equal(r.phase,'lobby');assert.deepEqual(r.ideas,[]);assert.equal(r.players[1].ready,false);
 assert.ok(r.events.some(e=>e.kind==='ideaAnswer'&&e.data.yes===true));
});
test('only the host answers, and a no leaves the game alone and gives the asker a pause',t=>{
 let now=70000;t.mock.method(Date,'now',()=>now);const r=lobby();act(r,'p1',{type:'idea',game:'chess'});
 for(const id of ['p1','p2'])assert.throws(()=>act(r,id,{type:'ideaAnswer',by:'p1',game:'chess',yes:true}),/Only the host/);
 act(r,'p0',{type:'ideaAnswer',by:'p1',game:'chess',yes:false});assert.equal(r.rules.game,'bluff');assert.deepEqual(r.ideas,[]);
 assert.throws(()=>act(r,'p1',{type:'idea',game:'chess'}),/moment/);act(r,'p2',{type:'idea',game:'pool'});
 now+=IDEA_REST;act(r,'p1',{type:'idea',game:'chess'});assert.equal(r.ideas!.length,2);
});
test('each guest has one open idea, without doubles or nonsense',()=>{
 const r=lobby();act(r,'p1',{type:'idea',game:'chess'});act(r,'p2',{type:'idea',game:'pool'});act(r,'p1',{type:'idea',game:'lava'});
 assert.deepEqual(r.ideas!.map(i=>i.game),['lava','pool']);
 assert.throws(()=>act(r,'p3',{type:'idea',game:'pool'}),/already suggested/);assert.throws(()=>act(r,'p3',{type:'idea',game:'bluff'}),/already on the table/);
 for(const game of ['nope','toString',7])assert.throws(()=>act(r,'p3',{type:'idea',game}));assert.throws(()=>act(r,'p0',{type:'idea',game:'chess'}),/host/);
 // An answer meant for the old idea must not pick the new one.
 assert.throws(()=>act(r,'p0',{type:'ideaAnswer',by:'p1',game:'chess',yes:true}),/gone/);
 assert.throws(()=>act(r,'p2',{type:'ideaDrop',by:'p1',game:'lava'}));act(r,'p1',{type:'ideaDrop',by:'p1',game:'lava'});assert.equal(r.ideas!.length,1);
});
test('ideas leave with their owner, when the game is picked, and when play starts',()=>{
 const r=lobby();act(r,'p1',{type:'idea',game:'chess'});act(r,'p2',{type:'idea',game:'lava'});act(r,'p3',{type:'ideaJoin',by:'p2',game:'lava'});
 r.players=r.players.filter(p=>p.id!=='p1'&&p.id!=='p3');assert.ok(tick(r));assert.deepEqual(r.ideas,[{by:'p2',game:'lava',yes:['p2']}]);assert.ok(!tick(r));
 act(r,'p0',{type:'rules',rules:{...r.rules,game:'lava'}});tick(r);assert.deepEqual(r.ideas,[]);
 act(r,'p2',{type:'idea',game:'swords'});start(r);assert.ok(!r.ideas?.length);assert.throws(()=>act(r,'p2',{type:'idea',game:'chess'}),/lobby/);
});
