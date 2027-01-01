import * as THREE from 'three';
import type {Engine} from '../core/engine';
import {icon} from './icons';

export type Tone='main'|'good'|'bad'|'warm'|'plain';
export interface ActionButton{id:string;label:string;icon?:string;tone?:Tone;disabled?:boolean;/** Keyboard shortcut shown on the pill. */key?:string;note?:string;onClick:()=>void}
export interface RadialItem{label:string;icon?:string;/** Big text instead of an icon, e.g. a digit. */text?:string;tone?:Tone;disabled?:boolean;note?:string;color?:string;keepOpen?:boolean;onClick:()=>void}
export interface Status{title:string;sub?:string;/** Server time the clock runs out. */ends?:number;/** Full duration in seconds, for the ring. */total?:number;tone?:Tone}
export interface Plate{name:string;color:string;badge?:string;turn?:boolean;offline?:boolean;host?:boolean;ready?:boolean;mark?:string;dim?:boolean}
export type Where=THREE.Vector3|{x:number;y:number}|(()=>THREE.Vector3|undefined);
export const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function el<K extends keyof HTMLElementTagNameMap>(tag:K,cls='',html=''):HTMLElementTagNameMap[K]{const e=document.createElement(tag);if(cls)e.className=cls;if(html)e.innerHTML=html;return e;}

