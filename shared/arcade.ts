export const catalog={
 bowling:['Bowling','Step up, swing your arm and roll for a strike.','Press anywhere, pull back to swing the ball behind you, lean left or right to aim, and let go to roll. Your aim wanders a little while you hold, so pick your moment. Hit the head pin slightly off centre: dead centre leaves the corners standing. Two rolls per frame, ten pins plus five for a strike or two for a spare.'],
 miniGolf:['Mini Golf','Read the green, swing the putter, sink it.','Walk up to your ball. Pull back to lift the putter, turn to aim, and let go to swing. The dotted line shows where the ball stops. Bounce off rails and rocks. Sink it in six shots or fewer. Fewer strokes earn more points.'],
 tableTennis:['Table Tennis','Shuffle, swing and smash across the table.','Move the pointer and your player shuffles along the table and swings at the ball. Meet it with the edge of your reach to angle the return. Click just before contact to smash. Score by getting the ball past the other team.'],
 archery:['Archery','Draw the bow at a target under a balloon.','Hold to draw, aim with the pointer, let go to loose. The arrow flies for half a second, so lead the target and allow for the wind on the flag. Five arrows per round.'],
 derby:['Home Run Derby','Step into the cage and swing for the fence.','Click to swing as the ball reaches the plate. A well-timed swing clears the fence for five points, a rough one is a single. Five pitches per round.'],
 shootout:['Basketball Shootout','Crouch, jump and shoot at a moving hoop.','Point at where the hoop will be, hold to crouch, and let go when the ring around the ball turns green. The ball flies for one second. Consecutive baskets increase your scoring streak.'],
 swords:['Sword Fighting','Run in, slash and raise your shield.','Hold to run toward the pointer. Click to slash at whoever is close. Right-click, press Shift or tap yourself to raise the shield: it reflects a hit, but needs a moment before the next one. After a hit you blink and cannot be hurt for a moment. Five hits knock a fighter out.'],
 airHockey:['Air Hockey','Lean over the table and slam the puck.','Your hand follows the pointer and carries the striker. Speed and angle matter. Bank shots off the walls and score through the lit goals.'],
 frisbee:['Frisbee Golf','Wind up and curve a disc around the trees.','Pull back to wind up, turn to aim, and let go to throw. The wind bends the disc sideways, so aim into it or bank off a tree. Reach the basket in six throws.'],
 curling:['Curling','Slide the stone, then run ahead and sweep.','Pull back from the hack and let go to slide. Then rub back and forth over the ice: your player runs beside the stone and sweeps it farther. Stones knock each other away. The closest stone scores five, then three and one. Two stones per player.'],
 treasure:['Treasure Rush','Choose forks, raid rivals and buy gear.','Your character walks the island. Click the boots or the shield on the stall to buy them, click a rival to raid their purse, then click the ridge or the river to choose your way. The ridge moves five with a one-in-three trap risk. The river moves two. Land on a stash for three coins or a red trap to lose two. After each move a minigame pays coins. Finish with the most steps plus one point per three coins.'],
 lava:['Floor Is Lava','Run and leap across the sinking platforms.','Hold to run toward the pointer. Cracking tiles sink into the lava. Survive longer than your friends. The final survivor earns a bonus.'],
 catchCoins:['Coin Catch','Run under falling coins with a basket.','Your character runs under the pointer with a basket. Bombs cost three points. Click to shove the players next to you out of the way.'],
 bumpers:['Bumper Arena','Drive rivals off the floating arena.','Hold to steer toward the pointer and let go to coast. Click or press Space to boost into another car, then turn before the edge. After a while the ring closes in. Last car wins.'],
 giant:['One vs. Everyone','A giant faces a team of tiny challengers.','The giant changes each round. Hold to run. Runners click to slash the giant\'s ankles. The giant clicks to slam both fists down around it, so get out when the arms go up. Its feet are planted while it slams, which is your chance to strike back. Defeat the giant, or survive as the giant until time runs out.'],
 bridges:['Bridge Builders','Hammer planks across the gorge.','Click to swing the hammer and lay a plank. Hit when the ring closes on the nail to lay three. Hammering off the beat is slower. Click a rival\'s bridge to throw a bomb that breaks two of its planks, or click yourself or right-click to shield your bridge. First to 30 wins.'],
 panic:['Color Panic','Run to the called color before the floor drops.','Hold to run. The big sign calls a symbol and a color, then every other tile drops away. The countdown gets shorter.'],
 tug:['Tug of War','Dig your heels in and heave together.','Drag back or click to pull the rope, as fast as you can. Pull while the rope glows gold for a big heave. Drag the knot over your team\'s line, or lead when time runs out.']
} as const;
export type Sport=keyof typeof catalog;
export const isSport=(g:string):g is Sport=>Object.hasOwn(catalog,g);
export const sportGames=Object.fromEntries(Object.entries(catalog).map(([id,[name,description]])=>[id,{name,description,category:'PARTY',icon:'✦',players:'2–8'}])) as Record<Sport,{name:string;category:string;description:string;icon:string;players:string}>;
export const includes=(g:Sport,...list:Sport[])=>list.includes(g);
export const teamGame=(g:Sport)=>includes(g,'tableTennis','airHockey','tug');
export const swatches=['#e65467','#347ce7','#ffc34c','#1baf89'];
export const symbols=['◆','●','▲','★'];
export const clamp=(x:number,a:number,b:number)=>Math.min(b,Math.max(a,x));
export const beat=(t:number)=>.5+.5*Math.sin(t*4.5);
export const grid=(x:number,y:number)=>Math.floor(clamp(y,0,479)/96)*8+Math.floor(clamp(x,0,799)/100);
export interface Body{x:number;y:number;vx:number;vy:number}
export const body=(x:number,y:number):Body=>({x,y,vx:0,vy:0});
export interface Piece extends Body{owner:number;type:string;age:number;/** Hit the head pin dead centre: the corners stay up. */split?:boolean}
export interface Runner extends Body{
 id:string;tx:number;ty:number;hp:number;cool:number;guard:number;power:number;
 total:number;points:number;attempts:number;coins:number;steps:number;shield:boolean;boots:boolean;
 drive:boolean;line:number;note:string;route:string;team:number;streak:number;
 /** The last thing this body did. Clients play the move whenever `moves` goes up. */
 act:string;moves:number;
 /** Round time at which a wind-up lets go (0: nothing pending), and where it is headed. */
 loose:number;lx:number;ly:number;
 /** Round time until which nobody can hurt this body again. */
 safe:number;
 /** Round time of the last throw, to notice someone who has stopped playing. */
 seen:number;
 /** Gone from the table: sits the round out, and nobody waits for them. */
 away:boolean;
}
export interface Arcade{
 game:Sport;event:Sport;phase:'play'|'result';round:number;limit:number;start:number;end:number;time:number;
 people:Runner[];pieces:Piece[];tiles:number[];warning:number[];next:number;target:number;wind:number;
 tug:number;giant:number;message:string;serial:number;
}
/** Seconds between the decision and the moment the hand, club or blade gets there. The animations are timed to these. */
export const windup:Partial<Record<Sport,number>>={bowling:.5,miniGolf:.2,frisbee:.28,curling:.5,archery:.05,shootout:.3,swords:.1,giant:.1,bridges:.6};
/** A giant needs longer to bring both fists down, which is the runners' chance to leave. */
export const SLAM=.8;
/** How far the blow carries. */
export const SLAM_REACH=128;
/** The more runners, the harder the giant is to bring down. */
export const giantHearts=(runners:number)=>4+6*Math.max(1,runners);
/** A bat takes this long to come round. */
export const BAT=.1;
/** How far the floating ring reaches. It holds for a while, then closes in until somebody has to go. */
export const ringReach=(t:number)=>218-clamp((t-11)/16,0,1)*128;
/** Seconds into each three-second pitch at which the ball crosses the plate. */
export const PLATE=2.25;
/** Games where a body throws from where its ball lies. */
export const launches=(g:Sport)=>includes(g,'miniGolf','frisbee','curling','bowling');
/** Starting places side by side, so nobody stands inside a friend. */
export const tee=(i:number,n:number)=>240+(i-(n-1)/2)*Math.min(82,400/n);
export const PIN_ROW=20;
export const piece=(type:string,x:number,y:number,owner=-1):Piece=>({...body(x,y),owner,type,age:0});
export const hole=(round:number)=>({x:700,y:[105,365,235][(round-1)%3]});
export const obstacles=(round:number)=>[[290,round%2?160:310,60],[500,round%2?300:155,75]];
export function bull(t:number){return {x:423+Math.sin(t*1.3)*174,y:235+Math.cos(t*1.8)*112};}
export const hoop=(t:number)=>400+225*Math.sin(t*1.3);
export const pathSpace=(step:number)=>step%9===7?'trap':step%9===4?'stash':'';
export const TICK=.025;
export const advance=(b:Body)=>{b.x+=b.vx*TICK;b.y+=b.vy*TICK;};
export function walls(b:Body,r:number,x=true){
 if(x&&(b.x<r||b.x>800-r)){b.vx*=-.86;b.x=clamp(b.x,r,800-r);}
 if(b.y<r||b.y>480-r){b.vy*=-.93;b.y=clamp(b.y,r,480-r);}
}
const DRAG=290;
/** How hard to throw so it stops `d` away. */
export const reachSpeed=(d:number)=>Math.sqrt(2*DRAG*Math.min(900,d));
/**
 * One tick of a putt, disc or stone. The server plays it for real and every screen uses
 * the same lines to draw the aiming dots, so the dots never lie.
 */
