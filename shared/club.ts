import type {Card} from './types.js';
export type Role='werewolf'|'seer'|'doctor'|'villager';
export interface WerewolfState {
 phase:'night'|'day'|'vote';day:number;ends:number;roles:Record<string,Role>;alive:string[];
 night:Record<string,string>;votes:Record<string,string>;skipped:string[];lastProtected?:string;
 knowledge:Record<string,{day:number;player:string;wolf:boolean}[]>;
 revealed:Record<string,Role>;lastResult:string;winningTeam?:'village'|'werewolves';voteBans?:string[];
}
export interface WerewolfView extends Omit<WerewolfState,'roles'|'night'|'votes'|'knowledge'|'skipped'|'lastProtected'> {
 role:Role;allies:string[];ownTarget?:string;ownVote?:string;ownSkipped:boolean;
 knowledge:{day:number;player:string;wolf:boolean}[];wolfTargets?:Record<string,string>;voteCounts:Record<string,number>;
}
export interface BlackjackHand {bet:number;cards:Card[];status:'playing'|'stand'|'bust'|'natural'|'forfeit';outcome?:string;returned?:number}
export interface BlackjackSeat {id:string;openingBet:number;hands:BlackjackHand[];activeHand:number;status:'betting'|'waiting'|'playing'|'done'|'sitout';startCash:number}
export interface BlackjackState {phase:'betting'|'playing'|'dealer'|'result';round:number;ends:number;dealer:Card[];seats:BlackjackSeat[];revealPending?:boolean}
export interface BlackjackView extends Omit<BlackjackState,'dealer'|'seats'> {dealer:(Card|null)[];seats:Omit<BlackjackSeat,'startCash'>[]}
export interface DartHit {player:string;x:number;y:number;points:number;multiplier:number;label:string;bust:boolean;at:number}
/** `grip` marks a hands-on throw: the dart or ball is raised, but not released yet. */
export interface AimLock {y:number;at:number;grip?:boolean}
export interface DartsState {remaining:Record<string,number>;turnStart:number;left:number;ends:number;aimAt:number;aimLock?:AimLock;recent:DartHit[]}
export interface PongShot {player:string;team:number;x:number;y:number;cup?:number;hit:boolean;cupsTaken?:number[];at:number}
export interface PongState {teams:string[][];cups:boolean[][];team:number;left:number;hits:number;shooters:number[];ends:number;aimAt:number;aimLock?:AimLock;redemption:boolean;pendingWinner?:number;recent:PongShot[];overtime:number;winningTeam?:number}
export const dartNumbers=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
export function dartScore(x:number,y:number){const radius=Math.hypot(x,y);if(radius>1)return{points:0,multiplier:0,label:'Miss'};if(radius<=.035)return{points:50,multiplier:2,label:'Bullseye'};if(radius<=.085)return{points:25,multiplier:1,label:'Outer bull'};const angle=(Math.atan2(x,-y)+Math.PI/20+Math.PI*2)%(Math.PI*2),n=dartNumbers[Math.floor(angle/(Math.PI/10))%20],multiplier=radius>=.9?2:radius>=.52&&radius<=.59?3:1;return{points:n*multiplier,multiplier,label:(multiplier===3?'Triple ':multiplier===2?'Double ':'')+n};}
export function cupPositions(count:number){const rows=count===10?4:count===6?3:2;const cups:{x:number;y:number}[]=[];for(let row=0;row<rows;row++)for(let col=0;col<=row;col++)cups.push({x:(col-row/2)*.38,y:(row-(rows-1)/2)*.34});return cups;}
export function blackjackTotal(cards:Card[]){let total=0,aces=0;for(const c of cards){total+=c.rank===1?11:Math.min(10,c.rank);if(c.rank===1)aces++;}while(total>21&&aces){total-=10;aces--;}return{total,soft:aces>0};}
export const blackjackMotion={interval:170,slide:400};
export function blackjackOptions(seat:BlackjackView['seats'][number],cash:number){
 const hand=seat.hands[seat.activeHand];
 const double=hand?.status==='playing'&&hand.cards.length===2&&cash>=hand.bet;
 return {double,split:double&&seat.hands.length===1&&hand.cards[0].rank===hand.cards[1].rank};
}

/** Fixed world-space rim position; independent of the viewing player's seat or camera. */
export function pongRackPosition(team:number,x:number,y:number){return{x,y:1.3,z:(team===0?1:-1)*(1.15+y*.75)};}

/** Fast triangular sweeps keep a constant speed through the target. */
export const aimPeriods={vertical:820,horizontal:680};
export function aimWave(elapsed:number,period:number){const phase=((Math.max(0,elapsed)%period)/period);return(phase<.5?phase*4-1:3-phase*4)*1.12;}
export function sweepAim(g:{aimAt:number;aimLock?:{y:number;at:number}},now:number,speed=1){return g.aimLock?{x:aimWave((now-g.aimLock.at)*speed,aimPeriods.horizontal),y:g.aimLock.y}:{x:0,y:aimWave((now-g.aimAt)*speed,aimPeriods.vertical)};}
/** Dartboard face coordinates, including its physical tilt. */
export function dartBoardPoint(x:number,y:number){return{x:x*.84,y:1.5-y*.84*Math.sin(.72)+.055*Math.cos(.72),z:-.6+y*.84*Math.cos(.72)+.055*Math.sin(.72)};}

/** The height lock also controls the loft of a Shai Pong shot. */
export function throwArcLift(pong:boolean,y:number){return pong?1.4+y*.4:.28;}

/**
 * Hands-on throwing. While a dart or ball is raised the hand drifts around the
 * pointer: it settles over the first second, then tires. Client and server share
 * this curve, so the reticle a player sees is the shot the server scores.
 */
export function gripSway(held:number,speed=1){
 const s=Math.max(0,held)/1000,size=.055+.3*Math.exp(-s*2.6)+Math.min(.34,.05*Math.max(0,s-2.4)**1.5),t=s*speed;
 return{x:size*(Math.sin(t*5.1+.6)*.72+Math.sin(t*8.7)*.28),y:size*(Math.cos(t*6.3+1.1)*.7+Math.sin(t*3.9)*.3),size};
}
