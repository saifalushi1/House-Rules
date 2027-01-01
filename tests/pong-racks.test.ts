import {scoringAction as act} from './aim-fixture.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeRoom,player,start,view} from '../server/engine.js';
import {defaults} from '../shared/types.js';
import {cupPositions,pongRackPosition} from '../shared/club.js';

function room(){const r=makeRoom('PONG','p0');r.rules={...defaults,game:'beerpong',pongBallsBack:false};r.players=[player('p0','Red',0),player('p1','Blue',1)];start(r);return r;}

test('opponents remove cups from different racks and events retain their target after the turn advances',t=>{
 t.mock.method(Date,'now',()=>10000);const r=room(),pos=cupPositions(6)[0];
 act(r,'p0',{type:'pongThrow',...pos,power:.7});
 assert.equal(r.pong!.cups[1][0],false);assert.equal(r.pong!.cups[0][0],true);
 r.busyUntil=0;act(r,'p0',{type:'pongThrow',x:1.2,y:1.2,power:.7});
 assert.equal(r.pong!.team,1);
 r.busyUntil=0;act(r,'p1',{type:'pongThrow',...pos,power:.7});
 assert.equal(r.pong!.cups[0][0],false);
 const events=r.events.filter(e=>e.kind==='pongThrow');
 assert.deepEqual(events.map(e=>e.data.targetTeam),[1,1,0]);
 assert.deepEqual(events.map(e=>e.data.team),[0,0,1]);
});


test('both racks mirror each other across the table and stay on their own half',()=>{
 for(const count of [3,6,10])for(const at of cupPositions(count)){const near=pongRackPosition(0,at.x,at.y),far=pongRackPosition(1,at.x,at.y);assert.ok(near.z>0&&far.z<0);assert.ok(Math.abs(near.z+far.z)<1e-9);assert.equal(near.y,far.y);}
});
