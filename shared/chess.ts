/** Chess: one set of rules, used by the server to judge moves and by the board to show them. */
export type Side='w'|'b';
export type Promotion='q'|'r'|'b'|'n';
/** Squares run 0–63 from a1 to h8. A board is 64 letters, upper case for White, '.' when empty. */
export interface ChessPos{board:string;side:Side;castle:string;ep:number}
export interface ChessMove{from:number;to:number;promo?:Promotion;/** Square of the captured piece; differs from `to` en passant. */take?:number;rook?:[number,number]}
export type ChessEnd='left'|'checkmate'|'resign'|'time'|'stalemate'|'repetition'|'fifty'|'material'|'agreed'|'timeDraw';
export interface ChessLast extends ChessMove{piece:string;taken?:string;san:string;by:string}
export interface ChessState extends ChessPos{
 white:string;black:string;serial:number;
 /** Half moves since a capture or pawn move. */half:number;
 check:boolean;last?:ChessLast;moves:string[];/** Captured pieces in order, as letters. */taken:string;
 /** Milliseconds left per player; empty without a clock. */clock:Record<string,number>;
 /** When the side to move runs out of time; 0 without a clock. */ends:number;
 /** Who walked off long enough ago that the other may claim the win. */left?:string;
 voteAt?:number;drawFrom?:string;/** Earlier positions, for repetition. Kept on the server. */seen?:string[];
 result?:{kind:ChessEnd;winner?:string};
}
export const CHESS_START='RNBQKBNRPPPPPPPP'+'.'.repeat(32)+'pppppppprnbqkbnr';
export const chessValue:Record<string,number>={p:1,n:3,b:3,r:5,q:9,k:0};
export const chessName:Record<string,string>={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
export const chessEnds:Record<ChessEnd,string>={left:'The other player left',checkmate:'Checkmate',resign:'Resignation',time:'Out of time',stalemate:'Stalemate',repetition:'Same position three times',fifty:'Fifty moves without progress',material:'Not enough pieces left to win',agreed:'Draw agreed',timeDraw:'Out of time, but no pieces left to win with'};
export const fileOf=(s:number)=>s&7,rankOf=(s:number)=>s>>3;
export const squareName=(s:number)=>'abcdefgh'[fileOf(s)]+(rankOf(s)+1);
export const sideOf=(piece:string):Side|undefined=>piece==='.'||!piece?undefined:piece<'a'?'w':'b';
export const other=(s:Side):Side=>s==='w'?'b':'w';
const on=(f:number,r:number)=>f>=0&&f<8&&r>=0&&r<8;
const straight=[[1,0],[-1,0],[0,1],[0,-1]],slant=[[1,1],[1,-1],[-1,1],[-1,-1]],leap=[[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
const steps:Record<string,number[][]>={n:leap,b:slant,r:straight,q:[...straight,...slant],k:[...straight,...slant]};
export function attacked(board:string,sq:number,by:Side){
 const f=fileOf(sq),r=rankOf(sq),is=(x:number,y:number,kinds:string)=>{if(!on(x,y))return false;const p=board[y*8+x];return sideOf(p)===by&&kinds.includes(p.toLowerCase());},back=by==='w'?-1:1;
 if(is(f-1,r+back,'p')||is(f+1,r+back,'p'))return true;
 if(leap.some(([x,y])=>is(f+x,r+y,'n'))||steps.k.some(([x,y])=>is(f+x,r+y,'k')))return true;
 for(const [dirs,kinds] of[[straight,'rq'],[slant,'bq']] as const)for(const [dx,dy] of dirs){let x=f+dx,y=r+dy;while(on(x,y)&&board[y*8+x]==='.'){x+=dx;y+=dy;}if(is(x,y,kinds))return true;}
 return false;
}
export const kingSquare=(board:string,side:Side)=>board.indexOf(side==='w'?'K':'k');
export const inCheck=(board:string,side:Side)=>attacked(board,kingSquare(board,side),other(side));
function raw(p:ChessPos,from:number):ChessMove[]{
 const {board,side}=p,piece=board[from],kind=piece?.toLowerCase(),out:ChessMove[]=[],f=fileOf(from),r=rankOf(from);if(sideOf(piece)!==side)return out;
 if(kind==='p'){
  const up=side==='w'?1:-1,home=side==='w'?1:6,end=side==='w'?7:0,add=(to:number,take?:number)=>{const m:ChessMove={from,to,...(take===undefined?{}:{take})};if(rankOf(to)===end)for(const promo of['q','r','b','n'] as const)out.push({...m,promo});else out.push(m);};
  const one=from+up*8;if(board[one]==='.'){add(one);if(r===home&&board[one+up*8]==='.')add(one+up*8);}
  for(const dx of[-1,1]){if(!on(f+dx,r+up))continue;const to=one+dx;if(sideOf(board[to])===other(side))add(to,to);else if(to===p.ep)add(to,to-up*8);}
  return out;
 }
 const slide='brq'.includes(kind);
 for(const [dx,dy] of steps[kind]){let x=f+dx,y=r+dy;while(on(x,y)){const to=y*8+x,there=sideOf(board[to]);if(there===side)break;out.push(there?{from,to,take:to}:{from,to});if(there||!slide)break;x+=dx;y+=dy;}}
 if(kind==='k'){
  const row=side==='w'?0:56,foe=other(side),safe=(...s:number[])=>s.every(q=>!attacked(board,q,foe)),empty=(...s:number[])=>s.every(q=>board[q]==='.'),has=(k:string)=>p.castle.includes(side==='w'?k.toUpperCase():k);
  if(from===row+4){
   if(has('k')&&empty(row+5,row+6)&&safe(row+4,row+5,row+6))out.push({from,to:row+6,rook:[row+7,row+5]});
   if(has('q')&&empty(row+1,row+2,row+3)&&safe(row+4,row+3,row+2))out.push({from,to:row+2,rook:[row,row+3]});
  }
 }
 return out;
}
const corner:Record<number,string>={0:'Q',7:'K',56:'q',63:'k'};
export function playChess(p:ChessPos,m:ChessMove):ChessPos{
 const b=[...p.board],piece=b[m.from],kind=piece.toLowerCase();if(m.take!==undefined)b[m.take]='.';b[m.from]='.';b[m.to]=m.promo?(p.side==='w'?m.promo.toUpperCase():m.promo):piece;if(m.rook){b[m.rook[1]]=b[m.rook[0]];b[m.rook[0]]='.';}
 let castle=p.castle;if(kind==='k')castle=castle.replace(p.side==='w'?/[KQ]/g:/[kq]/g,'');for(const s of[m.from,m.to])if(corner[s])castle=castle.replace(corner[s],'');
 return{board:b.join(''),side:other(p.side),castle,ep:kind==='p'&&Math.abs(m.to-m.from)===16?(m.from+m.to)/2:-1};
}
/** Every legal move, or only those of one piece. */
export function chessMoves(p:ChessPos,from?:number):ChessMove[]{
 const list=from===undefined?[...p.board].flatMap((c,i)=>c==='.'?[]:raw(p,i)):raw(p,from);return list.filter(m=>!inCheck(playChess(p,m).board,p.side));
}
/** Two positions are the same when the same moves are possible, so an en passant square only counts if it can be used. */
export function chessKey(p:ChessPos){const ep=p.ep>=0&&chessMoves(p).some(m=>m.take!==undefined&&m.take!==m.to);return p.board+p.side+p.castle+(ep?p.ep:'');}
export function deadPosition(board:string){
 const men=[...board].map((c,i)=>({c:c.toLowerCase(),shade:(fileOf(i)+rankOf(i))%2})).filter(m=>m.c!=='.'&&m.c!=='k');
 return men.length===0||men.length===1&&'bn'.includes(men[0].c)||men.every(m=>m.c==='b'&&m.shade===men[0].shade);
}
/** A lone king can never give mate, however much time it has left. */
export const canMate=(board:string,side:Side)=>[...board].some(c=>sideOf(c)===side&&c.toLowerCase()!=='k');
/** The usual written form: Nf3, exd5, O-O, e8=Q+. */
export function chessSan(p:ChessPos,m:ChessMove){
 const piece=p.board[m.from].toUpperCase(),next=playChess(p,m),check=inCheck(next.board,next.side),tail=check?chessMoves(next).length?'+':'#':'';if(m.rook)return(fileOf(m.to)===6?'O-O':'O-O-O')+tail;
 let who=piece==='P'?(m.take!==undefined?squareName(m.from)[0]:''):piece;
 if(piece!=='P'&&piece!=='K'){const twins=chessMoves(p).filter(x=>x.to===m.to&&x.from!==m.from&&p.board[x.from]===p.board[m.from]);if(twins.length){const n=squareName(m.from);who+=twins.every(t=>fileOf(t.from)!==fileOf(m.from))?n[0]:twins.every(t=>rankOf(t.from)!==rankOf(m.from))?n[1]:n;}}
 return who+(m.take!==undefined?'x':'')+squareName(m.to)+(m.promo?'='+m.promo.toUpperCase():'')+tail;
}
/** Points captured so far by each side. A promoted pawn is gone as a pawn and back as what it became, so this counts from what stands on the board. */
export function chessMaterial(board:string){const sum=(s:Side)=>[...board].reduce((n,c)=>n+(sideOf(c)===s?chessValue[c.toLowerCase()]:0),0);return{w:sum('w'),b:sum('b')};}
export const chessSide=(s:Pick<ChessState,'white'|'black'>,id:string):Side|undefined=>id===s.white?'w':id===s.black?'b':undefined;
/** Time left for a player right now. */
export function chessTime(s:ChessState,id:string,now:number){const left=s.clock[id];if(left===undefined)return;return s.ends&&(s.side==='w'?s.white:s.black)===id?Math.max(0,Math.min(left,s.ends-now)):left;}
/** 9:41, or tenths once it gets tight. */
export function clockText(ms:number){if(ms<10000)return(Math.max(0,ms)/1000).toFixed(1);const s=Math.ceil(ms/1000);return`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;}
