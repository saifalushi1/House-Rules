import {test} from 'node:test';
import assert from 'node:assert/strict';
import {catalog,type Sport} from '../shared/arcade.js';
import {act,view,makeRoom,player,start,tick,validateRules} from '../server/engine.js';
import {defaults} from '../shared/types.js';
import {tickArcade} from '../server/arcade.js';

function setup(game:Sport,count=4){
 const r=makeRoom('PLAY','p0');
 r.rules=validateRules({...defaults,game,arcadeRounds:1});
 r.players=Array.from({length:count},(_,i)=>player('p'+i,'Guest '+i,i));
 start(r);return r;
}
for(const game of Object.keys(catalog) as Sport[])test(game+' plays, scores, restarts and exits',t=>{
 let now=20000;t.mock.method(Date,'now',()=>now);
 const r=setup(game),a=r.arcade!;
 assert.equal(a.game,game);assert.equal(a.limit,1);
 const send=(i:number,key:string,x=400,y=240)=>act(r,'p'+i,{type:'arcInput',key,x,y,serial:a.serial,gameInstance:r.gameInstance});
 send(0,'act');assert.equal(a.people[0].cool,0);
 let mini=false;
 for(let stage=0;stage<2&&r.phase==='playing';stage++){
  now=a.start;
  if(a.game==='treasure'&&a.event!=='treasure')mini=true;
  for(let step=0;step<1000&&a.phase==='play';step++){
   if(step%9===0)for(let i=0;i<4;i++){
    send(i,'aim',600-i*50,240+i*10);send(i,'act');send(i,'alt');
    if(a.event==='treasure'){send(i,'boots');send(i,i%2?'ridge':'river');}
   }
   now+=50;tickArcade(r);
  }
  assert.equal(a.phase,'result');
  for(const p of a.people)assert.ok([p.x,p.y,p.total,p.points,p.vx,p.vy].every(Number.isFinite));
  now=a.end+1;tick(r);
 }
 if(game==='treasure')assert.ok(mini);
 assert.equal(r.phase,'finished');assert.ok(r.winner);
 assert.ok(view(r,'p0').players.every((p,i)=>p.score===a.people[i].total));
 act(r,'p0',{type:'restart'});assert.equal(r.arcade?.round,1);
 act(r,'p0',{type:'lobby'});assert.equal(r.arcade,undefined);
});
test('bowling has independent racks and the server ignores stale shots',t=>{
 let now=10000;t.mock.method(Date,'now',()=>now);
 const r=setup('bowling',2),a=r.arcade!;
 now=a.start;
 const roll={type:'arcInput',key:'aim',x:610,y:240,serial:a.serial,gameInstance:r.gameInstance};
 act(r,'p0',{...roll,serial:0});assert.equal(a.people[0].attempts,0);
 assert.throws(()=>act(r,'p0',{...roll,x:Infinity}));
 act(r,'p0',roll);act(r,'p0',roll);assert.equal(a.people[0].attempts,1);
 for(let step=0;step<36;step++){now+=50;tickArcade(r);}
 assert.ok(a.people[0].points>0);assert.equal(a.people[1].points,0);
 assert.equal(a.pieces.filter(p=>p.owner===1).length,10);
});
test('retired modes cannot be selected',()=>{
 for(const game of ['boardParty','rapid','mayhem','sportsNight'])assert.throws(()=>validateRules({...defaults,game}));
});


