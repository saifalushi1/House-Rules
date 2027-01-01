import {randomInt} from 'node:crypto';import type {Action,Room} from '../shared/types.js';import type {ScribbleView,Stroke} from '../shared/expansion.js';import {emit} from './interactions.js';import {recordMessage} from './messages.js';
// A long pointer drag is sent in batches. Keep undo aligned with gestures, not packets.
type History={turn:number;starts:number[];redo:Stroke[][]};
const history=new WeakMap<Room,History>();
function historyFor(r:Room){
 const turn=r.scribble!.index;
 let h=history.get(r);
 if(!h||h.turn!==turn){h={turn,starts:[],redo:[]};history.set(r,h)}
 return h;
}
const lastInk=new WeakMap<Room,number>();
const words='cat,dog,elephant,giraffe,shark,octopus,penguin,butterfly,snake,turtle,castle,bridge,house,lighthouse,igloo,windmill,tent,pyramid,skyscraper,treehouse,car,bicycle,train,airplane,rocket,boat,helicopter,bus,submarine,tractor,pizza,banana,ice cream,hamburger,watermelon,cake,carrot,apple,donut,pineapple,guitar,piano,drum,trumpet,violin,camera,umbrella,clock,backpack,book,dragon,robot,alien,mermaid,unicorn,pirate,astronaut,witch,ghost,superhero,mountain,volcano,rainbow,snowman,sun,moon,star,cloud,waterfall,desert,football,basketball,tennis,skateboard,bowling,surfing,skiing,boxing,swimming,baseball,crown,key,treasure chest,diamond,candle,sword,shield,magnet,scissors,paintbrush,fire truck,hot air balloon,roller coaster,shopping cart,traffic light,beehive,spider web,fireworks,postbox,sandcastle'.split(',');
function need(ok:unknown,msg:string):asserts ok{if(!ok)throw Error(msg);}const norm=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
function newTurn(r:Room){const s=r.scribble!;if(s.index&&s.index%s.order.length===0)s.order=[...(r.chaos?.order||s.order)];s.drawer=s.order[s.index%s.order.length];s.lastAward=undefined;r.turn=r.players.findIndex(p=>p.id===s.drawer);s.phase='choose';s.word='';s.strokes=[];s.guessed=[];s.choices=[];while(s.choices.length<3){const word=words[randomInt(words.length)];if(!s.choices.includes(word))s.choices.push(word);}s.ends=Date.now()+15000;r.round=Math.floor(s.index/r.players.length)+1;emit(r,'scribbleTurn',s.drawer);}
export function initScribble(r:Room){history.delete(r);r.scribble={order:r.players.map(p=>p.id),scores:Object.fromEntries(r.players.map(p=>[p.id,{guess:0,drawing:0,correct:0}])),drawer:r.players[0].id,word:'',choices:[],phase:'choose',ends:0,index:0,total:r.players.length*r.rules.scribbleRounds,strokes:[],guessed:[]};newTurn(r);}
export function scribbleView(r:Room,id:string):ScribbleView|undefined{const s=r.scribble;if(!s)return;const {word,choices,...state}=s;return {...state,canRedo:s.drawer===id&&!!historyFor(r).redo.length,letters:word.replace(/\s/g,'').length,...(s.drawer===id||s.phase==='result'||r.phase==='finished'?{word}:{}),...(s.drawer===id&&s.phase==='choose'?{choices}: {})};}
function choose(r:Room,word:string){const s=r.scribble!;s.word=word;s.choices=[];s.phase='draw';s.ends=Date.now()+r.rules.scribbleSeconds*1000;emit(r,'scribbleStart',s.drawer);}
function result(r:Room){const s=r.scribble!;s.phase='result';s.ends=Date.now()+6000;recordMessage(r,`The drawing was “${s.word}”. ${s.guessed.length} guessed it.`);emit(r,'scribbleReveal',s.drawer,undefined,{word:s.word});emit(r,'scribbleIntermission',s.order[(s.index+1)%s.order.length],undefined,{ends:s.ends,last:s.index+1>=s.total});if(s.index+1>=s.total){r.phase='finished';const high=Math.max(...r.players.map(p=>p.score));r.winner=r.players.filter(p=>p.score===high).map(p=>p.name).join(' + ');emit(r,'win',undefined,undefined,{winner:r.winner});}}
export function tickScribble(r:Room){const s=r.scribble;if(r.phase!=='playing'||r.rules.game!=='scribble'||!s||Date.now()<s.ends)return false;if(s.phase==='choose')choose(r,s.choices[0]);else if(s.phase==='draw')result(r);else {s.index++;newTurn(r);}return true;}
export function handleScribble(r:Room,id:string,a:Action){if(!a.type.startsWith('scribble'))return false;const s=r.scribble;need(r.phase==='playing'&&r.rules.game==='scribble'&&s,'Start Scribble first.');need(s!.ends>Date.now(),'The drawing turn expired.');
 if(a.type==='scribbleChoose'){need(s!.drawer===id&&s!.phase==='choose'&&typeof a.word==='string'&&s!.choices.includes(a.word),'Choose one of your secret words.');choose(r,String(a.word));return true;}
 if(a.type==='scribbleGuess'||a.type==='scribbleAward'){
  need(a.turn===undefined||a.turn===s!.index,'That guess belongs to an earlier drawing.');need(s!.phase==='draw','The drawing is not open.');
  const spoken=a.type==='scribbleAward',target=spoken?a.target:id,p=r.players.find(p=>p.id===target&&p.connected);
  need(p&&p.id!==s!.drawer&&!s!.guessed.includes(p.id),'That player cannot score this drawing again.');
  if(spoken)need(id===s!.drawer,'Only the drawer can award a spoken guess.');else need(typeof a.text==='string'&&a.text.trim()&&a.text.length<=100,'Type a guess up to 100 characters.');
  if(spoken||norm(String(a.text))===norm(s!.word)){
   const points=5+Math.floor(Math.max(0,s!.ends-Date.now())/10000),drawer=r.players.find(p=>p.id===s!.drawer)!;
   s!.guessed.push(p.id);p.score+=points;p.correctAnswers++;drawer.score+=2;s!.scores[p.id].guess+=points;s!.scores[p.id].correct++;s!.scores[drawer.id].drawing+=2;
   s!.lastAward={guesser:p.id,drawer:drawer.id,guessPoints:points,drawingPoints:2};
   emit(r,'scribbleChime');emit(r,'scribbleCorrect',p.id,drawer.id,{guessPoints:points,drawingPoints:2,text:p.name+' +'+points+' · '+drawer.name+' +2'});
   recordMessage(r,p.name+' guessed the drawing! +'+points+' points; '+drawer.name+' +2 drawing points.');
   if(r.players.filter(p=>p.id!==drawer.id&&p.connected).every(p=>s!.guessed.includes(p.id)))result(r);
  }else recordMessage(r,p.name+' guesses: '+String(a.text).slice(0,100));return true;
 }
 need(s!.drawer===id&&s!.phase==='draw','Only the current drawer can draw.');need(a.turn===undefined||a.turn===s.index,'That drawing has ended.');
 const h=historyFor(r);
 if(a.type==='scribbleUndo'){
   const start=h.starts.pop();
   if(start!==undefined)h.redo.push(s.strokes.splice(start));
   return true;
 }
 if(a.type==='scribbleRedo'){
   const group=h.redo.pop();
   if(group){h.starts.push(s.strokes.length);s.strokes.push(...group)}
   return true;
 }
 if(a.type==='scribbleClear'){history.delete(r);s!.strokes=[];emit(r,'scribbleClear',id);return true;}
 need(a.type==='scribbleStroke','Unknown drawing action.');need(typeof a.color==='string'&&/^#[0-9a-f]{6}$/i.test(a.color),'Choose a valid color.');need(typeof a.size==='number'&&Number.isFinite(a.size)&&a.size>=1&&a.size<=24,'Choose a brush size from 1 to 24.');need(Array.isArray(a.points)&&a.points.length>0&&a.points.length<=24&&a.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1)),'Invalid stroke coordinates.');need(s!.strokes.length<600&&s!.strokes.reduce((n,stroke)=>n+stroke.points.length,0)+a.points.length<=6000,'Canvas is full; clear it to continue.');h.redo.length=0;
 if(a.continuation!==true||!h.starts.length)h.starts.push(s.strokes.length);
 s!.strokes.push({color:a.color,size:a.size,points:a.points as Stroke['points']});if(Date.now()-(lastInk.get(r)||0)>500){lastInk.set(r,Date.now());emit(r,'scribbleInk',id);}return true;
}
