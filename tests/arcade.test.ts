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

// --- what a hostile, absent or unlucky table does to the rules ---------------------------------
const table=(t:{mock:{method:Function}},game:Sport,count:number)=>{
 let now=50000;t.mock.method(Date,'now',()=>now);const r=setup(game,count),a=r.arcade!;now=a.start;
 return{r,a,send:(i:number,key:string,more:object={})=>act(r,'p'+i,{type:'arcInput',key,serial:a.serial,gameInstance:r.gameInstance,...more}),
  run:(seconds:number,each?:()=>void)=>{for(let k=0;k<seconds*20&&r.phase==='playing';k++){now+=50;each?.();tickArcade(r);}},
  leave:(...ids:number[])=>{for(const i of ids)r.players[i].connected=false;tick(r);},back:(i:number)=>{r.players[i].connected=true;tick(r);}};
};
test('a hit gives a moment of safety, so a crowd cannot finish someone at once',t=>{
 const {a,send,run}=table(t,'swords',4),[v]=a.people;
 a.people.forEach((p,i)=>{p.x=p.tx=400+i*8;p.y=p.ty=240;});
 for(let i=1;i<4;i++)send(i,'act');run(.3);assert.equal(v.hp,4);
 run(.5,()=>{for(let i=1;i<4;i++)send(i,'act');});assert.equal(v.hp,4);
});
test('bodies do not stack up in one spot',t=>{
 const {a,run}=table(t,'swords',8);a.people.forEach(p=>{p.x=p.tx=400;p.y=p.ty=240;});run(2);
 for(const p of a.people)for(const q of a.people)if(p!==q)assert.ok(Math.hypot(p.x-q.x,p.y-q.y)>18);
});
test('the giant stands still while it slams, and quick feet get away',t=>{
 const {a,send,run}=table(t,'giant',3),[g,one]=a.people;
 one.x=one.tx=480;one.y=one.ty=240;send(0,'aim',{x:780,y:240});send(0,'act');run(.4);assert.ok(Math.abs(g.x-400)<25);
 send(1,'aim',{x:780,y:240});run(.6);assert.equal(one.hp,3);
});
test('the lava always leaves one connected floor',t=>{
 for(let n=0;n<12;n++){const {a,run}=table(t,'lava',3);let checks=0;
  run(20,()=>{const dry=a.tiles.findIndex((k,i)=>k>=0&&!a.warning.includes(i));for(const p of a.people){p.x=p.tx=dry%8*100+50;p.y=p.ty=Math.floor(dry/8)*96+48;}const left=a.tiles.map((k,i)=>k>=0&&!a.warning.includes(i)?i:-1).filter(i=>i>=0),seen=new Set(left.slice(0,1));
   for(const x of seen)for(const y of[x%8?x-1:-1,x%8<7?x+1:-1,x-8,x+8])if(left.includes(y))seen.add(y);assert.equal(seen.size,left.length);checks++;});assert.ok(checks>300);}
});
test('the bumper ring closes in until somebody falls',t=>{
 const {a,run}=table(t,'bumpers',3);run(10);assert.ok(a.people.every(p=>p.hp));run(19);assert.ok(a.people.filter(p=>p.hp).length<=1);
});
test('a bomb goes to the bridge you point at, and two bombs at once count once',t=>{
 const {a,send,run}=table(t,'bridges',4);a.people.forEach((p,i)=>p.line=10+i);
 send(0,'alt',{x:1});send(2,'alt',{x:1});run(.8);assert.deepEqual(a.people.map(p=>p.line),[10,9,12,13]);
 send(1,'alt');run(.8);assert.equal(a.people[3].line,11);
});
test('hammering on the beat beats hammering the button',t=>{
 const race=(steady:boolean)=>{const {a,send,run}=table(t,'bridges',2);run(5,()=>{if(!steady||Math.abs(Math.sin(a.time*4.5))<.2)send(0,'act');});return a.people[0].line;};
 const good=race(true),mash=race(false);assert.ok(good>=mash,good+' against '+mash);
});
test('a raid takes from the rival you clicked and never costs coins for an empty purse',t=>{
 const {a,send}=table(t,'treasure',3),[me,poor,rich]=a.people;rich.coins=9;poor.coins=0;
 send(0,'raid',{x:1});assert.equal(me.coins,6);assert.equal(me.attempts,0);poor.coins=3;
 send(0,'raid',{x:1});assert.equal(me.coins,7);assert.equal(poor.coins,0);assert.equal(rich.coins,9);
});
test('bombs never push a coin score below zero',t=>{
 const {a,run}=table(t,'catchCoins',2);run(8,()=>{a.pieces=a.pieces.filter(p=>p.type==='bomb');});assert.ok(a.people.every(p=>p.points===0));
});
test('nobody waits for, crowns or fears a player who has left',t=>{
 const lava=table(t,'lava',3);lava.leave(2);lava.run(7);assert.ok(lava.a.people[2].away);assert.equal(lava.a.people[2].hp,0);
 const putt=table(t,'archery',2);putt.leave(1);putt.run(12,()=>putt.send(0,'aim',{x:400,y:200}));assert.equal(putt.a.phase,'result');assert.equal(putt.a.people[1].points,0);
 const big=table(t,'giant',3);big.r.arcade!.limit=3;big.leave(1);big.run(7);big.a.end=0;big.run(5);assert.equal(big.a.round,2);assert.equal(big.a.giant,2);
});
test('a round goes on for someone who reloads, and a returning player joins the next one',t=>{
 const s=table(t,'archery',2);s.leave(1);s.run(4);s.back(1);s.run(1);assert.equal(s.a.people[1].away,false);assert.equal(s.a.people[1].hp,1);
 s.a.limit=2;s.leave(1);s.run(7);assert.equal(s.a.people[1].hp,0);s.back(1);s.a.end=0;s.run(7);assert.equal(s.a.round,2);assert.equal(s.a.people[1].hp,1);
});
test('teams even out when one side walks off',t=>{
 const s=table(t,'tug',4);s.a.limit=2;s.leave(1,3);s.run(7);s.a.end=0;s.run(4);assert.equal(s.a.round,2);
 const here=s.a.people.filter(p=>!p.away);assert.deepEqual(here.map(p=>p.team).sort(),[0,1]);
});
test('one idle player cannot hold up a finished round',t=>{
 const {a,send,run}=table(t,'curling',3);run(20,()=>{send(0,'aim',{x:400,y:240});send(1,'aim',{x:500,y:240});});
 assert.equal(a.phase,'result');assert.ok(a.time<20);
});
