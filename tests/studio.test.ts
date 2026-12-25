import {test} from 'node:test';
import assert from 'node:assert/strict';
import {act,makeRoom,player,start,view} from '../server/engine.js';
import {defaults} from '../shared/types.js';

function sketch(){
 const r=makeRoom('INK','p0');
 r.rules={...defaults,game:'scribble'};
 r.players=[player('p0','Ada',0),player('p1','Bert',1)];
 start(r);
 r.busyUntil=0;
 act(r,'p0',{type:'scribbleChoose',word:r.scribble!.choices[0]});
 return r;
}
const ink={type:'scribbleStroke',turn:0,color:'#255777',size:6,points:[[.2,.3]]};
test('Undo removes one drag across packets and redo restores the shared canvas',()=>{
 const r=sketch();
 act(r,'p0',ink);
 act(r,'p0',ink);
 act(r,'p0',{...ink,continuation:true,points:[[.3,.4]]});
 const before=structuredClone(r.scribble!.strokes);
 assert.throws(()=>act(r,'p1',{type:'scribbleUndo'}));
 assert.throws(()=>act(r,'p0',{type:'scribbleUndo',turn:1}));
 act(r,'p0',{type:'scribbleUndo',turn:0});
 assert.equal(view(r,'p1').scribble!.strokes.length,1);
 assert.equal(view(r,'p1').scribble!.canRedo,false);
 assert.equal(view(r,'p0').scribble!.canRedo,true);
 act(r,'p0',{type:'scribbleRedo',turn:0});
 assert.deepEqual(view(r,'p1').scribble!.strokes,before);
});
test('New strokes and clearing the board both discard undone marks',()=>{
 const r=sketch();
 for(const action of [ink,{type:'scribbleClear'}]){
  act(r,'p0',ink);
  act(r,'p0',{type:'scribbleUndo'});
  act(r,'p0',action);
  act(r,'p0',{type:'scribbleRedo'});
  assert.equal(r.scribble!.strokes.length,action===ink?1:0);
  assert.equal(view(r,'p0').scribble!.canRedo,false);
 }
});
