import {games,type GameIdea,type View} from '../../shared/types';
import {el,esc} from './hud';
import {icon} from './icons';
export interface IdeaHost{me:()=>string;photo:(g:GameIdea['game'])=>string;send:(type:string,data:object)=>void}
/** The oldest open suggestion as one small pill above the lobby buttons. The host answers, the others can join in. */
export class IdeaCard{
 private node?:HTMLElement;private key='';
 constructor(private o:IdeaHost){}
 /** The card to show right now, or nothing. */
 update(r:View):HTMLElement|undefined{
  const list=r.ideas??[],i=list[0],by=i&&r.players.find(p=>p.id===i.by);if(!i||!by){this.key='';this.node=undefined;return;}
  const me=this.o.me(),host=r.host===me&&!r.spectating,own=i.by===me,inn=i.yes.includes(me),key=JSON.stringify([i,list.length,host,r.spectating,by.name]);if(key===this.key)return this.node;
  const fresh=!this.key||!this.node||this.node.dataset.idea!==i.by+i.game;this.key=key;
  const m=games[i.game],card=el('div','idea glass'+(fresh?' fresh':'')),n=i.yes.length,send=(type:string,x:object={})=>this.o.send(type,{by:i.by,game:i.game,...x});card.dataset.idea=i.by+i.game;
  const names=[...i.yes].sort((a,b)=>Number(b===me)-Number(a===me)).map(id=>id===me?'You':r.players.find(p=>p.id===id)?.name).filter(Boolean),crowd=n>1?names.length>3?`${n} are in`:`${names.slice(0,-1).join(', ')} and ${names.at(-1)} are in`:`${m.players} players`;
  card.innerHTML=`<i class="idea-pic"></i><div class="idea-t"><span>${own?'You asked':esc(by.name)+' asks'}</span><strong>Would you all like to play ${esc(m.name)}?</strong><small>${esc(crowd)}${list.length>1?` · ${list.length-1} more waiting`:''}</small></div>`;
  card.querySelector<HTMLElement>('.idea-pic')!.style.backgroundImage=`url(${this.o.photo(i.game)})`;
  const row=el('div','idea-b'),button=(label:string,ic:string,tone:string,go:()=>void)=>{const b=el('button','pill small tone-'+tone,(ic&&icon(ic,17))+`<span>${label}</span>`);b.onclick=go;row.append(b);};
  if(host){button('Yes','check','good',()=>send('ideaAnswer',{yes:true}));button('Not now','','plain',()=>send('ideaAnswer',{yes:false}));}
  else if(own)button('Take it back','undo','plain',()=>send('ideaDrop'));
  else if(!r.spectating)button(inn?'You’re in':'I’m in',inn?'check':'hand',inn?'good':'main',()=>send('ideaJoin'));
  if(row.childElementCount)card.append(row);return this.node=card;
 }
}
