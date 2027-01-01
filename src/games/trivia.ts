import * as THREE from 'three';
import {triviaCategories,type TriviaCategory} from '../../shared/trivia';
import type {GameEvent,PublicPlayer,View} from '../../shared/types';
import {canvas,ease,FONT,Label,wrap} from '../core/kit';
import {Ask,box,cyl,glow,letter,model,PartyView,rug,sharedGeo,skin,TAU,torus,type Shot,type Spot,type V3} from './party';
import type {ActionButton} from './base';

const SZ=-3.1,SW=4.2,SH=1.42,PX=400,BULBS=56,slabGeo=sharedGeo(box(1.62,.36,.09,.05,2)),tileGeo=sharedGeo(box(.68,.46,.1,.05,2)),plateGeo=sharedGeo(box(3.1,.44,.09,.07,2)),bulbGeo=sharedGeo(new THREE.IcosahedronGeometry(.027,1));
const ink='#fbf6ff',night='#2b2c56',letters=['#ff9068','#46b8c4','#f0bf48','#a585ee'];
const cats:Record<TriviaCategory,string>={general:'#e8a33d',science:'#43b58b',sports:'#ef7a4c',history:'#c08552',geography:'#3f9fd0',movies:'#d8556b',music:'#a46be0',television:'#4f7fe0',computers:'#3bb0ab',games:'#e36bb0'};
/** Where contestants stand, from the middle of the stage outwards. */
const slots:[number,number][]=[[1.92,-2.15],[2.64,-2.6],[2.55,-1.5],[3.25,-2.05]];
interface Slab{g:THREE.Group;body:THREE.Mesh;label:Label;badge:THREE.Mesh;over:boolean;text:string;shake:number}
interface Podium{g:THREE.Group;lamp:THREE.Mesh;strip:THREE.Mesh;score:Label;n:number;flash:number}
/** A quiz show: the big screen asks, the bulbs around it are the clock, and everyone has a podium. */
export class TriviaView extends PartyView{
 protected crowd=true;
 private top=new THREE.Group();private screen!:THREE.CanvasTexture;private slabs:Slab[]=[];private tiles:{g:THREE.Group;over:boolean;id:TriviaCategory}[]=[];private plate=new THREE.Group();private plateText!:Label;private plateNote!:Label;private bulbs!:THREE.InstancedMesh;private podiums=new Map<string,Podium>();
 private ask!:Ask;private key0='';private layout='';private picked='';private wasTall?:boolean;private lampKey='';
 build(){
  const p=this.palette();this.add(rug(2.9,['#3a3263','#5a4a92','#342c5c','#4a3d7c'],[0,0,-1.75],.62));const rim=new THREE.Mesh(torus(2.9,.018,5,72),new THREE.MeshBasicMaterial({color:glow('#ffbf6b',1.7)}));rim.rotation.x=-Math.PI/2;rim.scale.y=.62;rim.position.set(0,.03,-1.75);this.add(rim);
  this.add(this.top);
  this.top.add(model(b=>{
   for(const s of[-1,1]){b.add(box(.16,4.4,.16,.03),'#3b3860',{at:[s*1.9,.6,SZ-.2]});
    for(let i=0;i<4;i++){const h=2.5-i*.34;b.add(box(.13,h,.1,.04,2),['#4a3f82','#554893','#4a3f82','#40376f'][i],{at:[s*(2.52+i*.24),h/2+.2,SZ-.3+i*.05]});b.add(box(.035,h-.25,.03,.012),glow(['#ff8f6b','#ffd070','#5fd0d6','#b08cff'][i],1.9),{at:[s*(2.52+i*.24),h/2+.2,SZ-.235+i*.05],kind:'glow'});}}
   b.add(box(SW+.42,SH+.42,.16,.1,3),'#e0a33e',{at:[0,2.36,SZ-.06],kind:'metal'});b.add(box(SW+.06,SH+.06,.05,.03),'#1d1c38',{at:[0,2.36,SZ+.02]});}));
  this.screen=canvas(SW*PX,SH*PX,()=>{});const s=new THREE.Mesh(new THREE.PlaneGeometry(SW,SH),new THREE.MeshBasicMaterial({map:this.screen,toneMapped:false}));s.position.set(0,2.36,SZ+.05);this.top.add(s);
  this.bulbs=new THREE.InstancedMesh(bulbGeo,new THREE.MeshBasicMaterial({toneMapped:false}),BULBS);const o=new THREE.Object3D(),w=SW+.23,h=SH+.23,len=2*(w+h);for(let i=0;i<BULBS;i++){let d=i/BULBS*len+w/2;d%=len;const at:V3=d<w?[d-w/2,h/2,0]:d<w+h?[w/2,h/2-(d-w),0]:d<2*w+h?[w/2-(d-w-h),-h/2,0]:[-w/2,-h/2+(d-2*w-h),0];o.position.set(at[0],2.36+at[1],SZ+.055);o.updateMatrix();this.bulbs.setMatrixAt(i,o.matrix);this.bulbs.setColorAt(i,new THREE.Color('#ffd890'));}this.top.add(this.bulbs);
  for(let i=0;i<4;i++){const g=new THREE.Group(),body=new THREE.Mesh(slabGeo,skin(night)),badge=new THREE.Mesh(sharedDisc,skin(letters[i],{rough:.35})),l=letter('ABCD'[i],'#2b2546',.8),label=new Label('',{width:1.18,height:.31,size:.135,weight:750,color:ink,align:'left',px:460});body.castShadow=true;badge.position.set(-.62,0,.045);badge.rotation.x=Math.PI/2;l.scale.setScalar(.19);l.position.set(-.62,0,.075);label.position.set(.16,0,.052);g.add(body,badge,l,label);const x:Slab={g,body,label,badge,over:false,text:'',shake:0};
   g.userData.pick={enabled:()=>g.visible&&this.can()&&!!x.text,hover:(on:boolean)=>{if(on&&!x.over)this.t.sfx.play('hover');x.over=on;},click:()=>this.choose(x)};this.slabs.push(x);this.add(g);}
  (Object.keys(triviaCategories) as TriviaCategory[]).forEach(id=>{const g=new THREE.Group(),m=new THREE.Mesh(tileGeo,skin(cats[id])),l=new Label(triviaCategories[id],{width:.62,height:.4,size:.105,weight:780,color:'#fffaf0',px:460,shadow:'rgba(40,20,40,.35)'});m.castShadow=true;l.position.z=.053;g.add(m,l);const x={g,over:false,id};g.userData.pick={enabled:()=>g.visible&&this.live&&this.r?.trivia?.master===this.id&&this.r.phase==='playing',hover:(on:boolean)=>{if(on&&!x.over)this.t.sfx.play('hover');x.over=on;},click:()=>{this.t.sfx.play('bloom');this.act('triviaBegin',{category:id});}};this.tiles.push(x);this.add(g);});
  const back=new THREE.Mesh(plateGeo,skin('#3a2f66'));back.castShadow=true;this.plateText=new Label('',{width:2.9,height:.34,size:.21,weight:780,color:'#ffe08a',px:360,glow:1.15});this.plateText.position.set(0,0,.052);this.plateNote=new Label('',{width:1.5,height:.15,size:.082,weight:700,color:'#e9e2ff',px:460,bg:'rgba(34,28,70,.86)',radius:.07});this.plateNote.position.set(0,-.34,.05);this.plate.add(back,this.plateText,this.plateNote);this.add(this.plate);
  this.arrange();
  if(!this.live){this.paintScreen('General knowledge','Which planet has the shortest day?','Question 1 of 10');['Mercury','Jupiter','Saturn','Neptune'].forEach((x,i)=>{this.slabs[i].text=x;this.slabs[i].label.set(x);});this.tiles.forEach(x=>x.g.visible=false);this.plate.visible=false;[p.accent,'#4fb3bf','#e4596a','#7bc67b'].forEach((c,i)=>{const d=this.podium(c,[3,5,2,4][i]);this.stand(d,i%2?-1:1,i>>1);});return;}
  this.ask=new Ask({placeholder:'Your answer',max:300,typed:n=>this.tell(n)});this.ask.onSend=text=>{const c=this.r.trivia?.current;if(c&&this.can()){this.t.sfx.play('tap');this.act('triviaAnswer',{text,question:c.id});}};
  this.tiles.forEach(x=>x.g.visible=false);this.slabs.forEach(x=>x.g.visible=false);this.plate.visible=false;
 }
 private podium(color:string,score:number):Podium{
  const g=new THREE.Group(),lamp=new THREE.Mesh(domeGeo,skin(color,{rough:.25,glow:.25})),strip=new THREE.Mesh(stripGeo,skin(color,{glow:.5})),l=new Label(String(score),{width:.4,height:.3,size:.27,weight:800,color:'#fff4cf',px:320,glow:1.15});
  g.add(model(b=>{b.add(box(.56,.84,.34,.06,2),'#43396f',{at:[0,.42,0],top:'#5a4d92'});b.add(box(.66,.07,.44,.03,2),'#e0a33e',{at:[0,.87,0],kind:'metal'});b.add(box(.46,.36,.02,.03),'#1f1d3b',{at:[0,.55,.17]});b.add(box(.62,.05,.4,.02),'#352d5b',{at:[0,.025,0]});b.add(cyl(.09,.1,.035,14,.01),'#2b2546',{at:[-.15,.915,.05]});}));
  lamp.position.set(-.15,.935,.05);strip.position.set(0,.27,.175);l.position.set(0,.55,.183);g.add(lamp,strip,l);g.scale.setScalar(.9);this.add(g);return{g,lamp,strip,score:l,n:score,flash:0};
 }
 private stand(p:Podium,side:number,row:number){const [x,z]=slots[row],yaw=-side*.32;p.g.position.set(side*x+Math.sin(yaw)*.42,0,z+Math.cos(yaw)*.42);p.g.rotation.y=yaw;}
 /** Wide screens keep the answers in a block; on a phone they stack under a raised screen. */
 private arrange(){
  const tall=this.live&&this.tall;if(tall===this.wasTall)return;this.wasTall=tall;this.top.scale.setScalar(tall?.75:1);this.top.position.set(0,tall?1.26:0,tall?SZ*.25:0);
  this.slabs.forEach((x,i)=>{const k=tall?1.5:1;x.g.position.set(tall?0:(i%2?.86:-.86),tall?1.99-.58*i:1.2-.45*(i>>1),SZ+.18);x.g.scale.setScalar(k);x.g.userData.k=k;});
  this.tiles.forEach((x,i)=>{const k=tall?.98:1;x.g.position.set(tall?(i%2?.4:-.4):(i%5-2)*.76,tall?2.04-.46*(i>>1):1.18-.53*Math.floor(i/5),SZ+.2);x.g.scale.setScalar(k);x.g.userData.k=k;});this.plate.position.set(0,tall?1.6:1.02,SZ+.2);
 }
 private paintScreen(tag:string,text:string,right:string,o:{color?:string;small?:string}={}){
  const cv=this.screen.image as HTMLCanvasElement,c=cv.getContext('2d')!,w=cv.width,h=cv.height,g=c.createRadialGradient(w/2,h*.45,40,w/2,h*.5,w*.62);g.addColorStop(0,'#463c86');g.addColorStop(.6,'#2e2a63');g.addColorStop(1,'#1c1a40');c.fillStyle=g;c.fillRect(0,0,w,h);
  c.save();c.translate(w/2,h*1.15);c.fillStyle='rgba(255,255,255,.028)';for(let i=-7;i<8;i++){c.save();c.rotate(i*.21);c.fillRect(-46,-w,92,w);c.restore();}c.restore();
  c.textBaseline='middle';c.font=`750 40px ${FONT}`;const tw=tag?c.measureText(tag).width+56:0;if(tag){c.fillStyle=o.color??'#e8a33d';c.beginPath();c.roundRect(48,40,tw,64,32);c.fill();c.fillStyle='#fffaf0';c.textAlign='left';c.fillText(tag,76,74);}
  c.textAlign='right';c.font=`650 36px ${FONT}`;c.fillStyle='rgba(235,228,255,.82)';c.fillText(right,w-56,74);
  let size=104,lines:string[]=[];do{c.font=`760 ${size}px ${FONT}`;lines=wrap(c,text,w-150);size*=.94;}while((lines.length*size*1.24>h-(tag?235:130)||lines.some(l=>c.measureText(l).width>w-120))&&size>24);
  c.textAlign='center';c.fillStyle='#fffaf2';const mid=h/2+(tag?28:0);lines.forEach((l,i)=>c.fillText(l,w/2,mid+(i-(lines.length-1)/2)*size*1.24));
  if(o.small){c.font=`550 21px ${FONT}`;c.fillStyle='rgba(225,218,255,.55)';c.fillText(o.small,w/2,h-30);}this.screen.needsUpdate=true;
 }
 // --- playing ------------------------------------------------------------------------------
 private get choices(){return this.r.rules.triviaFormat==='choices';}
 private can(){const t=this.r?.trivia;return!!t&&this.live&&!!this.me&&this.r.phase==='playing'&&t.phase==='question'&&t.master!==this.id&&!t.excluded?.includes(this.id)&&(!t.activePlayer||t.activePlayer===this.id)&&!(this.choices&&(t.attempted?.includes(this.id)||this.picked));}
 private choose(x:Slab){const t=this.r.trivia!;this.picked=x.text;x.over=false;this.t.sfx.play('knock');void this.char(this.id)?.play('slam');this.act('triviaAnswer',{text:x.text,question:t.current!.id});this.dress();}
 sync(r:View){
  const t=r.trivia;if(!t)return;const key=[t.phase,t.index,t.category,r.phase].join('|');this.seat(r);
  if(key!==this.key0){if(this.key0)this.t.hud.closeRadial();const phase=this.key0.split('|')[0],index=this.key0.split('|')[1];this.key0=key;if(String(t.index)!==index||phase==='choose')this.picked='';this.scene(r);}
  this.dress();this.guesses(r,(id,line)=>{const text=line.replace(/ — (incorrect|try again)\.$/,'');this.t.hud.say(id,text,{tone:'bad'});const c=this.char(id);c?.talk(.8);const d=this.podiums.get(id);if(d)d.flash=-1;this.t.sfx.play('wrong',{gain:id===this.id?.7:.3});if(id===this.id)void c?.play('facepalm');});
  if(r.phase==='playing')this.controls(r);
 }
 private scene(r:View){
  const t=r.trivia!,c=t.current,{e}=this.t,choose=t.phase==='choose',over=t.phase==='result'||r.phase==='finished';this.arrange();
  if(choose)this.paintScreen('Trivia',t.master===this.id?'Choose tonight’s category':`${this.name(t.master)} is choosing a category`,`${t.total} questions`);
  else if(c)this.paintScreen(triviaCategories[t.category!],c.question,`Question ${t.index+1} of ${t.total}`,{color:cats[t.category!],small:'Questions: Open Trivia DB (opentdb.com) · CC BY-SA 4.0'});
  this.tiles.forEach((x,i)=>{const was=x.g.visible;x.g.visible=choose;if(choose&&!was)e.tween(420,u=>x.g.scale.setScalar(Math.max(.01,u)*(x.g.userData.k??1)),{delay:i*50,ease:ease.back});});
  this.slabs.forEach((x,i)=>{const text=!choose&&this.choices?c?.choices[i]??'':'',fresh=text!==x.text;x.text=text;x.g.visible=!!text;if(fresh&&text){x.label.set(text);e.tween(460,u=>{x.g.rotation.x=(1-u)*1.5;x.g.scale.setScalar(Math.max(.01,u)*(x.g.userData.k??1));},{delay:350+i*110,ease:ease.back});}});
  const known=c?.answer,show=!choose&&!!c&&(!this.choices||!!t.master&&t.master===this.id&&!over)&&!!known;this.plate.visible=show&&(!this.choices);
  if(this.plate.visible){this.plateText.set(known!);this.plateNote.visible=!over;this.plateNote.set('Only you can see the answer');e.tween(520,u=>{this.plate.rotation.x=(1-u)*Math.PI;this.plate.scale.setScalar(Math.max(.01,u));},{ease:ease.back});}
 }
 /** Colours that say what happened: picked, right, wrong, still open. */
 private dress(){
  const t=this.r.trivia;if(!t)return;const over=t.phase==='result'||this.r.phase==='finished',answer=t.current?.answer;
  for(const x of this.slabs){const right=!!answer&&x.text===answer,mine=x.text===this.picked&&!!x.text;x.body.material=right&&over?skin('#37b26c',{glow:.45}):mine?skin(over?'#a9465a':'#d99a2f',{glow:.12}):right?skin('#3d5f63'):over?skin('#242445'):skin(night);x.label.set(x.text,over&&!right?'#a9a5cc':ink);}
  const key=JSON.stringify([t.attempted,t.excluded,t.activePlayer,t.winner,t.phase,this.r.players.map(p=>[p.id,p.score,p.color])]);if(key===this.lampKey)return;this.lampKey=key;
  for(const p of this.r.players){const d=this.podiums.get(p.id);if(!d)continue;const out=t.excluded?.includes(p.id),done=t.attempted?.includes(p.id)&&!over,win=over&&t.winner===p.id,on=!t.activePlayer||t.activePlayer===p.id;d.lamp.material=win?skin('#58e08c',{glow:1.6}):out?skin('#a33a44'):done?skin('#77708f'):skin(p.color,{rough:.25,glow:on&&!over?.7:.1});d.strip.material=win?skin('#58e08c',{glow:1.6}):skin(on?p.color:'#5d5580',{glow:on?.5:0});if(d.n!==p.score){d.n=p.score;d.flash=1;}d.score.set(String(p.score));}
 }
 private seat(r:View){
  const ids=new Set<string>(),t=r.trivia;for(const [i,p] of r.players.entries()){if(p.id===t?.master)continue;ids.add(p.id);const at=this.place(i,r.players.length,p.id);let d=this.podiums.get(p.id);if(!d){d=this.podium(p.color,p.score);this.podiums.set(p.id,d);this.lampKey='';}this.stand(d,at.side,at.row);}
  for(const [id,d] of this.podiums)if(!ids.has(id)){d.g.removeFromParent();this.podiums.delete(id);}
 }
 /** The quiz master has the inside left; everyone else fills in, the local player first on the right. */
 private place(i:number,n:number,id:string){const m=this.r?.trivia?.master||undefined,mi=m?this.r.players.findIndex(p=>p.id===m):-1;let k=this.ringIndex(i,n);if(id===m)return{side:-1,row:0};if(mi>=0){const mk=this.ringIndex(mi,n);if(k>mk)k--;}const list:[number,number][]=mi>=0?[[1,0],[1,1],[-1,1],[1,2],[-1,2],[-1,3],[1,3]]:[[1,0],[-1,0],[1,1],[-1,1],[1,2],[-1,2],[1,3],[-1,3]];const [side,row]=list[k%list.length];return{side,row};}
 private controls(r:View){
  const t=r.trivia!,{hud}=this.t,boss=t.master===this.id&&!!this.me,count=`Question ${t.index+1} of ${t.total}`,out=t.excluded?.includes(this.id),tried=this.choices&&!!t.attempted?.includes(this.id);let actions:ActionButton[]=[];
  if(t.phase==='choose')hud.status({title:boss?'Pick a category':`${this.name(t.master)} is picking a category`,sub:boss?'You are the quiz master':'Get ready',tone:boss?'main':'plain'});
  else if(t.phase==='question'){
   const mine=t.activePlayer===this.id,title=boss?'You are the quiz master':out?'You are out of this one':tried?'Locked in':t.activePlayer?mine?'This one is yours':`${this.name(t.activePlayer)} is answering`:this.me?'First right answer scores':'Everyone is answering';
   hud.status({title,sub:count,ends:t.ends,total:r.rules.triviaSeconds,tone:this.can()?'main':'plain'});
   if(boss){const open=r.players.filter(p=>p.id!==t.master&&p.connected&&!t.excluded?.includes(p.id)&&(!t.activePlayer||p.id===t.activePlayer));actions=[{id:'award',label:'Award the point',icon:'star',tone:'main',disabled:!open.length,onClick:()=>open.length===1?this.award(open[0].id):hud.radial({x:innerWidth/2,y:innerHeight*.72},open.map(p=>({label:p.name,icon:'star',color:p.color,onClick:()=>this.award(p.id)})),{title:'Who said it?'})},{id:'skip',label:'Skip question',icon:'skip',onClick:()=>this.act('triviaSkip')}];}
  }else{
   const won=t.winner?this.name(t.winner):'';hud.status({title:won?`${won} got it!`:t.reason==='timeout'?'Time’s up':'Nobody got it',sub:t.current?.answer?`It was ${t.current.answer}`:count,ends:t.nextAt,total:4,tone:won?t.winner===this.id?'good':'warm':'plain'});
   if((boss||!t.master&&r.host===this.id)&&t.index+1<t.total)actions=[{id:'next',label:'Next question',icon:'next',tone:boss?'main':'plain',key:'Enter',onClick:()=>this.act('triviaNext')}];
  }
  hud.actions(actions);const typing=this.can()&&!this.choices;hud.tray(typing?this.ask.node:undefined);if(typing)this.ask.focus();
 }
 private award(target:string){this.act('triviaAward',{target});}
 radial(id:string){const t=this.r?.trivia;return this.live&&t?.phase==='question'&&this.r.phase==='playing'&&t.master===this.id&&id!==this.id&&!t.excluded?.includes(id)&&(!t.activePlayer||t.activePlayer===id)?[{label:'Award point',icon:'star',tone:'good' as const,onClick:()=>this.award(id)}]:[];}
 lobby():ActionButton[]{
  const r=this.r;if(r.rules.triviaHostMode!=='master'||!this.me)return[];const holder=r.players.find(p=>p.id===r.triviaMaster),mine=holder?.id===this.id;
  return[{id:'quizmaster',label:mine?'You host the quiz':holder?`${holder.name} hosts the quiz`:'Host the quiz',icon:'mic',tone:mine?'good':holder?'plain':'warm',disabled:!!holder&&!mine,note:mine?'Click to step down':undefined,onClick:()=>this.act('triviaVolunteer')}];
 }
 event(ev:GameEvent){
  const {sfx,fx,hud,stage}=this.t,c=this.char(ev.actor),d=ev.data as any,look=new THREE.Vector3(0,2.3+this.top.position.y,SZ);
  if(ev.kind==='triviaQuestion'){sfx.play('reveal');stage.gazeAll(look);}
  if(ev.kind==='triviaCorrect'&&ev.actor){sfx.play('correct');void c?.play('cheer');for(const p of this.r.players)if(p.id!==ev.actor)void this.char(p.id)?.play(Math.random()<.6?'clap':'shrug');const a=stage.above(ev.actor);if(a){fx.sparks(a,'#ffd866',30);fx.text('+1',a.clone().setY(a.y+.2),{color:'#ffe08a',size:.18});}hud.say(ev.actor,this.r.trivia?.current?.answer??'Got it!',{tone:'good'});if(ev.actor===this.id)fx.confetti([0,3,-2.4],80);}
  if(ev.kind==='triviaResult'){sfx.play(d.reason==='timeout'?'gong':'whoosh',{gain:.5});for(const p of this.r.players)if(p.id!==this.r.trivia?.master)void this.char(p.id)?.play('shrug');}
 }
 private c=new THREE.Color();
 frame(dt:number,t:number){
  super.frame(dt,t);if(this.live)this.arrange();const s=this.live?this.r?.trivia:undefined,q=Math.min(1,dt*13),run=s?.phase==='question'&&this.r.phase==='playing',left=run?Math.max(0,(s!.ends-this.t.net.now())/1000/this.r.rules.triviaSeconds):0;
  for(let i=0;i<BULBS;i++){const on=run?i/BULBS<left:(i+Math.floor(t*5))%3===0;this.c.set(run&&left<.25?'#ff6a55':i%2?'#ffd890':'#ffb765').multiplyScalar(on?1.9:.2);this.bulbs.setColorAt(i,this.c);}this.bulbs.instanceColor!.needsUpdate=true;
  this.slabs.forEach((x,i)=>{const z=SZ+.18+(x.over&&this.can()?.13:0)+Math.sin(t*1.2+i)*.008;x.g.position.z+=(z-x.g.position.z)*q;});this.tiles.forEach((x,i)=>{const z=SZ+.2+(x.over?.16:0)+Math.sin(t*1.4+i*.8)*.012;x.g.position.z+=(z-x.g.position.z)*q;});
  for(const d of this.podiums.values()){if(d.flash){const f=Math.max(0,Math.abs(d.flash)-dt*1.6);d.g.position.y=d.flash>0?Math.abs(Math.sin(f*TAU))*.07:0;d.g.rotation.z=d.flash<0?Math.sin(f*30)*.03*f:0;d.flash=Math.sign(d.flash)*f;}}
 }
 spot(i:number,n:number,p:PublicPlayer):Spot|undefined{if(!this.live||!this.r?.trivia)return this.flank(this.ringIndex(i,n),{x:2.3,z:-.85,dz:.62});const{side,row}=this.place(i,n,p.id),[x,z]=slots[row];return{at:[side*x,0,z],yaw:-side*.32,pose:'stand'};}
 shot():Shot{if(this.tall){const d=this.away(3.72,5);return{pos:[0,1.6,SZ+d],look:[0,1.5,SZ],fov:40,free:.25};}const d=this.away(6.5,3.95);return{pos:[0,1.95,SZ+d],look:[0,1.68,SZ],fov:40,free:.3};}
 wide():Shot{return{pos:[2.9,2.6,3.2],look:[0,1.35,-1.9],fov:46,free:.6};}
 portrait():Shot{return this.small({pos:[1.9,1.9,2.6],look:[.1,1.55,-2.6],fov:42});}
 badge(p:PublicPlayer){return this.r?.trivia?.master===p.id?undefined:`${p.score} pts`;}
 mark(p:PublicPlayer){const r=this.r,t=r?.trivia;if((t?.master||r?.triviaMaster)===p.id&&r?.rules.triviaHostMode==='master')return'quiz master';if(t?.excluded?.includes(p.id))return'out this question';return t?.phase==='question'&&t.attempted?.includes(p.id)?'answered':undefined;}
 isTurn(p:PublicPlayer){const t=this.r?.trivia;return t?.phase==='choose'?t.master===p.id:t?.phase==='question'&&t.activePlayer===p.id;}
}
const sharedDisc=sharedGeo(cyl(.135,.135,.05,20,.012)),domeGeo=sharedGeo(new THREE.SphereGeometry(.075,12,6,0,TAU,0,Math.PI/2)),stripGeo=sharedGeo(box(.48,.035,.02,.01));
