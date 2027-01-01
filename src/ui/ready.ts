import {games,type View} from '../../shared/types';

const names=(l:string[])=>l.length>1?l.slice(0,-1).join(', ')+' and '+l.at(-1):l[0];
/** What this table is really about to play: one-player and two-player variants included. */
export function lineup(r:View):{name:string;players:string}{
 const x=r.rules,g=games[x.game];
 if(x.game==='cards'&&x.cardLayout==='solitaire')return{name:'Solitaire',players:'1 player'};
 if(x.game==='pool'&&x.poolVariant!=='nine')return x.poolVariant==='eight'?{name:'Pool · 8-ball',players:'1–2 players'}:{name:'Pool · Cutthroat',players:'3 players'};
 return{name:g.name,players:g.players+' players'};
}
/** Why the game can't start yet. The server has the last word; this only saves pressing Start to find out. */
export function holdup(r:View):string|undefined{
 const x=r.rules,n=r.players.length,away=r.players.filter(p=>!p.connected).map(p=>p.name);
 if(away.length)return`Waiting for ${names(away)} to come back`;
 if(x.game==='cards'&&x.cardLayout==='solitaire')return n>1?'Solitaire is for one. The others can watch':undefined;
 if(x.game==='pool'){if(x.poolVariant==='eight'&&n>2)return'8-ball is for one or two. Try 9-ball in Rules';if(x.poolVariant==='cutthroat'&&n!==3)return'Cutthroat needs exactly three players';return;}
 if(x.game==='chess')return n>2?'Chess is for two. The others can pick “Watch instead” in the menu':n<2?'Invite a friend to play against':undefined;
 if(x.game==='cards'&&x.handSize*n>52*x.decks)return'Not enough cards for hands that big. Add a deck in Rules';
 if(x.game==='deepPicks'&&x.deepMode==='puffer'&&n<2)return'Puffer Showdown needs a second player';
 if(x.game==='tarneeb'||x.game==='jackaroo')return n!==4?`Needs exactly four players. ${n>4?`${n-4} too many`:`${4-n} to go`}`:undefined;
 if(x.game==='werewolf')return n<4?`Needs at least four players. ${4-n} to go`:x.wolfCount*2>=n?'Too many werewolves for this few players':undefined;
 if((x.game==='beerpong'||x.game==='charades')&&n%2)return'Needs an even number of players';
 if(x.game==='charades')return r.charadeTeams?.slice(n/2).some(t=>t.length)?`With ${n} players only the first ${n/2} pairs are open`:undefined;
 if(x.game==='trivia'&&x.triviaHostMode==='master'&&n>1&&!r.players.some(p=>p.id===r.triviaMaster))return'Somebody has to host the quiz';
 if(n<2&&!['deepPicks','sudoku','wordle','cards','rpg','blackjack','darts'].includes(x.game))return'Invite at least one friend';
}
