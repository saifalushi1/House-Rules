import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CHESS_START,chessKey,chessMoves,chessSan,deadPosition,playChess,squareName,type ChessMove,type ChessPos,type Promotion,type Side} from '../shared/chess.js';
import {act,makeRoom,player,start,tick,validateRules,view} from '../server/engine.js';
import {addSpectator} from '../server/spectators.js';
import {canRetaliate,resultLosers} from '../shared/aftermath.js';
import {chaosUnavailable,normalizeChaos} from '../shared/chaos-policy.js';
import {chaosRules} from '../shared/chaos.js';
import {defaults,type Room,type Rules} from '../shared/types.js';

const sq=(n:string)=>n.charCodeAt(0)-97+(Number(n[1])-1)*8;
function fen(text:string):ChessPos{const [rows,side,castle,ep]=text.split(' ');const board=rows.split('/').reverse().map(r=>r.replace(/\d/g,n=>'.'.repeat(Number(n)))).join('');assert.equal(board.length,64);return{board,side:side as Side,castle:castle.replace('-',''),ep:ep&&ep!=='-'?sq(ep):-1};}
const count=(p:ChessPos,depth:number):number=>{const m=chessMoves(p);return depth===1?m.length:m.reduce((n,x)=>n+count(playChess(p,x),depth-1),0);};

// Published move counts: one wrong rule anywhere changes these totals.
for(const [name,text,depth,nodes] of[
 ['opening position','rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -',3,8902],
 ['castling, pins and en passant','r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -',3,97862],
 ['rook endgame with discovered checks','8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -',4,43238],
 ['promotions into check','r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -',3,9467],
 ['promotion with capture','rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ -',3,62379],
] as const)test(`move count · ${name}`,()=>assert.equal(count(fen(text),depth),nodes));

test('written moves name the piece, tell twins apart and mark check, mate, castling and promotion',()=>{
 const say=(text:string,from:string,to:string,promo?:Promotion)=>{const p=fen(text);return chessSan(p,chessMoves(p,sq(from)).find(m=>m.to===sq(to)&&m.promo===promo)!);};
 assert.equal(say('4k3/8/8/8/8/8/8/R3K2R w KQ -','e1','g1'),'O-O');assert.equal(say('4k3/8/8/8/8/8/8/R3K2R w KQ -','e1','c1'),'O-O-O');
 assert.equal(say('4k3/8/8/8/8/8/8/R6R w - -','a1','d1'),'Rad1');assert.equal(say('R7/8/8/7k/8/8/8/R3K3 w - -','a8','a5'),'R8a5+');
 assert.equal(say('7k/P7/8/8/8/8/8/K7 w - -','a7','a8','q'),'a8=Q+');assert.equal(say('7k/P7/8/8/8/8/8/K7 w - -','a7','a8','b'),'a8=B');
 assert.equal(say('6k1/5ppp/8/8/8/8/8/K3R3 w - -','e1','e8'),'Re8#');assert.equal(say('4k3/8/8/3pP3/8/8/8/4K3 w - d6','e5','d6'),'exd6');
});
test('an en passant square only makes a position different when it can be used',()=>{
 const a=fen('4k3/8/8/8/4P3/8/8/4K3 b - e3'),b={...a,ep:-1};assert.equal(chessKey(a),chessKey(b));
 const c=fen('4k3/8/8/8/3pP3/8/8/4K3 b - e3');assert.notEqual(chessKey(c),chessKey({...c,ep:-1}));
});
test('positions nobody can win are recognised',()=>{
 for(const t of['4k3/8/8/8/8/8/8/4K3','4k3/8/8/8/8/8/8/4KB2','4k3/8/8/8/8/8/8/4KN2','2b1k3/8/8/8/8/8/8/4KB2'])assert.equal(deadPosition(fen(t+' w - -').board),true,t);
 for(const t of['4k3/8/8/8/8/8/4P3/4K3','4k3/8/8/8/8/8/8/4KR2','4k3/8/8/8/8/8/8/2B1KB2','4k3/8/8/8/8/8/8/1N2KN2','4kb2/8/8/8/8/8/8/4KB2'])assert.equal(deadPosition(fen(t+' w - -').board),false,t);
});

