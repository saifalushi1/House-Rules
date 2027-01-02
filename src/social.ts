import {chessTime,clockText} from '../shared/chess';
import {JACK_HOME} from '../shared/jackaroo';
import * as THREE from 'three';
import {games,type Card,type GameEvent,type View} from '../shared/types';
import {canRetaliate} from '../shared/aftermath';
import {GHOST_COOLDOWN,TOMATO_COOLDOWN} from '../shared/spectators';
import {CardMesh} from './core/cards';
import {ball,blob,cone,cyl,ease,glow,model,part,rng,tube} from './core/kit';
import {Die} from './core/props';
import {emotes} from './core/clips';
import {el,esc,type RadialItem} from './ui/hud';
import {icon} from './ui/icons';
import type {App} from './main';

/** Everything that happens between people whatever the game: peeks, slaps, duels, tomatoes and house chaos. */
export class Social{
 dark=0;private bomb=new THREE.Group();private fuse?:THREE.Object3D;private bombAt=new THREE.Vector3(0,-9,0);private ghost?:THREE.Object3D;private tickAt=0;private tray=new THREE.Group();
 constructor(private app:App){
  this.bomb.add(model(b=>{b.add(ball(.075,2),'#2a2e3c',{kind:'gloss'});b.add(cyl(.024,.028,.03,10),'#4a5064',{at:[0,.08,0],kind:'metal'});b.add(tube([[0,.09,0],[.015,.125,0],[.045,.145,.01]],.006,5,8),'#d9c39a');}));this.fuse=part(ball(.014,1),glow('#ffb14a',4),{at:[.045,.147,.01],kind:'glow'});this.bomb.add(this.fuse);this.bomb.visible=false;app.e.scene.add(this.bomb);app.e.camera.add(this.tray);app.e.onFrame((dt,t)=>this.frame(dt,t));
 }
 // --- per state ------------------------------------------------------------------
 sync(r:View){
  const {app}=this,me=r.players.find(p=>p.id===app.net.id),now=app.net.now(),c=r.chaos;this.bomb.visible=!!c?.hot&&r.phase==='playing';
  const box=app.boxing.overlay(r);let over=box;
  const catcher=me&&me.catchUntil>now?r.players.find(p=>p.peekTarget===me.id&&p.peekingUntil>now&&!p.peekRevealed):undefined;
  if(catcher)over={status:{title:`${catcher.name} is reading your cards!`,tone:'bad',ends:me!.catchUntil,total:1},actions:[{id:'slap',label:'Slap!',icon:'hand',tone:'bad',key:' ',onClick:()=>app.net.send({type:'catch',target:catcher.id})}]};
  else if(c?.vote){const v=c.vote,voted=v.yes.includes(app.net.id)||v.no.includes(app.net.id)||!me;over={status:{title:`${app.name(v.requester)} ${v.requester===app.net.id?'want':'wants'} to rewind the last move`,sub:`${v.yes.length} of ${Math.floor(v.voters.length/2)+1} votes needed`,ends:v.ends,total:15,tone:'warm'},actions:voted?[]:[{id:'yes',label:'Rewind it',icon:'rewind',tone:'main',onClick:()=>app.net.send({type:'chaosVote',yes:true})},{id:'no',label:'Keep it',icon:'close',onClick:()=>app.net.send({type:'chaosVote',yes:false})}]};}
  else if(me&&c?.dares?.[me.id])over={status:{title:c.dares[me.id],sub:'Your dare. The table is waiting.',tone:'warm'},actions:[{id:'dare',label:'Done it',icon:'check',tone:'good',onClick:()=>app.net.send({type:'chaosCompleteDare'})}]};
  else if(r.raid?.phase==='offer'){const o=r.raid,mine=o.to===app.net.id;over={status:{title:mine?`${app.name(o.from)} challenges you`:`${app.name(o.from)} challenged ${app.name(o.to).replace('You','you')}`,sub:`Winner takes ${o.stake==='hand'?'the other hand':o.stake==='cash'?'the money':'the points'}`,ends:o.ends,total:15,tone:mine?'bad':'plain'},actions:mine?[{id:'go',label:'Step in the ring',icon:'glove',tone:'bad',onClick:()=>app.net.send({type:'raidAccept'})},{id:'nah',label:'Walk away',icon:'close',onClick:()=>app.net.send({type:'raidDecline'})}]:[]};}
  else if(r.clash){const k=r.clash,mine=k.acePlayer===app.net.id;over={status:{title:mine?`${app.name(k.trumpPlayer)} trumped your ace`:`${app.name(k.trumpPlayer)} trumped ${app.name(k.acePlayer).replace('You','your')}${k.acePlayer===app.net.id?'':'’s'} ace`,sub:mine?'Let it go, or fight for it?':undefined,ends:k.expires,total:r.rules.challengeSeconds,tone:mine?'bad':'plain'},actions:mine?[{id:'box',label:'Box for it',icon:'glove',tone:'bad',onClick:()=>app.net.send({type:'box'})},{id:'let',label:'Let it go',icon:'pass',onClick:()=>app.net.send({type:'allowTrump'})}]:[]};}
  app.hud.overlay(over);
 }
 // --- people ----------------------------------------------------------------------
 /** Mirrors when the server accepts a challenge, so the button never disappoints. */
 private clear(r:View){return(r.rules.game!=='poker'||r.poker?.street==='handEnd')&&(r.rules.game!=='blackjack'||r.blackjack?.phase==='result')&&!r.players.some(p=>p.peekTarget&&p.catchUntil>this.app.net.now())&&!r.lastPlay&&!r.clash&&!r.duel&&!r.pendingLife&&!r.trick.length&&r.busyUntil<=this.app.net.now()&&!r.chaos?.vote&&!r.chaos?.dares?.[this.app.net.id]&&!r.darts?.aimLock&&!r.pong?.aimLock;}
 radial(id:string,r?:View):RadialItem[]{
  const {app}=this,me=r?.players.find(p=>p.id===app.net.id),p=r?.players.find(x=>x.id===id),send=(type:string,extra:object={})=>()=>app.net.send({type,target:id,...extra}),out:RadialItem[]=[],now=app.net.now();
  if(id===app.net.id)return emotes.map(m=>({label:m.label,icon:m.icon,onClick:()=>app.emote(m.clip)}));
  if(!r||!p)return out;
  if(r.spectating){const s=r.spectators?.find(x=>x.id===app.net.id),w=Math.ceil(((s?.tomatoAt??0)+TOMATO_COOLDOWN-now)/1000);out.push({label:'Tomato',icon:'tomato',tone:'bad',disabled:w>0||r.phase!=='playing',note:w>0?w+'s':undefined,onClick:send('spectatorTomato')});return out;}
  if(r.phase==='playing'){
   out.push(...(app.view?.radial(id)??[]));
   const cardGame=['bluff','tarneeb','cards','poker','jackaroo'].includes(r.rules.game)&&!r.solitaire;
   if(r.rules.allowPeeking&&cardGame&&me&&p.handCount){const blocked=r.bluffPlays<me.peekBlockedUntil;out.push({label:'Peek',icon:'eye',disabled:blocked,note:blocked?`${me.peekBlockedUntil-r.bluffPlays} plays`:undefined,onClick:()=>{send('peek')();void app.stage.char(app.net.id)?.play('peek');}});}
   if(r.rules.catchPeeking&&me&&me.catchUntil>now&&p.peekTarget===me.id)out.unshift({label:'Slap',icon:'hand',tone:'bad',onClick:send('catch')});
   if(r.rules.chaosRaid&&me&&!r.raid){const free=this.clear(r);out.push({label:'Challenge',icon:'glove',note:free?'Winner takes it':'When the table is clear',disabled:!free,onClick:send('raidOffer')});}
   if(r.rules.chaosBanned&&r.host===app.net.id)out.push({label:'Said the word',icon:'chat',note:r.chaos?.word,onClick:send('chaosReportWord')});
  }
  if(r.phase==='finished'&&canRetaliate(r,app.net.id))out.push({label:'Paintball',icon:'target',tone:'bad',onClick:send('soreLoserShot')});
  if(r.host===app.net.id&&r.phase==='lobby')out.push({label:'Remove',icon:'close',onClick:async()=>{if(await app.hud.confirm(`Remove ${p.name}?`,'They can join again with the code.','Remove'))app.net.send({type:'kick',target:id});}});
  if(!out.length)for(const m of emotes.slice(0,4))out.push({label:m.label,icon:m.icon,onClick:()=>app.emote(m.clip)});return out;
 }
 // --- moments ----------------------------------------------------------------------
 event(e:GameEvent,r:View){
  const {app}=this,{stage,fx,sfx,hud}=app,A=stage.char(e.actor),T=stage.char(e.target),d=e.data as any,nm=(id?:string)=>app.name(id);app.boxing.event(e);
  switch(e.kind){
   case'peek':if(T&&A){A.gaze=()=>T.top(new THREE.Vector3()).setY(.95);void A.play('peek');app.e.after(4200,()=>{A.gaze=undefined;});if(e.target===app.net.id)sfx.play('gasp');}return;
   case'slap':if(A&&T){void A.play('throwOver');app.e.after(240,()=>{void T.play('hit');sfx.play('punch');app.e.shake(.08);const p=T.top(new THREE.Vector3());p.y-=.28;fx.burst(p,{n:20,color:['#ffd66b','#ffffff','#ff8f7a'],speed:1.6,up:.9,size:.02,life:.6,glow:1.8});hud.say(e.target!,d.reason==='peek'?'Ow! Fine, I looked.':'Ow!');});if(d.reason==='peek'){const pen=r.rules.penalty.trim();hud.banner('Caught peeking!',{tone:'bad',sub:pen?`${nm(e.target)}: ${pen}`:undefined,ms:2400});}}return;
   case'clash':sfx.play('gasp');return;case'clashPass':return;
   case'duelEnd':case'raidEnd':{const w=e.actor;if(w){hud.banner(`${nm(w)} ${w===app.net.id?'win':'wins'} the fight`,{sub:d.text,tone:'good'});void stage.char(w)?.play('flex');}else hud.banner('A draw',{sub:'Stakes stay put'});sfx.play('bell');return;}
   case'raidDecline':hud.toast(`${nm(e.actor)} walked away from the fight.`);return;
   case'spectatorTomato':if(T){const from=app.e.camera.position.clone().add(new THREE.Vector3((d.seat%5-2)*.5,.2,0)),to=T.top(new THREE.Vector3());to.y-=.2;const t=part(blob(.05,1,.08,3),'#dc3b36',{kind:'gloss'});fx.toss(t,from,to,620,.7,()=>{t.removeFromParent();sfx.play('splat');fx.splash(to,'#e2453d',34);void T.play('hit');app.stain(e.target!,'#d93a34');});sfx.play('whoosh');hud.toast(`${d.name} throws a tomato!`);}return;
   case'spectatorGhost':this.boo(d.dance,d.text);return;
   case'soreLoserShot':if(A&&T){void A.play('throwOver');const from=A.hand('r'),to=T.top(new THREE.Vector3());to.y-=.35;for(let i=0;i<5;i++)app.e.after(i*110,()=>{sfx.play('pop');const c=['#ff5d8f','#56c7ff','#ffd24a','#7bdc6a','#b27bff'][i],p=part(ball(.026,1),c,{kind:'gloss'}),aim=to.clone().add(new THREE.Vector3((i%3-1)*.09,(i%2)*.12,0));fx.toss(p,from,aim,260,.12,()=>{p.removeFromParent();sfx.play('splat',{gain:.6});fx.splash(aim,c,16);app.stain(e.target!,c);});});void T.play('hit');}return;
   case'rooftopJump':if(A)void app.jumpOff(e.actor!);return;
   case'idea':{const g=games[d.game as keyof typeof games];if(A&&g){void A.play('wave');hud.say(e.actor!,`${g.name}, anyone?`,{ms:3000});sfx.play('pop');}return;}
   case'ideaAnswer':{const g=games[d.game as keyof typeof games];if(!A||!g)return;void A.play(d.yes?'yes':'waveOff');hud.say(e.actor!,d.yes?`Yes! ${g.name} it is.`:'Not now.',{ms:2400});if(d.yes){void T?.play('cheer');sfx.play('correct',{gain:.5});}else sfx.play('pop',{gain:.6});return;}
   case'win':return;
  }
  if(e.kind.startsWith('chaos'))this.chaos(e.kind.slice(5),e,r);
 }
 private chaos(kind:string,e:GameEvent,_r:View){
  const {app}=this,{hud,sfx,fx,stage}=app,d=e.data as any,text=typeof d.text==='string'?d.text:'',who=e.actor?app.name(e.actor):'';
  switch(kind){
   case'Boom':{const p=(stage.above(e.actor??'')??this.bombAt).clone();sfx.play('explode');app.e.shake(.2);fx.burst(p,{n:60,color:['#ffcf5e','#ff7a3c','#5a5560'],speed:2.6,up:1.2,size:.045,life:1.1,gravity:1,glow:2});fx.puff(p,'#6a6570',20);void stage.char(e.actor)?.play('collapse');app.stain(e.actor!,'#3a3540');hud.banner('Boom!',{sub:`${who} held the potato too long`,tone:'bad'});return;}
   case'Hot':sfx.play('fuse',{gain:.35});return;
   case'Flip':sfx.play('slam');app.e.shake(.3);app.flipTable();void stage.char(e.actor)?.play('angry');hud.banner('Table flip!',{sub:'Nobody wins',tone:'bad',ms:2600});return;
   case'Blackout':sfx.play('night');hud.banner('Lights out',{tone:'plain',ms:1400});return;
   case'Cyclone':{sfx.play('whoosh');const r=rng(e.id),way=d.right?1:-1;for(let i=0;i<18;i++){const a=i*.8*way;app.e.after(i*55,()=>fx.burst([Math.sin(a)*1.2,.85+r()*.5,Math.cos(a)*1.2],{n:10,color:['#ffffff','#cfe6ff'],speed:.9,up:.7,size:.018,life:.8,gravity:-.4}));}hud.banner('Cyclone!',{sub:text||(d.cards?`Hands blow to the ${d.right?'right':'left'}`:`Everything shifts ${d.right?'right':'left'}`),tone:'warm'});return;}
   case'Seats':sfx.play('whoosh');hud.banner('Everyone swap!',{sub:'New seats, new turn order',tone:'warm'});return;
   case'Die':{const die=new Die(12,.17,'#7a4bd0','#ffffff'),from=new THREE.Vector3(1.1,1.7,1.4),to=new THREE.Vector3(.35,.8,.35);app.e.scene.add(die);die.roll(app.e,from,to,Number(d.face)||1,{ms:1300,bounce:()=>sfx.play('dice'),done:()=>app.e.after(1800,()=>{app.e.tween(300,t=>die.scale.setScalar(Math.max(.01,1-t)),{done:()=>die.removeFromParent()});})});app.e.after(1350,()=>hud.banner(text||'Chaos die',{sub:'This round’s house twist',tone:'warm',ms:2100}));return;}
   case'Coin':{sfx.play('coin');const c=part(cyl(.07,.07,.012,20),'#ffd25a',{kind:'metal'}),p=(stage.above(e.actor??'')??new THREE.Vector3(0,1.6,0)).clone();app.e.scene.add(c);app.e.tween(1100,t=>{c.position.copy(p).setY(p.y+Math.sin(t*Math.PI)*.55);c.rotation.x=t*Math.PI*10;},{ease:ease.linear,done:()=>{c.removeFromParent();fx.text(d.won?'Double!':'Nothing!',p,{color:d.won?'#9df5b4':'#ff9d98',size:.15});}});return;}
   case'Robin':{const a=stage.above(e.actor??''),b=stage.above(e.target??'');if(a&&b){const c=part(cyl(.05,.05,.012,18),'#ffd25a',{kind:'metal'});fx.toss(c,a.clone(),b.clone(),700,.5,()=>{c.removeFromParent();sfx.play('coin');});}return;}
   case'Dare':sfx.play('reveal');hud.banner('Dare!',{sub:`${who}: ${text}`,tone:'warm',ms:3200});return;
   case'DareDone':sfx.play('correct');void stage.char(e.actor)?.play('flex');return;
   case'Penalty':sfx.play('wrong');if(e.actor){const p=stage.above(e.actor);if(p)fx.text(text||'Penalty',p.clone(),{color:'#ff9d98',size:.13});}return;
   case'Offender':sfx.play('gong');hud.banner('Banned word!',{sub:`${who} said “${d.word}”`,tone:'bad',ms:2600});return;
   case'Shield':sfx.play('magic');if(e.actor){const p=stage.above(e.actor);if(p)fx.text('Shielded',p.clone(),{color:'#bfe3ff',size:.13});}return;
   case'Warp':sfx.play('reveal');hud.banner('Rewound',{sub:text,tone:'warm'});return;
   case'Vote':sfx.play('bell');return;case'VoteEnd':hud.toast(text);return;case'Word':hud.toast('A new banned word is sealed.');return;
  }
 }
 /** Four seconds with somebody else's cards, held up right in front of you. */
 peek(cards:Card[],expires:number){
  const ms=Math.max(500,expires-this.app.net.now());this.tray.clear();cards.forEach((c,i)=>{const m=new CardMesh(c,true),x=(i-(cards.length-1)/2);m.position.set(x*.16,.02-Math.abs(x)*.012,-.86);m.rotation.z=-x*.09;m.renderOrder=30;this.tray.add(m);this.app.e.tween(300,t=>{m.position.y=-.4+(t*.42)-Math.abs(x)*.012;},{delay:i*70,ease:ease.back});});this.app.sfx.play('flip');this.app.hud.toast('Quick, remember these.');this.app.e.after(ms,()=>{const kids=[...this.tray.children];this.app.e.tween(220,t=>kids.forEach(k=>k.position.y=.02-t*.6),{done:()=>kids.forEach(k=>k.removeFromParent())});});
 }
 private boo(dance:string,text:string){
  this.ghost?.removeFromParent();const g=this.ghost=new THREE.Group(),m=new THREE.MeshBasicMaterial({color:glow('#dff3ff',1.25),transparent:true,opacity:.62,depthWrite:false}),body=new THREE.Mesh(new THREE.LatheGeometry([[0,.62],[.12,.6],[.2,.5],[.22,.32],[.25,.12],[.27,0]].map(p=>new THREE.Vector2(...p as [number,number])),14),m);g.add(body);const eye=new THREE.MeshBasicMaterial({color:'#2a3350'});for(const s of[-1,1]){const e=new THREE.Mesh(ball(.028,1),eye);e.scale.y=1.4;e.position.set(s*.07,.45,.185);g.add(e);const arm=new THREE.Mesh(cone(.05,.2,7),m);arm.position.set(s*.25,.34,.03);arm.rotation.z=s*-1.9;arm.name='arm'+s;g.add(arm);}
  const {app}=this;app.e.scene.add(g);app.sfx.play('ghost');app.hud.toast(text);const start=app.e.time,aim=new THREE.Vector3(),right=new THREE.Vector3(),off=app.e.onFrame((_,t)=>{const u=t-start,b=u*Math.PI*2*1.9,fade=Math.min(1,u*2,(6-u)*2);m.opacity=.62*Math.max(0,fade);// It drifts across the view from side to side, so it haunts every game without sitting on the board.
   const cam=app.e.camera,side=Math.cos(u*Math.PI/3)*1.02*Math.min(1,cam.aspect);cam.getWorldDirection(aim);right.set(-aim.z,0,aim.x).normalize();g.position.copy(cam.position).addScaledVector(aim,3.1).addScaledVector(right,side);g.position.y+=-.3+Math.abs(Math.sin(b/2))*.1;const yaw=Math.atan2(cam.position.x-g.position.x,cam.position.z-g.position.z);g.scale.setScalar(.85);if(dance==='twerk'){g.rotation.set(.5,yaw+Math.PI+Math.sin(u)*.3,0);body.rotation.x=Math.sin(b*2)*.17;}else{g.rotation.set(0,dance==='disco'?u*4:yaw+Math.sin(b/2)*.5,Math.sin(b/2)*.22);}if(u>6){off();g.removeFromParent();}});
 }
 private frame(dt:number,t:number){
  const r=this.app.net.room,h=r?.chaos?.hot,now=this.app.net.now(),dark=r?.phase==='playing'&&(r.chaos?.blackoutUntil??0)>now?.82:0;this.dark+=(dark-this.dark)*Math.min(1,dt*5);
  if(h&&this.bomb.visible){const p=this.app.stage.above(h.player);if(p){this.bombAt.lerp(p.setY(p.y+.2),Math.min(1,dt*6));this.bomb.position.copy(this.bombAt);const left=Math.max(0,(h.ends-now)/1000),urgent=left<5;this.bomb.scale.setScalar(1+(urgent?Math.abs(Math.sin(t*12))*.2:Math.sin(t*3)*.03));this.bomb.rotation.set(Math.sin(t*2)*.15,t*.7,0);if(this.fuse)this.fuse.scale.setScalar(.8+Math.random()*.8);if(Math.random()<.4)this.app.fx.burst(this.fuse!.getWorldPosition(new THREE.Vector3()),{n:1,color:'#ffc46a',speed:.35,up:.4,size:.008,life:.35,glow:3});if(t-this.tickAt>(urgent?.35:1)){this.tickAt=t;this.app.sfx.play(urgent?'fuse':'tick',{gain:.4});}}}
 }
 /** The chaos desk: everything the house rules are currently doing to you. */
 desk(r:View){
  const {app}=this,c=r.chaos;if(!c)return;const body=app.hud.sheet('chaos',{title:'Chaos',icon:'swirl'});if(!body)return;const nm=(id:string)=>r.players.find(p=>p.id===id)?.name??'';const row=(a:string,b:string)=>body.append(el('div','setting',`<div><strong>${esc(a)}</strong></div><div class="val">${b}</div>`));
  if(c.modifier)row('Chaos die',`${c.modifier.face} · ${esc(c.modifier.name)}`);if(c.hot)row('Hot potato',esc(nm(c.hot.player)));row('Turn order',c.order.map(id=>esc(nm(id))).join(' → ')+(c.reversed?' (reversed)':''));body.append(el('h3','','Standings'));for(const line of standings(r))row(line[0],esc(line[1]));
  if(r.rules.chaosBanned)row('Banned word',r.host===app.net.id?esc(c.word??''):'Only the host can see it');if(c.lastDare)row('Last dare',esc(nm(c.lastDare.player)+': '+c.lastDare.text));
  const acts=el('div','row left');const add=(label:string,ic:string,tone:string,off:boolean,go:()=>void)=>{const b=el('button','pill small tone-'+tone,icon(ic,18)+`<span>${esc(label)}</span>`);b.disabled=off;b.onclick=()=>{go();app.hud.closeSheet('chaos');};acts.append(b);};
  if(!r.spectating){if(r.rules.chaosTableFlip)add(c.flipUsed?'Table already flipped':'Flip the table','flip','bad',c.flipUsed||r.phase!=='playing'||!!c.vote,()=>app.net.send({type:'chaosFlip'}));if(r.rules.chaosWarp)add('Vote to rewind the last move','rewind','warm',!c.canUndo||!!c.vote||app.net.now()>c.undoUntil||r.pool?.phase==='rolling',()=>app.net.send({type:'chaosRequestWarp'}));}body.append(acts);
 }
 ghostReady(r:View){const s=r.spectators?.find(x=>x.id===this.app.net.id);return Math.max(0,Math.ceil(((s?.ghostAt??0)+GHOST_COOLDOWN-this.app.net.now())/1000));}
}
export function standings(r:View):[string,string][]{
 if(r.pool)return r.players.map((p,i)=>[p.name,`${r.pool!.wins[p.id]??0} racks`+(r.pool!.variant==='cutthroat'?` · ${r.pool!.balls.filter(b=>!b.down&&b.n>=i*5+1&&b.n<=i*5+5).length} balls alive`:'')]);
 if(r.chess)return r.players.map(p=>{const s=r.chess!,left=chessTime(s,p.id,Date.now());return[p.name+(p.id===s.white?' · White':' · Black'),(p.score>0?`${p.score} up`:p.score<0?`${-p.score} down`:'Even')+(left===undefined?'':` · ${clockText(left)}`)] as [string,string];});
 if(r.jackaroo)return[0,1].map(t=>['Team '+(t+1),r.jackaroo!.marbles.filter(m=>r.players.findIndex(p=>p.id===m.owner)%2===t&&m.pos>=JACK_HOME).length+' of 8 home']);
 if(r.rules.game==='tarneeb')return r.teamScores.map((n,i)=>['Team '+(i+1),n+' points']);if(r.rules.game==='charades')return r.charadeScores.map((n,i)=>['Pair '+(i+1),n+' points']);if(r.pong)return r.pong.cups.map((c,i)=>['Team '+(i+1),c.filter(Boolean).length+' cups left']);
 return r.players.map(p=>[p.name,r.deep?.mode==='puffer'?(r.deep.lives[p.id]?r.deep.lives[p.id]+' lives':'Out'):r.darts?r.darts.remaining[p.id]+' to go':r.werewolf?r.werewolf.alive.includes(p.id)?'Alive':'Out':['poker','blackjack','property','life'].includes(r.rules.game)?'$'+p.cash.toLocaleString():r.rpg?(r.rpg.characters.find(c=>c.owner===p.id)?.xp||0)+' XP':['bluff','cards'].includes(r.rules.game)?p.handCount+' cards':p.score+' points']);
}
