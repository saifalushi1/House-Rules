import {savedLook,wardrobe} from './ui/wardrobe';
import './ui/style.css';
import * as THREE from 'three';
import {backgrounds} from '../shared/expansion';
import {defaults,games,type Game,type GameEvent,type Rules,type View} from '../shared/types';
import {chessEnds} from '../shared/chess';
import {validateRules} from '../shared/rules';
import {Engine} from './core/engine';
import {Fx} from './core/fx';
import {Stage,ringSpot,type Spot} from './core/stage';
import {blob,ease,part,rng,tube,model,type V3} from './core/kit';
import {clips,holdCards} from './core/clips';
import {BackFan} from './core/cards';
import {Hud,el,esc,type ActionButton} from './ui/hud';
import {icon} from './ui/icons';
import {Sfx} from './audio/sfx';
import {Net} from './net';
import {makeWorld} from './world';
import type {World} from './world/base';
import {makeGame} from './games';
import type {GameView,Shot,Table} from './games/base';
import {Social} from './social';
import {Boxing} from './boxing';
import {Podium,runnersUp,standings} from './podium';
import {Chat} from './ui/chat';
import {Jukebox} from './ui/jukebox';
import {Call,readCamSize} from './ui/call';
import {openRules} from './ui/rules';
import {openShelf,photograph,PrizeWheel} from './ui/shelf';
import {IdeaCard} from './ui/ideas';
import {openHelp,openMenu} from './ui/menu';
import {holdup,lineup} from './ui/ready';

type Mode='seat'|'table'|'first';
const regulars=[['Mo','#e4596a'],['Ada','#4aa3df'],['Kit','#f2b24a'],['Rio','#69bf7b'],['Noor','#a67be0']] as const;
const store={get(k:string,d=''){try{return localStorage.getItem(k)??d;}catch{return d;}},set(k:string,v:string){try{localStorage.setItem(k,v);}catch{}}};

