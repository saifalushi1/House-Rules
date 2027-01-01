import type {Card,Rules} from './types.js';
export interface JackMarble {id:string;owner:string;index:number;pos:number}
export interface JackarooState {marbles:JackMarble[];dealer:number;deal:number;handNumber:number;ends:number;burns:Record<string,number>;/** Turns in a row that ended with no marble on the track. */stuck:Record<string,number>}
export interface JackStep {marble:string;count:number}
export interface JackMove {key:string;kind:'enter'|'move'|'swap'|'burn';steps:JackStep[];target?:string;label:string;/** The card is burned instead of played, because its owner has been stuck too long. */burnout?:boolean}
/** Nineteen holes from one start to the next, as on a real board. */
export const JACK_LEG=19,JACK_TRACK=JACK_LEG*4;
/** The home lane turns off two holes before the start; the hole beside the start leads round again. */
export const JACK_GATE=JACK_TRACK-2;
/** Positions from here on are the four holes of the home lane. */
export const JACK_HOME=JACK_TRACK;
export const jackHome=(j:JackarooState,id:string)=>j.marbles.filter(m=>m.owner===id&&m.pos>=JACK_HOME).length;
export const jackPartner=(ids:string[],id:string)=>ids[(ids.indexOf(id)+2)%4];
/** Marbles travel clockwise while seats are counted the other way round. */
const jackStart=(ids:string[],owner:string)=>(4-ids.indexOf(owner))%4*JACK_LEG;
const onTrack=(pos:number)=>pos>=0&&pos<JACK_HOME;
export const jackCell=(m:Pick<JackMarble,'owner'|'pos'>,ids:string[])=>onTrack(m.pos)?(jackStart(ids,m.owner)+m.pos)%JACK_TRACK:-1;
export function jackControlled(j:JackarooState,ids:string[],actor:string){return jackHome(j,actor)===4?jackPartner(ids,actor):actor;}
/** None of the marbles this player moves is on the track, and at least one still waits in the square. */
export function jackStuck(j:JackarooState,ids:string[],actor:string){const own=j.marbles.filter(m=>m.owner===jackControlled(j,ids,actor));return own.some(m=>m.pos<0)&&!own.some(m=>onTrack(m.pos));}
/** Marbles that are home may stay put, and burning a card to get out is an offer, never a duty. */
export const jackOptional=(j:JackarooState,move:JackMove)=>!!move.burnout||move.steps.some(s=>j.marbles.find(m=>m.id===s.marble)!.pos>=JACK_HOME);
/** The holes a marble crosses, its destination included. */
export function jackPath(from:number,to:number,back=false){const out:number[]=[];for(let pos=from;pos!==to&&out.length<JACK_TRACK;){pos=back?(pos+JACK_TRACK-1)%JACK_TRACK:pos===JACK_GATE&&to>=JACK_HOME?JACK_HOME:pos>=JACK_HOME?pos+1:(pos+1)%JACK_TRACK;out.push(pos);}return out;}
function copy(j:JackarooState):JackarooState{return{...j,marbles:j.marbles.map(m=>({...m}))};}
/** Validate and execute a segment on a private simulation; never mutate the input on failure. */
function segment(j:JackarooState,ids:string[],r:Rules,mover:string,id:string,count:number,enter=false,king=false){
 const m=j.marbles.find(m=>m.id===id);if(!m)return false;
 if(enter){if(m.pos!==-1)return false;const at=jackStart(ids,m.owner),other=j.marbles.find(o=>o.id!==id&&jackCell(o,ids)===at);if(other&&(r.jackarooProtectedStart&&other.pos===0||other.owner===m.owner))return false;if(other)other.pos=-1;m.pos=0;return true;}
 if(m.pos<0||count<0&&m.pos>=JACK_HOME)return false;
 for(let n=0;n<Math.abs(count);n++){
  // Someone else's five only pushes a marble past its lane, so it has to go round again.
  const turnsIn=m.pos===JACK_GATE&&m.owner===mover,next=count<0?(m.pos+JACK_TRACK-1)%JACK_TRACK:turnsIn?JACK_HOME:m.pos>=JACK_HOME?m.pos+1:(m.pos+1)%JACK_TRACK;
  if(next>JACK_HOME+3)return false;
  // Starts are relative to the moving marble. Kings may finish on an open
  // start but cannot cross another seat's start, even with sweeping off.
  if(king&&next>0&&next<JACK_HOME&&next%JACK_LEG===0&&n<count-1)return false;
  if(next>=JACK_HOME){if(j.marbles.some(o=>o.id!==id&&o.owner===m.owner&&o.pos===next))return false;}
  else{const cell=jackCell({owner:m.owner,pos:next},ids),other=j.marbles.find(o=>o.id!==id&&jackCell(o,ids)===cell);if(other){const last=n===Math.abs(count)-1;/* A start stays protected, but a teammate's marble may be jumped there too. */if(r.jackarooProtectedStart&&other.pos===0){if(last||other.owner!==jackPartner(ids,m.owner))return false;}else if(king&&r.jackarooKingSweep)other.pos=-1;else if(other.owner===m.owner)return false;else if(last)other.pos=-1;}}
  m.pos=next;
 }
 return true;
}
export function jackSimulate(j:JackarooState,ids:string[],r:Rules,move:JackMove,card:Card,actor:string):JackarooState|undefined{
 const next=copy(j);
 if(move.kind==='burn')return next;
 if(move.kind==='swap'){const a=next.marbles.find(m=>m.id===move.steps[0]?.marble),b=next.marbles.find(m=>m.id===move.target);if(!a||!b||a.owner===b.owner||!onTrack(a.pos)||!onTrack(b.pos)||r.jackarooProtectedStart&&(a.pos===0||b.pos===0))return;const ac=jackCell(a,ids),bc=jackCell(b,ids);a.pos=(bc-jackStart(ids,a.owner)+JACK_TRACK)%JACK_TRACK;b.pos=(ac-jackStart(ids,b.owner)+JACK_TRACK)%JACK_TRACK;return next;}
 for(const step of move.steps)if(!segment(next,ids,r,jackControlled(next,ids,actor),step.marble,step.count,move.kind==='enter',card.rank===13))return;
 return next;
}
/** Follow the active turn order, skipping empty hands and the player of the ten. */
export function jackBurnTarget<T extends {id:string}>(players:T[],actor:string,reverse:boolean,order:string[]|undefined,hasCards:(p:T)=>boolean){
 const seats=order??players.map(p=>p.id),at=seats.indexOf(actor);
 for(let i=1;i<seats.length;i++){
  const id=seats[(at+(reverse?-i:i)+seats.length)%seats.length];
  const p=players.find(p=>p.id===id);
  if(p&&hasCards(p))return p;
 }
}
export function jackMoves(j:JackarooState,ids:string[],r:Rules,actor:string,card:Card,canBurn=true):JackMove[]{
 const owner=jackControlled(j,ids,actor),own=j.marbles.filter(m=>m.owner===owner),moves:JackMove[]=[];
 const add=(kind:JackMove['kind'],steps:JackStep[],label:string,target?:string,burnout?:boolean)=>{const move:JackMove={key:kind+':'+steps.map(s=>s.marble+'/'+s.count).join(',')+(target?':'+target:''),kind,steps,label,target,...(burnout?{burnout}:{})};if(jackSimulate(j,ids,r,move,card,actor))moves.push(move);};
 const name=(m:JackMarble)=>'Marble '+(m.index+1)+(m.owner!==actor?' · '+(m.owner===owner?'partner':'seat '+(ids.indexOf(m.owner)+1)):'');
 if(card.rank===1||card.rank===13)for(const m of own)if(m.pos===-1)add('enter',[{marble:m.id,count:0}],'Enter '+name(m));
 if(card.rank!==1&&card.rank!==13&&r.jackarooStuckRounds>0&&(j.stuck[actor]||0)>=r.jackarooStuckRounds&&jackStuck(j,ids,actor))for(const m of own)if(m.pos===-1)add('enter',[{marble:m.id,count:0}],'Burned the card · enter '+name(m),undefined,true);
 if(card.rank===11){for(const a of own.filter(m=>onTrack(m.pos)))for(const b of j.marbles.filter(m=>m.owner!==owner&&onTrack(m.pos)))add('swap',[{marble:a.id,count:0}],name(a)+' ↔ '+name(b),b.id);return moves;}
 if(card.rank===10&&r.jackarooTenBurn&&canBurn)add('burn',[],'Pick a face-down card to burn and skip the next player');
 const counts=card.rank===1?[1,11]:[card.rank===4?-4:card.rank];
 const candidates=card.rank===5&&r.jackarooFiveAny?j.marbles.filter(m=>m.owner===owner||m.pos>0&&onTrack(m.pos)):own;
 for(const m of candidates)if(m.pos>=0)for(const count of counts)add('move',[{marble:m.id,count}],name(m)+' · '+(count<0?'back ':'forward ')+Math.abs(count));
 if(card.rank===7&&r.jackarooSplitSeven)for(const a of own.filter(m=>m.pos>=0))for(let n=1;n<=6;n++){
  const first:JackMove={key:'',kind:'move',steps:[{marble:a.id,count:n}],label:''},mid=jackSimulate(j,ids,r,first,card,actor);if(!mid)continue;const secondOwner=jackControlled(mid,ids,actor);
  for(const b of mid.marbles.filter(m=>m.id!==a.id&&m.owner===secondOwner&&m.pos>=0))add('move',[{marble:a.id,count:n},{marble:b.id,count:7-n}],name(a)+' + '+name(b)+' · '+n+' + '+(7-n));
 }
 return moves;
}
/** Half the straight run, and how far it lies from the middle, in steps between two slanted holes. */
const RUN=3.2,INSET=RUN+4;
/** The nineteen holes that start in front of the near player, clockwise from the start in the corner. */
const leg=(p:number):[number,number]=>p<=5?[RUN+5-p,INSET+5-p]:p<=10?[RUN-(p-5)*RUN/2.5,INSET]:p<=15?[-RUN-(p-10),INSET+p-10]:[-RUN-5-(p-15),INSET+5-(p-15)];
/** Middle of the near player's square of waiting marbles, and the distance from there to its holes. */
export const jackSquare={x:4.1,z:11,hole:.85};
/** Where a marble lies on the board, x to the right and z towards the first seat. One step is the distance per axis between two slanted holes. */
export function jackPoint(m:JackMarble,ids:string[]){
 const cell=jackCell(m,ids),turns=cell<0?(4-ids.indexOf(m.owner))%4:Math.floor(cell/JACK_LEG);let x:number,z:number;
 if(cell>=0)[x,z]=leg(cell%JACK_LEG);
 else if(m.pos<0){const a=m.index*Math.PI/2;x=jackSquare.x+Math.sin(a)*jackSquare.hole;z=jackSquare.z-Math.cos(a)*jackSquare.hole;}
 else x=z=8.75-(m.pos-JACK_HOME)*1.05;
 for(let i=0;i<turns;i++)[x,z]=[-z,x];return{x,z};
}
