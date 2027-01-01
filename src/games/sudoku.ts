import * as THREE from 'three';
import type {GameEvent,PublicPlayer,View} from '../../shared/types';
import type {Clip} from '../core/character';
import {canvas,clamp,ease,FONT,Label} from '../core/kit';
import {box,cyl,letter,model,PartyView,rug,sharedGeo,tone,type Shot,type Spot,type V3} from './party';

const P=.28,S=P*9,PX=160,cellGeo=sharedGeo(box(.258,.258,.05,.022,2)),row=(i:number)=>Math.floor(i/9),col=(i:number)=>i%9,block=(i:number)=>Math.floor(row(i)/3)*3+Math.floor(col(i)/3);
const at=(i:number):V3=>[(col(i)-4)*P,(4-row(i))*P,0];
/** One grid as tall as a door that the whole table solves together, one number at a time. */
export class SudokuView extends PartyView{
 protected crowd=true;
 private board=new THREE.Group();private cells!:THREE.InstancedMesh;private ink!:CanvasRenderingContext2D;private map!:THREE.CanvasTexture;private lift=new Float32Array(81);private tint:THREE.Color[]=[];private hoverCell=-1;private sel=-1;private aim?:{cell:number;color:string};
 private pencil=false;private notes=new Map<number,Set<number>>();private noteKey='';private could=false;private by=new Map<number,string>();private shown:number[]=[];private flying=new Set<number>();private clock!:Label;private hang=new THREE.Group();private clockText='';private left:{g:THREE.Group;n:Label}[]=[];private wrong=0;
 build(){
  const p=this.palette(),wood=p.wood,dark=p.dark;this.add(rug(2.55,[tone(p.felt,.02).getStyle(),p.accent,tone(p.felt,-.05).getStyle(),tone(p.felt,.05).getStyle()],[0,0,-1.6],.72));
  const b=this.board;b.position.set(0,1.72,-2.45);b.rotation.x=-.09;this.add(b);
  b.add(model(q=>{const e=S/2+.09;q.add(box(S+.06,S+.06,.05,.01),'#3b3542',{at:[0,0,-.045]});
   for(const s of[-1,1]){q.add(box(.13,S+.44,.13,.035,2),wood,{at:[s*e,0,-.01],top:tone(wood,.04)});q.add(box(S+.44,.13,.13,.035,2),wood,{at:[0,s*e,-.01]});}
   for(const x of[-1,1])for(const y of[-1,1]){q.add(cyl(.1,.1,.17,8,.02),p.accent,{at:[x*e,y*e,0],rot:[Math.PI/2,0,0],kind:'metal'});q.add(cyl(.045,.055,.21,6,.01),dark,{at:[x*e,y*e,0],rot:[Math.PI/2,0,0]});}
   for(const s of[-1,1]){q.add(box(.015,S,.056,.004),p.accent,{at:[s*P*1.5,0,-.002],kind:'metal'});q.add(box(S,.015,.056,.004),p.accent,{at:[0,s*P*1.5,-.002],kind:'metal'});}
   // Splayed legs with a brace, so it stands like a real thing.
   for(const s of[-1,1]){q.add(box(.13,1.75,.12,.03),dark,{at:[s*1.1,-1.32,-.18],rot:[.12,0,s*.13]});q.add(box(.11,1.9,.1,.03),tone(dark,-.03),{at:[s*.9,-1.05,-.62],rot:[-.42,0,0]});}q.add(box(2.1,.09,.08,.02),dark,{at:[0,-1.62,-.2]});q.add(box(S+.3,.05,.2,.02),wood,{at:[0,-S/2-.19,.08]});}));
  this.cells=new THREE.InstancedMesh(cellGeo,new THREE.MeshStandardMaterial({roughness:.5}),81);this.cells.receiveShadow=true;this.cells.frustumCulled=false;for(let i=0;i<81;i++){this.tint.push(new THREE.Color(this.base(i)));this.cells.setColorAt(i,this.tint[i]);}b.add(this.cells);this.place();
  this.cells.userData.pick={enabled:()=>this.live&&this.r?.phase==='playing',hover:(on:boolean,h?:THREE.Intersection)=>{const c=on?h?.instanceId??-1:-1;if(c!==this.hoverCell){this.hoverCell=c;if(c>=0&&!this.value(c))this.t.sfx.play('hover',{gain:.3});}},click:(h:THREE.Intersection)=>{if(h.instanceId!==undefined)this.pick(h.instanceId,true);}};
  this.map=canvas(PX*9,PX*9,()=>{});this.ink=(this.map.image as HTMLCanvasElement).getContext('2d')!;const top=new THREE.Mesh(new THREE.PlaneGeometry(S,S),new THREE.MeshBasicMaterial({map:this.map,transparent:true,depthWrite:false}));top.position.z=.0545;top.renderOrder=3;top.raycast=()=>{};b.add(top);
  // How many of each number are still missing, on the ledge.
  for(let n=1;n<=9;n++){const g=new THREE.Group();g.add(model(q=>q.add(box(.25,.19,.05,.03),'#f0dcb4'),{}));const l=letter(String(n),'#3a2f3c',.8);l.scale.setScalar(.15);l.position.set(-.05,0,.027);const c=new Label('',{width:.13,height:.1,size:.078,color:'#9a4f1c',weight:800,px:600});c.position.set(.055,-.005,.028);g.add(l,c);g.position.set((n-5)*P,-S/2-.06,.15);g.rotation.x=-.2;b.add(g);this.left.push({g,n:c});}
  const hang=this.hang;hang.position.set(0,S/2+.33,.02);hang.add(model(q=>{q.add(box(.72,.27,.08,.06,2),wood);q.add(box(.64,.19,.02,.04),'#2c2733',{at:[0,0,.036]});for(const s of[-1,1])q.add(cyl(.012,.012,.14,6),p.metal,{at:[s*.24,-.18,0],kind:'metal'});}));this.clock=new Label('',{width:.6,height:.17,size:.13,weight:750,color:'#ffdf9a',px:420,glow:1.3});this.clock.position.z=.048;hang.add(this.clock);b.add(hang);
  if(!this.live)this.preview();
 }
 private preview(){const demo='530070000600195000098000060800060003400803001700020006060000280000419005000080079';this.shown=[...demo].map(Number);this.clock.set('10:00');this.draw([...demo].map(Number),[...demo].map(Number));this.count(this.shown);this.lift[40]=.05;this.tint[40].set('#ffcf5c');this.place();}
 private base(i:number){return block(i)%2?'#efe2ca':'#fbf5e8';}
 private get p(){return this.r?.puzzle;}
 private value(i:number){return this.p?.cells[i]||0;}
 private can(){const p=this.p;return this.live&&this.myTurn&&p?.phase==='play'&&this.r.phase==='playing'&&this.r.busyUntil<=this.t.net.now();}
 // --- choosing a square, then a number -------------------------------------------------
 private pick(i:number,open:boolean){
  if(!this.me){return;}this.sel=i;this.t.sfx.play('tap',{gain:.5});if(this.myTurn)this.t.net.gesture('aim',{c:i});if(open&&!this.value(i))this.bloomAt(i);else this.t.hud.closeRadial();this.draw();
 }
 private worldOf(i:number,z=.08){return this.board.localToWorld(new THREE.Vector3(...at(i)).setZ(z));}
 private bloomAt(i:number){
  const mine=this.can(),note=this.pencil||!mine,counts=this.counts(),items=Array.from({length:9},(_,k)=>k+1).map(n=>({label:'',text:String(n),keepOpen:note,disabled:!note&&counts[n]>=9,onClick:()=>note?this.note(i,n):this.enter(i,n)}));
  this.t.hud.radial(()=>this.worldOf(i),items,{radius:92,title:note?mine?'Pencil it in':'Your own notes':undefined,sub:note?'Only you can see these':undefined,center:mine?{label:'',icon:'pencil',tone:this.pencil?'main':'plain',onClick:()=>{this.pencil=!this.pencil;this.controls();this.t.e.after(200,()=>this.bloomAt(i));}}:undefined});
 }
 private note(i:number,n:number){if(this.value(i))return;const s=this.notes.get(i)??new Set<number>();if(s.has(n))s.delete(n);else s.add(n);this.notes.set(i,s);this.t.sfx.play('pencil',{gain:.5});this.draw();}
 private enter(i:number,n:number){if(!this.can()||this.value(i))return;this.t.sfx.play('tile',{gain:.6});this.act('puzzleCell',{cell:i,value:n,serial:this.p!.serial});}
 key(e:KeyboardEvent){
  if(!this.live||!this.me||this.r.phase!=='playing')return;const k=e.key,move:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:-9,ArrowDown:9};
  if(k in move){const d=move[k],s=this.sel<0?40:this.sel,n=d===-1&&col(s)===0||d===1&&col(s)===8?s:s+d;this.t.hud.closeRadial();if(n>=0&&n<81)this.pick(n,false);return true;}
  if(/^[1-9]$/.test(k)&&this.sel>=0){this.t.hud.closeRadial();if(this.value(this.sel))return true;if(this.pencil||!this.can())this.note(this.sel,Number(k));else this.enter(this.sel,Number(k));return true;}
  if((k==='Backspace'||k==='Delete')&&this.sel>=0){this.notes.delete(this.sel);this.draw();return true;}
  if((k==='Enter'||k===' ')&&this.sel>=0&&!this.t.hud.radialOpen){this.bloomAt(this.sel);return true;}
 }
 // --- state ----------------------------------------------------------------------------------
 sync(r:View){
  const p=r.puzzle;if(!p)return;const key=r.code+r.gameInstance;if(this.noteKey!==key){this.noteKey=key;this.notes.clear();this.by.clear();this.pencil=false;this.shown=[...p.cells];this.sel=-1;}
  const next=r.players[r.turn]?.id,can=this.can(),turned=can!==this.could;this.could=can;if(this.aim&&next!==this.id&&this.aim.color!==this.player(next)?.color)this.aim=undefined;if(this.sel>=0&&p.cells[this.sel]&&!this.flying.has(this.sel)&&this.t.hud.radialOpen)this.t.hud.closeRadial();
  p.cells.forEach((v,i)=>{if(v)this.notes.delete(i);if(!this.flying.has(i))this.shown[i]=v;});this.count(p.cells);this.draw();this.controls();
  // An open menu belongs to the moment it was opened in: notes while waiting, numbers on your turn.
  if(turned&&this.t.hud.radialOpen&&this.sel>=0)this.bloomAt(this.sel);
 }
 private counts(){const c=Array(10).fill(0) as number[];(this.p?.cells??this.shown).forEach(v=>c[v]++);return c;}
 private count(cells:number[]){const c=Array(10).fill(0) as number[];cells.forEach(v=>c[v]++);this.left.forEach((x,i)=>{const n=9-c[i+1];x.n.set(n?'×'+n:'');x.g.position.y=-S/2-(n?.06:.085);x.g.scale.setScalar(n?1:.78);});}
 private controls(){
  const r=this.r,p=r.puzzle!,{hud}=this.t;if(r.phase!=='playing')return;const mine=this.myTurn,open=p.cells.filter(v=>!v).length;
  hud.status({title:mine?'Your turn: place a number':`${this.name(this.current?.id)} is looking for a number`,sub:mine?'Right +1, wrong −1':`${open} squares to go`,ends:p.ends,total:r.rules.puzzleSeconds,tone:mine?'main':'plain'});
  hud.actions(this.me?[{id:'pencil',label:this.pencil?'Pencil on':'Pencil',icon:'pencil',key:'n',tone:this.pencil?'warm':'plain',onClick:()=>{this.pencil=!this.pencil;this.t.sfx.play('pencil',{gain:.4});this.controls();}},...(mine&&r.rules.allowSkipping?[{id:'pass',label:'Skip',icon:'skip',onClick:()=>this.actSoon('puzzlePass',{serial:p.serial})}]:[])]:[]);
  hud.hint(this.sel<0&&this.me?'Click an empty square':undefined);
 }
 private draw(cells=this.shown,givens=this.p?.givens??this.shown){
  const c=this.ink,w=PX,answer=this.p?.answer as unknown as string|number[]|undefined;c.clearRect(0,0,w*9,w*9);c.textAlign='center';c.textBaseline='middle';
  for(let i=0;i<81;i++){const x=col(i)*w+w/2,y=row(i)*w+w/2,v=cells[i];
   if(v){c.font=`${givens[i]?760:800} ${w*.62}px ${FONT}`;c.fillStyle=givens[i]?'#2f2935':this.shade(this.by.get(i)??'#3d6a9a');c.fillText(String(v),x,y+w*.04);}
   else if(answer&&Number(answer[i])){c.font=`650 ${w*.56}px ${FONT}`;c.fillStyle='rgba(90,120,170,.5)';c.fillText(String(answer[i]),x,y+w*.04);}
   else{const n=this.notes.get(i);if(n?.size){c.font=`700 ${w*.235}px ${FONT}`;c.fillStyle='#8b6f52';for(const d of Array.from(n))c.fillText(String(d),x+((d-1)%3-1)*w*.27,y+(Math.floor((d-1)/3)-1)*w*.27+w*.015);}}}
  this.map.needsUpdate=true;
 }
 private shade(color:string){const k=new THREE.Color(color),h={h:0,s:0,l:0};k.getHSL(h);return'#'+k.setHSL(h.h,Math.min(1,h.s*1.15),Math.min(h.l,.33)).getHexString();}
 private place(){const o=new THREE.Object3D();for(let i=0;i<81;i++){o.position.set(...at(i));o.position.z=this.lift[i];o.updateMatrix();this.cells.setMatrixAt(i,o.matrix);this.cells.setColorAt(i,this.tint[i]);}this.cells.instanceMatrix.needsUpdate=true;this.cells.instanceColor!.needsUpdate=true;}
 event(ev:GameEvent){
  const {sfx,fx,hud,e}=this.t,d=ev.data as any,c=this.char(ev.actor),cell=Number(d.cell),color=this.player(ev.actor)?.color??'#ffd37a';
  if(ev.kind==='puzzleTimeout'){sfx.play('gong',{gain:.4});void c?.play('shrug');if(ev.actor)hud.say(ev.actor,'Out of time',{tone:'bad'});}
  if((ev.kind==='puzzleCorrect'||ev.kind==='puzzleMiss')&&Number.isInteger(cell)&&cell>=0&&cell<81){
   const good=ev.kind==='puzzleCorrect',value=good?this.p?.cells[cell]:0,from=c?c.hand('r'):new THREE.Vector3(0,1,0),to=this.worldOf(cell),m=letter(value?String(value):'?',good?'#fff6df':'#ff8a80',.8);if(good)this.by.set(cell,color);this.flying.add(cell);this.shown[cell]=0;this.aim={cell,color};void c?.play('point');this.group.add(m);
   e.tween(430,u=>{m.position.lerpVectors(from,to,u);m.position.y+=Math.sin(u*Math.PI)*.4;m.position.z+=Math.sin(u*Math.PI)*.35;m.scale.setScalar(.2+Math.sin(u*Math.PI)*.22);m.quaternion.copy(e.camera.quaternion);},{ease:ease.inOut,done:()=>{
    this.lift[cell]=-.03;if(good){m.removeFromParent();this.flying.delete(cell);this.shown[cell]=this.p?.cells[cell]??0;this.draw();sfx.play('correct');fx.burst(to,{n:16,color:[color,'#fff3c4'],speed:.8,up:.8,size:.014,life:.7,glow:2});fx.text('+1',to.clone().add(new THREE.Vector3(0,.12,.12)),{color:'#bff5cf',size:.15});void c?.play('cheer');}
    else{this.wrong=performance.now()+900;this.tint[cell].set('#ff7b72');sfx.play('wrong');if(ev.actor)hud.say(ev.actor,'Nope',{tone:'bad',ms:1300});fx.text('−1',to.clone().add(new THREE.Vector3(0,.12,.12)),{color:'#ffb3ad',size:.15});void c?.play('facepalm');const s=m.position.clone();e.tween(650,u=>{m.position.set(s.x+Math.sin(u*20)*.02,s.y+.3*u-2.2*u*u,s.z+.45*u);m.rotation.z=u*2.4;},{delay:180,ease:ease.linear,done:()=>{m.removeFromParent();this.flying.delete(cell);this.shown[cell]=this.p?.cells[cell]??0;this.draw();}});}}});
  }
 }
 gesture(from:string,kind:string,d:any){super.gesture(from,kind,d);const c=Number(d?.c);if(kind==='aim'&&from===this.current?.id&&Number.isInteger(c)&&c>=0&&c<81)this.aim={cell:c,color:this.player(from)?.color??'#ffd37a'};}
 private k=new THREE.Color();
 frame(dt:number,t:number){
  super.frame(dt,t);this.hang.position.set(this.live&&!this.tall?-S/2-.62:0,this.live&&!this.tall?S/2-.28:S/2+.33,.02);const s=this.sel,p=this.live?this.p:undefined,v=s>=0?this.shown[s]:0,q=Math.min(1,dt*14),hot=performance.now()<this.wrong;
  if(this.live){for(let i=0;i<81;i++){const near=s>=0&&(col(i)===col(s)||row(i)===row(s)||block(i)===block(s)),same=v>0&&this.shown[i]===v,on=i===s,empty=!this.shown[i],want=on?'#ffc44d':same?'#ffdb8f':near?'#fff0c9':this.base(i);this.k.set(want);if(this.aim?.cell===i&&!on)this.k.lerp(new THREE.Color(this.aim.color),.55);if(i===this.hoverCell&&empty&&!on)this.k.lerp(new THREE.Color('#ffe08a'),.6);if(!(hot&&this.flying.has(i)))this.tint[i].lerp(this.k,q);const z=on?.034+Math.sin(t*4)*.004:i===this.hoverCell&&empty?.022:this.aim?.cell===i?.02:0;this.lift[i]+=(z-this.lift[i])*q;}this.place();}
  const ms=p?Math.max(0,p.matchEnds-this.t.net.now()):0,text=p?`${Math.floor(ms/60000)}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}`:'';if(p&&text!==this.clockText&&this.r.phase==='playing'){this.clockText=text;this.clock.set(text,ms<60000?'#ff9a8a':'#ffdf9a');if(ms<10500&&ms>0)this.t.sfx.play('tick',{gain:.4});}
  const cur=this.live&&this.r.phase==='playing'?this.current?.id:undefined;for(const x of this.r?.players??[]){const c=this.char(x.id);if(!c)continue;const want=x.id===cur&&!c.travelling?this.show:undefined;if(want&&c.overlay!==this.show)c.set(c.stance,this.show);else if(!want&&c.overlay===this.show)c.set(c.stance,undefined);}
 }
 /** Whoever is up keeps a finger near the square they are thinking about. */
 private show:Clip=(t,p,c)=>{const cell=this.current?.id===this.id&&this.sel>=0?this.sel:this.aim?.cell??-1,v=cell>=0?c.reach(this.worldOf(cell)):undefined;if(!v){p.r=[-.06,p.hip[1]+.42+Math.sin(t*3)*.008,.22];p.rc=.75;p.l=[.1,p.hip[1]+.2,.2];p.lc=.5;p.brow=.4;return;}p.r=[clamp(v[0],-.5,-.02),clamp(v[1],.7,1.2),.5];p.rc=.45;p.body=[p.body[0]+.04,p.body[1]-clamp(v[0],-.6,.6)*.4,p.body[2]];};
 spot(i:number,n:number,p:PublicPlayer):Spot|undefined{const k=this.ringIndex(i,n);if(this.live&&this.r?.phase==='playing'&&this.current?.id===p.id){const side=k%2?-1:1;return{at:[side*1.86,0,-1.72],yaw:-side*(Math.PI*.72),pose:'stand'};}return this.flank(k,{x:2.35,z:-.75,dz:.62});}
 shot():Shot{const z=-2.4,d=this.tall?this.away(S+.5,4.3):this.away(S+3,S+.95);return{pos:[0,1.98,z+d],look:[0,this.tall?1.62:1.6,z],fov:40,free:.3};}
 wide():Shot{return{pos:[2.8,2.6,3.2],look:[0,1.25,-1.6],fov:44,free:.6};}
 portrait():Shot{return this.small({pos:[1.7,1.95,2.1],look:[0,1.5,-2.3],fov:38});}
 badge(p:PublicPlayer){return`${p.score} pts`;}
 isTurn(p:PublicPlayer){return this.p?.phase==='play'&&this.current?.id===p.id;}
}
