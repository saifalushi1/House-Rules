import {beginBlackout} from '../server/blackout.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeRoom,player,start,view} from '../server/engine.js';
import {scoringAction} from './aim-fixture.js';
import {defaults,type Rules,type Room} from '../shared/types.js';
import {cupPositions} from '../shared/club.js';
import {applyChaosDie} from '../server/chaos.js';

function setup(rules:Partial<Rules>={}){const r=makeRoom('IMPACT','p0');r.rules={...defaults,game:'beerpong',pongBallsBack:false,rooftopAntics:false,soreLoser:false,...rules};r.players=[player('p0','Red',0),player('p1','Blue',1)];start(r);r.busyUntil=0;return r;}
function throwAt(r:Room,cup=0){const pos=cupPositions(r.pong!.cups[1].length)[cup];scoringAction(r,'p0',{type:'pongThrow',...pos,power:.7});return r.events.filter(e=>e.kind==='pongThrow').at(-1)!;}


test('impact snapshots respect Blackout and cannot reveal an unlit opponent’s earlier shot',()=>{const r=setup({chaosTableFlip:true});r.chaos!.blackoutUntil=Date.now()+10000;r.chaos!.blackoutPlayer='p0';beginBlackout(r);r.turn=1;r.pong!.team=1;r.pong!.aimAt=Date.now();const pos=cupPositions(6)[0];scoringAction(r,'p1',{type:'pongThrow',...pos,power:.7});assert.equal(r.pong!.cups[0][0],false);r.busyUntil=0;r.turn=0;r.pong!.team=0;r.pong!.aimAt=Date.now();throwAt(r);const visible=view(r,'p0'),snapshot=visible.events.filter(e=>e.kind==='pongThrow').at(-1)!.data.cupsBefore as boolean[][];assert.ok(snapshot[0].every(Boolean));assert.equal(visible.events.filter(e=>e.kind==='pongThrow').length,1);});

test('a scoring throw carries the racks as they stood, so every client can wait for the ball to land',()=>{
 const r=setup(),e=throwAt(r),before=e.data.cupsBefore as boolean[][];
 assert.equal(r.pong!.cups[1][0],false,'the server scores immediately');
 assert.equal(before[1].filter(Boolean).length,6);
 assert.equal(before[1][0],true);
});
test('double-cup chaos hits report both cups in one throw',()=>{const r=setup({chaosTableFlip:true});applyChaosDie(r,1);r.busyUntil=0;const e=throwAt(r);assert.equal((e.data.cupsTaken as number[]).length,2);assert.equal(r.pong!.cups[1].filter(Boolean).length,4);});
test('a winning shot still carries its last cup, and overtime keeps the old racks until impact',()=>{
 const r=setup({pongRedemption:false});r.pong!.cups[1]=[true,false,false,false,false,false];const won=throwAt(r);
 assert.equal(r.phase,'finished');assert.equal((won.data.cupsBefore as boolean[][])[1].filter(Boolean).length,1);
 const o=setup();o.pong!.cups[1]=[true,false,false,false,false,false];o.pong!.redemption=true;o.pong!.pendingWinner=1;const e=throwAt(o);
 assert.equal(o.pong!.overtime,1);assert.deepEqual((e.data.cupsBefore as boolean[][]).map(c=>c.filter(Boolean).length),[6,1]);assert.deepEqual(o.pong!.cups.map(c=>c.filter(Boolean).length),[3,3]);
});
test('misses carry no cup snapshot',()=>{const r=setup();scoringAction(r,'p0',{type:'pongThrow',x:1.12,y:1.12,power:.7});assert.equal(r.events.filter(e=>e.kind==='pongThrow').at(-1)!.data.cupsBefore,undefined);});
