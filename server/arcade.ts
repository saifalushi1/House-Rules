import {randomInt} from 'node:crypto';
import {beat,body,bull,pathSpace,clamp,grid,hole,hoop,includes,isSport,newArcade,obstacles,piece,setupField,type Arcade,type Body,type Runner,type Sport} from '../shared/arcade.js';
import type {Action,Room} from '../shared/types.js';
import {emit} from './interactions.js';
const dist=(a:Body,b:{x:number;y:number})=>Math.hypot(a.x-b.x,a.y-b.y);
const alive=(a:Arcade)=>a.people.filter(p=>p.hp>0);
const dt=.025;
function tiles(a:Arcade){
 a.tiles=Array.from({length:40},(_,i)=>i%4);
 for(let i=39;i>0;i--){const j=randomInt(i+1);[a.tiles[i],a.tiles[j]]=[a.tiles[j],a.tiles[i]];}
 a.target=randomInt(4);
}
function begin(a:Arcade,event:Sport){
 a.serial++;a.phase='play';a.event=event;a.start=Date.now()+2400;
 a.end=a.start+1000*(event==='treasure'?15:a.game==='treasure'?16:includes(event,'miniGolf','frisbee','curling')?42:event==='derby'?17:30);
 a.wind=(randomInt(2)?1:-1)*(25+randomInt(50));a.giant=(a.round-1)%a.people.length;
 setupField(a);tiles(a);
}
export function initArcade(r:Room){
 const g=r.rules.game;r.arcade=undefined;
 if(!isSport(g))return;
 const a=newArcade(g,r.players.map(p=>p.id),r.rules.arcadeRounds);
 r.arcade=a;begin(a,g);
}
function direct(p:Body,x:number,y:number,speed:number){
 const d=Math.hypot(x,y)||1;p.vx=x/d*speed;p.vy=y/d*speed;
}
function push(p:Body,x:number,y:number,speed:number){
 const d=Math.hypot(x,y)||1;p.vx+=x/d*speed;p.vy+=y/d*speed;
}
function attack(a:Arcade,p:Runner,i:number){
 const giant=a.event==='giant',big=giant&&i===a.giant;
 p.cool=big?1.1:.55;p.power=.22;
 for(const q of alive(a)){
  if(q===p||giant&&!big&&q!==a.people[a.giant]||dist(p,q)>(big?142:93))continue;
  if(q.guard>0){p.hp=Math.max(0,p.hp-1);q.points+=2;p.note='Parried';continue;}
  q.hp=Math.max(0,q.hp-1);p.points+=2;q.note=q.hp?'Hit!':'Out';
  push(q,q.x-p.x,q.y-p.y,big?700:360);
 }
}
function shop(a:Arcade,p:Runner,key:string){
 if(p.route)return;
 if(key==='boots'&&p.coins>=4&&!p.boots){p.coins-=4;p.boots=true;}
 if(key==='shield'&&p.coins>=3&&!p.shield){p.coins-=3;p.shield=true;}
 if(key==='raid'&&p.coins>=2&&!p.attempts){
  p.attempts++;
  const other=a.people.filter(q=>q!==p).sort((x,y)=>y.coins-x.coins)[0];
  p.coins-=2;
  if(other.shield){other.shield=false;p.note='Raid blocked';}
  else{const n=Math.min(5,other.coins);other.coins-=n;p.coins+=n;p.note='Stole '+n;other.note='Raided!';}
 }
 if(key==='ridge'||key==='river')p.route=key;
}
export function handleArcade(r:Room,id:string,m:Action){
 if(m.type!=='arcInput')return false;
 const a=r.arcade,now=Date.now();
 if(!a||r.phase!=='playing'||a.phase!=='play'||m.gameInstance!==r.gameInstance||m.serial!==a.serial||now<a.start||now>=a.end) return true;
 const i=a.people.findIndex(p=>p.id===id),p=a.people[i],g=a.event;
 if(!p||p.hp<=0)return true;
 const key=m.key;
 if(typeof key!=='string'||!['aim','act','alt','guard','ridge','river','boots','shield','raid','stop'].includes(key))throw Error('Unknown arcade control.');
 if(g==='treasure'){shop(a,p,key);return true;}
 if(key==='stop'){p.drive=false;p.tx=p.x;p.ty=p.y;return true;}
 if(key==='aim'){
  if(typeof m.x!=='number'||typeof m.y!=='number'||!Number.isFinite(m.x)||!Number.isFinite(m.y))throw Error('Invalid aim.');
  const x=clamp(m.x,0,800),y=clamp(m.y,0,480);
  p.tx=x;p.ty=y;p.drive=true;
  if(p.cool>0)return true;
  if(g==='archery'||g==='shootout'){
   if(g==='archery'&&p.attempts>=5)return true;
   p.attempts++;p.cool=g==='archery'?.7:1.05;
   const shot=piece('shot',400,445,i),duration=g==='archery'?.5:1;
   shot.vx=(x-400)/duration;shot.vy=(y-445)/duration;a.pieces.push(shot);
  }
  if(includes(g,'miniGolf','frisbee','curling','bowling')){
   const max=g==='curling'||g==='bowling'?2:6;
   if(p.attempts>=max||p.line||a.pieces.some(o=>o.owner===i&&o.type==='ball'&&(o.vx||o.vy)))return true;
   const b=piece('ball',p.x,p.y,i);
   const d=dist(b,{x,y});if(d<12||g==='bowling'&&x<=p.x)return true;
   p.attempts++;p.cool=.45;
   direct(b,x-b.x,y-b.y,g==='bowling'?590:Math.sqrt(2*290*d));
   a.pieces.push(b);
  }
  return true;
 }
 if(key==='alt'||key==='guard'){
  if(g==='swords'&&p.guard<=-1.3)p.guard=.55;
  if(g==='bridges'&&p.power<=0){
   p.power=3.2;
   if(key==='guard')p.guard=3;
   else{const q=a.people.filter(q=>q!==p).sort((x,y)=>y.line-x.line)[0];
    if(q.guard<=0){q.line=Math.max(0,q.line-2);q.note='−2 planks';}else p.note='Blocked';}
  }
  if(g==='tug'&&p.power<=0){p.power=2.4;a.tug+=(i%2?1:-1)*(Math.abs(beat(a.time)-.5)<.16?95:12)/a.people.filter(q=>q.team===p.team).length;}
  return true;
 }
 if(key!=='act'||p.cool>0)return true;
 if(g==='swords'||g==='giant')attack(a,p,i);
 if(g==='bridges'){p.cool=.27;p.line=Math.min(30,p.line+(Math.abs(beat(a.time)-.5)<.12?3:1));p.note=p.line+'/30';}
 if(g==='tug'){p.cool=.105;a.tug+=(i%2?1:-1)*12/a.people.filter(q=>q.team===p.team).length;}
 if(g==='derby'&&p.attempts<5){
  const pitch=Math.floor(a.time/3);if(pitch>=5||p.line===pitch+1)return true;
  p.line=pitch+1;p.attempts++;
  const err=Math.abs(a.time%3-2.25);
  p.power=.35;p.points+=err<.155?5:err<.35?1:0;p.note=err<.155?'Home run!':err<.35?'Single':'Miss';
  if(err<.35)a.pieces.push({...piece('hit',150,250,i),vx:err<.155?540:240,vy:-130});
 }
 if(g==='bumpers'){
  const dx=p.drive?p.tx-p.x:p.vx,dy=p.drive?p.ty-p.y:p.vy;
  if(!dx&&!dy)return;
  p.cool=1.8;p.power=.3;push(p,dx,dy,420);
 }
 if(g==='catchCoins'){
  p.cool=1.2;p.power=.25;for(const q of a.people)if(q!==p&&dist(p,q)<115)q.vx=q.x>=p.x?740:-740;
 }
 if(g==='curling'){
  const stone=a.pieces.find(b=>b.type==='ball'&&b.owner===i&&(b.vx||b.vy));
  if(stone&&p.power<=0){p.power=1;stone.vx*=1.09;stone.vy*=1.09;}
 }
 return true;
}
function advance(b:Body){b.x+=b.vx*dt;b.y+=b.vy*dt;}
function walls(b:Body,r:number,x=true){
 if(x&&(b.x<r||b.x>800-r)){b.vx*=-.86;b.x=clamp(b.x,r,800-r);}
 if(b.y<r||b.y>480-r){b.vy*=-.93;b.y=clamp(b.y,r,480-r);}
}
function collide(a:Body,b:Body,r:number,force=0){
 const d=dist(a,b);if(d>=r)return;
 const x=d?(a.x-b.x)/d:1,y=d?(a.y-b.y)/d:0;
 const v=Math.max(0,(b.vx-a.vx)*x+(b.vy-a.vy)*y)*.91+force;
 a.vx+=v*x;a.vy+=v*y;b.vx-=v*x;b.vy-=v*y;
 a.x+=x*(r-d)/2;a.y+=y*(r-d)/2;b.x-=x*(r-d)/2;b.y-=y*(r-d)/2;
}
function movePeople(a:Arcade){
 const g=a.event;
 for(const p of alive(a)){
  const car=g==='bumpers',speed=car?740:g==='giant'&&p===a.people[a.giant]?145:270;
  if(g==='catchCoins')p.ty=422;
  if(g==='tableTennis')p.tx=p.team?720:80;
  if(g==='airHockey')p.tx=p.team?clamp(p.tx,422,775):clamp(p.tx,25,378);
  const d=dist(p,{x:p.tx,y:p.ty});
  if(d>4&&(!car||p.drive))push(p,p.tx-p.x,p.ty-p.y,Math.min(1,d/32)*speed*(car?dt:.28));
  const damp=car?.947:.8;p.vx*=damp;p.vy*=damp;
  advance(p);
  if(car){if(dist(p,{x:400,y:240})>218)p.hp=0;}
  else{p.x=clamp(p.x,20,780);p.y=clamp(p.y,20,460);}
 }
 if(g==='bumpers')for(let i=0;i<a.people.length;i++)for(const q of a.people.slice(i+1)){
  const p=a.people[i];if(p.hp&&q.hp)collide(p,q,54,68);
 }
}
function rally(a:Arcade){
 const b=a.pieces[0],tennis=a.event==='tableTennis';advance(b);walls(b,12,false);
 for(const p of a.people){
  if(tennis){
   if(Math.abs(b.x-p.x)<19&&Math.abs(b.y-p.y)<58&&(p.team?b.vx>0:b.vx<0)){
    b.vx=Math.min(680,Math.abs(b.vx)+32)*(p.team?-1:1);b.vy=(b.y-p.y)*6;
   }
  }else if(dist(b,p)<41){
   const nx=b.x-p.x,ny=b.y-p.y,d=Math.hypot(nx,ny)||1;
   b.x=p.x+nx*42/d;b.y=p.y+ny*42/d;
   direct(b,nx,ny,Math.min(650,300+Math.hypot(p.vx,p.vy)*1.5));
  }
 }
 if(b.x<10||b.x>790){
  if(!tennis&&Math.abs(b.y-240)>95){walls(b,12);return;}
  const team=b.x>400?0:1;
  for(const p of a.people)if(p.team===team)p.points++;
  Object.assign(b,body(400,240),{vx:team?300:-300,vy:randomInt(260)-130});
 }
}
function projectiles(a:Arcade){
 const g=a.event;
 if(g==='catchCoins'&&a.time>=a.next){
  a.next=a.time+.14;
  a.pieces.push({...piece(randomInt(5)?'coin':'bomb',24+randomInt(752),0),vy:140+randomInt(145)});
 }
 for(const b of a.pieces){
  b.age+=dt;
  if(b.type==='pin')continue;
  const p=a.people[b.owner];
  advance(b);
  if(b.type==='shot'){
   if(g==='archery')b.x+=a.wind*dt*2;
   if(b.age+.001>=(g==='archery'?.5:1)){
    const d=dist(b,g==='archery'?bull(a.time):{x:hoop(a.time),y:123});
    const hit=g==='archery'?Math.max(0,10-Math.floor(d/10)):d<44?2+Math.min(3,p.streak):0;
    p.points+=hit;p.streak=hit?p.streak+1:0;p.note=hit?'+'+hit:'Miss';b.type='gone';
   }
  }else if(b.type==='hit'){if(b.age>1.3)b.type='gone';}
  else if(b.type==='bomb'||b.type==='coin'){
   const q=a.people.filter(q=>dist(q,b)<35).sort((x,y)=>dist(x,b)-dist(y,b))[0];
   if(q){q.points+=b.type==='bomb'?-3:1;q.note=b.type==='bomb'?'−3':'+1';b.type='gone';}
   if(b.y>510)b.type='gone';
  }else if(b.type==='ball'){
   if(g==='bowling'){
    for(const pin of a.pieces)if(pin.owner===b.owner&&pin.type==='pin'&&dist(b,pin)<40){
     pin.type='gone';p.points++;
     const side=Math.sign(pin.y-b.y);
     for(const q of a.pieces)if(q.type==='pin'&&q.owner===b.owner&&q.x>pin.x&&Math.abs(q.y-pin.y-side*(q.x-pin.x)*.63)<17){q.type='gone';p.points++;}
    }
    if(b.x>800||b.y<45||b.y>435||p.points===10){
     b.type='gone';
     if(p.points===10){p.points+=p.attempts===1?5:2;p.note=p.attempts===1?'Strike!':'Spare!';p.line=1;}
    }
    continue;
   }
   walls(b,16);
   if(g==='curling'){
    for(const q of a.pieces)if(b!==q&&q.type==='ball')collide(b,q,38);
   }else{
    for(const [x,y,r] of obstacles(a.round)){
     const d=dist(b,{x,y}),nx=(b.x-x)/(d||1),ny=(b.y-y)/(d||1);
     if(d<r+12){const v=Math.min(0,b.vx*nx+b.vy*ny);b.vx-=1.9*v*nx;b.vy-=1.9*v*ny;b.x=x+nx*(r+12);b.y=y+ny*(r+12);}
    }
    if(g==='frisbee')b.vy+=a.wind*dt;
    if(dist(b,hole(a.round))<25&&Math.hypot(b.vx,b.vy)<260){p.line=1;p.points=8-p.attempts;p.note='In!';b.type='gone';continue;}
   }
   const speed=Math.hypot(b.vx,b.vy);
   if(speed<=290*dt){b.vx=b.vy=0;if(g!=='curling'){p.x=b.x;p.y=b.y;b.type='gone';}}
   else{const k=1-290*dt/speed;b.vx*=k;b.vy*=k;}
  }
 }
 a.pieces=a.pieces.filter(b=>b.type!=='gone');
}
function floor(a:Arcade){
 const lava=a.event==='lava';
 if(lava&&a.time>a.next-1.5&&!a.warning.length){
  const safe=a.tiles.map((x,i)=>x<0?-1:i).filter(i=>i>=0);
  const n=Math.min(safe.length-1,Math.ceil(safe.length*.32));
  for(let j=0;j<n;j++)a.warning.push(safe.splice(randomInt(safe.length),1)[0]);
 }
 if(a.time>=a.next){
  if(lava){for(const k of a.warning)a.tiles[k]=-1;a.warning=[];a.next+=2.6;}
  else if(a.tiles.includes(-1)){tiles(a);a.next+=Math.max(1.7,4-a.time*.085);}
  else{a.tiles=a.tiles.map(c=>c===a.target?c:-1);a.next+=.75;}
 }
 for(const p of alive(a)){
  if(a.tiles[grid(p.x,p.y)]===-1)p.hp=0;
  else p.points=Math.floor(a.time);
 }
}
function step(a:Arcade){
 a.time+=dt;
 for(const p of a.people){p.cool-=dt;p.guard-=dt;p.power-=dt;}
 const g=a.event;
 if(includes(g,'tableTennis','airHockey','bumpers','lava','panic','catchCoins','giant','swords'))movePeople(a);
 if(includes(g,'tableTennis','airHockey'))rally(a);
 else if(g==='panic'||g==='lava')floor(a);
 else if(g==='bumpers'){for(const p of alive(a))p.points=Math.floor(a.time);}
 else if(g==='treasure')return a.people.every(p=>p.route);
 else if(g==='tug')return Math.abs(a.tug)>=300;
 else if(g==='bridges')return a.people.some(p=>p.line>=30);
 else projectiles(a);
 if(includes(g,'swords','bumpers','panic','lava','giant'))return alive(a).length<=1||g==='giant'&&!a.people[a.giant].hp;
 if(g==='derby')return a.time>=15;
 if(includes(g,'miniGolf','frisbee','archery','bowling','curling')){
  const cap=g==='archery'?5:includes(g,'miniGolf','frisbee')?6:2;
  return a.people.every(p=>p.line||p.attempts>=cap)&&!a.pieces.some(b=>b.type==='shot'||b.type==='ball'&&(b.vx||b.vy));
 }
 return false;
}
function settle(a:Arcade){
 const g=a.event;
 if(g==='curling'){
  const d=(b:Body)=>dist(b,{x:661,y:240});
  a.pieces.sort((x,y)=>d(x)-d(y)).slice(0,3).forEach((b,i)=>a.people[b.owner].points+=[5,3,1][i]);
 }
 const best=Math.max(...a.people.map(p=>p.points));
 for(const [i,p] of a.people.entries()){
  if(g==='tug')p.points=a.tug===0?1:(a.tug>0)===!!p.team?5:0;
  if(g==='bridges')p.points=p.line+(p.line===30?5:0);
  if(g==='giant')p.points=(i===a.giant)===!!a.people[a.giant].hp?10:0;
  if(includes(g,'lava','panic','swords','bumpers')&&p.hp)p.points+=10;
  if(g==='treasure'){
   const risky=p.route==='ridge',trap=risky&&randomInt(3)===0;
   p.points=(risky?5:2)+(p.boots?2:0);
   p.note=risky?'Ridge':'River';
   if(trap){p.note=p.shield?'Shield saved you':'Trap!';if(p.shield)p.shield=false;else p.points-=6;}
   p.steps=Math.max(0,p.steps+p.points);p.boots=false;
   const landed=pathSpace(p.steps);
   if(landed==='stash'){p.coins+=3;p.note+=' · +3 coins';}
   if(landed==='trap'){
    if(p.shield){p.shield=false;p.note+=' · Blocked';}
    else{p.coins=Math.max(0,p.coins-2);p.note+=' · Coin trap';}
   }
  }else if(a.game==='treasure'){
   p.points=p.points===best&&best>0?6:p.points>0?3:1;p.coins+=p.points;p.note='Coins earned';
  }
  p.total=a.game==='treasure'?p.steps+Math.floor(p.coins/3):p.total+p.points;
 }
 a.phase='result';a.end=Date.now()+3300;
}
export function tickArcade(r:Room){
 const a=r.arcade,now=Date.now();
 if(!a||r.phase!=='playing'||now<a.start)return false;
 if(a.phase==='result'){
  if(now<a.end)return false;
  if(a.event==='treasure'){begin(a,(['catchCoins','archery','derby','bowling'] as const)[(a.round-1)%4]);return true;}
  if(a.round<a.limit){r.round=++a.round;begin(a,a.game);return true;}
  const high=Math.max(...a.people.map(p=>p.total));
  r.winner=r.players.filter(p=>p.score===high).map(p=>p.name).join(' & ');
  r.phase='finished';emit(r,'win',undefined,undefined,{winner:r.winner});return true;
 }
 const until=Math.min(now,a.end)-a.start;
 for(let i=0;i<80&&(a.time+dt)*1000<=until+.01;i++)if(step(a)){a.end=now;break;}
 if(now<a.end)return false;
 settle(a);
 for(const p of r.players)p.score=a.people.find(q=>q.id===p.id)!.total;
 return true;
}
