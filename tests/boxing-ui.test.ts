import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeRoom,act,player,start,view,tick} from '../server/engine.js';
import {ringside,moveCards} from '../src/boxing-ui.js';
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
test('both fighters get three move cards, viewers only see the score',()=>{
 const r=bout();
 for(const id of ['a','b']){
   const html=ringside(view(r,id),id);
   assert.equal(html.match(/data-raid-move=/g)?.length,3);
   assert.equal(html.match(/disabled/g)?.length,3);
   assert.doesNotMatch(html,/<Maya>/);
 }
 assert.doesNotMatch(ringside(view(r,'c'),'c'),/data-raid-move/);
 assert.equal(moveCards(false,true,false).match(/data-boxing=/g)?.length,3);
});
test('private selection, simultaneous reveal and round changes',()=>{
 const r=bout();
 r.raid!.ends=1;tick(r);
 act(r,'a',{type:'raidMove',move:'hook'});
 assert.match(ringside(view(r,'a'),'a','hook'),/aria-pressed="true"/);
 const other=view(r,'b');
 assert.equal('choices' in other.raid!,false);
 assert.doesNotMatch(ringside(other,'b'),/aria-pressed="true"|disabled/);
 act(r,'b',{type:'raidMove',move:'block'});
 const reveal=ringside(view(r,'c'),'c');
 assert.match(reveal,/a wins the round/);
 assert.doesNotMatch(reveal,/data-raid-move/);
 r.raid!.ends=1;tick(r);
 assert.match(ringside(view(r,'a'),'a'),/ROUND 2/);
});