interface PlateEl{root:HTMLElement;video:HTMLElement;name:HTMLElement;badge:HTMLElement;last:string;hidden:boolean}
/** All 2D interface. It floats over the world as frosted glass and never boxes it in. */
export class Hud{
 root=el('div','hud');top=el('div','hud-top');left=el('div','hud-left');right=el('div','hud-right');bottom=el('div','hud-bottom');
 /** Custom widget area directly above the action pills. */
 private trayEl=el('div','tray');private actionsEl=el('div','actions');private hintEl=el('div','hint');private statusEl=el('div','status glass');private toasts=el('div','toasts');private bannerEl=el('div','banner-layer');private worldEl=el('div','world-layer');private tipEl=el('div','tip');
 private anchored=new Map<HTMLElement,{at:()=>THREE.Vector3|undefined;dy:number;half?:number;face?:number;age?:number}>();private plates=new Map<string,PlateEl>();private radialEl?:HTMLElement;private radialClose?:()=>void;private st?:Status;private stKey='';private actKey='';private sheets=new Map<string,{el:HTMLElement;close:()=>void}>();
 now:()=>number=()=>Date.now();platePos:(id:string)=>THREE.Vector3|undefined=()=>undefined;onSound:(name:string)=>void=()=>{};
 constructor(private e:Engine){
  document.body.append(this.root);this.statusEl.hidden=true;this.bottom.append(this.hintEl,this.trayEl,this.actionsEl);this.top.append(this.statusEl);this.root.append(this.worldEl,this.top,this.left,this.right,this.bottom,this.bannerEl,this.toasts,this.tipEl);
  this.toasts.setAttribute('role','status');this.toasts.setAttribute('aria-live','polite');
  e.onFrame(()=>this.frame());e.onTip=(text)=>{this.tipEl.textContent=text??'';this.tipEl.classList.toggle('on',!!text);};
  addEventListener('keydown',ev=>{if((ev.target as HTMLElement).matches?.('input,textarea'))return;if(ev.key==='Escape'){if(this.radialEl){this.closeRadial();ev.preventDefault();}return;}if(ev.ctrlKey||ev.metaKey||ev.altKey||ev.repeat||(ev.target as HTMLElement).closest?.('.sheet,.pin')||this.root.querySelector('.confirm-layer:not(.out)'))return;const b=this.actionsEl.querySelector<HTMLButtonElement>(`button[data-key="${CSS.escape(ev.key.length===1?ev.key.toLowerCase():ev.key)}"]:not(:disabled)`);if(b){ev.preventDefault();b.click();b.classList.add('pressed');setTimeout(()=>b.classList.remove('pressed'),140);}});
  this.root.addEventListener('pointerover',ev=>{if((ev.target as HTMLElement).closest('button'))this.onSound('hover');});
  this.root.addEventListener('click',ev=>{if((ev.target as HTMLElement).closest('button'))this.onSound('tap');},true);
 }
 /** How far the two top corners of buttons reach, so labels in the world stay clear of them. */
 private corners={left:0,leftY:0,right:0,rightY:0,barX:0,barY:0,age:99};
 private frame(){
  const w=this.e.el.clientWidth,h=this.e.el.clientHeight,k=this.corners;if(++k.age>30){const o=this.root.getBoundingClientRect(),l=this.left.getBoundingClientRect(),r=this.right.getBoundingClientRect();Object.assign(k,{age:0,left:l.right-o.left,leftY:l.height?l.bottom-o.top:0,right:r.left-o.left,rightY:r.height?r.bottom-o.top:0});/* On a phone the call buttons stand in a column that labels have to go round. */const c=w>760?undefined:this.right.querySelector('.call-bar.in')?.getBoundingClientRect();k.barX=c?c.left-o.left:0;k.barY=c?c.bottom-o.top:0;}
  for(const [node,a] of this.anchored){const p=a.at();if(!p||!node.isConnected){node.style.visibility='hidden';continue;}const s=this.e.screen(p);if(!s.visible){node.style.visibility='hidden';continue;}node.style.visibility='';const top=node.classList.contains('bubble-wrap')?w>760?122:168:w>760?Math.abs(s.x-w/2)<260?112:8:158,scale=Math.max(.62,Math.min(1.08,4.4/Math.max(1,s.depth)));// Labels stay whole at the screen edge; their width is only re-read now and then.
   if(a.half===undefined||(a.age=(a.age??0)+1)>40){a.age=0;a.half=((node.querySelector('.plate,.bubble')??node.firstElementChild) as HTMLElement|null)?.offsetWidth??0;a.half/=2;/* A face stands on top of the name, so the label has to stay that much lower. */const face=node.querySelector<HTMLElement>('.plate-video');a.face=face?.firstChild?face.offsetHeight+6:0;if(a.face)a.half=Math.max(a.half,face!.offsetWidth/2);}const pad=Math.min(w/2,a.half*scale+8),edge=k.barY&&s.y+a.dy-(a.face??0)*scale-30<k.barY?k.barX:w,x=Math.max(pad,Math.min(edge-pad,s.x)),clear=w>760?x+pad>k.right?k.rightY+46*scale:x-pad<k.left?k.leftY+46*scale:0:0;
   node.style.transform=`translate3d(${x.toFixed(1)}px,${Math.max(top+(a.face??0)*scale,clear+(clear?(a.face??0)*scale:0),Math.min(h-8,s.y+a.dy)).toFixed(1)}px,0) scale(${scale.toFixed(3)})`;node.style.zIndex=String(Math.round(1000-s.depth*20));}
  if(this.tipEl.classList.contains('on'))this.tipEl.style.transform=`translate(${this.e.pointerPx.x+16}px,${this.e.pointerPx.y+18}px)`;
  if(this.st?.ends){const left=Math.max(0,(this.st.ends-this.now())/1000),frac=Math.min(1,left/(this.st.total||30)),ring=this.statusEl.querySelector<SVGCircleElement>('.ring-v');if(ring){ring.style.strokeDashoffset=String(100*(1-frac));const n=this.statusEl.querySelector('.ring-n')!,text=left>=100?Math.round(left/60)+'m':String(Math.ceil(left));if(n.textContent!==text){n.textContent=text;if(left<=5&&left>0&&this.st.tone==='main')this.onSound('tick');}this.statusEl.classList.toggle('low',left<=5.5);}}
 }
 // --- status, hint, actions ---------------------------------------------------
 private game:{status?:Status;actions:ActionButton[];hint?:string}={actions:[]};private over?:{status?:Status;actions:ActionButton[];hint?:string};
 /** Something more urgent than the game (a vote, a duel, a slap). The game's own controls return when it clears. */
 overlay(o?:{status?:Status;actions:ActionButton[];hint?:string}){this.over=o;const x=o??this.game;this.showStatus(x.status);this.showActions(x.actions);this.showHint(x.hint);this.trayEl.hidden=!!o;}
 status(s?:Status){this.game.status=s;if(!this.over)this.showStatus(s);}
 hint(text?:string){this.game.hint=text;if(!this.over)this.showHint(text);}
 actions(list:ActionButton[]){this.game.actions=list;if(!this.over)this.showActions(list);}
 private showStatus(s?:Status){const key=JSON.stringify([s?.title,s?.sub,!!s?.ends,s?.tone]);this.st=s;if(key===this.stKey)return;this.stKey=key;this.statusEl.hidden=!s;if(!s)return;this.statusEl.className='status glass tone-'+(s.tone??'plain');this.statusEl.innerHTML=(s.ends?'<div class="ring"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.915"/><circle class="ring-v" cx="18" cy="18" r="15.915" pathLength="100"/></svg><b class="ring-n"></b></div>':'')+`<div class="status-t"><strong>${esc(s.title)}</strong>${s.sub?`<span>${esc(s.sub)}</span>`:''}</div>`;this.statusEl.animate([{transform:'scale(.94)',opacity:.8},{transform:'none',opacity:1}],{duration:260,easing:'cubic-bezier(.2,1.4,.4,1)'});}
 private showHint(text?:string){text=text??'';if(this.hintEl.textContent!==text){this.hintEl.textContent=text;this.hintEl.classList.toggle('on',!!text);}}
 private showActions(list:ActionButton[]){
  const key=JSON.stringify(list.map(a=>[a.id,a.label,a.icon,a.tone,a.disabled,a.key,a.note]));const handlers=new Map(list.map(a=>[a.id,a.onClick]));this.handlers=handlers;if(key===this.actKey)return;this.actKey=key;
  const old=new Map(Array.from(this.actionsEl.children).map(c=>[(c as HTMLElement).dataset.id!,c as HTMLButtonElement]));
  this.actionsEl.replaceChildren(...list.map(a=>{const known=old.get(a.id),b=known??el('button','pill');b.className='pill tone-'+(a.tone??'plain');b.dataset.id=a.id;b.disabled=!!a.disabled;if(a.key)b.dataset.key=a.key;else delete b.dataset.key;b.innerHTML=(a.icon?icon(a.icon):'')+`<span>${esc(a.label)}</span>`+(a.note?`<em>${esc(a.note)}</em>`:'')+(a.key?`<kbd>${a.key===' '?'space':a.key==='Enter'?'↵':esc(a.key.toUpperCase())}</kbd>`:'');b.onclick=()=>this.handlers.get(a.id)?.();if(!known)b.animate([{transform:'translateY(18px) scale(.9)',opacity:0},{transform:'none',opacity:1}],{duration:280,easing:'cubic-bezier(.2,1.3,.4,1)'});return b;}));
 }
 private handlers=new Map<string,()=>void>();
 /** Dock a custom frosted widget above the actions (bet dial, palette, keyboard). */
 tray(node?:HTMLElement){if(node?this.trayEl.firstChild===node:!this.trayEl.firstChild)return;this.trayEl.replaceChildren(...(node?[node]:[]));}
 // --- moments ----------------------------------------------------------------
 /** Big kinetic words for big moments. */
 banner(text:string,o:{sub?:string;tone?:Tone;ms?:number;icon?:string;/** Below the middle, clear of whoever is being celebrated. */low?:boolean}={}){const b=el('div','banner tone-'+(o.tone??'main')+(o.low?' low':''));b.innerHTML=`<strong>${[...text].map((c,i)=>`<i style="--i:${i}">${c===' '?'&nbsp;':esc(c)}</i>`).join('')}</strong>${o.sub?`<span>${esc(o.sub)}</span>`:''}`;this.bannerEl.replaceChildren(b);setTimeout(()=>{b.classList.add('out');setTimeout(()=>b.remove(),420);},o.ms??1900);}
 toast(text:string,tone:Tone='plain'){const last=this.toasts.lastElementChild as HTMLElement|null;if(last?.textContent===text)return;const t=el('div','toast glass tone-'+tone);t.textContent=text;this.toasts.append(t);while(this.toasts.children.length>4)this.toasts.firstChild!.remove();setTimeout(()=>{t.classList.add('out');setTimeout(()=>t.remove(),350);},Math.max(2600,text.length*60));}
 // --- anchored to the world ----------------------------------------------------
 /** Pin any element to a moving world point. Returns a remover. */
 anchor(node:HTMLElement,at:()=>THREE.Vector3|undefined,dy=0){node.classList.add('anchored');this.worldEl.append(node);this.anchored.set(node,{at,dy});return()=>{this.anchored.delete(node);node.remove();};}
 /** Speech or callout bubble above someone. */
 say(id:string,text:string,o:{tone?:Tone;ms?:number;big?:boolean}={}){this.worldEl.querySelector(`.bubble[data-id="${CSS.escape(id)}"]`)?.dispatchEvent(new Event('gone'));const wrap=el('div','bubble-wrap'),b=el('div','bubble tone-'+(o.tone??'plain')+(o.big?' big':''));b.textContent=text;b.dataset.id=id;wrap.append(b);const face=this.plateVideo(id),off=this.anchor(wrap,()=>this.platePos(id),-34-(face?.firstChild?face.offsetHeight:0));const end=()=>{b.classList.add('out');setTimeout(off,260);};b.addEventListener('gone',off);setTimeout(end,o.ms??Math.max(2200,1200+text.length*55));}
 /** Nameplate over a player. `undefined` removes it. */
 plate(id:string,p?:Plate){let x=this.plates.get(id);if(!p){if(x){this.anchored.delete(x.root);x.root.remove();this.plates.delete(id);}return;}
  if(!x){const root=el('div','plate-wrap'),card=el('div','plate glass'),video=el('div','plate-video'),name=el('b'),badge=el('span');card.append(name,badge);root.append(video,card);x={root,video,name,badge,last:'',hidden:false};this.plates.set(id,x);this.anchor(root,()=>this.plates.get(id)?.hidden?undefined:this.platePos(id),-6);}
  const key=JSON.stringify(p);if(key===x.last)return;x.last=key;x.root.className='plate-wrap anchored'+(p.turn?' turn':'')+(p.offline?' offline':'')+(p.dim?' dim':'')+(p.ready?' ready':'');x.root.style.setProperty('--c',p.color);x.name.innerHTML=(p.host?icon('crown',13):'')+(p.ready?icon('check',13):'')+esc(p.name)+(p.mark?`<u>${esc(p.mark)}</u>`:'');if(x.badge.textContent!==(p.badge??'')){x.badge.textContent=p.badge??'';if(p.badge)x.badge.animate([{transform:'scale(1.35)'},{transform:'none'}],{duration:300,easing:'ease-out'});}x.badge.hidden=!p.badge;}
 /** Slot for a live camera bubble above a player's head. */
 plateVideo(id:string){return this.plates.get(id)?.video;}
 hidePlate(id:string,hidden:boolean){const x=this.plates.get(id);if(x)x.hidden=hidden;}
 plateIds(){return[...this.plates.keys()];}
 // --- radial -------------------------------------------------------------------
 /** Ring of choices that blooms around a thing in the world. */
 radial(at:Where,items:RadialItem[],o:{title?:string;sub?:string;radius?:number;onClose?:()=>void;center?:RadialItem}={}){
  this.closeRadial();if(!items.length)return;const wrap=el('div','radial'),n=items.length,small=n>8,pair=n===2&&!o.center,r=o.radius??Math.max(82,Math.min(190,(small?48:66)*n/(Math.PI*2)+34));
  const shade=el('div','radial-shade');this.root.append(shade);
  if(o.title){const c=el('div','radial-title');c.innerHTML=`<strong>${esc(o.title)}</strong>${o.sub?`<span>${esc(o.sub)}</span>`:''}`;c.style.setProperty('--r',(pair?0:r)+(small?34:48)+'px');wrap.append(c);}
  const pop=(it:RadialItem,x:number,y:number,i:number)=>{const b=el('button','petal glass tone-'+(it.tone??'plain')+(small?' small':'')+(it.text?' text':''));b.disabled=!!it.disabled;b.style.setProperty('--x',x+'px');b.style.setProperty('--y',y+'px');b.style.setProperty('--i',String(i));if(it.color)b.style.setProperty('--petal',it.color);b.innerHTML=(it.text!==undefined?`<b>${esc(it.text)}</b>`:icon(it.icon??'spark',small?20:24))+(it.label?`<span>${esc(it.label)}${it.note?`<em>${esc(it.note)}</em>`:''}</span>`:'');b.title=it.note?it.label+' · '+it.note:it.label;b.onclick=ev=>{ev.stopPropagation();if(!it.keepOpen)this.closeRadial();it.onClick();};wrap.append(b);};
  items.forEach((it,i)=>{const a=(pair?Math.PI:-Math.PI/2)+i/n*Math.PI*2;pop(it,Math.cos(a)*r,Math.sin(a)*r,i);});if(o.center)pop(o.center,0,0,n);
  this.root.append(wrap);const place=()=>{let x:number,y:number;const v=typeof at==='function'?at():at;if(!v)return;if(v instanceof THREE.Vector3){const s=this.e.screen(v);x=s.x;y=s.y;}else{x=v.x;y=v.y;}const pad=r+52,W=innerWidth,H=innerHeight;x=Math.max(Math.min(pad,W/2),Math.min(W-Math.min(pad,W/2),x));y=Math.max(Math.min((pair?0:r)+(o.title?172:120),H/2),Math.min(H-Math.min(pad,H/2),y));wrap.style.transform=`translate(${x}px,${y}px)`;};place();const off=this.e.onFrame(place);
  const close=()=>{off();shade.remove();wrap.classList.add('out');setTimeout(()=>wrap.remove(),180);this.radialEl=undefined;this.radialClose=undefined;this.root.classList.remove('blooming');o.onClose?.();};shade.onpointerdown=ev=>{ev.preventDefault();this.closeRadial();};shade.oncontextmenu=ev=>ev.preventDefault();this.radialEl=wrap;this.radialClose=close;this.root.classList.toggle('blooming',!!o.title);this.onSound('bloom');
 }
 closeRadial(){this.radialClose?.();}
 get radialOpen(){return !!this.radialEl;}
 // --- sheets -------------------------------------------------------------------
 /** Frosted side sheet. Reopening the same id closes it. Returns its body, or undefined if it just closed. */
 sheet(id:string,o:{title:string;icon?:string;side?:'left'|'right'|'center';wide?:boolean;sub?:string;onClose?:()=>void}){
  if(this.sheets.has(id)){this.sheets.get(id)!.close();return;}this.closeRadial();for(const s of [...this.sheets.values()])s.close();
  const side=o.side??'right',s=el('section',`sheet glass ${side}${o.wide?' wide':''}`);s.setAttribute('role','dialog');s.setAttribute('aria-label',o.title);const head=el('header');head.innerHTML=(o.icon?`<i class="sheet-icon">${icon(o.icon,24)}</i>`:'')+`<div><h2>${esc(o.title)}</h2>${o.sub?`<p>${esc(o.sub)}</p>`:''}</div>`;const x=el('button','round ghost',icon('close'));x.setAttribute('aria-label','Close');head.append(x);const body=el('div','sheet-body');s.append(head,body);this.root.append(s);
  const key=(ev:KeyboardEvent)=>{if(ev.key==='Escape'){ev.preventDefault();close();}};const close=()=>{removeEventListener('keydown',key);this.sheets.delete(id);s.classList.add('out');setTimeout(()=>s.remove(),240);o.onClose?.();};x.onclick=close;addEventListener('keydown',key);this.sheets.set(id,{el:s,close});return body;
 }
 closeSheet(id?:string){if(id)this.sheets.get(id)?.close();else for(const s of [...this.sheets.values()])s.close();}
 sheetOpen(id:string){return this.sheets.has(id);}
 confirm(title:string,sub:string,yes:string,tone:Tone='bad'){return new Promise<boolean>(done=>{const w=el('div','confirm-layer'),c=el('div','confirm glass');c.innerHTML=`<strong>${esc(title)}</strong><p>${esc(sub)}</p>`;const row=el('div','row'),a=el('button','pill tone-plain','<span>Not now</span>'),b=el('button','pill tone-'+tone,`<span>${esc(yes)}</span>`);const end=(v:boolean)=>{w.classList.add('out');setTimeout(()=>w.remove(),180);done(v);};a.onclick=()=>end(false);b.onclick=()=>end(true);w.onclick=ev=>{if(ev.target===w)end(false);};row.append(a,b);c.append(row);w.append(c);this.root.append(w);b.focus();});}
 /** Reset everything a game may have put up. */
 clearGame(){this.over=undefined;this.trayEl.hidden=false;this.actions([]);this.tray();this.hint();this.status();this.closeRadial();}
}
// --- form controls: steppers, switches and segments instead of sliders and dropdowns -----
export function stepper(o:{value:number;min:number;max:number;step?:number;format?:(n:number)=>string;onChange:(n:number)=>void;disabled?:boolean;label?:string;/** Report every step at once, for a value a button next to it will send. */now?:boolean}){
 const w=el('div','stepper'),a=el('button','',icon('minus',18)),v=el('b'),b=el('button','',icon('plus',18)),step=o.step??1;let n=o.value,timer=0,sent=0;const round=(x:number)=>Math.round(x*1000)/1000;const show=()=>{v.textContent=o.format?o.format(n):String(n);a.disabled=!!o.disabled||n<=o.min;b.disabled=!!o.disabled||n>=o.max;};
 const go=(d:number,big=1)=>{const x=round(Math.max(o.min,Math.min(o.max,n+d*step*big)));if(x===n)return;n=x;show();clearTimeout(sent);if(o.now)o.onChange(n);else sent=window.setTimeout(()=>o.onChange(n),160);};
 for(const [btn,d] of[[a,-1],[b,1]] as const){btn.setAttribute('aria-label',(d<0?'Less ':'More ')+(o.label??''));btn.onpointerdown=()=>{let k=0;go(d);const tick=()=>{k++;go(d,k>24?Math.max(1,Math.round((o.max-o.min)/step/40)):1);timer=window.setTimeout(tick,k>6?55:130);};timer=window.setTimeout(tick,380);};btn.onpointerup=btn.onpointerleave=btn.onpointercancel=()=>clearTimeout(timer);btn.onclick=ev=>{if(ev.detail===0)go(d);};}
 w.append(a,v,b);show();return Object.assign(w,{set(x:number){n=x;show();}});
}
export function toggle(on:boolean,change:(v:boolean)=>void,o:{disabled?:boolean;label?:string}={}){const b=el('button','switch'+(on?' on':''),'<i></i>');b.setAttribute('role','switch');b.setAttribute('aria-checked',String(on));if(o.label)b.setAttribute('aria-label',o.label);b.disabled=!!o.disabled;b.onclick=()=>{on=!on;b.classList.toggle('on',on);b.setAttribute('aria-checked',String(on));change(on);};return b;}
export function segment<T extends string>(options:[T,string,string?][],value:T,change:(v:T)=>void,o:{disabled?:boolean}={}){const w=el('div','segment'+(options.length>4?' wrap':''));for(const [id,label,ic] of options){const b=el('button',id===value?'on':'',(ic?icon(ic,18):'')+`<span>${esc(label)}</span>`);b.disabled=!!o.disabled;b.setAttribute('aria-pressed',String(id===value));b.onclick=()=>{w.querySelectorAll('button').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',String(x===b));});change(id);};w.append(b);}return w;}
