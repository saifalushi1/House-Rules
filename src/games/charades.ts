import * as THREE from 'three';
import {charadeCategories,charadePair,charadeTeamMembers} from '../../shared/charades';
import type {GameEvent,PublicPlayer,View} from '../../shared/types';
import type {Clip} from '../core/character';
import type {ClipName} from '../core/clips';
import {canvas,clamp,ease,extrude,FONT,wrap} from '../core/kit';
import {el,esc} from '../ui/hud';
import {icon} from '../ui/icons';
import type {ActionButton,RadialItem} from './base';
import {Ask,ball,box,cyl,drape,glow,model,PartyView,rug,sharedGeo,swag,TAU,tone,type Shot,type Spot,type V3} from './party';

const FLOOR=.22,AZ=-2.35,moves:[ClipName,string,string][]=[['wave','Wave','wave'],['yes','Yes','check'],['no','No','close'],['point','Point','target'],['think','Think','think'],['shrug','Shrug','shrug'],['laugh','Laugh','laugh'],['cry','Cry','cry'],['gasp','Gasp','gasp'],['angry','Angry','angry'],['cheer','Cheer','cheer'],['dance','Dance','dance'],['jump','Jump','up'],['flex','Flex','flex'],['jab','Punch','glove'],['write','Write','pencil'],['sleepy','Sleepy','moon'],['collapse','Faint','skull']];
/** Audience chairs, nearest first; the guesser always gets the velvet one. */
const house:[number,number][]=[[-1.72,-.72],[2.25,-1],[-2.38,-1.02],[2.2,-.28],[-2.3,-.3],[2.85,-.6]],velvet:[number,number]=[1.52,-.72];
/** A tiny theatre. The actor really performs: drag their hands, walk them about, or play a move. */
export class CharadesView extends PartyView{
 protected crowd=true;
 private halves:THREE.Group[]=[];private closed=1;private openAt=0;private spotLight!:THREE.SpotLight;private beam!:THREE.Mesh;private pool!:THREE.Mesh;private aimAt=new THREE.Vector3(0,FLOOR,AZ);
 private slate!:THREE.CanvasTexture;private slateKey='';private card!:THREE.CanvasTexture;private cardKey='';private easel=new THREE.Group();private shell!:THREE.Mesh;private grips:THREE.Mesh[]=[];private hands:{l?:V3;r?:V3}={};private touched=false;private bulbs:THREE.Mesh[]=[];
 private ask!:Ask;private bar!:HTMLElement;private turnKey='';private pairs?:HTMLElement;private wasPrompt='';
 build(){
  const red='#a32c44',gold='#e0a94a';this.add(rug(2.5,['#6d2a3c','#8b3a4c','#5d2233','#7b3243'],[0,0,-.35],.62));
  this.add(model(b=>{
   b.add(box(5.5,FLOOR,2.35,.03),'#7b4a2c',{at:[0,FLOOR/2,-2.62]});for(let i=0;i<11;i++)b.add(box(.488,.022,2.33,.004),['#b9804c','#c48a54','#af7745'][i%3],{at:[(i-5)*.496,FLOOR+.004,-2.62],jitter:.05});
   b.add(box(5.56,.05,.05,.015),gold,{at:[0,FLOOR-.005,-1.44],kind:'metal'});b.add(box(5.56,.03,.04,.01),gold,{at:[0,.03,-1.44],kind:'metal'});for(let i=0;i<14;i++)b.add(box(.3,.12,.02,.01),i%2?'#6b2436':'#8b3247',{at:[(i-6.5)*.392,.11,-1.445]});
   // Shell footlights.
   for(let i=0;i<7;i++){const x=(i-3)*.72;b.add(cyl(.1,.07,.05,10,.01),gold,{at:[x,FLOOR+.03,-1.52],kind:'metal'});b.add(new THREE.SphereGeometry(.095,10,6,0,Math.PI,0,Math.PI*.55),'#f3cf86',{at:[x,FLOOR+.05,-1.47],rot:[.15,0,0]});b.add(ball(.035,1),glow('#ffdf9c',2.6),{at:[x,FLOOR+.075,-1.53],kind:'glow'});}
   // Arch.
   for(const s of[-1,1]){b.add(box(.3,3.25,.3,.05,2),'#6b2f3f',{at:[s*2.86,1.62,-1.62]});b.add(box(.4,.2,.4,.04,2),gold,{at:[s*2.86,.1,-1.62],kind:'metal'});b.add(box(.42,.16,.42,.04,2),gold,{at:[s*2.86,3.2,-1.62],kind:'metal'});for(const x of[-.09,.09])b.add(box(.03,2.75,.02,.008),gold,{at:[s*2.86+x,1.65,-1.465],kind:'metal'});b.add(ball(.13,1),gold,{at:[s*2.86,3.42,-1.62],kind:'metal'});}
   b.add(box(5.9,.34,.26,.06,2),'#6b2f3f',{at:[0,3.24,-1.62]});b.add(box(5.6,.04,.29,.01),gold,{at:[0,3.1,-1.62],kind:'metal'});b.add(box(5.6,.04,.29,.01),gold,{at:[0,3.38,-1.62],kind:'metal'});
   for(let i=0;i<5;i++)swag(b,[-2.6+i*1.04,3.08,-1.5],[-1.56+i*1.04,3.08,-1.5],.2,.05,red);
   // A painted night on strings behind the actor.
   const moon:[number,number][]=[...Array.from({length:15},(_,i):[number,number]=>[Math.cos(1.047+i/14*4.189)*.3,Math.sin(1.047+i/14*4.189)*.3]),...Array.from({length:11},(_,i):[number,number]=>[.16+Math.cos(-1.61-(i+1)/12*3.063)*.26,Math.sin(-1.61-(i+1)/12*3.063)*.26])];b.add(extrude(moon,.03,.008),'#f6dc93',{at:[-.62,2.38,-3.42]});for(const [x,y,s] of[[.55,2.55,.1],[.98,2.2,.07],[-1.25,2.62,.08],[.1,2.72,.06],[1.45,2.6,.08]] as const){b.add(extrude(Array.from({length:10},(_,i):[number,number]=>[Math.cos(i/10*TAU+Math.PI/2)*s*(i%2?.45:1),Math.sin(i/10*TAU+Math.PI/2)*s*(i%2?.45:1)]),.025,.006),'#f6dc93',{at:[x,y,-3.4]});b.add(cyl(.004,.004,3.05-y,4),'#d9c7a3',{at:[x,y+(3.05-y)/2,-3.4]});}b.add(cyl(.004,.004,.42,4),'#d9c7a3',{at:[-.62,2.87,-3.42]});}));
  const back=drape(6.6,3.5,21,.075,'#39406f',{hem:'#2a2f56',seed:4});back.position.set(0,1.94,-3.62);this.add(back);
  for(const s of[-1,1]){const g=new THREE.Group(),d=drape(2.72,2.9,11,.085,red,{hem:tone(red,-.09),seed:s+6});d.position.x=-s*1.36;const h=new THREE.Mesh(box(2.7,.09,.2,.02),new THREE.MeshStandardMaterial({color:gold,roughness:.5}));h.position.set(-s*1.36,-1.4,0);g.add(d,h);g.position.set(s*2.72,1.63,-1.72);this.halves.push(g);this.add(g);}
  for(let i=0;i<13;i++){const m=new THREE.Mesh(bulb,new THREE.MeshBasicMaterial({color:glow('#ffd890',2)}));m.position.set((i-6)*.42,3.24,-1.47);this.bulbs.push(m);this.add(m);}
  // Scores on the left, the placard on the right, like an old variety show.
  const stand=(x:number,yaw:number,w:number,h:number,y:number,map:THREE.CanvasTexture,g=new THREE.Group())=>{g.add(model(b=>{b.add(box(w+.12,h+.12,.045,.02,2),'#8a5a34');for(const s of[-1,1])b.add(box(.045,y+h/2+.02,.04,.012),'#74492a',{at:[s*w*.32,-(y+h/2)/2-.02,-.05],rot:[0,0,s*.05]});b.add(box(.04,y+h/2,.04,.012),'#5f3b22',{at:[0,-(y+h/2)/2,-.22],rot:[.2,0,0]});b.add(box(w*.9,.04,.09,.012),'#74492a',{at:[0,-h/2-.06,.03]});}));const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map,toneMapped:false}));m.position.z=.026;g.add(m);g.position.set(x,FLOOR+y,-3.02);g.rotation.y=yaw;this.add(g);return g;};
  this.slate=canvas(560,620,()=>{});this.card=canvas(640,560,()=>{});stand(-1.72,.24,1.12,1.24,1.06,this.slate);stand(1.72,-.24,1.2,1.05,1.12,this.card,this.easel);
  this.spotLight=new THREE.SpotLight('#fff0cc',26,9,.26,.55,1.3);this.spotLight.position.set(-1.7,4.3,1.6);this.add(this.spotLight,this.spotLight.target);
  const cone=new THREE.ConeGeometry(.62,1,28,6,true).translate(0,-.5,0),cp=cone.attributes.position,cc=new Float32Array(cp.count*3);for(let i=0;i<cp.count;i++)cc.fill(Math.pow(1+cp.getY(i),1.6),i*3,i*3+3);cone.setAttribute('color',new THREE.BufferAttribute(cc,3));this.beam=new THREE.Mesh(cone,new THREE.MeshBasicMaterial({color:'#ffe9b8',vertexColors:true,transparent:true,opacity:.075,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));this.beam.raycast=()=>{};this.add(this.beam);
  this.pool=new THREE.Mesh(new THREE.CircleGeometry(.62,36),new THREE.MeshBasicMaterial({color:'#fff0c4',transparent:true,opacity:.16,blending:THREE.AdditiveBlending,depthWrite:false}));this.pool.rotation.x=-Math.PI/2;this.pool.raycast=()=>{};this.add(this.pool);
  if(!this.live){this.closed=0;this.paintSlate([['Mo + Ada','3'],['Kit + Rio','2']],0);this.paintCard('Movies & TV shows','What am I?','');return;}
  const boards=new THREE.Mesh(new THREE.PlaneGeometry(4.6,1.9),new THREE.MeshBasicMaterial({visible:false}));boards.rotation.x=-Math.PI/2;boards.position.set(0,FLOOR+.02,-2.5);boards.userData.pick={enabled:()=>this.acting,cursor:'pointer',click:(h:THREE.Intersection)=>{const x=clamp(h.point.x,-1.9,1.9),z=clamp(h.point.z,-3.1,-1.75);this.t.net.gesture('aim',{w:[+x.toFixed(2),+z.toFixed(2)]});this.stroll(this.id,x,z);}};this.add(boards);
  this.shell=new THREE.Mesh(new THREE.CylinderGeometry(.52,.4,1.62,8),new THREE.MeshBasicMaterial({visible:false}));this.shell.userData.pick={enabled:()=>this.acting,cursor:'grab',grab:()=>this.puppet()};this.add(this.shell);
  for(let i=0;i<2;i++){const m=new THREE.Mesh(gripGeo,new THREE.MeshBasicMaterial({color:glow('#ffdf8a',1.7),transparent:true,opacity:.85,depthTest:false}));m.renderOrder=6;m.raycast=()=>{};this.grips.push(m);this.add(m);}
  this.ask=new Ask({placeholder:'What is it?',max:180,typed:n=>this.tell(n)});this.ask.onSend=text=>{if(this.r.charade?.guesser===this.id)this.act('guess',{text});};
  this.bar=el('div','actbar glass');for(const [clip,label,ic] of moves){const b=el('button','round',icon(ic,21)) as HTMLButtonElement;b.type='button';b.title=label;b.setAttribute('aria-label',label);b.onclick=()=>{b.blur();this.perform(clip);};this.bar.append(b);}
 }
 // --- acting ------------------------------------------------------------------------------
 private get acting(){return this.live&&!!this.me&&this.r?.phase==='playing'&&this.r.charade?.actor===this.id;}
 private perform(clip:ClipName){this.t.net.gesture('emote',{clip});this.hands={};this.sendHands();void this.char(this.id)?.play(clip);}
 private stroll(id:string,x:number,z:number){void this.char(id)?.walk([[x,FLOOR+.015,z]],{speed:1.5,face:0});}
 private sendHands(every=0){const f=(v?:V3)=>v?[+v[0].toFixed(2),+v[1].toFixed(2)]:0;this.t.net.gesture('aim',{h:[f(this.hands.l),f(this.hands.r)]},every);}
 /** Take a hand and move it: the nearer one follows the pointer and stays where you leave it. */
 private puppet(){
  const c=this.char(this.id);if(!c)return;const {e}=this.t,n=e.camera.position.clone().sub(c.position).setY(0).normalize(),plane=new THREE.Plane().setFromNormalAndCoplanarPoint(n,c.position.clone().addScaledVector(n,.28)),at=()=>{const v=e.onPlane(0,plane);return v?c.reach(v):undefined;},s=at();if(!s)return;
  const side:'l'|'r'=s[0]>0?'l':'r';let moved=false;c.express(.5,.4);
  const go=(every:number)=>{const v=at();if(!v)return;moved=true;this.touched=true;this.hands[side]=[clamp(v[0],-.62,.62),clamp(v[1],.18,1.75),.26];this.sendHands(every);};
  return{move:()=>go(90),up:()=>{if(moved)go(0);else if(this.hands[side]){delete this.hands[side];this.sendHands();}}};
 }
 private pose:Clip=(t,p)=>{const {l,r}=this.hands;if(l){p.l=[l[0],l[1],.26+Math.sin(t*2)*.006];p.lc=.35;}if(r){p.r=[r[0],r[1],.26+Math.cos(t*2)*.006];p.rc=.35;}if(l||r){const x=((l?.[0]??0)+(r?.[0]??0))*.5,y=Math.max(l?.[1]??0,r?.[1]??0);p.body=[p.body[0]-clamp(y-1,-.5,.5)*.12,p.body[1]+x*.35,p.body[2]-x*.18];p.hip=[p.hip[0]+x*.05,p.hip[1]-clamp(.55-Math.min(l?.[1]??1,r?.[1]??1),0,.4)*.35,p.hip[2]];}p.k=20;};
 gesture(from:string,kind:string,d:any){
  super.gesture(from,kind,d);if(kind!=='aim'||from!==this.r?.charade?.actor||!d)return;if(Array.isArray(d.w)&&d.w.every(Number.isFinite))this.stroll(from,clamp(d.w[0],-1.9,1.9),clamp(d.w[1],-3.1,-1.75));
  if(Array.isArray(d.h)){const f=(v:any):V3|undefined=>Array.isArray(v)&&v.every(Number.isFinite)?[clamp(v[0],-.62,.62),clamp(v[1],.18,1.75),.26]:undefined;this.hands={l:f(d.h[0]),r:f(d.h[1])};}
 }
 key(e:KeyboardEvent){if(!this.acting)return;const n='1234567890'.indexOf(e.key);if(n>=0){this.perform(moves[n][0]);return true;}}
 // --- state ---------------------------------------------------------------------------------
 sync(r:View){
  const q=r.charade,s=r.charadeSession;this.syncSlate(r);
  if(!q||!s){this.closed=Math.min(this.closed,.6);this.hands={};return;}const key=s.index+q.actor;if(key!==this.turnKey){const first=!this.turnKey;this.turnKey=key;this.hands={};this.touched=false;this.closed=first?.4:1;this.openAt=performance.now()+(first?0:420);this.t.stage.gazeAll(()=>this.char(this.r?.charade?.actor)?.face3(),q.actor);const a=this.char(q.actor);if(a)a.gaze=undefined;}
  const actor=q.actor===this.id&&!!this.me,guesser=q.guesser===this.id&&!!this.me,cat=r.rules.charadePrompts?.trim()?'Your own prompts':charadeCategories[r.rules.charadeCategory],voice=r.rules.charadeCategory==='accents',turn=`Turn ${s.index+1} of ${s.order.length}`,{hud}=this.t;this.camKey=actor?'act':'';
  if(actor&&q.prompt!==this.wasPrompt){this.wasPrompt=q.prompt??'';this.t.sfx.play('page',{gain:.4});}
  this.paintCard(cat,actor?q.prompt??'':'What am I?',actor?'Only you can see this':turn);
  this.guesses(r,(id,text)=>{hud.say(id,text);this.char(id)?.talk(.7);if(id!==this.id)this.t.sfx.play('chat',{gain:.35});});if(r.phase!=='playing')return;
  hud.status({title:actor?q.prompt??'':guesser?`What is ${this.name(q.actor)} acting out?`:`${this.name(q.actor)} acts for ${this.name(q.guesser)}`,sub:actor?voice?'Say it in this accent':`Act it out for ${this.name(q.guesser)}. No talking!`:`${cat} · ${turn}`,ends:q.ends,total:r.rules.charadeSeconds,tone:actor||guesser?'main':'plain'});
  hud.actions(actor?[{id:'award',label:`${this.name(q.guesser)} got it`,icon:'check',tone:'good',key:'Enter',onClick:()=>this.award()},...(r.rules.allowSkipping?[{id:'skip',label:'Skip this one',icon:'skip',note:r.rules.skipPenalty?`−${r.rules.skipPenalty}`:undefined,onClick:()=>this.act('skip')}]:[])]:[]);
  hud.hint(actor&&!this.touched?'Drag your hands to act. Click the stage to walk.':undefined);hud.tray(actor?this.bar:guesser?this.ask.node:undefined);if(guesser)this.ask.focus();
 }
 private award(){const g=this.r.charade?.guesser;if(g)this.act('award',{target:g});}
 radial(id:string):RadialItem[]{
  return this.acting&&id===this.r.charade?.guesser?[{label:'Got it!',icon:'check',tone:'good' as const,onClick:()=>this.award()}]:[];
 }
 private syncSlate(r:View){const teams=Array.from({length:Math.ceil(r.players.length/2)},(_,i)=>charadeTeamMembers(r,i)),q=r.charade;this.paintSlate(teams.map((t,i)=>[t.map(id=>this.player(id)?.name??'').filter(Boolean).join(' + ')||`Pair ${i+1}`,String(r.charadeScores?.[i]??0)]),q?charadePair(r,q.actor):-1);}
 private paintSlate(rows:[string,string][],now:number){
  const key=JSON.stringify([rows,now]);if(key===this.slateKey)return;this.slateKey=key;const cv=this.slate.image as HTMLCanvasElement,c=cv.getContext('2d')!,w=cv.width,h=cv.height;c.fillStyle='#26463f';c.fillRect(0,0,w,h);c.fillStyle='rgba(255,255,255,.035)';for(let i=0;i<26;i++){c.beginPath();c.ellipse((i*197)%w,(i*331)%h,120,34,i,0,TAU);c.fill();}
  c.textBaseline='middle';c.textAlign='left';c.fillStyle='#f2ead6';c.font=`760 52px ${FONT}`;c.fillText('Pairs',44,64);c.strokeStyle='rgba(242,234,214,.6)';c.lineWidth=5;c.lineCap='round';c.beginPath();c.moveTo(44,104);c.lineTo(w-44,100);c.stroke();
  const step=Math.min(150,(h-140)/Math.max(rows.length,1));rows.forEach(([name,score],i)=>{const y=132+step*(i+.5),on=i===now;if(on){c.fillStyle='rgba(255,214,120,.2)';c.beginPath();c.roundRect(24,y-step*.44,w-48,step*.88,22);c.fill();}let s=50;do{c.font=`${on?760:640} ${s}px ${FONT}`;s*=.94;}while(c.measureText(name).width>w-210&&s>18);c.textAlign='left';c.fillStyle=on?'#ffe19a':'#e9e1cc';c.fillText(name,48,y);c.textAlign='right';c.font=`800 84px ${FONT}`;c.fillText(score,w-48,y+4);});this.slate.needsUpdate=true;
 }
 private paintCard(top:string,text:string,small:string){
  const key=top+text+small;if(key===this.cardKey)return;const fresh=!!this.cardKey;this.cardKey=key;const cv=this.card.image as HTMLCanvasElement,c=cv.getContext('2d')!,w=cv.width,h=cv.height;c.fillStyle='#fbf0d6';c.fillRect(0,0,w,h);c.strokeStyle='#b5473f';c.lineWidth=9;c.strokeRect(22,22,w-44,h-44);c.lineWidth=3;c.strokeRect(36,36,w-72,h-72);
  c.textAlign='center';c.textBaseline='middle';c.fillStyle='#8a5a34';let s=40;do{c.font=`700 ${s}px ${FONT}`;s*=.94;}while(c.measureText(top).width>w-120);c.fillText(top,w/2,92);
  let size=104,lines:string[]=[];do{c.font=`820 ${size}px ${FONT}`;lines=wrap(c,text,w-110);size*=.94;}while((lines.length*size*1.14>h-230||lines.some(l=>c.measureText(l).width>w-100))&&size>24);c.fillStyle='#a32c44';lines.forEach((l,i)=>c.fillText(l,w/2,h/2+8+(i-(lines.length-1)/2)*size*1.14));
  if(small){c.font=`680 34px ${FONT}`;c.fillStyle='#8a5a34';c.fillText(small,w/2,h-84);}this.card.needsUpdate=true;if(fresh&&this.live){const g=this.easel;this.t.e.tween(420,u=>{g.rotation.y=-.24+(1-u)*Math.PI*2;},{ease:ease.out});}
 }
 // --- pairing up before the show ----------------------------------------------------------
 private teamOf(id:string){return this.r.charadeTeams?.findIndex(t=>t.includes(id))??-1;}
 lobby():ActionButton[]{
  this.paintPairs();if(!this.me)return[];return[{id:'pairs',label:'Pairs',icon:'users',key:'p',onClick:()=>{const body=this.t.hud.sheet('pairs',{title:'Pairs',icon:'users',side:'center',sub:'Take a seat next to your partner. Open seats are filled when the show starts.',onClose:()=>{this.pairs=undefined;}});if(!body)return;this.pairs=body;this.paintPairs();}}];
 }
 private paintPairs(){
  const host=this.pairs,r=this.r;if(!host)return;if(r.rules.game!=='charades'||r.phase!=='lobby'){this.t.hud.closeSheet('pairs');return;}const n=Math.max(1,Math.ceil(r.players.length/2)),wrapEl=el('div','pairs');
  for(let i=0;i<Math.min(4,n);i++){const team=(r.charadeTeams?.[i]??[]).filter(id=>this.player(id)),card=el('div','pair',`<strong>Pair ${i+1}</strong>`),row=el('div','pair-seats');for(let k=0;k<2;k++){const id=team[k],p=id?this.player(id):undefined,mine=id===this.id,b=el('button','seat'+(p?' taken':'')+(mine?' mine':''),p?`<i style="--c:${esc(p.color)}">${esc(p.name.slice(0,1).toUpperCase())}</i><span>${esc(mine?'You':p.name)}</span>`:`<i>${icon('plus',20)}</i><span>Sit here</span>`) as HTMLButtonElement;b.type='button';b.disabled=!!p&&!mine||!p&&team.includes(this.id);b.onclick=()=>{this.t.sfx.play('tap');this.act('charadeTeam',{team:mine?-1:i});};row.append(b);}card.append(row);wrapEl.append(card);}
  const loose=r.players.filter(p=>this.teamOf(p.id)<0),foot=el('div','pairs-foot');foot.append(el('p','',loose.length?`Still looking: ${esc(loose.map(p=>p.id===this.id?'you':p.name).join(', '))}`:'Everyone has a partner.'));if(r.host===this.id){const b=el('button','pill tone-warm small',`${icon('swirl',18)}<span>Shuffle pairs</span>`) as HTMLButtonElement;b.type='button';b.onclick=()=>{this.t.sfx.play('shuffle');this.act('charadeAutoTeams');};foot.append(b);}host.replaceChildren(wrapEl,foot);
 }
 event(ev:GameEvent){
  const {sfx,fx,hud,stage}=this.t,c=this.char(ev.actor);
  if(ev.kind==='charadeTurn'){sfx.play('bell');sfx.play('whoosh',{gain:.35});}
  if(ev.kind==='correct'&&ev.actor){sfx.play('correct');sfx.play('clap',{gain:.35});void c?.play('cheer');void this.char(ev.target)?.play('yes');for(const p of this.r.players)if(p.id!==ev.actor&&p.id!==ev.target)void this.char(p.id)?.play('clap');hud.say(ev.actor,'Got it!',{tone:'good'});const a=stage.above(ev.actor);if(a){fx.sparks(a,'#ffd866',28);fx.text('+1',a.clone().setY(a.y+.2),{color:'#ffe08a',size:.18});}fx.confetti([0,2.9,-2.1],50);this.hands={};}
  if(ev.kind==='skip'){sfx.play('card');void c?.play('waveOff');this.hands={};}
  if(ev.kind==='timeout'){sfx.play('gong',{gain:.5});void c?.play('shrug');}
 }
 private v=new THREE.Vector3();
 frame(dt:number,t:number){
  super.frame(dt,t);const q=this.live?this.r?.charade:undefined,a=this.char(q?.actor),k=Math.min(1,dt*3.4);if(this.live&&performance.now()>this.openAt)this.closed+=((q?0:.25)-this.closed)*k;this.halves.forEach((g,i)=>{g.scale.x=.24+.76*this.closed+Math.sin(t*.8+i)*.004;g.rotation.z=Math.sin(t*.6+i*2)*.004;});
  this.v.set(0,FLOOR,AZ);if(a&&a.position.y>.1)this.v.set(a.position.x,FLOOR,a.position.z);this.aimAt.lerp(this.v,Math.min(1,dt*4));this.pool.position.set(this.aimAt.x,FLOOR+.022,this.aimAt.z);const from=this.spotLight.position;this.spotLight.target.position.copy(this.aimAt).setY(FLOOR+.7);this.beam.position.copy(from);this.beam.scale.set(1,from.distanceTo(this.aimAt)+.1,1);this.beam.quaternion.setFromUnitVectors(down,this.v.copy(this.aimAt).sub(from).normalize());
  this.bulbs.forEach((m,i)=>(m.material as THREE.MeshBasicMaterial).color.copy(i%2===Math.floor(t*1.6)%2?hot:dim));
  if(!this.live)return;for(const p of this.r.players){const c=this.char(p.id);if(!c)continue;const want=p.id===q?.actor&&(!!this.hands.l||!!this.hands.r);if(want&&c.overlay!==this.pose)c.set(c.stance,this.pose);else if(!want&&c.overlay===this.pose)c.set(c.stance,undefined);}
  const mine=this.acting&&!!a&&!a.travelling;if(a)this.shell.position.set(a.position.x,a.position.y+.85,a.position.z);this.grips.forEach((m,i)=>{m.visible=mine;if(!mine)return;a!.hand(i?'r':'l',m.position);m.quaternion.copy(this.t.e.camera.quaternion);m.scale.setScalar(1+Math.sin(t*4)*.09);(m.material as THREE.MeshBasicMaterial).opacity=this.touched?.32:.85;});
 }
 spot(i:number,n:number,p:PublicPlayer):Spot|undefined{
  const q=this.live?this.r?.charade:undefined;if(!q)return this.flank(this.ringIndex(i,n),{x:2.2,z:-.6,dz:.6});if(p.id===q.actor)return{at:[0,FLOOR+.015,AZ],yaw:0,pose:'stand'};
  const face=(at:[number,number]):Spot=>({at:[at[0],0,at[1]],yaw:Math.atan2(-at[0]*.8,AZ-at[1]),pose:'sit'});if(p.id===q.guesser)return face(velvet);const rest=this.r.players.map((x,j)=>({x,k:this.ringIndex(j,n)})).filter(o=>o.x.id!==q.actor&&o.x.id!==q.guesser).sort((a,b)=>a.k-b.k),k=rest.findIndex(o=>o.x.id===p.id);return face(house[Math.max(0,k)%house.length]);
 }
 shot():Shot{const act=this.camKey==='act',z=-2.4;if(this.tall){const d=this.away(4.5,5);return{pos:[0,1.9,z+d],look:[0,act?.95:1.25,z],fov:40,free:.25};}const d=this.away(6.3,act?4.3:3.95);return{pos:[0,1.95,z+d],look:[0,act?1.24:1.5,z],fov:40,free:act?.12:.3};}
 wide():Shot{return{pos:[3,2.8,3.4],look:[0,1.1,-1.7],fov:46,free:.6};}
 portrait():Shot{return this.small({pos:[1.9,2,2.9],look:[0,1.5,-2.3],fov:44});}
 badge(p:PublicPlayer){return this.live?`${this.r.charadeScores?.[charadePair(this.r,p.id)]??0} pts`:undefined;}
 mark(p:PublicPlayer){const r=this.r;if(!r)return;if(this.live)return`Pair ${charadePair(r,p.id)+1}`;const t=this.teamOf(p.id);return t>=0?`Pair ${t+1}`:undefined;}
 isTurn(p:PublicPlayer){const q=this.r?.charade;return!!q&&(q.actor===p.id||q.guesser===p.id);}
 close(){this.t.hud.closeSheet('pairs');super.close();}
}
const bulb=sharedGeo(new THREE.IcosahedronGeometry(.035,1)),gripGeo=sharedGeo(new THREE.TorusGeometry(.075,.011,6,28)),down=new THREE.Vector3(0,-1,0),hot=glow('#ffd890',2.1),dim=glow('#ffb765',.6);
