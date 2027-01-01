import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeRoom,player,act,view,start} from '../server/engine.js';
import {readLook} from '../shared/appearance.js';
const look={top:'#538bed',skin:'#aa6677',hair:'#323232',shoes:'#fafafa',legs:'#656567',outfit:3,style:8,beard:0,glasses:1,extra:3,height:1,width:1};
test('appearance is public, bounded and does not alter another seat or team colors',()=>{
 const r=makeRoom('TEST','host');
 r.players=[player('host','A',0),player('friend','B',1)];
 const color=r.players[0].color;
 act(r,'host',{type:'appearance',look:{...look,score:999},target:'friend'});
 assert.deepEqual(view(r,'friend').players[0].look,look);
 assert.equal(r.players[0].color,color);
 assert.equal(r.players[1].look,undefined);
 for(const bad of [{height:99},{width:NaN},{hair:'red'},{glasses:5},{style:3.5}])assert.equal(readLook({...look,...bad}),undefined);
 assert.throws(()=>act(r,'host',{type:'appearance',look:{}}));
 start(r);assert.throws(()=>act(r,'host',{type:'appearance',look}));
});
