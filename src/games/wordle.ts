import * as THREE from 'three';
import type {GameEvent,PublicPlayer,View} from '../../shared/types';
import {cone,ease,glow,Label,mix,tone} from '../core/kit';
import {box,cyl,glyph,letter,model,PartyView,sharedGeo,skin,type Shot,type Spot,type V3} from './party';

type Mark='correct'|'present'|'absent';type Face=Mark|'empty'|'typed'|'gold';
/** Card, letter, rim. */
const faces:Record<Face,[string,string,string]>={empty:['#fdf8ee','#b9ab96','#b08d62'],typed:['#ffffff','#2b2622','#6b4a2c'],correct:['#4fa66b','#ffffff','#2f7a4b'],present:['#dca43a','#ffffff','#a87417'],absent:['#767d92','#ffffff','#525970'],gold:['#e9b54a','#4a3212','#b07d20']};
const tileGeo=sharedGeo(box(.31,.31,.055,.026,2)),rimGeo=sharedGeo(box(.342,.342,.04,.034,2)),keyGeo=sharedGeo(box(.2,.2,.085,.03,2)),wideGeo=sharedGeo(box(.31,.2,.085,.03,2)),pipGeo=sharedGeo(box(.05,.05,.012,.008));
/** One letter card on the backdrop. Turning it over is the whole drama of the game. */
class Tile extends THREE.Group{
 private body=new THREE.Mesh(tileGeo,skin(faces.empty[0]));private rim=new THREE.Mesh(rimGeo,skin(faces.empty[2]));private glyph=letter();char='';face:Face='empty';base=new THREE.Vector3();
 constructor(){super();this.body.castShadow=this.body.receiveShadow=true;this.glyph.position.z=.0295;this.glyph.scale.setScalar(.29);this.rim.position.z=-.004;this.rim.castShadow=true;this.add(this.rim,this.body,this.glyph);}
 show(char:string,face:Face){this.char=char;this.face=face;this.body.material=skin(faces[face][0],{rough:face==='gold'?.25:.45});this.rim.material=skin(faces[face][2]);this.glyph.material=glyph(char||' ',faces[face][1]);}
}
interface Key{g:THREE.Group;body:THREE.Mesh;cap:THREE.Mesh;ch:string;home:V3;push:number;over:boolean;phase:number}
interface Easel{g:THREE.Group;pips:THREE.Mesh[][];state:string}
const rows=['QWERTYUIOP','ASDFGHJKL','<ZXCVBNM>'];
/** Wordle in front of a wall of planks, typed on keys that float in the air. */
export class WordleView extends PartyView{
 protected crowd=true;
 private tiles:Tile[][]=[];private keys:Key[]=[];private board=new THREE.Group();private keyboard=new THREE.Group();private plaque!:Label;private easels=new Map<string,Easel>();private easelRoot=new THREE.Group();
 private typed='';private pending?:{word:string;rows:number};private shown=-1;private serialWord=0;private answer:Tile[]=[];private answerOn=false;private ghostTiles:THREE.Mesh[]=[];private ghostN=0;private ghostUntil=0;private busyUntil=0;private folded=1;
 build(){
  const set=new THREE.Group();this.add(set);const Z=-3.12;
  // The darts cabinet, grown to the size of a wall: planks, two braced posts, a lamp along the top.
  const p=this.palette(),wood=mix(p.wood,p.dark,.62);
  set.add(model(b=>{for(const s of[-1,1]){b.add(box(.12,3.52,.13,.025),wood,{at:[s*2.16,1.76,Z]});b.add(box(.4,.08,.74,.028),p.dark,{at:[s*2.16,.04,Z+.02]});b.add(box(.09,.76,.09,.018),wood,{at:[s*2.16,.37,Z+.22],rot:[-.62,0,0]});b.add(cone(.09,.14,6),p.metal,{at:[s*2.16,3.59,Z],kind:'metal'});}
   b.add(box(4.24,2.86,.02,.004),tone(p.dark,-.03),{at:[0,1.88,Z-.032]});
   for(let i=0;i<11;i++)b.add(box(.378,2.92,.04,.014),i%2?tone(wood,-.035):tone(wood,.02),{at:[-1.93+i*.386,1.88,Z],jitter:.02});
   for(const y of[.4,3.36])b.add(box(4.36,.13,.11,.022),wood,{at:[0,y,Z+.02]});
   b.add(box(2.9,.05,.28,.016),p.dark,{at:[0,3.5,Z+.16]});b.add(box(2.2,.02,.055,.006),glow('#ffe7b0',2.4),{at:[0,3.466,Z+.24],kind:'glow'});}));
  const lamp=new THREE.SpotLight('#ffe7cc',5.5,7.5,.72,.8,1.2);lamp.position.set(.3,3.9,.7);lamp.target.position.set(0,1.75,Z);set.add(lamp,lamp.target);
  // Letters.
  this.plaque=new Label('',{width:1.7,height:.17,size:.115,weight:720,color:'#f3e4c4',px:360});this.plaque.position.set(0,.715,Z+.12);set.add(this.plaque);
  for(let y=0;y<6;y++){const row:Tile[]=[];for(let x=0;x<5;x++){const t=new Tile();t.base.set((x-2)*.372,2.8-y*.372,Z+.17);t.position.copy(t.base);this.board.add(t);row.push(t);}this.tiles.push(row);}set.add(this.board);
  for(let i=0;i<5;i++){const t=new Tile();t.visible=false;t.base.set((i-2)*.56,1.75,Z+.95);t.position.copy(t.base);t.scale.setScalar(1.45);set.add(t);this.answer.push(t);}
  for(let i=0;i<5;i++){const m=new THREE.Mesh(sharedGeo(box(.075,.075,.02,.012)),skin('#fffaf0'));m.visible=false;m.castShadow=true;set.add(m);this.ghostTiles.push(m);}
  this.buildKeys();this.add(this.easelRoot);
  if(!this.live)this.preview();else this.plaque.visible=false;
 }
 private buildKeys(){
  rows.forEach((line,y)=>{const chars=[...line],w=(c:string)=>c==='<'||c==='>'?.33:.222,total=chars.reduce((n,c)=>n+w(c),0);let x=-total/2;chars.forEach((c,i)=>{const wide=w(c)>.3,g=new THREE.Group(),ch=c==='<'?'Enter':c==='>'?'Back':c,body=new THREE.Mesh(wide?wideGeo:keyGeo,skin('#fbf6ec')),cap=letter(c==='<'?'↵':c==='>'?'⌫':c,'#41353f',.66);body.castShadow=true;cap.position.z=.0445;cap.scale.setScalar(wide?.15:.155);g.add(body,cap);
   const home:V3=[x+w(c)/2,(1-y)*.226,0];g.position.set(...home);x+=w(c);const key:Key={g,body,cap,ch,home,push:0,over:false,phase:i*.7+y*2};g.userData.pick={enabled:()=>this.live&&this.canType(),hover:(on:boolean)=>{if(on&&!key.over)this.t.sfx.play('hover',{gain:.35});key.over=on;},click:()=>{key.push=1;this.press(ch);}};this.keyboard.add(g);this.keys.push(key);});});
  this.add(this.keyboard);
 }
 private preview(){const words:[string,string][]=[['CRANE','apaaa'],['HOUSE','aaapp'],['ROSES','papac'],['PEARS','accpa']];words.forEach(([w,m],y)=>[...w].forEach((c,x)=>this.tiles[y][x].show(c,m[x]==='c'?'correct':m[x]==='p'?'present':'absent')));[...'BLOOM'].forEach((c,x)=>this.tiles[4][x].show(c,'correct'));this.plaque.set('Five letters, six guesses');}
 // --- rules of the moment ----------------------------------------------------------
 private get p(){return this.r?.puzzle;}
 private canType(){const p=this.p;return !!p?.own&&!p.own.solved&&!p.own.out&&p.phase==='play'&&this.r.phase==='playing'&&!this.pending;}
 private press(k:string){
  if(!this.canType())return;const row=this.p!.own!.guesses.length,{sfx}=this.t;
  if(k==='Enter'){if(this.typed.length<5){this.shake(row);this.t.hud.toast('Five letters, please.');return;}if(!this.myTurn){this.t.hud.toast('Ready for your turn.');return;}const wait=this.r.busyUntil-this.t.net.now();if(wait>0){const word=this.typed;this.t.e.after(wait+60,()=>{if(this.typed===word&&this.myTurn)this.press('Enter');});return;}sfx.play('tile');this.pending={word:this.typed,rows:row};this.act('puzzleGuess',{text:this.typed.toLowerCase(),serial:this.p!.serial});return;}
  if(k==='Back'){if(!this.typed)return;const i=this.typed.length-1,t=this.tiles[row][i];this.typed=this.typed.slice(0,-1);sfx.play('key',{rate:.8});t.show('','empty');}
  else{if(this.typed.length>=5)return;const i=this.typed.length,t=this.tiles[row][i];this.typed+=k;sfx.play('key',{rate:.95+i*.05});t.show(k,'typed');const from=this.keyAt(k);if(from)this.flyLetter(k,from,t);this.t.e.tween(260,u=>t.scale.setScalar(1+.24*Math.sin(u*Math.PI)),{done:()=>t.scale.setScalar(1),delay:170});}
  if(this.myTurn)this.tell(this.typed.length);
 }
 private keyAt(k:string){const key=this.keys.find(x=>x.ch===k);if(key){key.push=1;return key.g.getWorldPosition(new THREE.Vector3());}}
 /** The letter leaves the key and lands on its card. */
 private flyLetter(k:string,from:THREE.Vector3,t:Tile){const m=letter(k,'#5a4450',.7),to=t.getWorldPosition(new THREE.Vector3());m.scale.setScalar(.2);t.show('','empty');this.add(m);this.t.e.tween(230,u=>{m.position.lerpVectors(from,to,u);m.position.y+=Math.sin(u*Math.PI)*.35;m.scale.setScalar(.16+u*.14);m.quaternion.copy(this.t.e.camera.quaternion);},{ease:ease.out,done:()=>{m.removeFromParent();if(this.typed.includes(k)||this.pending)this.paintTyped();}});}
 private paintTyped(){const own=this.p?.own;if(!own)return;const row=this.tiles[own.guesses.length];if(!row||own.guesses.length!==this.shown)return;row.forEach((t,i)=>{const c=this.typed[i]??'';if(t.char!==c||t.face!==(c?'typed':'empty'))t.show(c,c?'typed':'empty');});}
 private shake(row:number){const line=this.tiles[row];if(!line)return;this.t.sfx.play('wrong',{gain:.5});this.t.e.tween(420,u=>line.forEach(t=>t.position.x=t.base.x+Math.sin(u*28)*.035*(1-u)),{ease:ease.linear});}
 key(e:KeyboardEvent){if(e.ctrlKey||e.metaKey||e.altKey||!this.live||this.t.hud.radialOpen)return;if(!this.canType()&&!this.pending)return;const k=e.key==='Enter'?'Enter':e.key==='Backspace'?'Back':/^[a-z]$/i.test(e.key)?e.key.toUpperCase():'';if(!k)return;e.preventDefault();const key=this.keys.find(x=>x.ch===k);if(key)key.push=1;this.press(k);return true;}
 // --- state ------------------------------------------------------------------------
 sync(r:View){
  const p=r.puzzle;if(!p)return;const own=p.own,first=this.shown<0;
  if(this.serialWord!==p.round){this.serialWord=p.round;this.typed='';this.pending=undefined;this.shown=first?-1:0;this.tiles.flat().forEach((t,i)=>{if(!first&&t.face!=='empty')this.t.e.tween(300,u=>{t.rotation.x=u<.5?u*Math.PI:(u-1)*Math.PI;if(u>.5&&t.face!=='empty')t.show('','empty');},{delay:i*14,ease:ease.linear});else t.show('','empty');});this.hideAnswer();}
  if(own){const n=own.guesses.length;
   if(this.pending&&(n>this.pending.rows||p.phase!=='play')){this.pending=undefined;this.typed='';}else if(this.pending&&n===this.pending.rows){this.pending=undefined;this.shake(n);}
   if(this.shown<0){own.guesses.forEach((g,y)=>[...g].forEach((c,x)=>this.tiles[y]?.[x].show(c==='-'?'':c.toUpperCase(),own.marks[y][x])));this.shown=n;}
   while(this.shown<n){const y=this.shown++,g=own.guesses[y].toUpperCase(),skip=g[0]==='-';if(skip)this.typed='';this.turnRow(y,g,own.marks[y] as Mark[],own.solved&&y===n-1);}
   while(this.shown>n){this.shown--;this.tiles[this.shown]?.forEach(t=>t.show('','empty'));}
   this.paintTyped();}
  else if(this.shown<0)this.shown=0;
  this.paintKeys();this.syncEasels(r);
  if(p.phase==='reveal'||r.phase==='finished')this.showAnswer(p.answer);
  if(r.phase!=='playing'){this.folded=0;return;}this.folded=own&&!own.solved&&!own.out&&p.phase==='play'?1:0;this.controls(r);
 }
 private controls(r:View){
  const p=r.puzzle!,{hud}=this.t,own=p.own,mine=this.myTurn,word=r.rules.wordleRounds>1?` · Word ${p.round} of ${r.rules.wordleRounds}`:'';
  if(p.phase==='reveal')hud.status({title:own?.solved?'You found it':'The word is out',sub:'Next word in a moment',ends:p.ends,total:6,tone:own?.solved?'good':'plain'});
  else if(mine)hud.status({title:'Your turn',sub:`Guess ${(own?.guesses.length??0)+1} of 6${word}`,ends:p.ends,total:r.rules.puzzleSeconds,tone:'main'});
  else hud.status({title:`${this.name(this.current?.id)} is guessing`,sub:own?own.solved?'You already found it':own.out?'You are out of guesses':'Type ahead while you wait':word.slice(3)||undefined,ends:p.ends,total:r.rules.puzzleSeconds});
  hud.actions(mine&&p.phase==='play'&&r.rules.allowSkipping?[{id:'pass',label:'Skip this guess',icon:'skip',onClick:()=>this.actSoon('puzzlePass',{serial:p.serial})}]:[]);
  hud.hint();
 }
 private turnRow(y:number,word:string,marks:Mark[],won:boolean){
  const {e,sfx,fx}=this.t,line=this.tiles[y];if(!line)return;this.busyUntil=performance.now()+1500;
  line.forEach((t,x)=>{const c=word[x]==='-'?'':word[x];t.show(c,c?'typed':'empty');e.tween(360,u=>{t.rotation.x=u<.5?-u*Math.PI:(1-u)*Math.PI;t.position.z=t.base.z+Math.sin(u*Math.PI)*.12;if(u>=.5&&t.face!==marks[x]){t.show(c,marks[x]);sfx.play(marks[x]==='absent'?'flip':'tile',{rate:marks[x]==='correct'?1+x*.09:.92});if(marks[x]==='correct')fx.burst(t.getWorldPosition(new THREE.Vector3()).setZ(-2.8),{n:9,color:['#8fe0a6','#fff3c4'],speed:.6,up:.7,size:.012,life:.7,glow:2});}},{delay:x*190,ease:ease.linear,done:()=>{t.rotation.x=0;t.position.z=t.base.z;this.paintKeys();}});});
  if(won)e.after(1150,()=>{line.forEach((t,x)=>e.tween(520,u=>{t.position.y=t.base.y+Math.sin(u*Math.PI)*.16;},{delay:x*80,ease:ease.linear}));sfx.play('correct');fx.confetti([0,2.4,-2.4],60);void this.char(this.id)?.play('cheer');});
 }
 private paintKeys(){
  const own=this.p?.own,know=new Map<string,Mark>(),rank={absent:1,present:2,correct:3},limit=performance.now()<this.busyUntil-600?(own?.guesses.length??0)-1:99;own?.guesses.forEach((g,y)=>{if(y<limit)[...g.toUpperCase()].forEach((c,x)=>{const m=own.marks[y][x] as Mark;if((rank[m]??0)>(rank[know.get(c)!]??0))know.set(c,m);});});
  for(const k of this.keys){const m=know.get(k.ch),special=k.ch.length>1;k.body.material=skin(m?m==='absent'?'#8d93a4':faces[m][0]:special?'#e6cfa6':'#fbf6ec');if(!special)k.cap.material=glyph(k.ch,m?m==='absent'?'#5f667a':'#ffffff':'#41353f',.66);}
 }
 // --- friends' progress, colours only ---------------------------------------------------
 private syncEasels(r:View){
  const n=r.players.length,seen=new Set<string>();
  r.players.forEach((q,i)=>{if(q.id===this.id)return;seen.add(q.id);let s=this.easels.get(q.id);if(!s){const g=new THREE.Group(),pips:THREE.Mesh[][]=[];g.add(model(b=>{for(const x of[-1,1])b.add(cyl(.011,.014,.8,6),'#a9805a',{at:[x*.13,.38,.02],rot:[-.08,0,x*.1]});b.add(cyl(.011,.014,.78,6),'#8f6a49',{at:[0,.37,-.1],rot:[.22,0,0]});b.add(box(.4,.46,.022,.012),'#fffaf0',{at:[0,.72,.02],rot:[-.08,0,0]});b.add(box(.44,.03,.05,.008),'#a9805a',{at:[0,.475,.05]});}));
    for(let y=0;y<6;y++){const line:THREE.Mesh[]=[];for(let x=0;x<5;x++){const m=new THREE.Mesh(pipGeo,skin('#e7dfd0'));m.position.set((x-2)*.064,.87-y*.064,.037-(y-2.5)*-.005);m.rotation.x=-.08;g.add(m);line.push(m);}pips.push(line);}
    s={g,pips,state:''};this.easels.set(q.id,s);this.easelRoot.add(g);g.scale.setScalar(.01);this.t.e.tween(420,u=>g.scale.setScalar(Math.max(.01,u)),{ease:ease.back});}
   const seat=this.flank(this.ringIndex(i,n)),side=Math.sign(seat.at[0]);s.g.position.set(seat.at[0]-side*.5,0,seat.at[2]-.1);s.g.rotation.y=-side*.32;
   const w=r.puzzle!.progress.find(x=>x.id===q.id),state=JSON.stringify(w);if(!w||state===s.state)return;s.state=state;
   s.pips.forEach((line,y)=>line.forEach((m,x)=>{const on=y<w.attempts,color=!on?'#e7dfd0':w.solved&&y===w.attempts-1?'#4fa66b':w.out?'#8d93a4':q.color;m.material=skin(color);if(on&&y===w.attempts-1)this.t.e.tween(260,u=>m.scale.setScalar(1+Math.sin(u*Math.PI)*.6),{delay:x*70,done:()=>m.scale.setScalar(1)});}));});
  for(const [id,s] of this.easels)if(!seen.has(id)){s.g.removeFromParent();this.easels.delete(id);}
 }
 private showAnswer(word?:string){if(!word||this.answerOn)return;this.answerOn=true;const {e,sfx}=this.t;[...word.toUpperCase()].forEach((c,i)=>{const t=this.answer[i];if(!t)return;t.show(c,'gold');t.position.set(t.base.x,t.base.y+1.6,t.base.z);e.tween(720,u=>{t.visible=this.answerOn;t.position.y=t.base.y+(1-u)*1.6;t.rotation.y=(1-u)*Math.PI*2;},{delay:1500+i*130,ease:ease.back,done:()=>{t.rotation.y=0;}});e.after(1700+i*130,()=>{if(this.answerOn)sfx.play('tile',{rate:.9+i*.08});});});}
 private hideAnswer(){if(!this.answerOn)return;this.answerOn=false;this.answer.forEach((t,i)=>this.t.e.tween(300,u=>{t.position.y=t.base.y+u*1.8;if(u>=1)t.visible=false;},{delay:i*50,ease:ease.in}));}
 event(ev:GameEvent){
  const {sfx,hud,stage}=this.t,d=ev.data as any,c=this.char(ev.actor);
  if(ev.kind==='puzzleGuess'||ev.kind==='puzzleMiss'||ev.kind==='puzzleCorrect'){if(c){c.set(c.stance,undefined);void c.play(ev.kind==='puzzleCorrect'?'cheer':'point');}if(ev.actor!==this.id){sfx.play(ev.kind==='puzzleCorrect'?'correct':'tile',{gain:.6});if(ev.kind==='puzzleCorrect'&&ev.actor)hud.say(ev.actor,'Got it!',{tone:'good'});}this.ghostN=0;}
  if(ev.kind==='puzzleTimeout'){sfx.play('gong',{gain:.4});void c?.play('facepalm');if(ev.actor)hud.say(ev.actor,'Out of time',{tone:'bad'});this.ghostN=0;}
  if(ev.kind==='puzzleRound')sfx.play('shuffle',{gain:.5});
  if(ev.kind==='puzzleReveal'){sfx.play('reveal');stage.gazeAll(new THREE.Vector3(0,1.8,-2.6));this.t.e.after(4200,()=>stage.gazeAll(undefined));}
 }
 gesture(from:string,kind:string,d:any){super.gesture(from,kind,d);if(kind==='type'&&from===this.current?.id&&from!==this.id){const n=Math.max(0,Math.min(5,Number(d?.n)||0));if(n>this.ghostN)this.t.sfx.play('key',{gain:.35,rate:.9+n*.05});this.ghostN=n;this.ghostUntil=performance.now()+9000;}}
 frame(dt:number,t:number){
  super.frame(dt,t);const tall=this.tall,k=Math.min(1,dt*8),kb=this.keyboard;
  // The keys drift up when you can play and sink away when you cannot.
  const show=this.live?this.folded:.92;
  if(tall&&this.live){
   // On a phone the keys belong to the screen: always the full width, always above the buttons.
   const cam=this.t.e.camera as THREE.PerspectiveCamera,h=this.t.e.el.clientHeight,far=2.2,unit=far*Math.tan(cam.fov*Math.PI/360)*2/h,wide=Math.min(this.t.e.el.clientWidth*.95,520)*unit/2.224;
   kb.position.set(0,-(h/2-152)*unit,-far).applyQuaternion(cam.quaternion).add(cam.position);kb.quaternion.copy(cam.quaternion);const s=kb.scale.x+(show*wide-kb.scale.x)*k;kb.scale.set(s,s*1.32,s);
  }else{kb.position.set(0,1.18,1.02);kb.rotation.set(-.42,0,0);kb.scale.setScalar(kb.scale.x+(show*.65-kb.scale.x)*k);}
  kb.visible=kb.scale.x>.02;
  for(const q of this.keys){q.push=Math.max(0,q.push-dt*5.5);q.cap.scale.y=q.cap.scale.x/(tall&&this.live?1.32:1);const lift=(q.over&&this.live?.035:0)+Math.sin(t*1.3+q.phase)*.006,z=lift-Math.sin(Math.min(1,q.push)*Math.PI*.5)*.06;q.g.position.z+=(z-q.g.position.z)*Math.min(1,dt*24);q.g.position.y=q.home[1]+Math.sin(t*1.1+q.phase*1.7)*.004;q.g.rotation.x=Math.sin(t*.9+q.phase)*.03;}
  if(performance.now()>this.ghostUntil)this.ghostN=0;const cur=this.live&&this.current?.id!==this.id?this.near(this.current,.16):undefined;this.ghostTiles.forEach((m,i)=>{const on=!!cur&&i<this.ghostN&&this.p?.phase==='play';if(on&&!m.visible)m.scale.setScalar(.1);m.visible=on;if(cur&&on){m.scale.setScalar(m.scale.x+(1-m.scale.x)*k);m.position.set(cur.x+(i-2)*.095,cur.y+Math.sin(t*3+i)*.008+.14,cur.z);}});
  if(this.answerOn)this.answer.forEach((a,i)=>{if(a.visible&&Math.abs(a.position.y-a.base.y)<.05)a.position.y=a.base.y+Math.sin(t*1.8+i*.6)*.02;});
 }
 // --- where everyone goes -------------------------------------------------------------------
 spot(i:number,n:number,p:PublicPlayer):Spot|undefined{const k=this.ringIndex(i,n);if(this.live&&this.r?.phase==='playing'&&this.p?.phase==='play'&&this.current?.id===p.id){const side=k%2?-1:1;return{at:[side*1.48,0,-2.28],yaw:-side*.42,pose:'stand'};}return this.flank(k);}
 shot():Shot{if(this.tall){const d=this.away(2.16,4.2);return{pos:[0,1.85,-2.95+d],look:[0,1.72,-2.95],fov:40,free:.12};}const d=Math.max(6.45,this.away(4.7,3.2));return{pos:[0,1.9,-2.95+d],look:[0,1.45,-2.95],fov:40,free:.3};}
 wide():Shot{return{pos:[2.6,2.7,4.4],look:[0,1.2,-1.5],fov:44,free:.6};}
 portrait():Shot{return this.small({pos:[1.5,1.75,3.1],look:[-.05,1.42,-2.4],fov:38});}
 badge(p:PublicPlayer){const w=this.p?.progress.find(x=>x.id===p.id);return w?`${p.score} pts${w.solved?' · solved':w.out?' · out':''}`:undefined;}
 isTurn(p:PublicPlayer){return this.p?.phase==='play'&&this.current?.id===p.id;}
}
