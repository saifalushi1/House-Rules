import {randomInt} from 'node:crypto';
import {advance,BAT,beat,body,bull,launches,pathSpace,clamp,glide,grid,hoop,includes,isSport,newArcade,piece,PIN_ROW,PLATE,reachSpeed,ringReach,setupField,SLAM,SLAM_REACH,teamGame,TICK as dt,walls,windup,type Arcade,type Body,type Runner,type Sport} from '../shared/arcade.js';
import type {Action,Room} from '../shared/types.js';
import {emit} from './interactions.js';
import {awayFor} from './away.js';
const dist=(a:Body,b:{x:number;y:number})=>Math.hypot(a.x-b.x,a.y-b.y);
const alive=(a:Arcade)=>a.people.filter(p=>p.hp>0);
/** Tell every screen to play a move. */
const show=(p:Runner,act:string)=>{p.act=act;p.moves++;};
/** Start a move that only takes effect when the body gets there. */
function wind(a:Arcade,p:Runner,act:string,x=0,y=0,delay=windup[a.event]??0){show(p,act);p.loose=a.time+Math.max(dt,delay);p.lx=x;p.ly=y;}
function tiles(a:Arcade){
 a.tiles=Array.from({length:40},(_,i)=>i%4);
 for(let i=39;i>0;i--){const j=randomInt(i+1);[a.tiles[i],a.tiles[j]]=[a.tiles[j],a.tiles[i]];}
 a.target=randomInt(4);
}
function begin(a:Arcade,event:Sport){
 a.serial++;a.phase='play';a.event=event;a.start=Date.now()+2400;
 a.end=a.start+1000*(event==='treasure'?15:a.game==='treasure'?16:includes(event,'miniGolf','frisbee','curling')?42:event==='derby'?17:30);
 a.wind=(randomInt(2)?1:-1)*(25+randomInt(50));a.giant=(a.round-1)%a.people.length;
 for(let k=0;k<a.people.length&&a.people[a.giant].away;k++)a.giant=(a.giant+1)%a.people.length;
 evenTeams(a);
 setupField(a);tiles(a);
}
/** When people have left one side short, somebody changes shirts. */
function evenTeams(a:Arcade){
 const on=(t:number)=>a.people.filter(p=>p.team===t&&!p.away);
 for(;;){const big=on(0).length>on(1).length?0:1,from=on(big);if(from.length-on(1-big).length<2)return;from[from.length-1].team=1-big;}
}
export function initArcade(r:Room){
 const g=r.rules.game;r.arcade=undefined;
 if(!isSport(g))return;
 const a=newArcade(g,r.players.map(p=>p.id),r.rules.arcadeRounds);
 for(const p of a.people)p.away=awayFor(r,p.id)>GRACE;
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
 p.power=.22;let met=false;
 for(const q of alive(a)){
  if(q===p||giant&&!big&&q!==a.people[a.giant]||dist(p,q)>(big?SLAM_REACH:giant?108:93))continue;
  met=true;
  if(q.safe>a.time)continue;
  if(q.guard>0){
   if(p.safe>a.time)continue;
   p.hp=Math.max(0,p.hp-1);q.points+=2;p.note=p.hp?'Parried':'Out';p.safe=a.time+SAFE;p.cool=Math.max(p.cool,.9);show(p,'hurt');push(p,p.x-q.x,p.y-q.y,420);continue;
  }
  q.hp=Math.max(0,q.hp-1);p.points+=2;q.note=q.hp?'Hit!':'Out';
  if(!(giant&&q===a.people[a.giant]))q.safe=a.time+SAFE;
  if(!(giant&&q===a.people[a.giant]&&q.loose))show(q,'hurt');
  push(q,q.x-p.x,q.y-p.y,big?900:giant?0:560);
 }
 // Swinging at thin air leaves you open, so closing in first beats hammering the button.
 if(!met&&!big)p.cool=Math.max(p.cool,.6);
}
/** A moment to get away after a hit. */
const SAFE=1.5;
/** The wind-up is over: the ball leaves the hand, the blade lands. */
function release(a:Arcade,p:Runner,i:number){
 const g=a.event,x=p.lx,y=p.ly;p.loose=0;
 if(p.hp<=0)return;
 if(g==='swords'||g==='giant'){attack(a,p,i);return;}
 if(g==='bridges'){
  const q=a.people[x];if(!q)return;
  if(q.safe>a.time){p.note='Too late';return;}
  if(q.guard<=0){q.safe=a.time+1;q.line=Math.max(0,q.line-2);q.note='−2 planks';show(q,'hurt');}else{p.note='Blocked';show(q,'block');}
  return;
 }
 if(g==='archery'||g==='shootout'){
  const shot=piece('shot',400,445,i),duration=g==='archery'?.5:1;
  shot.vx=(x-400)/duration;shot.vy=(y-445)/duration;a.pieces.push(shot);return;
 }
 const b=piece('ball',p.x,p.y,i),d=Math.min(900,Math.hypot(x-p.x,y-p.y));
 direct(b,x-p.x,y-p.y,g==='bowling'?440+200*clamp(d/700,0,1):reachSpeed(d));
 a.pieces.push(b);if(g==='curling')p.cool=.1;
}
function shop(a:Arcade,p:Runner,key:string,who:unknown){
 if(p.route)return;
 if(key==='boots'&&p.coins>=4&&!p.boots){p.coins-=4;p.boots=true;}
 if(key==='shield'&&p.coins>=3&&!p.shield){p.coins-=3;p.shield=true;}
 if(key==='raid'&&p.coins>=2&&!p.attempts){
  const rivals=a.people.filter(q=>q!==p).sort((x,y)=>y.coins-x.coins),chosen=typeof who==='number'?a.people[who]:undefined,other=chosen&&chosen!==p?chosen:rivals[0];
  if(!other||!other.coins&&!other.shield)return;
  p.attempts++;p.coins-=2;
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
 if(g==='treasure'){shop(a,p,key,m.x);return true;}
 if(key==='stop'){p.drive=false;p.tx=p.x;p.ty=p.y;return true;}
 if(key==='aim'){
  if(typeof m.x!=='number'||typeof m.y!=='number'||!Number.isFinite(m.x)||!Number.isFinite(m.y))throw Error('Invalid aim.');
  // A hard putt may be aimed past the rail; everything else stays on the field.
  const far=launches(g)?900:0,x=clamp(m.x,-far,800+far),y=clamp(m.y,-far,480+far);
  if(launches(g)){
   const max=g==='curling'||g==='bowling'?2:6;
   if(p.cool>0||p.loose||p.attempts>=max||p.line||a.pieces.some(o=>o.owner===i&&o.type==='ball'&&(o.vx||o.vy)))return true;
   if(Math.hypot(x-p.x,y-p.y)<12||g==='bowling'&&x<=p.x)return true;
   p.attempts++;p.cool=.45+(windup[g]??0);p.seen=a.time;wind(a,p,'throw',x,y);return true;
  }
  p.tx=x;p.ty=y;p.drive=true;
  if(p.cool>0||p.loose)return true;
  if(g==='archery'||g==='shootout'){
   if(g==='archery'&&p.attempts>=5)return true;
   p.attempts++;p.seen=a.time;p.cool=g==='archery'?.7:1.05;wind(a,p,'throw',x,y);
  }
  return true;
 }
 if(key==='alt'||key==='guard'){
  if(g==='swords'&&p.guard<=-1.3&&!p.loose){p.guard=.55;show(p,'guard');}
  if(g==='bridges'&&p.power<=0){
   if(key==='guard'){p.power=3.2;p.guard=3;show(p,'guard');}
   else{
    // The bridge you point at, or the leader's when you do not say.
    let to=typeof m.x==='number'&&m.x!==i&&a.people[m.x]?m.x:-1;
    if(to<0)a.people.forEach((q,k)=>{if(k!==i&&(to<0||q.line>a.people[to].line))to=k;});
    p.power=3.2;wind(a,p,'bomb',to);
   }
  }
  if(g==='tug'&&p.power<=0)heave(a,p);
  return true;
 }
 if(key!=='act'||p.cool>0||p.loose)return true;
 if(g==='swords'){p.cool=.5;wind(a,p,'strike');}
 if(g==='giant'){const big=i===a.giant;p.cool=big?1.7:.55;wind(a,p,big?'slam':'strike',0,0,big?SLAM:undefined);}
 if(g==='bridges'){const clean=Math.abs(beat(a.time)-.5)<.12;p.cool=clean?.27:.5;p.line=Math.min(30,p.line+(clean?3:1));p.note=clean?'+3':'';show(p,'hammer');}
 if(g==='tug'){
  if(p.power<=0&&onBeat(a)){heave(a,p);return true;}
  p.cool=.105;a.tug+=(p.team?1:-1)*12/pullers(a,p);show(p,'pull');
 }
 if(g==='derby'&&p.attempts<5){
  const swing=a.time+BAT,pitch=Math.floor(swing/3);if(pitch>=5||p.line===pitch+1)return true;
  p.line=pitch+1;p.attempts++;
  const err=Math.abs(swing%3-PLATE);
  p.cool=.5;p.points+=err<.155?5:err<.35?1:0;p.note=err<.155?'Home run!':err<.35?'Single':'Miss';show(p,'swing');
  if(err<.35)a.pieces.push({...piece('hit',150,250,i),age:-BAT,vx:err<.155?540:240,vy:-130});
 }
 if(g==='tableTennis'){p.cool=.5;p.power=.3;show(p,'smash');}
 if(g==='bumpers'){
  const dx=p.drive?p.tx-p.x:p.vx,dy=p.drive?p.ty-p.y:p.vy;
  if(!dx&&!dy)return true;
  p.cool=1.8;p.power=.3;push(p,dx,dy,420);show(p,'boost');
 }
 if(g==='catchCoins'){
  p.cool=1.2;p.power=.25;show(p,'shove');for(const q of alive(a))if(q!==p&&dist(p,q)<115){q.vx=q.x>=p.x?740:-740;show(q,'hurt');}
 }
 if(g==='curling'){
  // Every stroke of the broom takes a little friction away.
  const stone=a.pieces.find(b=>b.type==='ball'&&b.owner===i&&(b.vx||b.vy));
  if(stone){p.cool=.14;stone.vx*=1.022;stone.vy*=1.022;show(p,'sweep');}
 }
 return true;
}
const onBeat=(a:Arcade)=>Math.abs(beat(a.time)-.5)<.16;
const pullers=(a:Arcade,p:Runner)=>alive(a).filter(q=>q.team===p.team).length||1;
function heave(a:Arcade,p:Runner){const good=onBeat(a);p.power=good?1.2:2.4;p.cool=.25;a.tug+=(p.team?1:-1)*(good?95:12)/pullers(a,p);show(p,good?'heave':'pull');}
function collide(a:Body,b:Body,r:number,force=0){
 const d=dist(a,b);if(d>=r)return;
 const x=d?(a.x-b.x)/d:1,y=d?(a.y-b.y)/d:0;
 const v=Math.max(0,(b.vx-a.vx)*x+(b.vy-a.vy)*y)*.91+force;
 a.vx+=v*x;a.vy+=v*y;b.vx-=v*x;b.vy-=v*y;
 a.x+=x*(r-d)/2;a.y+=y*(r-d)/2;b.x-=x*(r-d)/2;b.y-=y*(r-d)/2;
}
/** Two bodies in the same place ease apart, without anyone being thrown about. */
function apart(a:Arcade,p:Runner,q:Runner,x:number,y:number,r:number){
 const dx=p.x-q.x,dy=p.y-q.y,d=Math.hypot(dx*x,dy*y);if(d>=r)return;
 // Exactly on top of each other: each pair picks its own way out, so a pile opens into a ring.
 const way=a.people.indexOf(p)*2.4+a.people.indexOf(q),nx=d>1?dx*x/d:x?y?Math.cos(way):1:0,ny=d>1?dy*y/d:y?x?Math.sin(way):1:0,k=(r-d)*.35;
 for(const [o,s] of[[p,1],[q,-1]] as const){
  const to={x:clamp(o.x+nx*k*s,20,780),y:clamp(o.y+ny*k*s,20,460)};
  // Never nudge anyone off solid ground.
  if(includes(a.event,'lava','panic')&&a.tiles[grid(to.x,to.y)]===-1)continue;
  o.x=to.x;o.y=to.y;
 }
}
/** How much room each body needs, and along which axes. */
const room:Partial<Record<Sport,[number,number,number]>>={swords:[1,1,74],giant:[1,1,60],lava:[1,1,40],panic:[1,1,40],catchCoins:[1,0,44],tableTennis:[0,1,104],airHockey:[1,1,66]};
function movePeople(a:Arcade){
 const g=a.event;
 for(const p of alive(a)){
  const car=g==='bumpers',speed=car?740:g==='giant'&&p===a.people[a.giant]?145:270;
  if(g==='catchCoins')p.ty=422;
  if(g==='tableTennis')p.tx=p.team?720:80;
  if(g==='airHockey')p.tx=p.team?clamp(p.tx,422,775):clamp(p.tx,25,378);
  const d=dist(p,{x:p.tx,y:p.ty});
  // Arms up means feet planted: a giant cannot chase while it slams.
  const rooted=g==='giant'&&!!p.loose&&p===a.people[a.giant];
  if(d>4&&!rooted&&(!car||p.drive))push(p,p.tx-p.x,p.ty-p.y,Math.min(1,d/32)*speed*(car?dt:.28));
  const damp=car?.947:.8;p.vx*=damp;p.vy*=damp;
  advance(p);
  if(car){if(dist(p,{x:400,y:240})>ringReach(a.time))p.hp=0;}
  else{p.x=clamp(p.x,20,780);p.y=clamp(p.y,20,460);}
 }
 if(g==='bumpers')for(let i=0;i<a.people.length;i++)for(const q of a.people.slice(i+1)){
  const p=a.people[i];if(p.hp&&q.hp)collide(p,q,54,68);
 }
 const space=room[g],up=space?alive(a):[];
 if(space)up.forEach((p,i)=>{for(const q of up.slice(i+1)){
  if(teamGame(g)&&p.team!==q.team)continue;
  const big=g==='giant'&&(p===a.people[a.giant]||q===a.people[a.giant]);
  apart(a,p,q,space[0],space[1],big?84:space[2]);
 }});
}
function rally(a:Arcade){
 const b=a.pieces[0],tennis=a.event==='tableTennis';advance(b);walls(b,12,false);
 for(const p of alive(a)){
  if(tennis){
   if(Math.abs(b.x-p.x)<19&&Math.abs(b.y-p.y)<58&&(p.team?b.vx>0:b.vx<0)){
    const smash=p.power>0;
    b.vx=Math.min(smash?820:680,(Math.abs(b.vx)+32)*(smash?1.35:1))*(p.team?-1:1);b.vy=(b.y-p.y)*6;
    if(smash){p.note='Smash!';p.power=0;}else show(p,'swing');
   }
  }else if(dist(b,p)<41){
   const nx=b.x-p.x,ny=b.y-p.y,d=Math.hypot(nx,ny)||1;
   b.x=p.x+nx*42/d;b.y=p.y+ny*42/d;
   if(a.time>p.power){show(p,'swing');p.power=a.time+.25;}
   direct(b,nx,ny,Math.min(650,300+Math.hypot(p.vx,p.vy)*1.5));
  }
 }
 if(b.x<10||b.x>790){
  if(!tennis&&Math.abs(b.y-240)>95){walls(b,12);return;}
  const team=b.x>400?0:1;
  for(const p of alive(a))if(p.team===team){p.points++;p.note='Point!';show(p,'cheer');}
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
  if(b.type==='hit'&&b.age<=0)continue;
  if(b.type!=='ball'||g==='bowling')advance(b);
  if(b.type==='shot'){
   if(g==='archery')b.x+=a.wind*dt*2;
   if(b.age+.001>=(g==='archery'?.5:1)){
    const d=dist(b,g==='archery'?bull(a.time):{x:hoop(a.time),y:123});
    const hit=g==='archery'?Math.max(0,10-Math.floor(d/10)):d<44?2+Math.min(3,p.streak):0;
    p.points+=hit;p.streak=hit?p.streak+1:0;p.note=hit?'+'+hit:'Miss';b.type='gone';
   }
  }else if(b.type==='hit'){if(b.age>1.6)b.type='gone';}
  else if(b.type==='bomb'||b.type==='coin'){
   const q=alive(a).filter(q=>dist(q,b)<35).sort((x,y)=>dist(x,b)-dist(y,b))[0];
   if(q){q.points=Math.max(0,q.points+(b.type==='bomb'?-3:1));q.note=b.type==='bomb'?'−3':'+1';b.type='gone';}
   if(b.y>560)b.type='gone';
  }else if(b.type==='ball'){
   if(g==='bowling'){
    for(const pin of a.pieces)if(pin.owner===b.owner&&pin.type==='pin'&&dist(b,pin)<40){
     pin.type='gone';p.points++;
     if(pin.x===555&&Math.abs(pin.y-b.y)<5)b.split=true;
     // A pin thrown sideways takes the ones behind it along.
     const side=Math.sign(pin.y-b.y);
     for(const q of a.pieces)if(q.type==='pin'&&q.owner===b.owner&&q.x>pin.x&&Math.abs(q.y-pin.y-side*(q.x-pin.x)*26/PIN_ROW)<17&&!(b.split&&Math.abs(q.y-240)>70)){q.type='gone';p.points++;}
    }
    if(b.x>800||b.y<45||b.y>435||p.points===10&&b.x>640){
     b.type='gone';p.note=b.y<45||b.y>435?'Gutter':b.split?'Split!':p.points+' down';
     if(p.points===10){p.points+=p.attempts===1?5:2;p.note=p.attempts===1?'Strike!':'Spare!';p.line=1;}
    }
    continue;
   }
   if(g==='curling')for(const q of a.pieces)if(b!==q&&q.type==='ball')collide(b,q,38);
   const end=glide(g,a.round,a.wind,b);
   if(end==='in'){p.line=1;p.points=8-p.attempts;p.note='In!';b.type='gone';}
   else if(end==='stop'&&g!=='curling'){p.x=b.x;p.y=b.y;b.type='gone';}
  }
 }
 a.pieces=a.pieces.filter(b=>b.type!=='gone');
}
/** Whether the tiles still form one floor without tile `k`. */
function joined(all:Set<number>,k:number){
 const rest=[...all].filter(x=>x!==k),seen=new Set(rest.slice(0,1));
 for(const x of seen)for(const y of[x%8?x-1:-1,x%8<7?x+1:-1,x-8,x+8])if(y!==k&&all.has(y))seen.add(y);
 return seen.size===rest.length;
}
function floor(a:Arcade){
 const lava=a.event==='lava';
 if(lava&&a.time>a.next-1.5&&!a.warning.length){
  const safe=a.tiles.map((x,i)=>x<0?-1:i).filter(i=>i>=0);
  let n=Math.min(safe.length-1,Math.ceil(safe.length*.32));
  // What is left always hangs together, so there is a way across from everywhere.
  const left=new Set(safe),order=safe.map(k=>[randomInt(1e6),k]).sort((x,y)=>x[0]-y[0]).map(x=>x[1]);
  while(n-->0){const k=order.find(k=>left.has(k)&&joined(left,k));if(k===undefined)break;left.delete(k);a.warning.push(k);}
 }
 if(a.time>=a.next){
  if(lava){for(const k of a.warning)a.tiles[k]=-1;a.warning=[];a.next+=2.6;}
  else if(a.tiles.includes(-1)){tiles(a);a.next+=Math.max(1.35,4-a.time*.11);}
  else{a.tiles=a.tiles.map(c=>c===a.target?c:-1);a.next+=.75;}
 }
 for(const p of alive(a)){
  if(a.tiles[grid(p.x,p.y)]===-1)p.hp=0;
  else p.points=Math.floor(a.time);
 }
}
function step(a:Arcade){
 a.time+=dt;
 const g=a.event;
 for(const p of a.people){p.cool-=dt;p.guard-=dt;if(g!=='airHockey')p.power-=dt;}
 a.people.forEach((p,i)=>{if(p.loose&&a.time>=p.loose)release(a,p,i);});
 if(includes(g,'tableTennis','airHockey','bumpers','lava','panic','catchCoins','giant','swords'))movePeople(a);
 if(includes(g,'tableTennis','airHockey'))rally(a);
 else if(g==='panic'||g==='lava')floor(a);
 else if(g==='bumpers'){for(const p of alive(a))p.points=Math.floor(a.time);}
 else if(g==='treasure')return a.people.every(p=>p.route||p.hp<=0);
 else if(g==='tug')return Math.abs(a.tug)>=300;
 else if(g==='bridges')return a.people.some(p=>p.line>=30);
 else projectiles(a);
 // One tile left and nothing more to sink: whoever still stands has made it.
 if(g==='lava'&&a.tiles.filter(k=>k>=0).length===1)return true;
 if(includes(g,'swords','bumpers','panic','lava','giant'))return alive(a).length<=1||g==='giant'&&!a.people[a.giant].hp;
 if(g==='derby')return a.time>=15;
 if(includes(g,'miniGolf','frisbee','archery','bowling','curling')){
  const cap=g==='archery'?5:includes(g,'miniGolf','frisbee')?6:2;
  const done=(p:Runner)=>p.hp<=0||!!p.line||p.attempts>=cap,moving=a.pieces.some(b=>b.type==='shot'||b.type==='ball'&&(b.vx||b.vy))||a.people.some(p=>p.loose);
  const late=a.people.filter(p=>!done(p));
  // Somebody has put the phone down: the others get a short countdown, not the whole clock.
  if(late.length&&!moving&&alive(a).some(done)&&late.every(p=>a.time-p.seen>12))a.end=Math.min(a.end,a.start+(a.time+5)*1000);
  return!late.length&&!moving;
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
  if(g==='giant')p.points=!p.away&&(i===a.giant)===!!a.people[a.giant].hp?10:0;
  if(includes(g,'lava','panic','swords','bumpers')&&p.hp)p.points+=10;
  if(p.away){p.note='Away';if(a.game==='treasure')p.points=0;}
  else if(g==='treasure'){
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
/** Enough for a page reload. */
const GRACE=6000;
export function tickArcade(r:Room){
 const a=r.arcade,now=Date.now();
 if(!a||r.phase!=='playing')return false;
 for(const p of a.people){
  const away=awayFor(r,p.id)>GRACE;if(away===p.away)continue;
  // Whoever comes back joins in again with the next round.
  p.away=away;if(away){p.hp=0;p.loose=0;if(a.event!=='curling')a.pieces=a.pieces.filter(b=>b.type==='pin'||a.people[b.owner]!==p);}
 }
 if(now<a.start)return false;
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
