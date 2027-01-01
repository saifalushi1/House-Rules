import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeRoom,act,player,start,view,tick} from '../server/engine.js';
import {defaults} from '../shared/types.js';

function bout(){
 const r=makeRoom('FIGHT','a');
 r.rules={...defaults,game:'bluff',chaosRaid:true};
 r.players=['a','b','c'].map((id,i)=>player(id,i===1?'<Maya>':id,i));
 start(r);r.busyUntil=0;
 act(r,'a',{type:'raidOffer',target:'b'});
 act(r,'b',{type:'raidAccept'});
 return r;
}
test('a chosen move stays secret until both fighters have locked in',()=>{
 const r=bout();
 assert.equal(view(r,'c').raid!.phase,'ready');
 r.raid!.ends=1;tick(r);
 act(r,'a',{type:'raidMove',move:'hook'});
 for(const id of ['b','c']){const raid=view(r,id).raid!;assert.equal('choices' in raid,false);assert.ok(!JSON.stringify(raid).includes('hook'));}
 assert.throws(()=>act(r,'c',{type:'raidMove',move:'jab'}));
 act(r,'b',{type:'raidMove',move:'block'});
 const reveal=view(r,'c').raid!;
 assert.equal(reveal.phase,'reveal');
 assert.deepEqual({...reveal.lastBeat,at:0},{a:'hook',b:'block',winner:0,at:0});
 assert.deepEqual(reveal.wins,[1,0]);
 r.raid!.ends=1;tick(r);
 assert.equal(view(r,'a').raid!.round,2);
});
