import {wardrobe} from './wardrobe';
import {chaosRules,type ChaosToggle} from '../../shared/chaos';
import {availableDieFaces,chaosEffect,chaosUnavailable} from '../../shared/chaos-policy';
import {defaults,games,type Game,type View} from '../../shared/types';
import type {App} from '../main';
import type {Quality} from '../core/engine';
import {el,esc,segment,toggle} from './hud';
import {camSlider} from './call';
import {guides,modifiers} from './guides';
import {icon} from './icons';
/** People, device settings and host controls in one quiet place. */
export function openMenu(app:App){
 const r=app.net.room,body=app.hud.sheet('menu',{title:r?'The table':'Settings',icon:r?'users':'tune',sub:r?`Room ${r.code}`:undefined});if(!body)return;const send=(type:string,x:object={})=>app.net.send({type,...x}),me=app.net.id,host=r?.host===me;
 const pill=(label:string,ic:string,go:()=>void,tone='plain')=>{const b=el('button','pill small tone-'+tone,icon(ic,18)+`<span>${esc(label)}</span>`);b.onclick=go;return b;};
 if(r){const people=el('div','people');for(const p of r.players){const d=el('div','person');d.style.setProperty('--c',p.color);d.innerHTML=`<i></i><strong>${esc(p.name)}${p.id===me?' (you)':''}</strong><small>${[r.host===p.id?'Host':'',!p.connected?'Reconnecting':'',r.phase==='lobby'&&p.ready?'Ready':''].filter(Boolean).join(' · ')}</small>`;if(host&&p.id!==me&&r.phase==='lobby'){const x=el('button','round ghost',icon('close',16));x.setAttribute('aria-label','Remove '+p.name);x.onclick=async()=>{if(await app.hud.confirm(`Remove ${p.name}?`,'They can join again with the code.','Remove')){send('kick',{target:p.id});app.hud.closeSheet('menu');}};d.append(x);}people.append(d);}
  for(const s of r.spectators??[]){const d=el('div','person');d.innerHTML=`<i class="eye">${icon('eye',14)}</i><strong>${esc(s.name)}${s.id===me?' (you)':''}</strong><small>Watching</small>`;if(host){const x=el('button','round ghost',icon('close',16));x.setAttribute('aria-label','Remove '+s.name);x.onclick=()=>{send('kickSpectator',{target:s.id});app.hud.closeSheet('menu');};d.append(x);}people.append(d);}body.append(people);
  const row=el('div','row left');row.append(pill('Copy invite link','link',()=>app.invite(),'main'));if(r.phase==='lobby'&&!host)row.append(r.spectating?pill('Take a seat','seat',()=>{send('takeSeat');app.hud.closeSheet('menu');}):pill('Watch instead','eye',()=>{send('spectate');app.hud.closeSheet('menu');}));body.append(row);
  if(host&&r.phase!=='lobby'){body.append(el('h3','','Host'));const h=el('div','row left'),ask=async(type:string,t:string,s:string,y:string)=>{if(await app.hud.confirm(t,s,y)){send(type);app.hud.closeSheet('menu');}};h.append(pill('Restart','undo',()=>void ask('restart','Start this game over?','Scores and hands are reset for everyone.','Restart')));if(r.phase==='playing')h.append(pill('End game','end',()=>void ask('endGame','End the game now?','It stops without a winner.','End game')));h.append(pill('Back to lobby','home',()=>void ask('lobby','Take everyone back to the lobby?','This game will be over.','Back to lobby')));body.append(h);}}
 body.append(el('h3','','On this device'));
 if(!r||r.phase==='lobby')body.append(pill('Customize character','users',()=>wardrobe(app)));
 const set=(title:string,note:string,control:HTMLElement,col=false)=>{const s=el('div','setting'+(col?' col':''),`<div><strong>${esc(title)}</strong>${note?`<small>${esc(note)}</small>`:''}</div>`);s.append(control);body.append(s);};
 set('Sound effects','',toggle(!app.sfx.muted,v=>app.sfx.mute(!v),{label:'Sound effects'}));
 set('World sounds','Wind, water and the odd bird.',toggle(app.prefs.ambience,v=>app.pref('ambience',v),{label:'World sounds'}));
 set('Classic timing','Two-tap sweeping aim for darts and Shai Pong.',toggle(app.prefs.classic,v=>app.pref('classic',v),{label:'Classic timing'}));
 set('Camera size','How big everyone’s faces are on your screen.',camSlider(app.prefs.cams,size=>app.cams(size)).input,true);
 set('Graphics','',segment<Quality>([['auto','Auto'],['high','High'],['medium','Medium'],['low','Low']],app.e.quality,q=>app.e.setQuality(q)),true);
 if(r){body.append(el('h3','',''));const out=el('div','row left');out.append(pill('Leave table','close',async()=>{if(await app.hud.confirm('Leave this table?','You can come back with the code while the game is on.','Leave')){send('leave');app.hud.closeSheet('menu');}},'bad'));body.append(out);}
 body.append(el('p','note tiny','Trivia questions: Open Trivia DB, CC BY-SA 4.0. Shortcuts: V view, E emote, T chat, M mute.'));
}
let tab='this';
export function openHelp(app:App,r?:View){
 const body=app.hud.sheet('help',{title:'How to play',icon:'help',wide:true});if(!body)return;if(!r&&tab==='this')tab='games';const rules=r?.rules??defaults,count=r?.players.length;
 /** One thought per line reads far quicker than a paragraph. */
 const points=(x:string)=>x.split(/(?<=[.!?])\s+(?=[A-Z0-9])/).map(s=>`<li>${esc(s)}</li>`).join('');
 const card=(t:string,x:string,open=false)=>{const d=document.createElement('details');d.className='guide';d.open=open;d.innerHTML=`<summary>${esc(t)}</summary><ul class="points">${points(x)}</ul>`;return d;};
 const list=el('div'),draw=()=>{list.replaceChildren();if(tab==='this'&&r){list.append(el('ul','points big',points(guides[r.rules.game])));if(r.rules.customNotes.trim())list.append(el('h3','','Your own rules'),el('p','note',esc(r.rules.customNotes)));}
  if(tab==='games')for(const [k,g] of Object.entries(games) as [Game,{name:string}][])list.append(card(g.name,guides[k],k===r?.rules.game));
  if(tab==='chaos'){for(const [k,[t]] of Object.entries(chaosRules) as [ChaosToggle,readonly [string,string]][]){const no=chaosUnavailable(k,rules,count);list.append(card(t+(no?' (not in this game)':''),no||chaosEffect(k,rules)));}if(!chaosUnavailable('chaosDie',rules,count))for(const f of availableDieFaces(rules,count))list.append(card(`Die ${f.face}: ${f.name}`,f.description));for(const [a,b] of modifiers)if(['Hot Potato by game','Winner Takes It','Chaos timing and safeguards'].includes(a))list.append(card(a,b));}
  if(tab==='more')for(const [a,b] of modifiers)if(!['Hot Potato by game','Winner Takes It','Chaos timing and safeguards'].includes(a))list.append(card(a,b));};
 body.append(segment([...(r?[['this',games[r.rules.game].name] as [string,string]]:[]),['games','All games'],['chaos','Chaos'],['more','More']],tab,v=>{tab=v;draw();}),list);draw();
}