function table(rules:Partial<Rules>={},n=2){const r=makeRoom('CHESS','p0');r.rules=validateRules({...defaults,game:'chess',rooftopAntics:false,...rules});r.players=Array.from({length:n},(_,i)=>player('p'+i,'P'+i,i));start(r);r.busyUntil=0;return r;}
const who=(r:Room)=>r.players[r.turn].id,foe=(r:Room)=>r.players[1-r.turn].id;
function play(r:Room,...moves:string[]){for(const m of moves){r.busyUntil=0;act(r,who(r),{type:'chessMove',from:sq(m.slice(0,2)),to:sq(m.slice(2,4)),...(m[4]?{promo:m[4]}:{}),serial:r.chess!.serial});}}
function put(r:Room,text:string){Object.assign(r.chess!,fen(text),{half:0,seen:[]});const s=r.chess!;r.turn=r.players.findIndex(p=>p.id===(s.side==='w'?s.white:s.black));}

test('a game is set up for exactly two, White moves first and colours swap with the next game',()=>{
 assert.throws(()=>table({},3),/two players/);assert.throws(()=>table({},1),/two/i);
 const r=table();assert.equal(r.chess!.board,CHESS_START);assert.equal(who(r),r.chess!.white);const first=r.chess!.white;act(r,who(r),{type:'chessResign'});act(r,'p0',{type:'restart'});assert.notEqual(r.chess!.white,first);assert.equal(r.chess!.moves.length,0);assert.equal(r.chess!.result,undefined);
});
test('only the player to move can move, only legally, only on the current board',()=>{
 const r=table(),go=(id:string,from:string,to:string,more={})=>act(r,id,{type:'chessMove',from:sq(from),to:sq(to),serial:r.chess!.serial,...more});
 assert.throws(()=>go(foe(r),'e7','e5'),/turn/);assert.throws(()=>go(who(r),'e2','e5'),/cannot move/);assert.throws(()=>go(who(r),'e7','e5'),/cannot move/);assert.throws(()=>go(who(r),'e2','e4',{serial:7}),/changed/);assert.throws(()=>go(who(r),'e2','e4',{promo:'q'}),/cannot move/);
 assert.throws(()=>act(r,who(r),{type:'chessMove',from:'e2',to:null,serial:0}),/cannot move/);addSpectator(r,'s','S');assert.throws(()=>go('s','e2','e4'),/Spectators/);
 go(who(r),'e2','e4');assert.equal(r.chess!.last!.san,'e4');assert.throws(()=>go(who(r),'e7','e5'),/finish/);assert.equal('seen' in view(r,'p0').chess!&&view(r,'p0').chess!.seen!==undefined,false);
});
test('checkmate ends the game for the player who gives it',()=>{
 const r=table(),white=who(r),black=foe(r);play(r,'f2f3','e7e5','g2g4','d8h4');assert.equal(r.phase,'finished');assert.deepEqual(r.chess!.result,{kind:'checkmate',winner:black});assert.equal(r.winner,r.players.find(p=>p.id===black)!.name);assert.equal(r.chess!.moves.at(-1),'Qh4#');
 assert.deepEqual(resultLosers(r),[white]);r.rules.soreLoser=true;assert.equal(canRetaliate(r,white),true);assert.equal(canRetaliate(r,black),false);assert.throws(()=>play(r,'a2a3'),/active chess/);
});
test('castling moves the rook too, captures are collected and the score follows the pieces',()=>{
 const r=table();play(r,'e2e4','d7d5','e4d5','d8d5','g1f3','d5e4','f1e2','c8g4','e1g1');const s=r.chess!;assert.equal(s.board[sq('g1')],'K');assert.equal(s.board[sq('f1')],'R');assert.deepEqual(s.last!.rook,[sq('h1'),sq('f1')]);assert.equal(s.taken,'pP');assert.equal(r.players.every(p=>p.score===0),true);
 play(r,'e4e2','d1e2');assert.equal(r.players.find(p=>p.id===s.white)!.score,6);assert.equal(r.players.find(p=>p.id===s.black)!.score,-6);
});
test('en passant takes the pawn beside, and a promotion needs a choice',()=>{
 const r=table();play(r,'e2e4','a7a6','e4e5','d7d5','e5d6');assert.equal(r.chess!.board[sq('d5')],'.');assert.equal(r.chess!.last!.take,sq('d5'));
 put(r,'7k/P7/8/8/8/8/8/K7 w - -');assert.throws(()=>play(r,'a7a8'),/cannot move/);assert.throws(()=>play(r,'a7a8k'),/cannot move/);play(r,'a7a8n');assert.equal(r.chess!.board[sq('a8')],'N');
});
test('stalemate, bare kings, three repeats and fifty quiet moves are draws with nobody losing',()=>{
 const drawn=(r:Room,kind:string)=>{assert.equal(r.phase,'finished');assert.equal(r.chess!.result!.kind,kind);assert.equal(r.winner,undefined);assert.equal(r.endReason,'draw');assert.deepEqual(resultLosers(r),[]);assert.equal(r.events.some(e=>e.kind==='win'),false);};
 let r=table();put(r,'7k/8/5KQ1/8/8/8/8/8 w - -');play(r,'g6f7');drawn(r,'stalemate');
 r=table();put(r,'7k/8/8/8/8/8/1p6/K7 w - -');play(r,'a1b2');drawn(r,'material');
 r=table();play(r,'g1f3','g8f6','f3g1','f6g8','g1f3','g8f6','f3g1');assert.equal(r.phase,'playing');play(r,'f6g8');drawn(r,'repetition');
 r=table();put(r,'7k/8/8/8/8/8/R7/K7 w - -');r.chess!.half=99;play(r,'a2b2');drawn(r,'fifty');
});
test('a draw needs both players; moving on refuses it',()=>{
 const r=table(),a=who(r),b=foe(r);act(r,a,{type:'chessDraw'});assert.equal(r.chess!.drawFrom,a);assert.throws(()=>act(r,a,{type:'chessDraw'}),/already/);assert.throws(()=>act(r,a,{type:'chessDecline'}),/no draw/);act(r,b,{type:'chessDecline'});assert.equal(r.chess!.drawFrom,undefined);
 act(r,a,{type:'chessDraw'});play(r,'e2e4');assert.equal(r.chess!.drawFrom,a);play(r,'e7e5');assert.equal(r.chess!.drawFrom,undefined);act(r,b,{type:'chessDraw'});act(r,a,{type:'chessDraw'});assert.equal(r.chess!.result!.kind,'agreed');assert.equal(r.endReason,'draw');
});
test('the clock counts only for the player to move, adds the bonus and decides the game',t=>{
 let now=1_000_000;t.mock.method(Date,'now',()=>now);const r=table({chessMinutes:1,chessIncrement:5}),s=r.chess!,a=who(r),b=foe(r);s.ends=now+60000;now+=20000;play(r,'e2e4');assert.equal(s.clock[a],45000);assert.equal(s.clock[b],60000);assert.equal(s.ends,now+1000+60000);
 now=s.ends-1;tick(r);assert.equal(r.phase,'playing');now+=1;assert.throws(()=>play(r,'e7e5'),/time is up/);tick(r);assert.deepEqual(r.chess!.result,{kind:'time',winner:a});assert.equal(s.clock[b],0);
 const d=table({chessMinutes:1});put(d,'k7/8/8/8/8/8/Q7/K7 b - -');d.chess!.board=fen('k7/q7/8/8/8/8/8/K7 b - -').board;now=d.chess!.ends;tick(d);assert.equal(d.chess!.result!.kind,'timeDraw');assert.equal(d.endReason,'draw');
});
test('without a clock nobody runs out of time',t=>{let now=1_000_000;t.mock.method(Date,'now',()=>now);const r=table({chessMinutes:0});now+=1e9;tick(r);assert.equal(r.phase,'playing');play(r,'e2e4');assert.equal(r.chess!.ends,0);assert.deepEqual(r.chess!.clock,{});});
test('only the chaos rules that suit chess can be used, and a rewind restores board, turn and clock',t=>{
 let now=1_000_000;t.mock.method(Date,'now',()=>now);const all=normalizeChaos({...defaults,game:'chess',...Object.fromEntries(Object.keys(chaosRules).map(k=>[k,true]))} as Rules,2),left=Object.keys(chaosRules).filter(k=>k!=='chaosHandsTravel'&&all[k as keyof Rules]===true&&chaosUnavailable(k as 'chaosWarp',all)===undefined);
 for(const k of['chaosWarp','chaosTableFlip','chaosDare'])assert.ok(left.includes(k),k);for(const k of['chaosHotPotato','chaosDouble','chaosRaid','chaosBlackout','chaosDie','chaosBanned'])assert.equal(all[k as keyof Rules],false,k);
 const r=table({chaosWarp:true}),a=who(r),b=foe(r),clock=r.chess!.clock[a];now+=5000;play(r,'e2e4');act(r,b,{type:'chessDraw'});now+=4000;r.busyUntil=0;act(r,a,{type:'chaosRequestWarp'});act(r,b,{type:'chaosVote',yes:true});assert.equal(r.chess!.board,CHESS_START);assert.equal(who(r),a);assert.equal(r.chess!.clock[a],clock);assert.equal(r.chess!.moves.length,0);play(r,'d2d4');assert.equal(r.chess!.moves[0],'d4');
});
test('losing a queen spins a dare, losing a pawn does not',()=>{
 const r=table({chaosDare:true});play(r,'e2e4','d7d5','e4d5');assert.equal(Object.keys(r.chaos!.dares||{}).length,0);play(r,'d8d5','b1c3','a7a6');const black=r.chess!.black;play(r,'c3d5');assert.ok(r.chaos!.dares![black]);
});
test('random legal games never break the board',()=>{
 for(let g=0;g<12;g++){const r=table({chessMinutes:0});for(let n=0;n<220&&r.phase==='playing';n++){const list:ChessMove[]=chessMoves(r.chess!),m=list[(g*31+n*17)%list.length];play(r,squareName(m.from)+squareName(m.to)+(m.promo??''));const b=r.chess!.board;assert.equal(b.length,64);assert.equal([...b].filter(c=>c==='K').length,1);assert.equal([...b].filter(c=>c==='k').length,1);assert.equal([...b].filter(c=>c!=='.').length+r.chess!.taken.length,32);}}
});

test('an opponent who walks off can be waited for or beaten, but not at once',t=>{
 let now=90000;t.mock.method(Date,'now',()=>now);
 const r=makeRoom('GONE','a');r.rules=validateRules({...defaults,game:'chess',chessMinutes:0});r.players=[player('a','Ann',0),player('b','Ben',1)];start(r);now+=2000;
 assert.throws(()=>act(r,'a',{type:'chessClaim'}));
 r.players[1].connected=false;tick(r);now+=20000;tick(r);assert.throws(()=>act(r,'a',{type:'chessClaim'}));
 now+=30000;assert.ok(tick(r));assert.equal(r.chess!.left,'b');
 r.players[1].connected=true;tick(r);tick(r);assert.equal(r.chess!.left,undefined);assert.throws(()=>act(r,'a',{type:'chessClaim'}));
 r.players[1].connected=false;tick(r);now+=46000;tick(r);act(r,'a',{type:'chessClaim'});
 assert.equal(r.phase,'finished');assert.equal(r.winner,'Ann');assert.equal(r.chess!.result?.kind,'left');
});
