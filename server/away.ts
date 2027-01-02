import type {Room} from '../shared/types.js';
/** Long enough for a page refresh or a patchy connection. */
export const AWAY=20000;
/** Each borrowed step stays on screen for a moment, so the others can follow it. */
const STEP=1600;
const gone=new WeakMap<Room,Map<string,number>>(),steps=new WeakMap<Room,{key:string;at:number}>();
export function isAway(r:Room,id?:string){const at=id===undefined?undefined:gone.get(r)?.get(id);return at!==undefined&&Date.now()-at>=AWAY;}
/** How long somebody has been gone, in milliseconds. */
export function awayFor(r:Room,id:string){const at=gone.get(r)?.get(id);return at===undefined?0:Date.now()-at;}
/** Notices who has dropped out. A table whose host is gone gets another one, or nobody could go on. */
export function watchSeats(r:Room){
 let seats=gone.get(r);if(!seats)gone.set(r,seats=new Map());for(const id of [...seats.keys()])if(!r.players.some(p=>p.id===id))seats.delete(id);for(const p of r.players)if(p.connected)seats.delete(p.id);else if(!seats.has(p.id))seats.set(p.id,Date.now());
 return isAway(r,r.host)?r.players.find(p=>p.connected):undefined;
}
/** The seat the table is waiting for, once its owner has been gone long enough. Games with a clock look after themselves. */
export function waitingFor(r:Room){
 if(r.phase!=='playing'||r.busyUntil>Date.now()||r.trickCollectUntil||r.lastPlay||r.clash||r.duel||r.raid||r.chaos?.vote||!r.players.some(p=>p.connected))return;
 const g=r.rules.game,id=g==='trivia'?r.trivia&&r.trivia.phase!=='question'?r.trivia.master:undefined:['bluff','tarneeb','cards','property','life'].includes(g)||g==='rpg'&&r.rpg?.combat?r.players[r.turn]?.id:undefined;if(!isAway(r,id))return;
 const key=[id,r.turn,r.round,r.rolled,!!r.pendingLife,r.tarneebPhase,r.trick.length,r.bidPassed.length,r.trivia?.phase,r.trivia?.index,r.rpg?.index].join(),s=steps.get(r);if(s?.key!==key){steps.set(r,{key,at:Date.now()});return;}return Date.now()-s.at>=STEP?id:undefined;
}
