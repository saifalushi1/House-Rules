import {LiveMusicSearch} from '../media/music-search';
import {LocalMusic} from '../media/local-music';
import {MusicPlayback} from '../media/music-playback';
import {musicPosition,type MusicTrack} from '../../shared/music';
import type {Action,View} from '../../shared/types';
import {hash,rng} from '../core/kit';
import {el,esc,type Hud} from './hud';
import {icon} from './icons';
const time=(s:number)=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
/** The jukebox. One shared queue per room, a private one before you sit down. */
export class Jukebox{
 readonly playback=new MusicPlayback();private local=new LocalMusic();private room?:View;private id='';private connected=false;private results:MusicTrack[]=[];private notice='';private loading=false;private adding='';private timeout=0;private before=new Set<string>();private configured=false;private provider='';private message='';private search:LiveMusicSearch;private ui?:{now:HTMLElement;res:HTMLElement;queue:HTMLElement;credit:HTMLElement;wave:HTMLElement;clock:HTMLElement;status:HTMLElement;input:HTMLInputElement};private sig='';private credited=false;
 /** Small now-playing pill that lives beside the music button. */
 mini=el('button','now glass');onChange:()=>void=()=>{};/** Server clock. */now=()=>Date.now();
 constructor(private hud:Hud,private send:(a:Action)=>void){
  this.search=new LiveMusicSearch((query,request)=>this.send({type:'musicSearch',query,request}),e=>{if(e.type==='clear'){this.results=[];this.loading=false;this.notice='';}else if(e.type==='searching'){this.loading=true;this.notice='';}else if(e.type==='results'){this.loading=false;this.results=e.tracks;this.notice=e.tracks.length?'':'No matches. Try another song or artist, or paste a video link.';}else{this.loading=false;this.notice=e.message;}this.drawResults();});
  this.playback.onControl=(type,entry,position,revision)=>{if(this.room)this.send({type,entry,position,revision});else{this.local.control(type,entry,position,revision);this.refresh();}};
  this.mini.hidden=true;this.mini.onclick=()=>this.open();void this.config();setInterval(()=>{if(!this.room&&this.local.tick())this.refresh();this.playback.sync();this.progress();},500);
 }
 private get music(){return this.room?this.room.music:this.local.state;}
 get playing(){return !!this.music?.playing&&!!this.music.current;}
 private async config(){try{const d=await(await fetch('/music/config')).json();this.provider=String(d.provider);this.configured=d.configured===true;this.message=String(d.message||'');}catch{this.message='Music settings could not be loaded.';}this.credit();}
 private credit(){if(this.ui)this.ui.credit.textContent=!this.configured?this.message:this.provider!=='youtube'&&this.playback.embedded?'Playing in YouTube’s own player, because the music service cannot stream right now.':this.provider==='youtube'?'Official YouTube player. Searching needs a host API key; video links work without one.':`Streaming through ${this.provider==='piped'?'Piped':'Invidious'}. Availability depends on the host's instance.`;}
 update(room:View|undefined,id:string,connected:boolean){
  if(!connected&&this.connected)this.search.disconnect();if(connected&&!this.connected)void this.config();if(this.room?.code!==room?.code){this.search.reset();this.results=[];this.adding='';this.notice='';this.local.reset();}
  this.room=room;this.id=id;this.connected=connected;this.playback.update(room||{code:'personal-listening',music:this.local.state},room?connected:true);
  if(this.adding&&[room?.music?.current,...(room?.music?.queue||[])].some(s=>s?.id===this.adding&&s.addedBy===id&&!this.before.has(s.entry))){this.adding='';clearTimeout(this.timeout);this.notice='Added.';this.drawResults();}
  this.search.setEnabled(!!this.ui&&connected);const sig=JSON.stringify([room?.code,room?.music?.current?.entry,room?.music?.playing,room?.music?.queue.length,room?.music?.revision,connected]);if(sig!==this.sig){this.sig=sig;this.drawNow();}
 }
 private refresh(){this.playback.update({code:'personal-listening',music:this.local.state},true);this.drawNow();this.drawResults();}
 unblock(){if(this.playback.blocked)this.playback.enable();}
 resultsMessage(m:Record<string,any>){this.search.receive(m.request,m.tracks);}
 searchError(m:Record<string,any>){this.search.fail(m.request,m.message);}
 error(message:string){if(!this.adding)return false;this.adding='';clearTimeout(this.timeout);this.notice=message;this.drawResults();return true;}
 private control(type:string,extra:Record<string,unknown>={}){const c=this.music?.current;if(!c)return;this.playback.enable();if(this.room)this.send({type,entry:extra.entry??c.entry,position:extra.position,revision:this.music!.revision});else{this.local.control(type,(extra.entry as string)??c.entry,extra.position as number,this.local.state.revision);this.refresh();}}
 open(){
  const body=this.hud.sheet('music',{title:'Jukebox',icon:'music',sub:this.room?'Everyone at the table hears this':'Just for you until you join a table',onClose:()=>{this.ui=undefined;this.search.setEnabled(false);}});if(!body)return;this.playback.enable();
  const now=el('div','juke-now'),wave=el('div','wave'),clock=el('div','juke-clock'),status=el('p','note'),form=el('form','juke-search'),input=el('input','field'),credit=el('p','note tiny'),res=el('div','songs'),queue=el('div','songs');
  input.placeholder='Search a song, or paste a YouTube link';input.maxLength=500;input.setAttribute('aria-label','Search songs');input.value=this.search.query;input.oninput=e=>{if(!(e as InputEvent).isComposing)this.search.change(input.value);};input.addEventListener('compositionend',()=>this.search.change(input.value));form.onsubmit=e=>{e.preventDefault();if(input.value.trim().length<2){this.notice='Type at least two characters.';this.drawResults();return;}this.search.change(input.value,true);};form.append(input);
  const vol=el('div','setting','<div><strong>Volume</strong><small>Only on this device</small></div>'),pips=el('div','pips');const paint=()=>{const v=Math.round(this.playback.media.volume*10);Array.from(pips.children).forEach((p,i)=>p.classList.toggle('on',i<v));};for(let i=1;i<=10;i++){const b=el('button');b.style.height=8+i*2.2+'px';b.setAttribute('aria-label',`Volume ${i*10}%`);b.onclick=()=>{const v=Math.round(this.playback.media.volume*10);this.playback.setVolume((v===i&&i===1?0:i)/10);paint();};pips.append(b);}vol.append(pips);paint();
  wave.onclick=e=>{const c=this.music?.current;if(!c||c.durationKnown===false)return;const b=wave.getBoundingClientRect();this.control('musicSeek',{position:Math.round((e.clientX-b.left)/b.width*c.duration)});};
  body.append(now,wave,clock,status,vol,form,credit,res,el('h3','','Up next'),queue);this.ui={now,res,queue,credit,wave,clock,status,input};this.search.setEnabled(this.connected);this.drawNow();this.drawResults();this.credit();this.progress();input.focus();
 }
 private drawNow(){
  const m=this.music,c=m?.current;this.mini.hidden=!c;if(c)this.mini.innerHTML=`<i class="eq${m!.playing?' on':''}"><u></u><u></u><u></u></i><span>${esc(c.title)}</span>`;this.onChange();const u=this.ui;if(!u)return;
  u.now.innerHTML=`<div class="disc${m?.playing?' spin':''}">${c?'':icon('music',30)}</div><div class="juke-t"><strong>${esc(c?.title??'Nothing playing')}</strong><span>${c?`<a href="${esc(c.permalink)}" target="_blank" rel="noopener noreferrer">${esc(c.artist)}</a>`:'Search for a song below.'}</span></div>`;
  const row=el('div','juke-row');for(const [type,ic,label] of [['musicRestart','rewind','Start over'],[m?.playing?'musicPause':'musicPlay',m?.playing?'pause':'play',m?.playing?'Pause':'Play'],['musicSkip','skip','Skip']] as const){const b=el('button','round'+(type==='musicPlay'||type==='musicPause'?' on big':' ghost'),icon(ic,type==='musicPlay'||type==='musicPause'?26:20));b.disabled=!c;b.setAttribute('aria-label',label);b.title=label;b.onclick=()=>this.control(type);row.append(b);}u.now.append(row);
  // A waveform you can click anywhere on.
  const r=rng(hash(c?.id??'x'));u.wave.replaceChildren(...Array.from({length:64},(_,i)=>{const b=el('i');b.style.height=(c?18+Math.abs(Math.sin(i*.31+r()*2))*52+r()*30:10)+'%';return b;}));u.wave.hidden=!c;
  u.queue.replaceChildren(...(m?.queue.length?m.queue.map(s=>{const d=el('div','song',`<div><strong>${esc(s.title)}</strong><small>${esc(s.artist)} · ${s.durationKnown===false?'YouTube':time(s.duration)} · ${esc(s.addedByName)}</small></div>`);if(!this.room||s.addedBy===this.id||this.room.host===this.id){const x=el('button','round ghost',icon('close',16));x.setAttribute('aria-label','Remove '+s.title);x.onclick=()=>this.room?this.send({type:'musicRemove',entry:s.entry}):(this.local.control('musicRemove',s.entry),this.refresh());d.append(x);}return d;}):[el('p','note','The queue is empty.')]));this.progress();
 }
 private drawResults(){const u=this.ui;if(!u)return;const kids:HTMLElement[]=[];if(this.loading)kids.push(el('p','note','Searching…'));if(this.notice)kids.push(el('p','note',esc(this.notice)));for(const t of this.results){const d=el('button','song',`<div><strong>${esc(t.title)}</strong><small>${esc(t.artist)} · ${t.durationKnown===false?'YouTube':time(t.duration)}</small></div>${icon(this.adding===t.id?'clock':'plus',20)}`);d.disabled=!!this.adding;d.onclick=()=>this.add(t);kids.push(d);}u.res.replaceChildren(...kids);}
 private add(t:MusicTrack){if(!this.room){try{this.local.add(t);this.notice='Added.';}catch(e){this.notice=(e as Error).message;}this.refresh();return;}this.adding=t.id;this.before=new Set([this.room.music?.current,...(this.room.music?.queue||[])].flatMap(s=>s?[s.entry]:[]));this.send({type:'musicAdd',track:t.id});this.drawResults();clearTimeout(this.timeout);this.timeout=window.setTimeout(()=>{if(this.adding){this.adding='';this.notice='Adding took too long. Try again.';this.drawResults();}},25000);}
 private progress(){const u=this.ui,m=this.music,c=m?.current;if(!u)return;if(this.credited!==this.playback.embedded){this.credited=this.playback.embedded;this.credit();}if(!c||!m){u.clock.textContent='';u.status.textContent='';return;}const at=Math.min(c.duration,musicPosition(m,this.room?this.now():Date.now())),f=at/Math.max(1,c.duration);Array.from(u.wave.children).forEach((b,i)=>b.classList.toggle('on',i/64<f));u.clock.innerHTML=`<span>${time(at)}</span><span>${c.durationKnown===false?'':time(c.duration)}</span>`;
  const text=this.playback.blocked?'Your browser is holding the sound back.':this.playback.problem;if(u.status.dataset.t!==text){u.status.dataset.t=text;u.status.replaceChildren();if(text){u.status.append(text+' ');const b=el('button','pill small tone-warm','<span>Turn it on here</span>');b.onclick=()=>this.playback.enable();u.status.append(b);}}}
}
