import type {Action,View} from '../shared/types';
import type {Stroke} from '../shared/expansion';

type Point=[number,number];
type Dispatch=(action:Action)=>void;
const paper='#fffdf6';
const colors=[
 ['Ink','#202c32'],['Slate','#737983'],['Berry','#c63d61'],['Coral','#fa6846'],['Gold','#ffba27'],
 ['Leaf','#4ba963'],['Teal','#118c8e'],['Sky','#48b5ee'],['Blue','#305bca'],['Violet','#844dc0'],['Brown','#885539']
];
const icons={
 pen:'M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1z M14 6l4 4M4 16l4 4',
 erase:'M3 14l10-11 9 8-9 10H9z M8 9l9 8M10 21h12',
 undo:'M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2',
 redo:'M15 5l6 6-6 6m6-6H10a6 6 0 0 0-6 6v2',
 clear:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
 award:'M7 3h10v6a5 5 0 0 1-10 0zM7 5H3v2q0 5 5 5m9-7h4v2q0 5-5 5M12 14v6m-5 1h10',
 time:'M12 3a9 9 0 1 0 .01 0 M12 7v5l3 2',
 plus:'M5 12h14M12 5v14'
};
const icon=(key:keyof typeof icons)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${icons[key]}"/></svg>`;
const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
let ink=colors[0][1],width=6,eraserWidth=14,eraser=false;
let session:ReturnType<typeof createStudio>|undefined;