/** Wires the living world, the people, the current game and the glass interface to the server's state. */
export class App{
 e=new Engine(document.querySelector<HTMLElement>('#view')!);fx=new Fx(this.e);hud=new Hud(this.e);sfx=new Sfx();net=new Net();stage=new Stage(this.e,this.fx);world!:World;view?:GameView;podium:Podium;boxing:Boxing;social:Social;chat:Chat;jukebox:Jukebox;call:Call;
 prefs={ambience:store.get('hr3d-ambience','1')==='1',classic:store.get('hr3d-classic')==='1',cams:readCamSize(store.get('hr3d-cams'))};
 private table:Table;private viewKey='';private worldKey='';private lastEvent=0;private code='';private running=false;mode:Mode='seat';private fade=1;private homeEl?:HTMLElement;private wheel?:PrizeWheel;private looks=new Map<string,THREE.Vector3>();private lookSent=new THREE.Vector3();private lookAt=0;private wasTurn=false;private chatDot?:HTMLElement;private rights:Record<string,HTMLButtonElement>={};private invitePill=el('button','pill small');private specBar=el('div','bar glass spec');private chaosBtn=el('button','round glass');private won=0;private lastCam='';private settledFor=-1;private leaving=false;
 constructor(){
  const app=this;this.table={e:this.e,fx:this.fx,hud:this.hud,sfx:this.sfx,net:this.net,stage:this.stage,get world(){return app.world;}} as Table;
  this.boxing=new Boxing(this);this.podium=new Podium(this);this.social=new Social(this);this.e.scene.add(this.stage,this.fx,this.boxing,this.podium);
  this.hud.now=()=>this.net.now();this.hud.platePos=id=>this.view?.plateAt(id)??this.stage.above(id);this.hud.onSound=n=>this.sfx.play(n as 'tap',{gain:n==='hover'?.25:.6});
  this.chat=new Chat(this.hud,text=>this.net.send({type:'chat',text}),(id,text)=>{this.hud.say(id,text);this.stage.char(id)?.talk(Math.min(4,.6+text.length*.05));this.sfx.play('chat',{gain:.5});});
  this.jukebox=new Jukebox(this.hud,a=>this.net.send(a));this.jukebox.now=()=>this.net.now();this.call=new Call(this.hud,a=>this.net.send(a),id=>this.stage.char(id)?.talk(.3),size=>this.cams(size));this.call.resize(this.prefs.cams);
  this.stage.onPick=(id,ev)=>this.pickPerson(id,ev);this.chrome();this.listen();this.setWorld('forest',true);this.home();
  this.e.onFrame((dt,t)=>this.frame(dt,t));addEventListener('pointerdown',()=>this.jukebox.unblock());
  addEventListener('keydown',ev=>{if((ev.target as HTMLElement).matches?.('input,textarea')||ev.ctrlKey||ev.metaKey||ev.altKey||!this.net.room)return;if(this.view?.live&&this.view.key(ev)){ev.preventDefault();return;}if(ev.repeat)return;const k=ev.key.toLowerCase();if(k==='v')this.cycle();else if(k==='e'){const p=this.stage.above(this.net.id);if(p)this.pickPerson(this.net.id);}else if(k==='t'){ev.preventDefault();this.chat.open(this.net.room);}else if(k==='m'){this.sfx.mute(!this.sfx.muted);this.hud.toast(this.sfx.muted?'Sound off':'Sound on');}});
 }
 // --- small services ---------------------------------------------------------------
 name(id?:string){return id===this.net.id?'You':this.net.room?.players.find(p=>p.id===id)?.name??'Someone';}
 pref(k:'ambience'|'classic',v:boolean){this.prefs[k]=v;store.set('hr3d-'+k,v?'1':'0');if(k==='ambience')this.sfx.ambience(v?this.world.ambience:'');this.refresh();}
 cams(size:number){this.prefs.cams=size;store.set('hr3d-cams',String(size));this.call.resize(size);}
 refresh(){const r=this.net.room;if(r&&this.view?.live)this.view.sync(r,r);}
 invite(){const r=this.net.room;if(!r)return;const url=`${location.origin}/?room=${r.code}`;navigator.clipboard?.writeText(url).then(()=>this.hud.toast('Invite link copied.','good'),()=>this.hud.toast(url));}
 emote(clip:string){this.net.gesture('emote',{clip});this.doEmote(this.net.id,clip);}
 private doEmote(id:string,clip:string){const c=this.stage.char(id);if(!c||!(clip in clips))return;void c.play(clip as keyof typeof clips);if(clip==='laugh'||clip==='gasp'||clip==='clap'||clip==='cheer')this.sfx.play(clip,{gain:.5});}
 stain(id:string,color:string){const c=this.stage.char(id);if(!c)return;const r=rng(Math.random()*1e6|0),g=part(blob(.055+r()*.02,1,.3,r()*99|0,1),color,{kind:'gloss'});g.scale.z=.35;g.position.set((r()-.5)*.14,.1+r()*.1,.15);c.head.add(g);this.e.after(9000,()=>this.e.tween(1200,t=>g.scale.setScalar(Math.max(.01,1-t)),{done:()=>g.removeFromParent()}));}
 flipTable(){const g=this.view?.group;if(!g)return;const x=g.rotation.x;this.e.tween(1150,t=>{g.rotation.x=x-t*2.75;g.position.set(0,Math.sin(t*Math.PI)*1.5+t*.75,-t*1.1);if(t>.9)g.scale.setScalar(Math.max(.01,(1-t)*10));},{ease:ease.out});this.e.after(5200,()=>{g.scale.setScalar(1);g.rotation.x=x;g.position.set(0,0,0);});}
 async jumpOff(id:string){
  // Let the losers clap on the podium first.
  for(let i=0;i<40&&this.net.room?.phase==='finished'&&!this.podium.visible;i++)await new Promise(r=>this.e.after(150,()=>r(0)));await new Promise(r=>this.e.after(this.podium.visible?2200:0,()=>r(0)));
  const c=this.stage.char(id),w=this.world as World&{edge?:V3};if(!c)return;const edge=w.edge??[0,0,-4.4],out=new THREE.Vector3(...edge);await c.walk([edge],{speed:2.6});void c.play('wave');await new Promise(r=>this.e.after(700,()=>r(0)));const dir=out.clone().setY(0).normalize(),chute=model(b=>{b.add(new THREE.SphereGeometry(.7,12,5,0,Math.PI*2,0,Math.PI*.42),'#ff6b5e',{at:[0,1.55,0]});for(let i=0;i<6;i++){const a=i/6*Math.PI*2;b.add(tube([[0,1.05,0],[Math.sin(a)*.65,1.78,Math.cos(a)*.65]],.004,4,2),'#f4efe4');}});this.sfx.play('whoosh');
  this.e.tween(700,t=>c.position.set(out.x+dir.x*1.6*t,out.y+Math.sin(t*Math.PI*.7)*.9,out.z+dir.z*1.6*t),{ease:ease.linear,done:()=>{c.add(chute);const p=c.position.clone();this.sfx.play('pop');this.e.tween(3600,t=>{c.position.set(p.x+dir.x*t*2.4+Math.sin(t*9)*.2,p.y-t*6,p.z+dir.z*t*2.4);c.rotation.z=Math.sin(t*9)*.14;},{ease:ease.linear,done:()=>{chute.removeFromParent();c.rotation.z=0;c.place(this.stage.door,Math.PI);this.stage.home(id);}});}});
 }
 // --- places --------------------------------------------------------------------
 private setWorld(key:Rules['background'],first=false){
  if(key===this.worldKey)return;this.worldKey=key;const swap=()=>{this.world?.close();this.world=makeWorld(key,this.e);this.world.open();this.e.scene.add(this.world);this.stage.door=this.world.door;this.stage.repaint(this.world.palette);this.sfx.ambience(this.prefs.ambience?this.world.ambience:'');this.setRoots();this.viewKey='';if(this.net.room)this.show(this.net.room,true);else if(!first)this.homeSet();this.e.tween(520,t=>this.fade=1-t);};
  if(first)swap();else this.e.tween(300,t=>this.fade=t,{done:swap});
 }
 private setRoots(){this.e.pickRoots=[this.e.camera,...(this.wheel?[this.wheel]:[]),...(this.view?[this.view.group]:[]),this.stage,this.world];}
 /** Everyone to their place, whoever currently decides that. */
 /** Change the set behind a blink of an eye. */
 blink(f:()=>void){this.e.tween(170,t=>this.fade=t,{done:()=>{f();this.e.tween(340,t=>this.fade=1-t);}});}
 reseat(snap=false){const r=this.net.room;if(!r){this.homeSeats(snap);return;}const n=r.players.length,others=r.players.filter(p=>!this.boxing.open||p.id!==r.duel?.acePlayer&&p.id!==r.duel?.trumpPlayer&&p.id!==r.raid?.from&&p.id!==r.raid?.to);this.stage.seat(r.players,(i,_n,p)=>this.boxing.open?this.boxing.spot(others.indexOf(p),others.length,p.id):this.podium.visible?this.podium.spot(p.id):this.view?.spot(i,n,p) as Spot|undefined,snap);}
 // --- before the table -------------------------------------------------------------
 private homeSet(){this.view?.close();this.view=makeGame(this.table,{...defaults,game:'bluff'});this.view.build();this.e.scene.add(this.view.group);this.viewKey='home';this.setRoots();this.homeSeats(true);}
 private homeSeats(snap:boolean){const people=regulars.map(([name,color],i)=>({id:'regular'+i,name,color}) as unknown as View['players'][number]);this.stage.seat(people,(i,n)=>ringSpot(i+.5,n,1.41),snap);for(const p of people){const c=this.stage.char(p.id);if(c&&!c.userData.fan){const f=new BackFan();f.set(4+(p.name.length%4));c.hold(f,'l',[0,-.055,.02],[-1.45,0,0]);c.userData.fan=f;c.set('sit',holdCards);}}}
 private home(back=''){
  this.homeSet();const wrap=this.homeEl=el('div','home'),name=el('input','field big'),code=el('input','field big code'),invited=new URLSearchParams(location.search).get('room')?.toUpperCase()??'';
  name.placeholder='Your name';name.maxLength=24;name.value=store.get('house-name');name.setAttribute('aria-label','Your name');name.autocomplete='nickname' as AutoFill;code.placeholder='Code';code.maxLength=12;code.value=invited||back;code.setAttribute('aria-label','Invite code');code.autocomplete='off';code.oninput=()=>{code.value=code.value.toUpperCase();join.disabled=watch.disabled=!code.value.trim();};
  const go=(type:string)=>{const n=name.value.trim();if(!n){name.focus();name.animate([{transform:'translateX(-7px)'},{transform:'translateX(6px)'},{transform:'none'}],{duration:260});this.hud.toast('What should everyone call you?');return;}store.set('house-name',n);this.asked=true;this.net.send({type,name:n,look:savedLook(),...(type==='create'?{}:{code:code.value.trim()})});};
  const start=el('button','pill large tone-'+(invited?'plain':'main'),icon('plus')+'<span>Start a table</span>'),join=el('button','pill large tone-'+(invited?'main':'plain'),'<span>Join</span>'),watch=el('button','round glass big',icon('eye'));join.disabled=watch.disabled=!code.value;watch.title='Watch without playing';watch.setAttribute('aria-label','Watch without playing');start.onclick=()=>go('create');join.onclick=()=>go('join');watch.onclick=()=>go('watch');for(const i of [name,code])i.onkeydown=ev=>{if(ev.key==='Enter')go(code.value.trim()?'join':'create');};
  const customize=el('button','pill tone-plain','Customize character');customize.onclick=()=>wardrobe(this,name.value.trim()||'Guest');
  const row=el('div','home-row');row.append(code,join,watch);wrap.append(el('h1','','House Rules'),el('p','',invited?`You are invited to table ${esc(invited)}.`:back?`Your seat at table ${esc(back)} is saved.`:`${Object.keys(games).length} games for you and your friends, played your way.`),name,...(invited?[row,start]:[start,row]),customize);this.hud.root.append(wrap);if(!name.value)name.focus();this.hud.status();
 }
 private closeHome(){const h=this.homeEl;this.homeEl=undefined;h?.classList.add('out');setTimeout(()=>h?.remove(),420);}
 // --- glass around the edges -------------------------------------------------------
 private chrome(){
  const bar=el('div','bar glass'),add=(id:string,ic:string,label:string,go:()=>void)=>{const b=this.rights[id]=el('button','round ghost',icon(ic,21));b.title=label;b.setAttribute('aria-label',label);b.onclick=go;bar.append(b);};
  add('music','music','Music',()=>this.jukebox.open());add('chat','chat','Chat',()=>{const r=this.net.room;if(r)this.chat.open(r);});add('view','view','Change view',()=>this.cycle());add('rules','rules','House rules',()=>openRules(this.hud,()=>this.net.room,()=>this.net.id,r=>this.net.send({type:'rules',rules:r})));add('help','help','How to play',()=>openHelp(this,this.net.room));add('menu','menu','Table and settings',()=>openMenu(this));
  this.chaosBtn.innerHTML=icon('swirl',21);this.chaosBtn.title='Chaos';this.chaosBtn.setAttribute('aria-label','Chaos');this.chaosBtn.onclick=()=>{if(this.net.room)this.social.desk(this.net.room);};
  this.chatDot=el('i','dot');this.chatDot.hidden=true;this.rights.chat.append(this.chatDot);this.chat.onUnread=n=>{this.chatDot!.hidden=!n;this.chatDot!.textContent=String(Math.min(99,n));};this.call.bar.hidden=true;this.hud.right.append(bar,this.call.bar,this.jukebox.mini,this.chaosBtn);
  this.invitePill.onclick=()=>this.invite();this.hud.left.append(this.invitePill,this.specBar);this.paintChrome();
 }
 private paintChrome(){
  const r=this.net.room;for(const id of ['chat','view','rules'])this.rights[id].hidden=!r;this.invitePill.hidden=!r;this.chaosBtn.hidden=!r?.chaos||r.phase==='lobby';if(r)this.invitePill.innerHTML=icon('link',18)+`<span>Invite</span><em>${esc(r.code)}</em>`;
  this.specBar.hidden=!r?.spectating;if(r?.spectating){const w=this.social.ghostReady(r),key=[r.phase,w>0,r.code].join();if(this.specBar.dataset.k!==key){this.specBar.dataset.k=key;this.specBar.replaceChildren(el('span','',icon('eye',18)+'Watching'));const b=el('button','round ghost',icon('ghost',20));b.title='Haunt the table';b.setAttribute('aria-label','Haunt the table');b.disabled=w>0||r.phase!=='playing';b.onclick=()=>this.net.send({type:'spectatorGhost'});this.specBar.append(b);if(r.phase==='lobby'){const s=el('button','pill small tone-main','<span>Take a seat</span>');s.onclick=()=>this.net.send({type:'takeSeat'});this.specBar.append(s);}}}
 }
 cycle(){const order:Mode[]=this.net.room?.spectating?['seat','table']:['seat','table','first'];this.mode=order[(order.indexOf(this.mode)+1)%order.length];this.sfx.play('whoosh',{gain:.35});this.hud.toast(this.mode==='seat'?'Over the shoulder':this.mode==='table'?'Whole table':'First person');}
 private pickPerson(id:string,ev?:PointerEvent){const r=this.net.room;if(!r)return;const items=this.social.radial(id,r);if(!items.length)return;const p=r.players.find(x=>x.id===id);this.hud.radial(ev?{x:ev.clientX,y:ev.clientY}:()=>this.stage.above(id),items,{title:id===this.net.id?'Express yourself':p?.name});}
 // --- network ------------------------------------------------------------------------
 private listen(){
  const n=this.net;n.on('state',({room,before})=>this.state(room as View,before as View|undefined)).on('left',()=>this.left()).on('offline',()=>this.hud.toast('Connection lost. Reconnecting…','bad')).on('online',()=>{this.jukebox.update(n.room,n.id,true);if(this.code)this.hud.toast('Back online.','good');}).on('replaced',()=>this.hud.toast('This table is open in another tab.','bad'))
  .on('error',m=>{if(!this.jukebox.error(m.message)){this.hud.toast(m.message,'bad');this.sfx.play('wrong',{gain:.4});}this.refresh();}).on('peek',m=>this.social.peek(m.cards,m.expires)).on('musicResults',m=>this.jukebox.resultsMessage(m)).on('musicError',m=>this.jukebox.searchError(m)).on('callRoster',m=>this.call.roster(m.members,m.iceServers)).on('callSignal',m=>this.call.signal(m.from,m.event,m.data))
  .on('gesture',m=>{if(m.kind==='emote')this.doEmote(m.from,m.data?.clip);else if(m.kind==='look'&&Array.isArray(m.data)){const v=this.looks.get(m.from)??new THREE.Vector3();v.set(m.data[0],m.data[1],m.data[2]);this.looks.set(m.from,v);}else this.view?.gesture(m.from,m.kind,m.data);});
  for(const t of ['deepRecapPage','deepCorrection'])n.on(t,m=>(this.view as GameView&{message?:(m:object)=>void})?.message?.(m));
 }
 private left(){const back=this.running?this.code:'';this.running=false;this.code='';this.lastEvent=0;this.hud.clearGame();this.hud.closeSheet();for(const id of this.hud.plateIds())this.hud.plate(id);this.call.clear();this.chat.update(undefined);this.jukebox.update(undefined,this.net.id,true);history.replaceState(null,'',location.pathname);this.paintChrome();this.looks.clear();this.stage.hideHead('');this.home(back);if(this.worldKey!=='forest')this.setWorld('forest');}
 /** Whether this person just walked in, rather than reloading at a table they were already at. */
 private asked=false;
 private state(r:View,before?:View){
  // Mid-game arrivals and reloads skip the farewell of the home-screen regulars.
  const back=r.code!==this.code&&(!this.asked||r.phase!=='lobby');this.running=r.phase==='playing'&&!r.spectating;if(back)this.stage.clear2();
  if(r.code!==this.code){this.code=r.code;this.lastEvent=r.events.at(-1)?.id??0;this.closeHome();this.view?.close();this.viewKey='';this.mode=r.rules.camera==='first'&&!r.spectating?'first':'seat';history.replaceState(null,'','?room='+r.code);this.sfx.play('join');this.won=0;}
  else if(before&&r.players.length>before.players.length)this.sfx.play('join');else if(before&&r.players.length<before.players.length)this.sfx.play('leave');
  if(before&&before.rules.camera!==r.rules.camera&&r.phase==='lobby')this.mode=r.rules.camera==='first'&&!r.spectating?'first':'seat';
  this.setWorld(r.rules.background);this.show(r,back);this.chat.update(r);this.jukebox.update(r,this.net.id,true);this.paintChrome();this.call.update(r,this.net.id);
 }
 private show(r:View,snap=false){
  if(r.phase!=='finished'&&this.podium.open)this.podium.stop(false);const live=r.phase!=='lobby',x=r.rules,key=[this.worldKey,x.game,live?r.gameInstance:'lobby',x.cardLayout,x.poolVariant,x.pongCups,x.rpgMap,x.deepMode,r.players.length>0&&live?'':x.poolVariant].join(':');
  if(key!==this.viewKey){const old=this.view;this.viewKey=key;this.hud.clearGame();this.e.raw=undefined;old?.close();this.wasTurn=false;const v=this.view=makeGame(this.table,x);v.live=live;v.build();this.e.scene.add(v.group);v.group.visible=!this.boxing.open&&!this.wheel&&!this.podium.visible;this.setRoots();if(!live){v.group.scale.setScalar(.01);this.e.tween(520,t=>v.group.scale.setScalar(Math.max(.01,t)),{ease:ease.back});this.sfx.play('whoosh',{gain:.3});}}
  this.reseat(snap);const v=this.view!;if(live&&this.settledFor!==r.gameInstance){this.settledFor=r.gameInstance;this.stage.settle();}
  for(const ev of r.events)if(ev.id>this.lastEvent){this.lastEvent=ev.id;if(live)v.event(ev);this.social.event(ev,r);this.common(ev,r);}
  if(live)v.sync(r,r);if(r.phase==='lobby')this.lobby(r);else if(r.phase==='finished')this.finish(r);this.boxing.sync(r);this.social.sync(r);this.plates(r);
  const mine=r.phase==='playing'&&r.players[r.turn]?.id===this.net.id&&!r.spectating&&v.isTurn(r.players[r.turn]);if(mine&&!this.wasTurn&&r.players.length>1){this.sfx.play('turn');if(document.hidden)document.title='Your turn · House Rules';}if(!mine)document.title='House Rules';this.wasTurn=mine;
 }
 private common(ev:GameEvent,r:View){if(ev.kind==='win'&&r.phase==='finished')this.e.after(1500+(this.view?.winding()??0),()=>this.celebrate(r));if(ev.kind==='puzzleUnsolved'&&r.phase==='finished'){this.hud.banner('Nobody found it',{sub:'Nobody wins this one',ms:3000,low:true});this.sfx.play('lose');}}
 private celebrate(r:View){
  if(this.won===r.gameInstance||this.net.room?.phase!=='finished'||this.net.room.gameInstance!==r.gameInstance)return;this.won=r.gameInstance;const {winners}=standings(r),mine=winners.some(p=>p.id===this.net.id);
  this.hud.banner(r.winner?`${mine&&winners.length===1?'You':r.winner} ${/ \+ |&|Werewolves/.test(r.winner)||mine&&winners.length===1?'win':'wins'}!`:'Game over',{tone:mine||r.spectating?'warm':'main',ms:3400,low:true});this.sfx.play(mine||r.spectating?'win':'lose');this.podium.start(r);this.finish(this.net.room);
 }
 private lobby(r:View){
  const g=lineup(r),wait=holdup(r),away=r.players.filter(p=>!p.connected),host=r.host===this.net.id,me=r.players.find(p=>p.id===this.net.id),n=r.players.length,ready=r.players.filter(p=>p.ready||p.id===r.host).length,send=(type:string,x:object={})=>this.net.send({type,...x});if(this.wheel)return;
  this.hud.status({title:g.name,sub:n===1&&(wait||g.players!=='1 player')?`${g.players}. Invite your friends.`:wait??(host?`${ready} of ${n} ready · ${g.players}`:`${n} at the table · ${g.players}`)});
  this.hud.actions(r.spectating?[]:host?[{id:'games',label:'Games',icon:'grid',key:'g',onClick:()=>this.shelf()},{id:'place',label:backgrounds[r.rules.background],icon:'map',key:'l',onClick:()=>this.places()},{id:'rules',label:'Rules',icon:'tune',key:'r',onClick:()=>this.rights.rules.click()},...(this.view?.lobby()??[]),...(away.length?[{id:'without',label:away.length>1?'Go on without them':`Go on without ${away[0].name}`,icon:'close',onClick:()=>{for(const p of away)send('kick',{target:p.id});}}]:[]),{id:'start',label:'Start',icon:'play',tone:'main',key:'Enter',disabled:!!wait,onClick:()=>send('start',{rules:r.rules})}]:[{id:'suggest',label:'Suggest a game',icon:'grid',key:'g',onClick:()=>this.suggest()},...(this.view?.lobby()??[]),{id:'ready',label:me?.ready?'Ready':'I’m ready',icon:'check',tone:me?.ready?'good':'main',key:'Enter',onClick:()=>{send('ready');if(!me?.ready)this.emote('cheer');}}]);
  this.hud.tray(this.ideas.update(r));if(!host)this.hud.hint(r.spectating?undefined:'Suggest a game you would like. The host picks and starts it');
 }
 private setRules(change:Partial<Rules>){const r=this.net.room;if(!r)return;try{const next=validateRules({...r.rules,...change} as Rules);this.net.send({type:'rules',rules:next});}catch(e){this.hud.toast((e as Error).message,'bad');}}
 private shelf(){const r=this.net.room;if(!r)return;openShelf(this.hud,this.e,r.rules.game,g=>makeGame(this.table,{...defaults,game:g}),g=>this.setRules({game:g}),()=>this.spinWheel());}
 private ideas=new IdeaCard({me:()=>this.net.id,photo:g=>photograph(this.e,()=>makeGame(this.table,{...defaults,game:g}),g),send:(type,x)=>this.net.send({type,...x})});
 /** Guests browse the same shelf, and ask instead of choosing. */
 private suggest(){const r=this.net.room;if(!r)return;openShelf(this.hud,this.e,r.rules.game,g=>makeGame(this.table,{...defaults,game:g}),g=>this.net.send({type:'idea',game:g}));}
 private places(){const r=this.net.room;if(!r)return;const look:Record<string,[string,string]>={garage:['#c98a4b','boot'],forest:['#5fa36a','tent'],speakeasy:['#a2556b','music'],beach:['#4fb6d8','sun'],rooftop:['#7a6bd0','moon'],space:['#3b4a8f','spark'],dungeon:['#8a6a52','skull']};this.hud.radial(()=>new THREE.Vector3(0,1,0),Object.entries(backgrounds).map(([k,t])=>({label:t,icon:look[k]?.[1]??'map',color:look[k]?.[0],tone:'plain' as const,disabled:k===r.rules.background,onClick:()=>this.setRules({background:k as Rules['background']})})),{title:'Where are we playing?',radius:165});}
 private spinWheel(){
  if(this.wheel||!this.net.room)return;this.hud.clearGame();const w=this.wheel=new PrizeWheel(this.e,this.sfx);w.position.z=-.2;this.e.scene.add(w);if(this.view)this.view.group.visible=false;w.roll(true);this.setRoots();this.hud.status({title:'Let the wheel decide',sub:'Every game has the same chance'});this.stage.gazeAll(()=>new THREE.Vector3(0,1.75,0));
  this.e.after(750,()=>w.spin(g=>{const m=games[g];this.sfx.play('win');this.fx.confetti([0,2.4,.4],90);this.hud.banner(m.name,{sub:`${m.players} players`,tone:'warm',ms:2100});for(const a of this.stage.actors.values())void a.char.play('cheer');this.e.after(2000,()=>{w.roll(false);this.wheel=undefined;this.stage.gazeAll(undefined);if(this.view)this.view.group.visible=true;const r=this.net.room;if(r?.phase==='lobby'){if(g===r.rules.game)this.show(r);else this.setRules({game:g});}this.setRoots();});}));
 }
 private finish(r:View){
  const host=r.host===this.net.id;if(!r.events.some(e=>e.kind==='win'))this.won=r.gameInstance;this.hud.tray();this.hud.status({title:r.winner?`${r.winner} won`:r.endReason==='tableFlip'?'The table was flipped':r.endReason==='unsolved'?'Nobody found it':r.endReason==='draw'?'It’s a draw':'Game stopped',sub:r.chess?.result?chessEnds[r.chess.result.kind]:r.winner?runnersUp(r):'Nobody wins this one'});const flip:ActionButton[]=r.winner&&this.won===r.gameInstance?[{id:'look',label:this.podium.open?'Back to the table':'To the podium',icon:this.podium.open?'eye':'crown',onClick:()=>{if(this.podium.open)this.podium.stop();else this.podium.start(r);this.finish(r);}}]:[];
  this.hud.actions(host?[{id:'again',label:'Play again',icon:'undo',tone:'main',key:'Enter',onClick:()=>this.net.send({type:'restart'})},{id:'back',label:'Pick another game',icon:'grid',onClick:()=>this.net.send({type:'lobby'})},...flip]:flip);this.hud.hint(host?undefined:'Waiting for the host');(this.view as GameView&{finished?:(r:View)=>void})?.finished?.(r);
 }
 private plates(r:View){const seen=new Set<string>();for(const p of r.players){seen.add(p.id);const v=this.view,play=r.phase==='playing',lobby=r.phase==='lobby';this.hud.plate(p.id,{name:p.name,color:v?.pieceColor(p)??p.color,host:r.host===p.id&&lobby,ready:lobby&&p.ready&&p.id!==r.host,offline:!p.connected,turn:play&&!!v?.isTurn(p),badge:r.phase!=='lobby'?v?.badge(p)?.replace(/^(-?1) pts\b/,'$1 pt'):undefined,mark:r.phase!=='lobby'?v?.mark(p):undefined});}for(const id of this.hud.plateIds())if(!seen.has(id))this.hud.plate(id);}
 // --- every frame --------------------------------------------------------------------
 private camera():[string,Shot]{
  const t=this.e.time;if(this.boxing.open)return['ring',this.boxing.shot()];if(this.podium.visible)return['podium',this.podium.shot()];if(this.wheel)return['wheel',{pos:[0,2,4.9],look:[0,1.62,0],fov:42}];const r=this.net.room;
  if(!r){const a=.35+Math.sin(t*.045)*.5,R=4.5,side=this.e.portrait?0:-1.15;return['home',{pos:[Math.sin(a)*R,2.05,Math.cos(a)*R],look:[Math.cos(a)*side,this.e.portrait?1.35:.92,-Math.sin(a)*side],fov:40,k:1.6}];}
  if(r.phase==='lobby')return['lobby',{pos:[0,2.55,4.5],look:[0,.82,0],fov:41}];const v=this.view!;
  if(this.mode==='first'&&!r.spectating){const s=this.stage.spot(this.net.id);if(s){const y=s.at[1]+(s.pose==='sit'?1.27:1.5),f=[Math.sin(s.yaw),Math.cos(s.yaw)];return['first'+v.camKey,{pos:[s.at[0]+f[0]*.06,y,s.at[2]+f[1]*.06],look:[s.at[0]+f[0]*1.3,s.pose==='sit'?.74:y-.12,s.at[2]+f[1]*1.3],fov:62,free:.35}];}}
  return this.mode==='table'?['wide'+v.camKey,v.wide()]:['seat'+v.camKey,v.shot()];
 }
 private frame(dt:number,t:number){
  this.world.frame(dt,t);if(this.view)this.view.frame(dt,t);const own=(this.view as {fans?:Map<string,THREE.Object3D>}|undefined)?.fans?.get?.(this.net.id);if(own)own.visible=!this.lastCam.startsWith('first');if(this.boxing.visible)this.boxing.cards(false);if(this.podium.visible){this.boxing.cards(false,true);this.podium.frame(dt);}const [key,shot]=this.camera(),cut=key==='ring'||key==='podium'||this.lastCam==='ring'||this.lastCam==='podium';this.e.look(key,shot,cut&&key!==this.lastCam);this.lastCam=key;const r=this.net.room;this.stage.hideHead(key.startsWith('first')?this.net.id:'');const g=this.e.grade.uniforms;g.uDark.value=this.fade;g.uNight.value=this.social.dark;if(this.social.dark>.01){const c=this.e.camera,head=this.stage.above(r?.chaos?.blackoutPlayer??'',spot);g.uAspect.value=c.aspect;if(head){head.y-=.35;head.project(c);(g.uSpot.value as THREE.Vector3).lerp(spot.set(Math.max(.16,Math.min(.84,head.x/2+.5)),Math.max(.42,Math.min(.82,head.y/2+.5)),.27),Math.min(1,dt*6));}}
  if(r)this.hud.hidePlate(this.net.id,r.phase!=='lobby'&&!this.boxing.open&&!this.podium.visible);
  // People look where they are pointing, on everyone's screen.
  if(r&&Math.abs(this.e.pointer.x)<=1&&!key.startsWith('first')){const p=this.e.onPlane(.8);if(p){if(p.length()>2.6)p.setLength(2.6);const mine=this.looks.get(this.net.id)??new THREE.Vector3();mine.lerp(p,Math.min(1,dt*8));this.looks.set(this.net.id,mine);if(t-this.lookAt>.4&&p.distanceTo(this.lookSent)>.25){this.lookAt=t;this.lookSent.copy(p);this.net.gesture('look',[+p.x.toFixed(2),+p.y.toFixed(2),+p.z.toFixed(2)]);}}}
  for(const [id,v] of this.looks){const c=this.stage.char(id);if(c&&(!c.gaze||c.userData.looking)){c.gaze=v;c.userData.looking=true;}}
  if(!r&&Math.random()<dt*.28){const list=[...this.stage.actors.values()];if(list.length){const c=list[Math.floor(Math.random()*list.length)].char;void c.play((['laugh','think','peek','nodAlong','lookAround','scratch','placeCard'] as const)[Math.floor(Math.random()*7)]);}}
  if(r&&this.jukebox.playing&&Math.random()<dt*.12){const list=[...this.stage.actors.values()];if(list.length)void list[Math.floor(Math.random()*list.length)].char.play('nodAlong');}
 }
}
const spot=new THREE.Vector3();
const app=new App();
if((import.meta as ImportMeta&{env?:{DEV?:boolean}}).env?.DEV)(window as unknown as {app:App}).app=app;
