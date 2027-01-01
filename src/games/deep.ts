import * as THREE from 'three';
import type {DeepRecapPage} from '../../shared/deep-picks';
import type {GameEvent,PublicPlayer,View} from '../../shared/types';
import {canvas,clamp,ease,extrude,FONT,hash,Label,wrap} from '../core/kit';
import {el,esc} from '../ui/hud';
import {icon} from '../ui/icons';
import {Ask,ball,blob,box,cone,cyl,glow,mats,model,orb,PartyView,rug,sharedGeo,skin,TAU,tone,torus,tube,type Shot,type Spot,type V3} from './party';

const SZ=-2.75,SW=4,SH=.94,PX=360,rare=['#8fb7c9','#f0bf48','#ef6f8e'],rareName=['Common','Uncommon','Rare'];
const heartGeo=sharedGeo(extrude([[0,-.055],[.052,0],[.056,.026],[.042,.046],[.02,.046],[0,.026],[-.02,.046],[-.042,.046],[-.056,.026],[-.052,0]],.018,.008)),tagGeo=sharedGeo(box(1,1,.03,.012));
interface Tag{g:THREE.Group;key:string;at:THREE.Vector3;phase:number}
/** An underwater picnic: a category on the sign, answers that float up as tags, and a puffer fish with a very short temper. */
export class DeepView extends PartyView{
 private sign!:THREE.CanvasTexture;private signKey='';private prompt='';private tags:Tag[]=[];private tagKey='';private fish=new THREE.Group();private body=new THREE.Group();private spikes:THREE.Object3D[]=[];private fins:THREE.Object3D[]=[];private lids:THREE.Object3D[]=[];private fishAt=new THREE.Vector3(0,1.25,0);private popped=0;private inflate=0;private carrier='';
 private hearts=new Map<string,THREE.Group>();private bubbles!:THREE.InstancedMesh;private seeds:number[]=[];private ask!:Ask;private field=el('div','tray-col');private offer?:HTMLElement;private offerSerial=-1;private serial=-1;protected mini=.74;private shells=new Map<string,Label>();private tick=0;
 private pages={index:0,start:0,filter:'picked',query:'',request:0};private recapBody?:HTMLElement;private want=0;
 build(){
  const p=this.palette();this.add(rug(2.3,['#2f7f95','#3f9fae','#2b6f8b','#59b8bd'],[0,0,0]));
  // A round table that is really a fish bowl.
  this.add(model(b=>{b.add(cyl(.93,.86,.09,28,.025),'#d9b98a',{at:[0,.72,0],top:'#f0dcb0'});b.add(cyl(.3,.44,.62,14,.03),'#c79b63',{at:[0,.36,0]});b.add(cyl(.55,.6,.07,18,.02),'#a97c4b',{at:[0,.04,0]});b.add(torus(.93,.028,6,40),'#e8c98f',{at:[0,.74,0],rot:[Math.PI/2,0,0]});
   for(let i=0;i<11;i++){const a=i/11*TAU+.2,r=.72;b.add(blob(.035,1,.3,i+2,.5),['#f3d3c4','#e79a86','#f6ecd8'][i%3],{at:[Math.cos(a)*r,.785,Math.sin(a)*r],rot:[0,a,0]});}
   // Seaweed and coral around the base of the bowl.
   for(let i=0;i<7;i++){const a=i/7*TAU,r=.25,h=.09+.07*((i*37)%5)/5;b.add(tube([[Math.cos(a)*r,.77,Math.sin(a)*r],[Math.cos(a)*r*1.12,.77+h*.5,Math.sin(a)*r*1.05],[Math.cos(a+.2)*r*1.05,.77+h,Math.sin(a+.2)*r]],.01,4,8),i%2?'#4ea56f':'#ef8f74');}b.add(cyl(.2,.22,.05,20,.01),'#b98a55',{at:[0,.79,0]});}));
  const bowl=new THREE.Group();bowl.position.set(0,.27,0);bowl.scale.setScalar(.66);this.add(bowl);const glass=new THREE.Mesh(new THREE.SphereGeometry(.3,24,16,0,TAU,.62,Math.PI-.62),mats.glass);glass.position.y=1.05;const water=new THREE.Mesh(new THREE.CircleGeometry(.27,28),new THREE.MeshStandardMaterial({color:'#7fd6e6',transparent:true,opacity:.5,roughness:.1}));water.rotation.x=-Math.PI/2;water.position.y=1.17;const rim=model(b=>b.add(torus(.178,.014,6,28),'#cfeef2',{at:[0,1.29,0],rot:[Math.PI/2,0,0],kind:'gloss'}));bowl.add(glass,water,rim,model(b=>{b.add(cyl(.19,.12,.05,16,.01),'#ecd9ae',{at:[0,.82,0]});for(let i=0;i<7;i++)b.add(ball(.022+.008*(i%3),1),['#8fa9b5','#e6b89a','#6f8d9e'][i%3],{at:[Math.cos(i*2.4)*.11,.855,Math.sin(i*2.4)*.11]});b.add(tube([[.05,.85,0],[.08,.95,.02],[.05,1.06,0]],.01,4,8),'#4ea56f');}));
  this.buildSign();this.buildFish();
  this.bubbles=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),new THREE.MeshStandardMaterial({color:'#d8f7ff',transparent:true,opacity:.42,roughness:.05,emissive:'#6fc6d8',emissiveIntensity:.35}),46);for(let i=0;i<46;i++)this.seeds.push((i*.61803)%1);this.bubbles.frustumCulled=false;this.add(this.bubbles);
  if(!this.live){this.paintSign('Things you find on a beach','Rare answers score more');this.setTags([['Driftwood',3,'#e4596a'],['Sandcastle',1,'#4fb3bf'],['Shell',1,'#f0bf48'],['Lighthouse',2,'#7bc67b'],['Metal detector',3,'#9d7be0']].map(([label,points,color],i)=>({label:String(label),points:Number(points),color:String(color),key:'p'+i})));this.fish.visible=true;this.inflate=.45;return;}
  this.ask=new Ask({placeholder:'Your answer',max:80,keep:true,typed:n=>this.tell(n)});this.field.append(this.ask.node);this.ask.onSend=text=>{const d=this.r.deep;if(d&&this.can()){this.clearOffer();this.t.sfx.play('bubble');this.act('deepAnswer',{text,serial:d.serial});}};
 }
 /** Driftwood sign hung with rope, in front of a reef. */
 private buildSign(){
  this.add(model(b=>{b.add(box(SW+.34,SH+.32,.1,.06,2),'#a9794a',{at:[0,2.52,SZ-.05],top:'#c4935c'});b.add(box(SW+.06,SH+.05,.03,.02),'#123f52',{at:[0,2.52,SZ+.015]});
   for(const s of[-1,1]){b.add(cyl(.07,.1,2.9,8,.02),'#8c6239',{at:[s*2.24,1.42,SZ-.12],rot:[0,0,s*.03]});b.add(torus(.095,.02,5,12),'#e3cfa2',{at:[s*2.22,2.72,SZ-.12],rot:[Math.PI/2,0,0]});b.add(torus(.095,.02,5,12),'#e3cfa2',{at:[s*2.22,2.3,SZ-.12],rot:[Math.PI/2,0,0]});
    b.add(tube([[s*2.18,2.76,SZ-.02],[s*2.06,2.9,SZ+.03],[s*1.88,3,SZ]],.016,5,10),'#e3cfa2');
    // Reef at the foot of the posts.
    for(let i=0;i<6;i++){const x=s*(1.9+((i*53)%10)/10*.95),z=SZ-.1+((i*31)%10)/10*.6,h=.22+((i*17)%10)/10*.42,c=['#ef8f74','#f0bf48','#d9698f','#6fc3b4','#9b7be0','#f3a071'][i];if(i%3===0){for(let k=0;k<5;k++){const a=k/5*TAU;b.add(tube([[x,0,z],[x+Math.cos(a)*h*.22,h*.6,z+Math.sin(a)*h*.22],[x+Math.cos(a+.3)*h*.4,h*1.25,z+Math.sin(a+.3)*h*.34]],.03,5,8),c);b.add(ball(.042,1),tone(c,.08),{at:[x+Math.cos(a+.3)*h*.4,h*1.27,z+Math.sin(a+.3)*h*.34]});}}else if(i%3===1)b.add(blob(h*.62,2,.16,i+4,.8),c,{at:[x,h*.32,z]});else for(let k=-1;k<2;k++)b.add(cyl(.05,.075,h*(1.2-Math.abs(k)*.35),8,.012),c,{at:[x+k*.13,h*.55,z],top:tone(c,.14)});}
    b.add(blob(.26,1,.3,s+7,.6),'#7a8b93',{at:[s*2.65,.1,SZ+.35]});}
   b.add(orb(.09,8,6),'#f6ecd8',{at:[-1.94,1.99,SZ+.03],scale:[1,1,.4]});for(let i=0;i<5;i++)b.add(cone(.045,.13,4),'#ef8f74',{at:[1.94+Math.cos(i/5*TAU+Math.PI/2)*.065,3.02+Math.sin(i/5*TAU+Math.PI/2)*.065,SZ+.03],rot:[0,0,i/5*TAU],scale:[1,1,.5]});}));
  this.sign=canvas(SW*PX,SH*PX,()=>{});const s=new THREE.Mesh(new THREE.PlaneGeometry(SW,SH),new THREE.MeshBasicMaterial({map:this.sign,toneMapped:false}));s.position.set(0,2.52,SZ+.035);this.add(s);
 }
 private paintSign(text:string,small:string){
  const key=text+'|'+small;if(key===this.signKey)return;this.signKey=key;const cv=this.sign.image as HTMLCanvasElement,c=cv.getContext('2d')!,w=cv.width,h=cv.height,g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#2a90a6');g.addColorStop(1,'#134a66');c.fillStyle=g;c.fillRect(0,0,w,h);
  for(let i=0;i<9;i++){c.fillStyle=`rgba(210,250,255,${.03+.012*(i%3)})`;c.beginPath();c.moveTo(i*w/7-90,0);c.lineTo(i*w/7+10,0);c.lineTo(i*w/7-150,h);c.lineTo(i*w/7-320,h);c.fill();}
  let size=92,lines:string[]=[];do{c.font=`780 ${size}px ${FONT}`;lines=wrap(c,text,w-110);size*=.94;}while((lines.length*size*1.18>h-92||lines.some(l=>c.measureText(l).width>w-90))&&size>26);
  c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fffaf0';lines.forEach((l,i)=>c.fillText(l,w/2,h/2-24+(i-(lines.length-1)/2)*size*1.18));c.font=`650 32px ${FONT}`;c.fillStyle='rgba(222,248,255,.85)';c.fillText(small,w/2,h-36);this.sign.needsUpdate=true;
 }
 private buildFish(){
  const f=this.body;f.add(model(b=>{b.add(orb(.2,18,14),'#f2c14e',{top:'#d99a2f',jitter:.03});b.add(orb(.186,16,12),'#fff3d6',{at:[0,-.03,.012],scale:[.99,.93,1]});for(let i=0;i<11;i++){const a=i*2.4,y=.09+((i*37)%10)/10*.09;b.add(orb(.022+.009*(i%3),7,5),'#a9682a',{at:[Math.cos(a)*Math.sqrt(.04-y*y)*1,y,Math.sin(a)*Math.sqrt(.04-y*y)],scale:[1,.45,1]});}
   b.add(torus(.032,.014,6,12),'#e08a6a',{at:[0,-.035,.196],scale:[1,.75,1]});b.add(orb(.02,8,6),'#7a2f3a',{at:[0,-.035,.194]});for(const s of[-1,1])b.add(orb(.026,8,6),'#f7a68d',{at:[s*.105,-.03,.158],scale:[1,.7,.4]});}));
  for(const s of[-1,1]){const eye=new THREE.Group();eye.position.set(s*.083,.062,.155);eye.add(model(b=>{b.add(orb(.049,12,9),'#ffffff',{kind:'gloss'});b.add(orb(.026,10,8),'#2a2230',{at:[s*-.006,0,.031],kind:'gloss'});b.add(orb(.008,6,5),glow('#ffffff',1.4),{at:[s*-.014,.013,.052],kind:'glow'});}));const lid=model(b=>b.add(new THREE.SphereGeometry(.052,12,7,0,TAU,0,Math.PI*.5),'#d99a2f'));eye.add(lid);this.lids.push(lid);f.add(eye);
   const fin=model(b=>b.add(extrude([[0,.03],[.12,.075],[.15,.02],[.13,-.05],[0,-.035]],.012,.004),'#ef9a3d'));fin.position.set(s*.185,-.01,0);fin.scale.x=s;this.fins.push(fin);f.add(fin);}
  const tail=model(b=>b.add(extrude([[0,.03],[.1,.09],[.13,0],[.1,-.09],[0,-.03]],.012,.004),'#ef9a3d'));tail.position.set(0,0,-.19);tail.rotation.y=Math.PI/2;this.fins.push(tail);f.add(tail);const top=model(b=>b.add(extrude([[-.05,0],[-.02,.09],[.05,.06],[.06,0]],.012,.004),'#ef9a3d'));top.position.set(0,.19,-.02);top.rotation.y=Math.PI/2;f.add(top);
  for(let i=0;i<54;i++){const y=1-(i+.5)/54*2,r=Math.sqrt(1-y*y),a=i*2.39996,n=new THREE.Vector3(Math.cos(a)*r,y,Math.sin(a)*r);if(n.z>.72&&n.y>-.5&&n.y<.62)continue;const m=new THREE.Mesh(spikeGeo,skin('#fff0c9'));m.position.copy(n).multiplyScalar(.193);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),n);this.spikes.push(m);f.add(m);}
  this.fish.add(f);this.add(this.fish);this.fish.visible=false;
 }
 // --- answers in the water -------------------------------------------------------------
 private setTags(list:{label:string;points:number;color:string;key:string}[]){
  const key=list.map(x=>x.key+x.points).join();if(key===this.tagKey)return;this.tagKey=key;const keep=new Set(list.map(x=>x.key));for(const t of [...this.tags])if(!keep.has(t.key)){this.tags.splice(this.tags.indexOf(t),1);this.t.e.tween(420,u=>{t.g.position.y+=.02;t.g.scale.setScalar(Math.max(.01,1-u));},{done:()=>t.g.removeFromParent()});}
  const shown=list.slice(-15),n=shown.length;shown.forEach((x,i)=>{let t=this.tags.find(y=>y.key===x.key);const row=Math.floor(i/5),inRow=Math.min(5,n-row*5),col=i%5,at=new THREE.Vector3((col-(inRow-1)/2)*(row%2?.86:.9),1.8-row*.31,SZ+.32+.05*row);
   if(!t){const w=clamp(x.label.length*.062+(x.points?.3:.16),.42,.8),g=new THREE.Group(),b=new THREE.Mesh(tagGeo,skin('#fdf6e3'));b.scale.set(w,.22,1);b.castShadow=true;const s=new THREE.Mesh(tagGeo,skin(x.color));s.scale.set(.03,.22,1.15);s.position.x=-w/2+.02;const l=new Label(x.label,{width:w-(x.points?.24:.08),height:.19,size:.098,weight:760,color:'#2f3a46',px:460});l.position.set(x.points?-.075:.015,0,.018);g.add(b,s,l);if(x.points){const c=rare[Math.min(2,x.points-1)],d=new THREE.Mesh(coinGeo,skin(c,{rough:.3}));d.rotation.x=Math.PI/2;d.position.set(w/2-.12,0,.012);const m=new Label(String(x.points),{width:.17,height:.17,size:.125,weight:820,color:'#fffdf6',px:420});m.position.set(w/2-.12,0,.036);g.add(d,m);}
    g.position.set(0,1.25,0);g.scale.setScalar(.01);this.add(g);t={g,key:x.key,at,phase:hash(x.key)%100/16};this.tags.push(t);const from=g.position.clone();this.t.e.tween(900,u=>{g.scale.setScalar(Math.max(.01,Math.min(1,u*1.6)));g.position.lerpVectors(from,t!.at,u);g.position.y+=Math.sin(u*Math.PI)*.3;},{ease:ease.out});}
   t.at.copy(at);});
 }
 // --- state ---------------------------------------------------------------------------------
 private can(){const d=this.r?.deep;return!!d&&this.live&&this.myTurn&&this.r.phase==='playing'&&this.r.busyUntil<=this.t.net.now();}
 sync(r:View){
  const d=r.deep;if(!d)return;const puffer=d.mode==='puffer';if(d.prompt!==this.prompt){if(puffer&&this.prompt&&d.serial&&r.phase==='playing'){this.t.sfx.play('bloom');this.t.hud.banner('New category!',{ms:1000});}this.prompt=d.prompt;}this.paintSign(d.prompt,puffer?`${d.used.length?d.used.length+' said so far':'Say it, then pass the puffer'}`:`Round ${d.round} of ${r.rules.deepRounds} · rare answers score more`);
  this.setTags(d.used.map(x=>({label:x.label,points:puffer?0:x.awarded??x.points,color:this.player(x.player)?.color??'#8fb7c9',key:d.prompt+x.label})));
  this.fish.visible=puffer&&r.phase==='playing'&&performance.now()>this.popped;this.carrier=r.players[r.turn]?.id??'';if(d.serial!==this.offerSerial)this.clearOffer();if(d.serial!==this.serial){this.serial=d.serial;this.ask.input.value='';}
  this.syncHearts(r);if(r.phase!=='playing')return;const mine=this.myTurn,{hud}=this.t,who=this.name(this.current?.id),seconds=puffer?Math.max(4,r.rules.deepSeconds-Math.floor(d.serial/4)):r.rules.deepSeconds,lives=d.lives[this.id]??0;
  hud.status({title:mine?puffer?'Answer before it pops!':'Your turn: name one':puffer?`${who} has the puffer`:`${who} is thinking`,sub:puffer?this.me?lives>0?`${lives} ${lives===1?'life':'lives'} left`:'You are out. Enjoy the show':d.last:/^Name an answer/.test(d.last)?'It has to fit the sign':d.last,ends:d.ends,total:seconds,tone:mine?'main':'plain'});
  hud.actions(mine&&r.rules.allowSkipping?[{id:'pass',label:puffer?'Pass and lose a life':'Pass',icon:'skip',onClick:()=>this.act('deepPass',{serial:d.serial})}]:[]);
  if(mine){this.ask.set(puffer?'Quick, name one':'Name something rare');hud.tray(this.field);this.ask.focus();}else hud.tray();
 }
 private syncHearts(r:View){
  const d=r.deep!,on=d.mode==='puffer';for(const p of r.players){let g=this.hearts.get(p.id);if(!on){g?.removeFromParent();this.hearts.delete(p.id);continue;}if(!g){g=new THREE.Group();this.hearts.set(p.id,g);this.add(g);}const n=Math.max(0,d.lives[p.id]??0),total=Math.max(n,r.rules.deepLives);
   while(g.children.length<total){const m=new THREE.Mesh(heartGeo,skin('#ef4f63',{rough:.25,glow:.18}));m.castShadow=true;g.add(m);}g.children.forEach((m,i)=>{(m as THREE.Mesh).material=i<n?skin('#ef4f63',{rough:.25,glow:.18}):skin('#5c6b75');m.userData.full=i<n;m.position.x=(i-(total-1)/2)*.115;});}
  for(const [id,g] of this.hearts)if(!r.players.some(p=>p.id===id)){g.removeFromParent();this.hearts.delete(id);}
 }
 /** The server recognised a near miss: offer the exact answer as one tap. */
 message(m:any){
  if(m.type==='deepCorrection'){const d=this.r?.deep;if(!d||m.serial!==d.serial||!this.can())return;this.clearOffer();this.offerSerial=m.serial;this.t.sfx.play('bloom');const b=el('button','offer glass',`${icon('wand',20)}<span>Did you mean <strong>${esc(String(m.correction))}</strong>?</span><kbd>↵</kbd>`) as HTMLButtonElement;b.type='button';b.onclick=()=>{if(this.can()){this.act('deepAnswer',{text:String(m.correction),serial:m.serial});this.ask.input.value='';}this.clearOffer();};this.field.prepend(b);this.offer=b;this.ask.input.value=String(m.correction);this.ask.input.select();return;}
  if(m.type==='deepRecapPage')this.showPage(m as DeepRecapPage&{request:number});
 }
 private clearOffer(){this.offer?.remove();this.offer=undefined;}
 event(ev:GameEvent){
  const {sfx,fx,hud,e,stage}=this.t,d=ev.data as any,c=this.char(ev.actor),puffer=this.r.deep?.mode==='puffer';
  if(ev.kind==='deepCorrect'&&ev.actor){const last=this.r.deep?.used.at(-1),label=last?.label??/answered (.+?)( for| and)/.exec(d.text)?.[1]??'';if(label)hud.say(ev.actor,label,{tone:'good'});sfx.play(d.points>=3?'magic':'correct');void c?.play(puffer?'throwOver':d.points>=3?'cheer':'yes');const a=stage.above(ev.actor);if(a&&d.points){const k=Math.min(2,d.points-1);fx.text(`+${d.points} ${rareName[k].toLowerCase()}`,a.clone().setY(a.y+.2),{color:rare[k],size:.15});if(d.points>=3)fx.sparks(a,rare[2],34);}if(puffer)sfx.play('whoosh',{gain:.5});else fx.burst([0,1.2,0],{n:14,color:['#d8f7ff','#8fe0ee'],speed:.7,up:1.1,size:.02,life:1,gravity:-.6});}
  if(ev.kind==='deepMiss'&&ev.actor){
   if(puffer){this.popped=performance.now()+950;this.fish.visible=false;const at=this.fish.position.clone();sfx.play('pop');sfx.play('explode',{gain:.35});e.shake(.35);fx.burst(at,{n:44,color:['#f2c14e','#fff3d6','#ef9a3d'],speed:2.2,up:.9,size:.028,life:.9,gravity:3});fx.splash(at,'#9fe6f2',30);void c?.play('gasp');for(const p of this.r.players)if(p.id!==ev.actor&&Math.random()<.6)void this.char(p.id)?.play('laugh');if((this.r.deep?.lives[ev.actor]??1)<=0)e.after(900,()=>{void c?.play('cry');});e.after(960,()=>{if(this.live&&this.r?.phase==='playing')this.fish.visible=true;sfx.play('bubble');});}
   else{sfx.play('wrong',{gain:.6});void c?.play('shrug');hud.say(ev.actor,'Pass',{tone:'bad',ms:1400});}
  }
 }
 private v=new THREE.Vector3();private o=new THREE.Object3D();
 frame(dt:number,t:number){
  super.frame(dt,t);const d=this.live?this.r?.deep:undefined,play=d&&this.r.phase==='playing',q=Math.min(1,dt*5);
  for(const x of this.tags){this.v.copy(x.at);this.v.y+=Math.sin(t*.9+x.phase)*.022;if(!this.live||x.g.scale.x>.98)x.g.position.lerp(this.v,Math.min(1,dt*3));if(!this.live)x.g.scale.setScalar(1);x.g.rotation.z=Math.sin(t*.7+x.phase)*.03;x.g.rotation.y=Math.sin(t*.5+x.phase*2)*.09;}
  for(let i=0;i<46;i++){const s=this.seeds[i],u=(t*(.07+s*.06)+s*7)%1,a=s*TAU*5,r=i<12?.065:1.5+s*1.6,y=i<12?.85+u*.19:u*3.1;this.o.position.set(Math.cos(a)*r+Math.sin(t*1.3+i)*.04,y,(i<12?0:-1.6)+Math.sin(a)*r*.7);this.o.scale.setScalar((i<12?.006:.016+s*.024)*Math.sin(Math.min(1,u*1.02)*Math.PI));this.o.updateMatrix();this.bubbles.setMatrixAt(i,this.o.matrix);}this.bubbles.instanceMatrix.needsUpdate=true;
  if(play&&d!.mode==='puffer'){
   const secs=Math.max(4,this.r.rules.deepSeconds-Math.floor(d!.serial/4)),left=clamp((d!.ends-this.t.net.now())/1000/secs);this.inflate=1-left;const c=this.char(this.carrier);if(c){this.v.set(0,c.stance==='sit'?1.02:1.1,.62+.16*this.inflate).applyAxisAngle(THREE.Object3D.DEFAULT_UP,c.rotation.y).add(c.position);if(this.carrier===this.id)this.v.set(0,1.5+.05*this.inflate,.3);this.fishAt.copy(this.v);if(left<.3&&performance.now()>this.tick){this.tick=performance.now()+180+left*1500;this.t.sfx.play('inflate',{gain:.35});}}
  }else if(!this.live)this.fishAt.set(.52,1.36,.52);
  this.fish.position.lerp(this.fishAt,q);const k=this.inflate,shake=k>.72?(k-.72)*.09:0,sc=.62+k*1.05;this.fish.position.x+=Math.sin(t*61)*shake;this.body.position.y=Math.sin(t*2.3)*.02;this.body.scale.setScalar(this.body.scale.x+(sc*(1+Math.sin(t*(5+k*16))*.012*(1+k))-this.body.scale.x)*Math.min(1,dt*9));
  const cam=this.t.e.camera.position;this.fish.rotation.y=Math.atan2(cam.x-this.fish.position.x,cam.z-this.fish.position.z)+Math.sin(t*.9)*.22;this.spikes.forEach(m=>m.scale.set(1,.25+k*1.1,1));this.fins.forEach((f,i)=>{const w=Math.sin(t*(9+k*12)+i)*.4;if(i<2)f.rotation.z=(i?1:-1)*w;else f.rotation.y=Math.PI/2+w*.7;});this.lids.forEach(l=>{l.rotation.x=-.35-k*.55+(t%4.2<.12?1.15:0);});
  for(const [id,g] of this.hearts){const c=this.char(id);if(!c){g.visible=false;continue;}g.visible=true;this.v.set(-.4,.85,.6).applyAxisAngle(THREE.Object3D.DEFAULT_UP,c.rotation.y).add(c.position);g.position.copy(this.v);g.rotation.y=Math.atan2(cam.x-g.position.x,cam.z-g.position.z);if(id===this.id||g.position.z>cam.z)g.visible=false;g.children.forEach((m,i)=>{const full=m.userData.full;m.position.y=full?Math.abs(Math.sin(t*2.2+i*.5))*.012:-.025;m.rotation.z=full?0:.5;m.scale.setScalar(full?1:.82);});}
 }
 // --- the recap after the match -----------------------------------------------------
 /** The app calls this once its own end screen is up. */
 finished(r:View){if(!r.deep?.recapPrompts?.length)return;const b=el('button','pill glass recap-open',`${icon('scroll',20)}<span>See every answer</span>`) as HTMLButtonElement;b.type='button';b.onclick=()=>this.openRecap();this.t.hud.tray(b);}
 private openRecap(){
  const d=this.r.deep!,list=d.recapPrompts??[],body=this.t.hud.sheet('recap',{title:'Every answer',icon:'scroll',side:'right',wide:true,sub:d.mode==='puffer'?'Puffer Showdown scores lives. Points here show how rare an answer is.':'Value is how rare an answer is. Earned includes any chaos adjustments.',onClose:()=>{this.recapBody=undefined;}});if(!body)return;this.pages={index:0,start:0,filter:'picked',query:'',request:this.pages.request};
  const pick=el('div','recap-pick'),out=el('div','recap-out'),filters=el('div','recap-pick'),find=el('input','field') as HTMLInputElement;find.placeholder='Find an answer';find.maxLength=80;find.setAttribute('aria-label','Find an answer');
  const chips=(host:HTMLElement,items:[string,string][],now:()=>string,set:(v:string)=>void)=>{host.replaceChildren(...items.map(([v,label])=>{const b=el('button',now()===v?'on':'') as HTMLButtonElement;b.type='button';b.textContent=label;b.onclick=()=>{set(v);chips(host,items,now,set);this.pages.start=0;this.askPage();};return b;}));};
  chips(pick,list.map((x,i)=>[String(i),`${i+1}. ${x}`]),()=>String(this.pages.index),v=>{this.pages.index=Number(v);});chips(filters,[['picked','Said'],['rare','Rarest'],['common','Most common'],['all','All']],()=>this.pages.filter,v=>{this.pages.filter=v;});
  let wait=0;find.oninput=()=>{clearTimeout(wait);wait=window.setTimeout(()=>{this.pages.query=find.value;this.pages.start=0;this.askPage();},220);};body.replaceChildren(pick,filters,find,out);this.recapBody=out;this.askPage();
 }
 private askPage(){const p=this.pages;this.want=++p.request;this.t.net.send({type:'deepRecap',index:p.index,start:p.start,filter:p.filter,query:p.query,request:p.request});}
 private showPage(m:DeepRecapPage&{request:number}){
  if(!this.recapBody||m.request!==this.want||m.instance!==this.r.gameInstance)return;const rows=el('div','recap-rows'),head=el('div','recap-row head','<span>Answer</span><span>Said</span><span>Value</span><span>Earned</span>');rows.append(head);
  for(const x of m.rows){const row=el('div','recap-row');row.innerHTML=`<span>${esc(x.label)}</span><span>${x.picks?icon('check',16):''}</span><span class="rare" style="--c:${rare[clamp(x.value-1,0,2)]}">${x.value}</span><span>${x.earned??''}</span>`;rows.append(row);}
  if(!m.rows.length)rows.append(el('p','recap-none','Nothing here.'));const nav=el('div','recap-nav');if(m.total>50){const mk=(label:string,ic:string,start:number,off:boolean)=>{const b=el('button','round',icon(ic,20)) as HTMLButtonElement;b.type='button';b.disabled=off;b.setAttribute('aria-label',label);b.onclick=()=>{this.pages.start=start;this.askPage();};return b;};nav.append(mk('Earlier answers','back',Math.max(0,m.start-50),m.start===0),el('span','',`${m.start+1}–${Math.min(m.total,m.start+50)} of ${m.total}`),mk('More answers','next',m.start+50,m.start+50>=m.total));}
  this.recapBody.replaceChildren(rows,nav);
 }
 shot():Shot{if(this.tall){const d=this.away(SW+.75,5);return{pos:[.95,1.85,SZ+d],look:[.04,1.42,SZ],fov:40,free:.2};}return{pos:[0,2.35,3.55],look:[0,1.5,-.9],fov:43,free:.35};}
 wide():Shot{return{pos:[2.9,3,3.7],look:[0,1.1,-.6],fov:44,free:.6};}
 portrait():Shot{return this.small({pos:[1.95,2.1,3.3],look:[.02,1.3,-.8],fov:36});}
 spot(i:number,n:number,p:PublicPlayer):Spot|undefined{const s=super.spot(i,n,p);return s;}
 badge(p:PublicPlayer){const d=this.r?.deep;return d?.mode==='puffer'?undefined:`${p.score} pts`;}
 mark(p:PublicPlayer){const d=this.r?.deep;return d?.mode==='puffer'&&(d.lives[p.id]??1)<=0?'out':undefined;}
 close(){this.t.hud.closeSheet('recap');super.close();}
}
const spikeGeo=sharedGeo(new THREE.ConeGeometry(.0085,.06,5).translate(0,.026,0)),coinGeo=sharedGeo(cyl(.076,.076,.03,18,.006));
