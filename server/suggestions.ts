import {games,type Action,type Game,type Room} from '../shared/types.js';
import {emit} from './interactions.js';
import {recordMessage} from './messages.js';
function need(ok:unknown,text:string):asserts ok{if(!ok)throw Error(text);}
/** After a "not now", the same person waits this long before asking again. */
export const IDEA_REST=15000;
const rests=new WeakMap<Room,Map<string,number>>();
const named=(r:Room,id:string)=>r.players.find(p=>p.id===id)?.name??'Someone';
/** Ideas go when their owner does, when the table already plays that game, or when a game starts. */
export function tidyIdeas(r:Room){
 if(!r.ideas?.length)return false;
 const here=new Set(r.players.map(p=>p.id)),kept=r.phase!=='lobby'?[]:r.ideas.filter(i=>here.has(i.by)&&i.game!==r.rules.game);let changed=kept.length!==r.ideas.length;
 for(const i of kept){const yes=i.yes.filter(id=>here.has(id));if(yes.length!==i.yes.length){i.yes=yes;changed=true;}}
 r.ideas=kept;return changed;
}
/** Anyone at the table may propose a game; only the host decides. `choose` switches the table to it. */
export function handleIdeas(r:Room,id:string,a:Action,choose:(g:Game)=>void){
 if(!a.type.startsWith('idea'))return false;
 need(r.phase==='lobby','Suggest the next game from the lobby.');tidyIdeas(r);const list=r.ideas??=[];
 if(a.type==='idea'){
  need(typeof a.game==='string'&&Object.hasOwn(games,a.game),'Choose a game from the shelf.');const game=a.game as Game;
  need(r.host!==id,'You are the host. Just pick it.');need(game!==r.rules.game,games[game].name+' is already on the table.');
  need(!list.some(i=>i.game===game&&i.by!==id),'Somebody already suggested '+games[game].name+'.');
  need((rests.get(r)?.get(id)??0)<=Date.now(),'Give it a moment before you ask again.');
  const old=list.find(i=>i.by===id);if(old?.game===game)return true;
  // One open idea each: a new one takes the old one's place in the queue.
  const idea={by:id,game,yes:[id]};if(old)list[list.indexOf(old)]=idea;else list.push(idea);
  emit(r,'idea',id,undefined,{game});recordMessage(r,named(r,id)+' suggests '+games[game].name+'.');return true;
 }
 const idea=list.find(i=>i.by===a.by&&i.game===a.game);need(idea,'That suggestion is gone.');
 if(a.type==='ideaJoin'){idea.yes=idea.yes.includes(id)&&idea.by!==id?idea.yes.filter(x=>x!==id):[...new Set([...idea.yes,id])];return true;}
 if(a.type==='ideaDrop'){need(idea.by===id,'Only its owner can take a suggestion back.');r.ideas=list.filter(i=>i!==idea);return true;}
 need(a.type==='ideaAnswer'&&typeof a.yes==='boolean','Unknown suggestion action.');need(r.host===id,'Only the host decides.');
 if(a.yes){choose(idea.game);r.ideas=[];}
 else{r.ideas=list.filter(i=>i!==idea);const m=rests.get(r)??new Map<string,number>();rests.set(r,m);m.set(idea.by,Date.now()+IDEA_REST);}
 emit(r,'ideaAnswer',id,idea.by,{game:idea.game,yes:a.yes});recordMessage(r,named(r,id)+(a.yes?' says yes to ':' says not now to ')+games[idea.game].name+'.');return true;
}
