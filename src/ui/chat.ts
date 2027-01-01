import type {View} from '../../shared/types';
import {el,esc,type Hud} from './hud';
import {icon} from './icons';
/** Table talk. Also spoken aloud as bubbles over people's heads. */
export class Chat{
 private body?:HTMLElement;private list?:HTMLElement;private seen=0;private code='';unread=0;onUnread:(n:number)=>void=()=>{};
 constructor(private hud:Hud,private send:(text:string)=>void,private speak:(id:string,text:string)=>void){}
 update(r:View|undefined){
  if(!r){this.code='';this.seen=0;this.setUnread(0);return;}const last=r.messages.at(-1)?.id??0;
  if(r.code!==this.code){this.code=r.code;this.seen=last;this.setUnread(0);}
  for(const m of r.messages)if(m.id>this.seen){if(m.by){const who=r.players.find(p=>p.id===m.by);if(who)this.speak(who.id,m.text.slice(who.name.length+2));if(!this.body)this.setUnread(this.unread+1);}}
  this.seen=Math.max(this.seen,last);this.draw(r);
 }
 private setUnread(n:number){this.unread=n;this.onUnread(n);}
 private draw(r:View){const l=this.list;if(!l?.isConnected)return;const stick=l.scrollHeight-l.scrollTop-l.clientHeight<60;
  l.replaceChildren(...r.messages.slice(-120).map(m=>{const who=m.by?r.players.find(p=>p.id===m.by):undefined,d=el('div','msg'+(who?'':' system')),t=new Date(m.at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});if(who)d.style.setProperty('--c',who.color);d.innerHTML=who?`<b>${esc(who.name)}</b><p>${esc(m.text.slice(who.name.length+2))}</p><time>${t}</time>`:`<p>${esc(m.text)}</p><time>${t}</time>`;return d;}));
  if(!r.messages.length)l.append(el('p','note','Nothing said yet.'));if(stick)l.scrollTop=l.scrollHeight;}
 open(r:View){
  this.body=this.hud.sheet('chat',{title:'Table talk',icon:'chat',onClose:()=>{this.body=undefined;this.list=undefined;}});if(!this.body)return;this.setUnread(0);this.body.classList.add('chat');
  this.list=el('div','msgs');const form=el('form','chat-form'),input=el('input','field'),go=el('button','round tone-main on',icon('send',20));input.maxLength=300;input.placeholder='Say something';input.setAttribute('aria-label','Message');go.setAttribute('aria-label','Send');form.append(input,go);form.onsubmit=e=>{e.preventDefault();const t=input.value.trim();if(!t)return;this.send(t);input.value='';};this.body.append(this.list,form);this.draw(r);this.list.scrollTop=this.list.scrollHeight;input.focus();
 }
}
