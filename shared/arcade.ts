export const catalog={
 bowling:['Bowling','Send the ball through a rack of ten.','Tap the lane to roll through that point. Pins can knock each other over. Two rolls per frame, ten pins plus a five-point strike bonus or two for a spare.'],
 miniGolf:['Mini Golf','Bank a putt around the obstacles.','Tap where your putt should stop. Bounce off rails and dodge the blocks. Sink it in six shots or fewer. Fewer strokes earn more points.'],
 tableTennis:['Table Tennis','Cover your end and angle the return.','Drag to position your paddle on your side. Hit near the edge to angle your return. Score by getting the ball past the other team.'],
 archery:['Archery','Lead a moving target in crosswinds.','Tap to aim. The arrow takes half a second to arrive. Allow for the displayed wind drift and the moving target. Five arrows per round.'],
 derby:['Home Run Derby','Time your swing and clear the fence.','Tap when the pitch reaches the gold contact band. A well-timed swing sends it over the fence for five points. Five pitches per round.'],
 shootout:['Basketball Shootout','Land a streak of long-range shots.','Tap to aim your shot at the moving hoop. Lead it by about a second. Consecutive baskets increase your scoring streak.'],
 swords:['Sword Fighting','Dash in, strike and parry.','Tap to move. Strike enemies within the reach circle. A guard reflects a hit, but has a cooldown. Five hits knock a fighter out.'],
 airHockey:['Air Hockey','Ricochet the puck into the rival goal.','Drag your striker around your half. Speed and angle matter. Bank shots off the walls and score through the marked goals.'],
 frisbee:['Frisbee Golf','Curve a disc through a windy course.','Tap to throw toward that spot. Wind bends the disc sideways. Aim upwind or bank off trees. Reach the basket in six throws.'],
 curling:['Curling','Slide stones, sweep and knock rivals out.','Tap to place a stone. Sweep to extend its slide. Each side can bump the other stones. Closest stone scores five, then three and one. Two stones per player.'],
 treasure:['Treasure Rush','Choose forks, raid rivals and buy gear.','Pick a branch each round. The ridge moves five with a one-in-three trap risk. The river moves two. Land on a stash for three coins or a red trap to lose two. Spend coins on boots or a shield, or raid the leader. After each move a minigame pays coins. Finish with the most steps plus one point per three coins.'],
 lava:['Floor Is Lava','Escape the sinking platforms.','Tap or drag to run. Flashing tiles vanish into lava. Survive longer than your friends. The final survivor earns a bonus.'],
 catchCoins:['Coin Catch','Grab falling coins and dodge bombs.','Move along the bottom to collect coins. Bombs cost three points. Bump nearby players away with a shove.'],
 bumpers:['Bumper Arena','Drive rivals off the floating arena.','Steer by holding or dragging. Release to coast. Boost into opposing cars, then brake before the edge. Last car wins.'],
 giant:['One vs. Everyone','A giant faces a team of tiny challengers.','The giant rotates each round. Tap to move. Runners strike from close range. The giant slams a wider area. Defeat the giant or survive as the giant until time runs out.'],
 bridges:['Bridge Builders','Race across the gorge and sabotage rivals.','Tap Build to lay a plank. A perfect hit on the gold band lays three. Break two planks from the leading rival or shield your own bridge. First to 30 wins.'],
 panic:['Color Panic','Reach the called color before the floor drops.','Run to the announced symbol and color. Other tiles disappear, then the floor reshuffles. The countdown gets shorter.'],
 tug:['Tug of War','Pull together and hit the power beat.','Tap Pull rapidly. Use Heave in the gold zone for a big swing. Pull the knot across your team line or lead at time.']
} as const;
export type Sport=keyof typeof catalog;
export const isSport=(g:string):g is Sport=>Object.hasOwn(catalog,g);
export const sportGames=Object.fromEntries(Object.entries(catalog).map(([id,[name,description]])=>[id,{name,description,category:'PARTY',icon:'✦',players:'2–8'}])) as Record<Sport,{name:string;category:string;description:string;icon:string;players:string}>;
export const includes=(g:Sport,...list:Sport[])=>list.includes(g);
export const teamGame=(g:Sport)=>includes(g,'tableTennis','airHockey','tug');
export const swatches=['#e65467','#347ce7','#ffc34c','#1baf89'];
export const symbols=['◆','●','▲','✚'];
export const clamp=(x:number,a:number,b:number)=>Math.min(b,Math.max(a,x));
export const beat=(t:number)=>.5+.5*Math.sin(t*4.5);
export const grid=(x:number,y:number)=>Math.floor(clamp(y,0,479)/96)*8+Math.floor(clamp(x,0,799)/100);
export interface Body{x:number;y:number;vx:number;vy:number}
export const body=(x:number,y:number):Body=>({x,y,vx:0,vy:0});
export interface Piece extends Body{owner:number;type:string;age:number}
export interface Runner extends Body{
 id:string;tx:number;ty:number;hp:number;cool:number;guard:number;power:number;
 total:number;points:number;attempts:number;coins:number;steps:number;shield:boolean;boots:boolean;
 drive:boolean;line:number;note:string;route:string;team:number;streak:number;
}
export interface Arcade{
 game:Sport;event:Sport;phase:'play'|'result';round:number;limit:number;start:number;end:number;time:number;
 people:Runner[];pieces:Piece[];tiles:number[];warning:number[];next:number;target:number;wind:number;
 tug:number;giant:number;message:string;serial:number;
}
export const piece=(type:string,x:number,y:number,owner=-1):Piece=>({...body(x,y),owner,type,age:0});
export const hole=(round:number)=>({x:700,y:[105,365,235][(round-1)%3]});
export const obstacles=(round:number)=>[[290,round%2?160:310,60],[500,round%2?300:155,75]];
export function bull(t:number){return {x:423+Math.sin(t*1.3)*174,y:235+Math.cos(t*1.8)*112};}
export const hoop=(t:number)=>400+225*Math.sin(t*1.3);
export const pathSpace=(step:number)=>step%9===7?'trap':step%9===4?'stash':'';
export function runner(id:string,i:number):Runner{
 return {...body(400,240),id,tx:400,ty:240,hp:1,cool:0,guard:0,power:0,total:0,points:0,attempts:0,coins:6,steps:0,shield:false,boots:false,drive:false,line:0,note:'',route:'',team:i%2,streak:0};
}
export function setupField(a:Arcade){
 const g=a.event,n=a.people.length;
 a.pieces=[];a.time=0;a.tug=0;a.message='';a.warning=[];a.tiles=Array.from({length:40},(_,i)=>i%4);
 a.target=0;a.next=g==='panic'?4:g==='lava'?2.8:0;
 a.people.forEach((p,i)=>{
  const angle=2*Math.PI*i/n;
  let x=400+145*Math.cos(angle),y=240+145*Math.sin(angle);
  if(includes(g,'airHockey','tableTennis')){x=p.team?710:90;y=(1+Math.floor(i/2))*480/(1+Math.ceil((n-p.team)/2));}
  if(includes(g,'miniGolf','frisbee','curling','bowling')){x=65;y=240;}
  if(g==='catchCoins'){x=800*(i+1)/(n+1);y=422;}
  if(g==='giant'&&i===a.giant){x=400;y=240;}
  if(g==='lava'||g==='panic'){x=Math.floor(x/100)*100+50;y=Math.floor(y/96)*96+48;}
  Object.assign(p,body(x,y),{tx:x,ty:y,hp:g==='giant'?(i===a.giant?Math.max(5,(n-1)*4):3):g==='swords'?5:1,
   cool:0,guard:-2,drive:false,power:0,points:0,attempts:0,line:0,note:'',route:'',streak:0});
  if(g==='bowling')for(let row=0;row<4;row++)for(let k=0;k<=row;k++)a.pieces.push(piece('pin',555+row*41,240+(k-row/2)*52,i));
 });
 if(includes(g,'airHockey','tableTennis'))a.pieces.push({...piece('puck',400,240),vx:a.round%2?305:-305,vy:108});
}
export function newArcade(game:Sport,ids:string[],limit:number):Arcade{
 const a:Arcade={game,event:game,phase:'play',round:1,limit,start:0,end:0,time:0,people:ids.map(runner),pieces:[],tiles:[],warning:[],next:0,target:0,wind:0,tug:0,giant:0,message:'',serial:0};
 setupField(a);return a;
}
