import type {Action,Room} from '../shared/types.js';
import {CHESS_START,canMate,chessEnds,chessKey,chessMaterial,chessMoves,chessSan,chessSide,deadPosition,inCheck,other,playChess,type ChessEnd,type ChessState} from '../shared/chess.js';
import {awayFor} from './away.js';import {emit} from './interactions.js';import {recordMessage} from './messages.js';
function need(ok:unknown,msg:string):asserts ok{if(!ok)throw Error(msg);}
/** How long the hand on the board needs; the next clock starts after it. */
export const CHESS_MOVE=1000;
const named=(r:Room,id:string)=>r.players.find(p=>p.id===id)!.name;
const mover=(s:ChessState)=>s.side==='w'?s.white:s.black;
export function validateChess(r:Room){if(r.rules.game==='chess')need(r.players.length===2,'Chess needs exactly two players. Everyone else can watch.');}
function run(r:Room,s:ChessState){s.ends=s.clock[mover(s)]===undefined?0:Math.max(Date.now(),r.busyUntil)+s.clock[mover(s)];}
function score(r:Room,s:ChessState){const m=chessMaterial(s.board);for(const p of r.players)p.score=chessSide(s,p.id)==='w'?m.w-m.b:m.b-m.w;}
export function initChess(r:Room){
 if(r.rules.game!=='chess')return;validateChess(r);
 // White changes hands with every game played in this room.
 const white=r.players[(r.gameInstance+1)%2].id,black=r.players.find(p=>p.id!==white)!.id;
 const s:ChessState=r.chess={board:CHESS_START,side:'w',castle:'KQkq',ep:-1,white,black,serial:0,half:0,check:false,moves:[],taken:'',clock:r.rules.chessMinutes?{[white]:r.rules.chessMinutes*60000,[black]:r.rules.chessMinutes*60000}:{},ends:0,seen:[]};
 s.seen=[chessKey(s)];r.turn=r.players.findIndex(p=>p.id===white);r.busyUntil=Date.now()+1200;run(r,s);recordMessage(r,named(r,white)+' has the white pieces and moves first.');
}
function end(r:Room,kind:ChessEnd,winner?:string){
 const s=r.chess!;s.ends=0;s.drawFrom=undefined;s.result={kind,winner};r.phase='finished';r.winner=winner&&named(r,winner);r.endReason=winner?undefined:'draw';
 if(winner)emit(r,'win',winner,undefined,{winner:r.winner,text:chessEnds[kind]});else emit(r,'chessDrawn',undefined,undefined,{text:chessEnds[kind]});
 recordMessage(r,winner?r.winner+' wins. '+chessEnds[kind]+'.':'The game is a draw. '+chessEnds[kind]+'.');
}
function move(r:Room,id:string,a:Action){
 const s=r.chess!,m=chessMoves(s,typeof a.from==='number'?a.from:-1).find(m=>m.to===a.to&&m.promo===(a.promo??undefined));need(m,'That piece cannot move there.');
 const piece=s.board[m.from],taken=m.take===undefined?undefined:s.board[m.take],san=chessSan(s,m),now=Date.now(),foe=mover({...s,side:other(s.side)});
 if(s.ends)s.clock[id]=Math.min(s.clock[id],s.ends-now)+r.rules.chessIncrement*1000;
 Object.assign(s,playChess(s,m));s.last={...m,piece,taken,san,by:id};s.moves.push(san);if(taken)s.taken+=taken;s.serial++;s.check=inCheck(s.board,s.side);if(s.drawFrom===foe)s.drawFrom=undefined;
 if(taken||piece.toLowerCase()==='p'){s.half=0;s.seen=[];}else s.half++;const key=chessKey(s);(s.seen??=[]).push(key);
 score(r,s);r.turn=r.players.findIndex(p=>p.id===foe);r.round=Math.floor(s.moves.length/2)+1;r.busyUntil=now+CHESS_MOVE;
 emit(r,'chessMove',id,undefined,{...s.last,check:s.check});if(taken)emit(r,'chessCapture',id,foe,{piece:taken});recordMessage(r,named(r,id)+' plays '+san+'.');
 if(!chessMoves(s).length)end(r,s.check?'checkmate':'stalemate',s.check?id:undefined);
 else if(deadPosition(s.board))end(r,'material');else if(s.seen.filter(k=>k===key).length>=3)end(r,'repetition');else if(s.half>=100)end(r,'fifty');else run(r,s);
}
/** An empty chair this long may be counted as giving up. */
export const CHESS_LEFT=45000;
/** Keeps track of an opponent who walked off, so nobody has to wait for them forever. */
function watchChairs(r:Room,s:ChessState){const out=[s.white,s.black].filter(id=>awayFor(r,id)>=CHESS_LEFT),left=out.length===1?out[0]:undefined;if(left===s.left)return false;s.left=left;return true;}
export function tickChess(r:Room){
 const s=r.chess;if(!s||r.phase!=='playing'||r.chaos?.vote)return false;
 if(s.voteAt){if(s.ends)s.ends+=Date.now()-s.voteAt;s.voteAt=undefined;}
 if(!s.ends||s.ends>Date.now())return watchChairs(r,s);
 const late=mover(s),foe=late===s.white?s.black:s.white;s.clock[late]=0;const won=canMate(s.board,other(s.side));end(r,won?'time':'timeDraw',won?foe:undefined);return true;
}
export function handleChess(r:Room,id:string,a:Action){
 if(!a.type.startsWith('chess'))return false;const s=r.chess;need(s&&r.rules.game==='chess'&&r.phase==='playing','Wait for an active chess game.');need(chessSide(s,id),'Only the two players can touch the board.');
 const foe=id===s.white?s.black:s.white;
 if(a.type==='chessResign'){end(r,'resign',foe);return true;}
 if(a.type==='chessClaim'){need(s.left===foe&&awayFor(r,foe)>=CHESS_LEFT,'Give them a little longer to come back.');end(r,'left',id);return true;}
 if(a.type==='chessDraw'){
  if(s.drawFrom===foe){end(r,'agreed');return true;}
  need(s.drawFrom!==id,'Your draw offer is already on the table.');s.drawFrom=id;emit(r,'chessOffer',id,foe);recordMessage(r,named(r,id)+' offers a draw.');return true;
 }
 if(a.type==='chessDecline'){need(s.drawFrom===foe,'There is no draw offer to refuse.');s.drawFrom=undefined;emit(r,'chessDecline',id,foe);recordMessage(r,named(r,id)+' wants to play on.');return true;}
 need(a.type==='chessMove','Unknown chess action.');need(mover(s)===id,'Wait for your turn.');need(a.serial===s.serial,'The board changed. Try again.');need(r.busyUntil<=Date.now(),'Let the last move finish first.');need(!s.ends||s.ends>Date.now(),'Your time is up.');
 move(r,id,a);return true;
}