export function glide(g:Sport,round:number,wind:number,b:Body):'in'|'stop'|''{
 advance(b);walls(b,16);
 if(g!=='curling'){
  for(const [x,y,r] of obstacles(round)){
   const d=Math.hypot(b.x-x,b.y-y),nx=(b.x-x)/(d||1),ny=(b.y-y)/(d||1);
   if(d<r+12){const v=Math.min(0,b.vx*nx+b.vy*ny);b.vx-=1.9*v*nx;b.vy-=1.9*v*ny;b.x=x+nx*(r+12);b.y=y+ny*(r+12);}
  }
  if(g==='frisbee')b.vy+=wind*TICK;
  const h=hole(round);if(Math.hypot(b.x-h.x,b.y-h.y)<25&&Math.hypot(b.vx,b.vy)<260)return'in';
 }
 const speed=Math.hypot(b.vx,b.vy);
 if(speed<=DRAG*TICK){b.vx=b.vy=0;return'stop';}
 const k=1-DRAG*TICK/speed;b.vx*=k;b.vy*=k;return'';
}
export function runner(id:string,i:number):Runner{
 return {...body(400,240),id,tx:400,ty:240,hp:1,cool:0,guard:0,power:0,total:0,points:0,attempts:0,coins:6,steps:0,shield:false,boots:false,drive:false,line:0,note:'',route:'',team:i%2,streak:0,act:'',moves:0,loose:0,lx:0,ly:0,safe:0,seen:0,away:false};
}
export function setupField(a:Arcade){
 const g=a.event,n=a.people.length,side=(p:Runner)=>a.people.filter(q=>q.team===p.team&&!q.away);
 a.pieces=[];a.time=0;a.tug=0;a.message='';a.warning=[];a.tiles=Array.from({length:40},(_,i)=>i%4);
 a.target=0;a.next=g==='panic'?4:g==='lava'?2.8:0;
 a.people.forEach((p,i)=>{
  const angle=2*Math.PI*i/n;
  let x=400+145*Math.cos(angle),y=240+145*Math.sin(angle);
  if(includes(g,'airHockey','tableTennis')){x=p.team?710:90;y=(1+Math.max(0,side(p).indexOf(p)))*480/(1+Math.max(1,side(p).length));}
  if(launches(g)){x=g==='bowling'||n<6||i%2?65:115;y=g==='bowling'?240:tee(i,n);}
  if(g==='catchCoins'){x=800*(i+1)/(n+1);y=422;}
  if(g==='giant'&&i===a.giant){x=400;y=240;}
  if(g==='lava'||g==='panic'){x=Math.floor(x/100)*100+50;y=Math.floor(y/96)*96+48;}
  Object.assign(p,body(x,y),{tx:x,ty:y,hp:g==='giant'?(i===a.giant?giantHearts(a.people.filter(q=>!q.away).length-1):3):g==='swords'?5:1,
   cool:0,guard:-2,drive:false,power:0,points:0,attempts:0,line:0,note:'',route:'',streak:0,act:'',loose:0,safe:0,seen:0});
  if(p.away)p.hp=0;
  if(g==='bowling')for(let row=0;row<4;row++)for(let k=0;k<=row;k++)a.pieces.push(piece('pin',555+row*PIN_ROW,240+(k-row/2)*52,i));
 });
 if(includes(g,'airHockey','tableTennis'))a.pieces.push({...piece('puck',400,240),vx:a.round%2?305:-305,vy:108});
}
export function newArcade(game:Sport,ids:string[],limit:number):Arcade{
 const a:Arcade={game,event:game,phase:'play',round:1,limit,start:0,end:0,time:0,people:ids.map(runner),pieces:[],tiles:[],warning:[],next:0,target:0,wind:0,tug:0,giant:0,message:'',serial:0};
 setupField(a);return a;
}