function paint(ctx:CanvasRenderingContext2D,{points,size,color}:Stroke){
 if(!points.length)return;
 ctx.lineWidth=size;ctx.lineJoin=ctx.lineCap='round';ctx.strokeStyle=ctx.fillStyle=color;ctx.beginPath();
 if(points.length===1){ctx.arc(points[0][0]*800,points[0][1]*480,size/2,0,Math.PI*2);ctx.fill();return}
 points.forEach(([x,y],i)=>i?ctx.lineTo(x*800,y*480):ctx.moveTo(x*800,y*480));
 ctx.stroke();
}
function tools(){
 const tool=(key:'pen'|'erase'|'undo'|'redo'|'clear',label:string,hint='')=>
  `<button type="button" data-tool="${key}" aria-label="${label}" title="${label}${hint}">${icon(key)}<span>${label}</span></button>`;
 return `<div class="ink-tools" role="group" aria-label="Drawing tools">
 ${tool('pen','Pen',' (P)')}${tool('erase','Eraser',' (E)')}<i></i>${tool('undo','Undo',' (Ctrl+Z)')}${tool('redo','Redo',' (Ctrl+Shift+Z)')}<i></i>${tool('clear','Clear')}</div>`;
}
function palette(){
 return `<div class="ink-palette"><div class="ink-colors" role="group" aria-label="Pen color">${colors.map(([name,c])=>
  `<button data-ink="${c}" title="${name}" aria-label="${name}" style="--ink:${c}"></button>`).join('')}
  <label title="Custom color" class="ink-custom">${icon('plus')}<input type="color" id="scribble-color" aria-label="Custom color" value="${ink}"></label></div>
  <label class="ink-width"><i></i><input id="scribble-size" type="range" min="1" max="24" value="${width}" aria-label="Brush size"><output></output></label></div>`;
}
function createStudio(key:string,r:View,id:string,send:Dispatch){
 const state=r.scribble!,artist=state.drawer===id,draw=artist&&state.phase==='draw';
 const name=(pid:string)=>esc(r.players.find(p=>p.id===pid)?.name||'Player');
 const root=document.createElement('section');
 root.id='studio';root.className=draw?'artist':'viewer';
 const picking=state.phase==='choose',result=state.phase==='result',solved=state.guessed.includes(id);
 const subtitle=picking?'Next drawing':result?'The word was':artist?'Your secret word':name(state.drawer)+' is drawing';
 const title=picking?(artist?'Pick a word':name(state.drawer)+' is choosing'):result||artist?esc(state.word||''):solved?'You guessed it!':state.letters+' letters';
 root.innerHTML=`<div class="ink-head"><div class="ink-mark">${icon('pen')}</div>
 <div class="ink-task"><small>${subtitle}</small><strong>${title}</strong></div>
 <span class="ink-round">Drawing ${state.index+1} / ${state.total}</span>
 <strong class="ink-clock">${icon('time')}<span data-countdown="${state.ends}"></span></strong></div>
 <div class="ink-desk">${draw?tools():''}
 <div class="ink-paper">${picking?`<div class="ink-choose"><div class="ink-illustration">${icon('pen')}</div>
 <h2>${artist?'What will you draw?':'Get ready to guess'}</h2>
 <p>${artist?'Only you can see these words.':'Watch the canvas for the first line.'}</p>
 <div>${(state.choices||[]).map(w=>`<button data-scribble-word="${esc(w)}">${esc(w)}</button>`).join('')}</div></div>`:
 '<canvas width="800" height="480" id="ink-canvas" aria-label="Shared drawing"></canvas><i class="ink-cursor" hidden></i>'}</div></div>
 ${draw?palette():''}
 <div class="ink-foot">${picking?'':result?`<strong>Up next · ${name(state.order[(state.index+1)%state.order.length])}</strong>`:draw?
 `<span class="ink-progress"></span><form class="ink-award">${icon('award')}<select aria-label="Player who guessed aloud" id="scribble-award-target"></select><button class="ink-submit">Award guess</button></form>`:
 r.spectating?'Watching the drawing':solved?'You scored! Waiting for the other players.':
 `<form id="scribble-guess-form"><input id="scribble-guess" maxlength="100" placeholder="What do you see?" aria-label="Drawing guess" autocomplete="off" required><button class="ink-submit">Guess →</button></form>`}</div>
 <dialog class="ink-confirm"><h3>Clear this drawing?</h3><p>Everyone will see a blank canvas. This clears undo history.</p><form method="dialog"><button value="cancel">Keep drawing</button><button value="clear">Clear canvas</button></form></dialog>`;
 document.querySelector('.stage')!.append(root);
 const canvas=root.querySelector<HTMLCanvasElement>('canvas'),ctx=canvas?.getContext('2d');
 const cursor=root.querySelector<HTMLElement>('.ink-cursor');
 const confirm=root.querySelector('dialog')!;
 const btn=(name:string)=>root.querySelector<HTMLButtonElement>('[data-tool="'+name+'"]')!;
 let points:Point[]=[],pending:Point[]=[],pointer:number|undefined,continued=false,lastFlush=0;
 let color=ink,size=width,paused=false;
 eraser=false;
 const tell=(type:string)=>send({type,turn:state.index});
 const currentWidth=()=>eraser?eraserWidth:width;
 function refresh(){
   if(!draw)return;
   btn('pen').setAttribute('aria-pressed',String(!eraser));
   btn('erase').setAttribute('aria-pressed',String(eraser));
   root.querySelectorAll<HTMLButtonElement>('[data-ink]').forEach(b=>b.setAttribute('aria-pressed',String(!eraser&&b.dataset.ink===ink)));
   root.style.setProperty('--pigment',eraser?paper:ink);
   root.style.setProperty('--nib',currentWidth()+'px');
   const slider=root.querySelector<HTMLInputElement>('#scribble-size')!;
   slider.value=String(currentWidth());
   slider.setAttribute('aria-label',eraser?'Eraser size':'Brush size');
   root.querySelector('output')!.textContent=currentWidth()+' px';
   root.querySelector<HTMLInputElement>('#scribble-color')!.value=ink;
 }
 function action(tool:string){
   if(!draw||paused||pointer!==undefined||btn(tool).disabled)return;
   if(tool==='clear'){confirm.returnValue='';confirm.showModal();}
   else if(tool==='undo'||tool==='redo')tell(tool==='undo'?'scribbleUndo':'scribbleRedo');
   else {eraser=tool==='erase';refresh()}
 }
 confirm.onclose=()=>{if(confirm.returnValue==='clear'&&root.isConnected&&!paused)tell('scribbleClear')};
 const keydown=(e:KeyboardEvent)=>{
   if(!draw||confirm.open||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||e.altKey)return;
   const k=e.key.toLowerCase();
   const tool=e.ctrlKey||e.metaKey?k==='z'?(e.shiftKey?'redo':'undo'):k==='y'?'redo':'':k==='e'?'erase':k==='p'?'pen':'';
   if(tool){e.preventDefault();action(tool)}
 };
 document.addEventListener('keydown',keydown);
 root.onclick=e=>{
   const b=(e.target as Element).closest('button');
   if(!b)return;
   if(b.dataset.tool)action(b.dataset.tool);
   if(b.dataset.ink){ink=b.dataset.ink;eraser=false;refresh()}
 };
 root.oninput=e=>{
   const t=e.target as HTMLInputElement;
   if(t.id==='scribble-color'){ink=t.value;eraser=false}
   if(t.id==='scribble-size'){if(eraser)eraserWidth=Number(t.value);else width=Number(t.value)}
   refresh();
 };
 const awards=root.querySelector<HTMLFormElement>('.ink-award');
 if(awards)awards.onsubmit=e=>{
   e.preventDefault();
   const target=awards.querySelector('select')!.value;
   if(target&&!paused)send({type:'scribbleAward',target,turn:state.index});
 };
 function flush(){
   if(!pending.length||paused)return;
   send({type:'scribbleStroke',turn:state.index,points:pending,color,size,continuation:continued});
   continued=true;lastFlush=performance.now();pending=[];
 }
 if(draw&&canvas&&ctx&&cursor){
   function point(e:PointerEvent):Point{
     const b=canvas!.getBoundingClientRect();
     const unit=(x:number)=>Math.max(0,Math.min(1,x));
     return [unit((e.clientX-b.left)/b.width),unit((e.clientY-b.top)/b.height)];
   }
   canvas.onpointerdown=e=>{
     if(paused||pointer!==undefined||e.button!==0)return;
     pointer=e.pointerId;canvas.setPointerCapture(pointer);
     color=eraser?paper:ink;size=currentWidth();continued=false;
     points=[point(e)];pending=points.slice();lastFlush=performance.now();
     paint(ctx,{color,size,points});
   };
   canvas.onpointermove=e=>{
     const next=point(e);
     cursor.hidden=e.pointerType==='touch';
     cursor.style.left=(canvas.offsetLeft+next[0]*canvas.clientWidth)+'px';
     cursor.style.top=(canvas.offsetTop+next[1]*canvas.clientHeight)+'px';
     cursor.style.width=Math.max(4,currentWidth()*canvas.clientWidth/800)+'px';
     if(pointer!==e.pointerId||paused)return;
     const last=points[points.length-1];
     if(Math.hypot((next[0]-last[0])*800,(next[1]-last[1])*480)<1)return;
     paint(ctx,{color,size,points:[last,next]});
     if(!pending.length)pending.push(last);
     pending.push(next);points.push(next);
     if(pending.length>=24||performance.now()-lastFlush>85)flush();
   };
   canvas.onpointerleave=()=>cursor.hidden=true;
   const stop=(e:PointerEvent)=>{
     if(e.pointerId!==pointer)return;
     flush();pointer=undefined;points=[];pending=[];
   };
   canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=stop;
 }
 refresh();
 let eligible='';
 function update(room:View){
   const s=room.scribble!;
   paused=!!room.raid;
   root.inert=paused;
   if(paused){points=[];pending=[];pointer=undefined;confirm.close()}
   const seconds=Math.max(0,Math.ceil((s.ends-(room.serverNow||Date.now()))/1000));
   const clock=root.querySelector<HTMLElement>('[data-countdown]')!;
   clock.dataset.countdown=String(s.ends);clock.textContent=seconds+'s';
   if(ctx){
     ctx.fillStyle=paper;ctx.fillRect(0,0,800,480);
     for(const stroke of s.strokes)paint(ctx,stroke);
     if(points.length)paint(ctx,{color,size,points});
   }
   if(awards){
     btn('undo').disabled=btn('clear').disabled=!s.strokes.length;
     btn('redo').disabled=!s.canRedo;
     const players=room.players.filter(p=>p.id!==id&&p.connected&&!s.guessed.includes(p.id));
     const next=players.map(p=>p.id).join(',');
     if(eligible!==next||!next){
       eligible=next;
       const select=awards.querySelector('select')!;
       select.replaceChildren(new Option('Guessed aloud?',''),...players.map(p=>new Option(p.name,p.id)));
       select.required=true;awards.hidden=!players.length;
     }
     root.querySelector('.ink-progress')!.textContent=s.guessed.length+' guessed';
   }
 }
 return {key,update,destroy(){document.removeEventListener('keydown',keydown);root.remove()}};
}

export function mountStudio(r:View|undefined,id:string,send:Dispatch){
 const s=r?.phase==='playing'&&(!r.raid||r.raid.phase==='offer')?r.scribble:undefined;
 const key=s&&r?[r.code,r.gameInstance,s.index,s.phase,id,s.guessed.includes(id)].join(':'):'';
 if(session?.key!==key){session?.destroy();session=undefined}
 if(!s||!r)return;
 session??=createStudio(key,r,id,send);
 session.update(r);
}