test('Treasure Rush gear, traps, raid protection and minigame payouts persist across phases',t=>{
 let now=30000;t.mock.method(Date,'now',()=>now);
 const r=setup('treasure',2),a=r.arcade!,[first,other]=a.people;
 const send=(id:string,key:string)=>act(r,id,{type:'arcInput',key,serial:a.serial,gameInstance:r.gameInstance});
 now=a.start;
 send('p1','shield');send('p0','raid');assert.equal(other.shield,false);assert.equal(other.coins,3);
 send('p0','boots');assert.equal(first.coins,0);
 send('p0','river');send('p0','ridge');send('p1','river');
 now+=100;tickArcade(r);assert.equal(first.steps,4);assert.equal(first.coins,3);
 assert.equal(other.steps,2);
 now=a.end;tickArcade(r);assert.equal(a.event,'catchCoins');
 assert.equal(a.people[0].steps,4);
 a.people[0].points=10;a.people[1].points=3;
 now=a.end;tickArcade(r);
 assert.equal(first.coins,9);assert.equal(first.total,7);
});
test('blue tug victory credits both blue players and no red players',t=>{
 let now=15000;t.mock.method(Date,'now',()=>now);
 const r=setup('tug'),a=r.arcade!;
 now=a.start;
 for(let i=0;i<32&&a.phase==='play';i++){
  for(const id of ['p0','p2'])act(r,id,{type:'arcInput',key:'act',serial:a.serial,gameInstance:r.gameInstance});
  now+=175;tickArcade(r);
 }
 assert.deepEqual(r.players.map(p=>p.score),[5,0,5,0]);
 now=a.end;tickArcade(r);assert.equal(r.winner,'Guest 0 & Guest 2');
});
test('a guarded strike reflects damage and cooldown prevents a second hit',t=>{
 let now=15000;t.mock.method(Date,'now',()=>now);
 const r=setup('swords',2),a=r.arcade!;
 now=a.start;
 const [one,two]=a.people;one.x=two.x+60;
 const send=(id:string,key:string)=>act(r,id,{type:'arcInput',key,serial:a.serial,gameInstance:r.gameInstance});
 send('p1','alt');send('p0','act');send('p0','act');
 assert.equal(one.hp,5);
 for(let i=0;i<4;i++){now+=50;tickArcade(r);}
 assert.equal(one.hp,4);assert.equal(two.hp,5);
});

test('a roll leaves the hand only after the run-up, and dead centre leaves the corners',t=>{
 let now=15000;t.mock.method(Date,'now',()=>now);
 const r=setup('bowling',2),a=r.arcade!,balls=()=>a.pieces.filter(p=>p.type==='ball').length;
 const roll=(id:string,y:number)=>act(r,id,{type:'arcInput',key:'aim',x:700,y,serial:a.serial,gameInstance:r.gameInstance});
 now=a.start;roll('p0',240);roll('p1',255);
 assert.equal(a.people[0].moves,1);assert.equal(balls(),0);
 now+=400;tickArcade(r);assert.equal(balls(),0);
 now+=150;tickArcade(r);assert.equal(balls(),2);
 for(let i=0;i<50;i++){now+=50;tickArcade(r);}
 assert.equal(a.people[0].points,8);assert.equal(a.people[1].points,15);assert.equal(a.people[1].note,'Strike!');
});
test('sweeping carries a stone farther',t=>{
 let now=15000;t.mock.method(Date,'now',()=>now);
 const end=(sweep:boolean)=>{
  const r=setup('curling',2),a=r.arcade!,send=(key:string)=>act(r,'p0',{type:'arcInput',key,x:500,y:a.people[0].y,serial:a.serial,gameInstance:r.gameInstance});
  now=a.start;send('aim');for(let i=0;i<70;i++){now+=50;if(sweep)send('act');tickArcade(r);}
  return a.pieces[0].x;
 };
 const plain=end(false);assert.ok(Math.abs(plain-500)<8,'stops where it was aimed, got '+plain);assert.ok(end(true)>plain+40);
});
test('the bat meets the ball on time and a wild swing misses',t=>{
 let now=15000;t.mock.method(Date,'now',()=>now);
 const r=setup('derby',2),a=r.arcade!,send=(id:string)=>act(r,id,{type:'arcInput',key:'act',serial:a.serial,gameInstance:r.gameInstance});
 now=a.start+1200;tickArcade(r);send('p1');
 now=a.start+2150;tickArcade(r);send('p0');
 assert.equal(a.people[0].points,5);assert.equal(a.people[1].points,0);assert.equal(a.people[1].note,'Miss');
});
