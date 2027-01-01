import * as THREE from 'three';
import type {GameEvent,PublicPlayer,View} from '../../shared/types';
import type {Stroke} from '../../shared/expansion';
import type {Clip} from '../core/character';
import type {Drag} from '../core/engine';
import {canvas,clamp,ease,extrude,Label,part,TAU} from '../core/kit';
import {el} from '../ui/hud';
import {icon} from '../ui/icons';
import {Ask,ball,blob,box,cyl,glow,letter,glyph,model,PartyView,rug,sharedGeo,skin,tone,torus,tube,type Shot,type Spot,type V3} from './party';

const paper='#fffdf6',W=3.36,H=W*.6,CX=0,CY=1.76,CZ=-2.6,RES=2;
const inks=['#202c32','#737983','#c63d61','#fa6846','#ffba27','#4ba963','#118c8e','#48b5ee','#305bca','#844dc0','#885539'];
const sizes=[2,5,9,15,24];
let ink=inks[0],width=6,rubber=16,erasing=false;
const star=()=>{const p:[number,number][]=[];for(let i=0;i<10;i++){const a=i/10*TAU,r=i%2?.45:1;p.push([Math.sin(a)*r,Math.cos(a)*r]);}return p;};
const starGeo=sharedGeo((()=>{const g=extrude(star(),.3,.12);g.center();return g;})()),slotGeo=sharedGeo(box(.17,.2,.03,.02));
/** Draw and guess on a canvas the size of a barn door. */
export class ScribbleView extends PartyView{
 protected crowd=true;
 private el!:HTMLCanvasElement;private cx!:CanvasRenderingContext2D;private map!:THREE.CanvasTexture;private sheet!:THREE.Mesh;
 private drawn:Stroke[]=[];private queue:{s:Stroke;i:number}[]=[];private mine:[number,number][]=[];private pending:[number,number][]=[];private cont=false;private flushAt=0;private drawing=false;private echoes:{s:Stroke;until:number}[]=[];private turnKey='';
 private brush=new THREE.Group();private bristle!:THREE.Mesh;private tip=new THREE.Vector3(-1.2,1.5,CZ+.2);private want=new THREE.Vector3(-1.2,1.5,CZ+.2);private grip=new THREE.Vector3();private touch=0;private aimAt=0;
 private blobs:{g:THREE.Group;ink?:string;size?:number;act?:string;over:boolean;press:number;home:V3}[]=[];private ringMark!:THREE.Mesh;private sizeMark!:THREE.Mesh;private wheel=new THREE.Group();private wheelOn=false;private custom?:THREE.Mesh;
 private cards=new THREE.Group();private cardKey='';private slots=new THREE.Group();private slotKey='';private ask!:Ask;private bar!:HTMLElement;private barBtn:Record<string,HTMLButtonElement>={};private sizeTag!:HTMLElement;private wasMine=false;private stars=new Map<string,THREE.Mesh>();
 build(){
  const p=this.palette();this.add(rug(2.6,[tone(p.felt,.04).getStyle(),tone(p.felt,-.04).getStyle(),tone(p.felt,.1).getStyle()],[0,0,-1.75],.7));
  const map=canvas(800*RES,480*RES,(c,w,h)=>{c.fillStyle=paper;c.fillRect(0,0,w,h);});this.map=map;map.generateMipmaps=true;this.el=map.image as HTMLCanvasElement;this.cx=this.el.getContext('2d')!;
  this.add(model(b=>{const wood='#b98450',dark='#7d5433';
   for(const s of[-1,1]){b.add(box(.12,3.05,.1,.02),wood,{at:[s*1.2,1.5,CZ-.12],rot:[-.03,0,s*-.09]});b.add(ball(.075,1),dark,{at:[s*1.33,3.05,CZ-.15]});}
   b.add(box(.13,3.0,.1,.02),tone(wood,-.05),{at:[0,1.42,CZ-.75],rot:[.4,0,0]});b.add(box(2.6,.1,.08,.02),dark,{at:[0,2.86,CZ-.16]});
   b.add(box(W+.34,.1,.1,.03),wood,{at:[CX,CY+H/2+.1,CZ]});b.add(box(W+.34,.1,.1,.03),wood,{at:[CX,CY-H/2-.1,CZ]});for(const s of[-1,1])b.add(box(.1,H+.3,.1,.03),wood,{at:[s*(W/2+.12),CY,CZ]});
   for(const x of[-1,1])for(const y of[-1,1])b.add(box(.17,.17,.12,.03),'#d9a441',{at:[x*(W/2+.12),CY+y*(H/2+.1),CZ+.005],kind:'metal'});
   b.add(box(W+.1,H+.1,.04,.01),'#efe5d0',{at:[CX,CY,CZ-.03]});
   // The shelf and its happy accidents.
   b.add(box(W+.5,.05,.42,.02),wood,{at:[0,.545,CZ+.2]});b.add(box(W+.5,.08,.03,.012),dark,{at:[0,.575,CZ+.42]});for(const s of[-1,1])b.add(box(.06,.3,.3,.02),dark,{at:[s*1.35,.4,CZ+.12]});
   ([['#fa6846',-1.72,2.3,.05],['#48b5ee',1.74,1.3,.045],['#ffba27',.6,2.86,.04],['#4ba963',-.9,.66,.035],['#844dc0',1.2,.655,.05],['#c63d61',-1.73,1.05,.035]] as [string,number,number,number][]).forEach(([c,x,y,r],i)=>{b.add(blob(r,1,.3,i+2,.9),c,{at:[x,y,CZ+.055],scale:[1,1,.25],kind:'gloss'});if(y>1.2)b.add(box(r*.42,r*3.2,.012,.005),c,{at:[x+r*.2,y-r*1.7,CZ+.055],kind:'gloss'});});
   // Pots standing around the easel.
   ([[-2.12,-2.55,'#4a90c9',.15],[2.02,-2.35,'#e4596a',.17],[2.3,-2.62,'#f0b53c',.13],[1.72,-2.12,'#7bc67b',.11]] as [number,number,string,number][]).forEach(([x,z,c,r])=>{b.add(cyl(r,r*.94,r*1.7,14,.01),'#cfd3da',{at:[x,r*.85,z],kind:'metal'});b.add(cyl(r*.93,r*.93,.02,14),c,{at:[x,r*1.7,z],kind:'gloss'});b.add(cyl(r*1.01,r*1.0,r*.7,14,.004),c,{at:[x,r*.8,z]});b.add(torus(r*.9,.008,4,14,Math.PI),'#8a8f9a',{at:[x,r*1.7,z],rot:[-.5,.6,0],kind:'metal'});});}));
  const face=new THREE.Mesh(new THREE.PlaneGeometry(W,H),new THREE.MeshBasicMaterial({map,color:new THREE.Color(.95,.95,.95),toneMapped:false}));face.position.set(CX,CY,CZ+.012);this.sheet=face;this.add(face);
  face.userData.pick={enabled:()=>this.canDraw(),cursor:'none',grab:(_h:unknown,e:PointerEvent)=>this.start(e)};
  this.buildTools();this.buildBrush();this.add(this.cards,this.slots,this.wheel);
  this.ask=new Ask({placeholder:'What is it?',max:100,typed:n=>this.tell(n)});this.ask.onSend=text=>{this.t.sfx.play('chat',{gain:.4});this.act('scribbleGuess',{text,turn:this.r.scribble?.index});};this.buildBar();
  if(!this.live)return this.preview();
  // The app leaves Ctrl shortcuts alone, so undo and redo listen for themselves.
  const keys=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&!(e.target as HTMLElement).matches?.('input,textarea'))this.key(e);};addEventListener('keydown',keys);this.offs.push(()=>removeEventListener('keydown',keys));
 }
 private preview(){const c=(color:string,size:number,f:(t:number)=>[number,number],n=60)=>this.paint({color,size,points:Array.from({length:n+1},(_,i)=>f(i/n))});
  c('#48b5ee',9,t=>[.06+t*.88,.8+Math.sin(t*26)*.018]);c('#305bca',9,t=>[.06+t*.88,.87+Math.sin(t*24+1)*.018]);c('#885539',10,t=>t<.5?[.3+t*.8,.68+Math.sin(t*Math.PI*2)*.1]:[.7-(t-.5)*.8,.68]);c('#202c32',8,t=>[.5,.67-t*.5]);c('#fa6846',11,t=>{const a:[number,number][]=[[.515,.2],[.7,.56],[.515,.6],[.515,.2]];const k=Math.min(2,Math.floor(t*3)),u=t*3-k;return[a[k][0]+(a[k+1][0]-a[k][0])*u,a[k][1]+(a[k+1][1]-a[k][1])*u];});c('#c63d61',9,t=>{const a:[number,number][]=[[.485,.26],[.36,.58],[.485,.6],[.485,.26]];const k=Math.min(2,Math.floor(t*3)),u=t*3-k;return[a[k][0]+(a[k+1][0]-a[k][0])*u,a[k][1]+(a[k+1][1]-a[k][1])*u];});c('#ffba27',12,t=>[.85+Math.cos(t*6.4)*.05,.2+Math.sin(t*6.4)*.083]);for(let i=0;i<8;i++)c('#ffba27',6,t=>[.85+Math.cos(i*.785)*(.07+t*.035),.2+Math.sin(i*.785)*(.117+t*.058)],3);this.map.needsUpdate=true;this.want.copy(this.world(.7,.56));this.tip.copy(this.want);}
 // --- paint box ---------------------------------------------------------------------
 private buildTools(){
  const add=(at:V3,o:{ink?:string;size?:number;act?:string;tip:string},g:THREE.Group)=>{const x={g,...o,over:false,press:0,home:at};g.position.set(...at);g.userData.pick={enabled:()=>this.canDraw(),tip:o.tip,hover:(on:boolean)=>{x.over=on;},click:()=>{x.press=1;this.tool(o);}};this.add(g);this.blobs.push(x);return x;};
  const y=.585,z=CZ+.235,step=.172;inks.forEach((c,i)=>add([-1.74+i*step,y,z],{ink:c,tip:['Ink','Slate','Berry','Coral','Gold','Leaf','Teal','Sky','Blue','Violet','Brown'][i]},model(b=>{b.add(blob(.069,1,.14,i+4,.72),c,{at:[0,.028,0],kind:'gloss',jitter:.03});b.add(blob(.03,1,.2,i+20,.6),tone(c,.09),{at:[.026,.062,.02],kind:'gloss'});})));
  const wheelBlob=add([-1.74+inks.length*step,y,z],{act:'wheel',tip:'Any colour'},model(b=>{for(let i=0;i<6;i++){const a=i/6*TAU;b.add(blob(.034,1,.1,i),new THREE.Color().setHSL(i/6,.75,.56),{at:[Math.cos(a)*.042,.026,Math.sin(a)*.042],kind:'gloss'});}b.add(ball(.026,1),'#fffaf0',{at:[0,.042,0],kind:'gloss'});}));void wheelBlob;
  sizes.forEach((s,i)=>add([.56+i*.17,y,z],{size:s,tip:s+' px brush'},model(b=>{b.add(cyl(.066,.07,.016,18),'#efe5d0',{at:[0,.008,0]});b.add(ball(.012+s*.00165,1),'#2b323b',{at:[0,.024,0],scale:[1,.6,1],kind:'gloss'});})));
  add([1.62,y,z],{act:'erase',tip:'Eraser'},model(b=>{b.add(box(.2,.062,.115,.02),'#f3a7ad',{at:[0,.034,0]});b.add(box(.088,.066,.119,.018),'#5f86c9',{at:[.06,.034,0]});}));
  const mark=(r:number)=>{const m=new THREE.Mesh(new THREE.TorusGeometry(r,.0065,5,28),new THREE.MeshBasicMaterial({color:glow('#ffd37a',1.8)}));m.rotation.x=Math.PI/2;m.raycast=()=>{};m.visible=false;this.add(m);return m;};this.ringMark=mark(.082);this.sizeMark=mark(.078);
  // Any colour at all: a wheel that swings up in front of the canvas.
  const tex=canvas(360,360,(c,w)=>{const img=c.createImageData(w,w),k=new THREE.Color();for(let y2=0;y2<w;y2++)for(let x=0;x<w;x++){const dx=x-w/2+.5,dy=y2-w/2+.5,r=Math.hypot(dx,dy)/(w/2),i=(y2*w+x)*4;if(r<=1){this.hue(Math.atan2(dy,dx),r,k);img.data[i]=k.r*255;img.data[i+1]=k.g*255;img.data[i+2]=k.b*255;img.data[i+3]=255;}}c.putImageData(img,0,0);});
  const disc=new THREE.Mesh(new THREE.CircleGeometry(.46,48),new THREE.MeshBasicMaterial({map:tex,toneMapped:false}));disc.position.z=.03;disc.userData.pick={cursor:'crosshair',click:(h:THREE.Intersection)=>{const p=disc.worldToLocal(h.point.clone()),k=new THREE.Color();this.hue(Math.atan2(-p.y,p.x),Math.min(1,Math.hypot(p.x,p.y)/.46),k);const hex='#'+[k.r,k.g,k.b].map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('');this.setInk(hex);this.openWheel(false);}};
  this.wheel.add(model(b=>{b.add(cyl(.5,.5,.04,40,.01),'#efe5d0',{rot:[Math.PI/2,0,0]});b.add(torus(.49,.022,6,40),'#b98450',{at:[0,0,.012]});}),disc);this.wheel.position.set(.35,1.32,CZ+.62);this.wheel.scale.setScalar(.01);this.wheel.visible=false;
 }
 /** Hue around the wheel, pale in the middle, deep at the rim. Values are plain sRGB. */
 private hue(a:number,r:number,out:THREE.Color){const h=(a/TAU+1)%1,l=r<.62?.96-r*.72:.514-(r-.62)*.92,s=Math.min(1,.35+r),q=l<.5?l*(1+s):l+s-l*s,p=2*l-q,f=(t:number)=>{t=(t+1)%1;return t<1/6?p+(q-p)*6*t:t<.5?q:t<2/3?p+(q-p)*(2/3-t)*6:p;};out.r=clamp(f(h+1/3));out.g=clamp(f(h));out.b=clamp(f(h-1/3));return out;}
 private openWheel(on:boolean){if(on===this.wheelOn)return;this.wheelOn=on;this.wheel.visible=true;this.t.sfx.play(on?'bloom':'whoosh',{gain:.5});this.t.e.tween(260,u=>this.wheel.scale.setScalar(Math.max(.01,on?u:1-u)),{ease:on?ease.back:ease.in,done:()=>{this.wheel.visible=this.wheelOn;}});}
 private setInk(c:string){ink=c;erasing=false;this.t.sfx.play('bubble',{gain:.5});this.paintTools();const at=this.tip;this.t.fx.burst(at,{n:8,color:c,speed:.5,up:.5,size:.014,life:.5});}
 private tool(o:{ink?:string;size?:number;act?:string}){if(!this.canDraw())return;if(o.ink)this.setInk(o.ink);else if(o.size){if(erasing)rubber=o.size;else width=o.size;this.t.sfx.play('tap');this.paintTools();}else if(o.act==='wheel')this.openWheel(!this.wheelOn);else if(o.act==='erase'){erasing=!erasing;this.t.sfx.play('tap');this.paintTools();}if(o.act!=='wheel')this.openWheel(false);}
 private picked:typeof this.blobs=[];private palette3=new THREE.Group();private held=false;private flat=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI/2);
 private paintTools(){const on=this.canDraw(),at=this.blobs.find(b=>erasing?b.act==='erase':b.ink===ink)??this.blobs.find(b=>b.act==='wheel')!,sz=erasing?rubber:width,near=this.blobs.filter(b=>b.size).sort((a,b)=>Math.abs(a.size!-sz)-Math.abs(b.size!-sz))[0];this.ringMark.visible=this.sizeMark.visible=on;this.picked=[at,near];this.bristle.material=skin(erasing?'#f3a7ad':ink,{rough:.3});this.sizeTag.textContent=sz+' px';this.barBtn.erase?.classList.toggle('on',erasing);}
 private buildBrush(){this.bristle=new THREE.Mesh(sharedGeo((()=>{const g=new THREE.ConeGeometry(.045,.17,9);g.translate(0,.085,0);g.rotateX(Math.PI);g.translate(0,.17,0);return g;})()),skin(ink,{rough:.3}));this.bristle.castShadow=true;this.brush.add(this.bristle,model(b=>{b.add(cyl(.03,.047,.1,10,.004),'#c9ced8',{at:[0,.215,0],kind:'metal'});b.add(cyl(.022,.034,.3,8,.01),'#d9583f',{at:[0,.41,0],kind:'gloss'});b.add(cyl(.013,.022,.42,8,.008),'#d9583f',{at:[0,.77,0],kind:'gloss'});b.add(ball(.017,1),'#f2c14e',{at:[0,.985,0],kind:'metal'});}));this.brush.scale.setScalar(.66);this.brush.traverse(o=>{o.raycast=()=>{};});this.add(this.brush);}
 private buildBar(){const b=this.bar=el('div','brushbar glass');const add=(id:string,ic:string,label:string,f:()=>void)=>{const x=el('button','round ghost',icon(ic,21)) as HTMLButtonElement;x.setAttribute('aria-label',label);x.title=label;x.onclick=f;this.barBtn[id]=x;b.append(x);};
  const bump=(d:number)=>()=>this.resize(d);add('less','minus','Thinner brush',bump(-1));this.sizeTag=el('span','size');b.append(this.sizeTag);add('more','plus','Thicker brush',bump(1));b.append(el('i','gap'));add('erase','eraser','Eraser (E)',()=>this.tool({act:'erase'}));add('undo','undo','Undo (Ctrl+Z)',()=>this.edit('scribbleUndo'));add('redo','redo','Redo (Ctrl+Y)',()=>this.edit('scribbleRedo'));add('clear','trash','Clear the canvas',()=>void this.wipe());}
 private resize(d:number){const v=clamp((erasing?rubber:width)+d,1,24);if(erasing)rubber=v;else width=v;this.t.sfx.play('tick',{gain:.4});this.paintTools();}
 private edit(type:string){if(!this.canDraw()||this.drawing)return;this.t.sfx.play('page',{gain:.5});this.act(type,{turn:this.s.index});}
 private async wipe(){if(!this.canDraw()||!this.s.strokes.length)return;const turn=this.s.index;if(await this.t.hud.confirm('Clear the canvas?','Everyone will see a blank sheet, and undo starts over.','Clear it')&&this.canDraw()&&this.s.index===turn)this.act('scribbleClear',{turn});}
 key(e:KeyboardEvent){if(!this.live||!this.canDraw())return;const k=e.key.toLowerCase(),c=e.ctrlKey||e.metaKey,f=c&&k==='z'?()=>this.edit(e.shiftKey?'scribbleRedo':'scribbleUndo'):c&&k==='y'?()=>this.edit('scribbleRedo'):c?undefined:k==='e'?()=>this.tool({act:'erase'}):k==='p'||k==='b'?()=>{erasing=false;this.paintTools();}:k==='['||k===']'?()=>this.resize(k==='['?-1:1):undefined;if(!f)return;e.preventDefault();f();return true;}
 // --- drawing --------------------------------------------------------------------------
 private get s(){return this.r.scribble!;}
 private canDraw(){const r=this.r;return this.live&&!!r?.scribble&&r.phase==='playing'&&r.scribble.phase==='draw'&&r.scribble.drawer===this.id&&!r.raid&&!r.spectating;}
 private world(x:number,y:number,out=new THREE.Vector3()){return out.set(CX+(x-.5)*W,CY+(.5-y)*H,CZ+.02);}
 private uv(cxp:number,cyp:number):[number,number]|undefined{const e=this.t.e,b=e.renderer.domElement.getBoundingClientRect(),v=new THREE.Vector2((cxp-b.left)/b.width*2-1,-(cyp-b.top)/b.height*2+1);e.ray.setFromCamera(v,e.camera);const p=e.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,0,1),-(CZ+.012)),new THREE.Vector3());return p?[clamp((p.x-CX)/W+.5),clamp(.5-(p.y-CY)/H)]:undefined;}
 private brushNow():{color:string;size:number}{return erasing?{color:paper,size:rubber}:{color:ink,size:width};}
 private start(e:PointerEvent):Drag|void{
  if(!this.canDraw())return;const p=this.uv(e.clientX,e.clientY);if(!p)return;this.openWheel(false);const b=this.brushNow();this.drawing=true;this.cont=false;this.mine=[p];this.pending=[p];this.flushAt=performance.now();this.paint({...b,points:[p]});this.map.needsUpdate=true;this.t.sfx.play('pencil',{gain:.35});this.want.copy(this.world(...p));
  const add=(q:[number,number])=>{const last=this.mine[this.mine.length-1];if(Math.hypot((q[0]-last[0])*800,(q[1]-last[1])*480)<1.6)return;this.mine.push(q);if(!this.pending.length)this.pending.push(last);this.pending.push(q);this.paint({...b,points:this.mine},Math.max(0,this.mine.length-3));this.map.needsUpdate=true;this.want.copy(this.world(...q));};
  const stop=()=>{if(!this.drawing)return;this.flush(b);if(this.mine.length>1){this.paint({...b,points:this.mine},Math.max(0,this.mine.length-2),true);this.map.needsUpdate=true;}this.echoes.push({s:{...b,points:this.mine},until:performance.now()+900});this.drawing=false;this.mine=[];};
  return{move:ev=>{if(!this.canDraw())return stop();const list=ev.getCoalescedEvents?.()??[];for(const x of list.length?list:[ev]){const q=this.uv(x.clientX,x.clientY);if(q)add(q);}if(this.pending.length>=20&&performance.now()-this.flushAt>45||performance.now()-this.flushAt>80)this.flush(b);},up:stop,cancel:stop};
 }
 /** Send what is new. Batches overlap by one point so nobody sees a gap. */
 private flush(b:{color:string;size:number}){if(!this.pending.length||!this.canDraw())return;let list=this.pending;this.pending=[];this.flushAt=performance.now();while(list.length){const chunk=list.slice(0,24);list=list.length>24?list.slice(23):[];this.act('scribbleStroke',{turn:this.s.index,points:chunk.map(([x,y])=>[+x.toFixed(4),+y.toFixed(4)]),...b,continuation:this.cont});this.cont=true;}}
 /** Curves through midpoints: smooth, and identical for whoever drew it and whoever watches. `from` paints only the newest part. */
 private paint(s:Stroke,from=0,end=false){
  const c=this.cx,w=800*RES,h=480*RES,p=s.points,n=p.length;if(!n)return;c.lineWidth=s.size*RES;c.lineCap=c.lineJoin='round';c.strokeStyle=c.fillStyle=s.color;
  if(n===1){c.beginPath();c.arc(p[0][0]*w,p[0][1]*h,s.size*RES/2,0,7);c.fill();return;}
  const mid=(i:number):[number,number]=>[(p[i][0]+p[i+1][0])/2*w,(p[i][1]+p[i+1][1])/2*h];c.beginPath();const a=Math.max(0,from);if(a===0)c.moveTo(p[0][0]*w,p[0][1]*h);else c.moveTo(...mid(a-1));
  for(let i=Math.max(1,a);i<n-1;i++)c.quadraticCurveTo(p[i][0]*w,p[i][1]*h,...mid(i));if(a===0&&n===2||end||!this.drawing)c.lineTo(p[n-1][0]*w,p[n-1][1]*h);c.stroke();
 }
 private redraw(list:Stroke[]){const c=this.cx;c.fillStyle=paper;c.fillRect(0,0,800*RES,480*RES);const live=this.drawing;this.drawing=false;list.forEach(s=>this.paint(s));const now=performance.now();this.echoes=this.echoes.filter(x=>x.until>now);this.echoes.forEach(x=>this.paint(x.s));this.drawing=live;if(live&&this.mine.length)this.paint({...this.brushNow(),points:this.mine});this.map.needsUpdate=true;}
 // --- state ------------------------------------------------------------------------------
 sync(r:View){
  const s=r.scribble;if(!s)return;const key=s.index+s.phase+s.drawer,{sfx}=this.t,now=[...s.strokes];
  if(key!==this.turnKey){const first=!this.turnKey;if(!first)this.t.hud.closeRadial();this.turnKey=key;this.drawing=false;this.mine=[];this.pending=[];this.echoes=[];if(s.phase==='choose'||first){this.queue=[];this.drawn=now;this.redraw(now);}this.dealCards(r);this.syncSlots(r);if(s.phase==='choose'){this.stars.forEach(m=>m.removeFromParent());this.stars.clear();}}
  // New ink is played back in order; anything else (undo, clear, joining late) repaints the sheet.
  const same=now.length>=this.drawn.length&&this.drawn.every((x,i)=>x.color===now[i].color&&x.points.length===now[i].points.length&&x.points[0][0]===now[i].points[0][0]&&x.points[0][1]===now[i].points[0][1]),fresh=now.slice(this.drawn.length);
  if(!same){this.queue=[];if(this.drawn.length>now.length)this.echoes=[];this.redraw(now);if(s.drawer!==this.id)sfx.play('page',{gain:.35});}
  else if(fresh.length){if(s.drawer===this.id){if(!this.drawing)this.redraw(now);}else if(this.queue.length>40){this.queue=[];this.redraw(now);}else this.queue.push(...fresh.map(x=>({s:x,i:0})));}
  this.drawn=now;
  for(const id of s.guessed)this.giveStar(id);
  this.guesses(r,(id,text)=>{this.t.hud.say(id,text);this.char(id)?.talk(.8);if(id!==this.id)sfx.play('chat',{gain:.35});});
  if(r.phase!=='playing')return this.closeUp();this.controls(r);
 }
 private closeUp(){this.openWheel(false);this.paintTools();this.wasMine=false;}
 private controls(r:View){
  const s=r.scribble!,{hud}=this.t,artist=s.drawer===this.id&&!!this.me,solved=s.guessed.includes(this.id),turn=`Drawing ${s.index+1} of ${s.total}`,who=this.name(s.drawer),next=this.name(s.order[(s.index+1)%s.order.length]);this.camKey=artist&&s.phase==='draw'?'draw':'';
  if(s.phase==='choose')hud.status({title:artist?'Pick a word to draw':`${who} is choosing a word`,sub:artist?'Only you can see these':turn,ends:s.ends,total:15,tone:artist?'main':'plain'});
  else if(s.phase==='draw')hud.status({title:artist?`Draw “${s.word}”`:solved?'You guessed it!':`${who} is drawing`,sub:artist?`${s.guessed.length} of ${r.players.filter(p=>p.connected).length-1} guessed`:`${s.letters} letters · ${turn}`,ends:s.ends,total:r.rules.scribbleSeconds,tone:artist?'main':solved?'good':'plain'});
  else hud.status({title:`It was “${s.word}”`,sub:s.index+1>=s.total?'That was the last drawing':next==='You'?'You draw next':`${next} draws next`,ends:s.ends,total:6,tone:'warm'});
  const open=artist?r.players.filter(p=>p.id!==this.id&&p.connected&&!s.guessed.includes(p.id)):[];
  hud.actions(artist&&s.phase==='draw'&&open.length?[{id:'award',label:'Someone said it',icon:'star',onClick:()=>hud.radial({x:innerWidth/2,y:innerHeight*.62},open.map(p=>({label:p.name,icon:'star',color:p.color,onClick:()=>this.award(p.id)})),{title:'Who guessed out loud?'})}]:[]);
  if(artist){hud.tray(s.phase==='draw'?this.bar:undefined);this.barBtn.undo.disabled=this.barBtn.clear.disabled=!s.strokes.length;this.barBtn.redo.disabled=!s.canRedo;if(!this.wasMine&&s.phase==='draw'){erasing=false;this.paintTools();}}
  else if(this.me){hud.tray(s.phase==='draw'&&!solved?this.ask.node:undefined);if(s.phase==='draw'&&!solved){this.ask.set(`${s.letters} letters. What is it?`);this.ask.focus();}}
  else hud.tray();
  this.wasMine=artist&&s.phase==='draw';this.paintTools();this.t.e.raw=artist&&s.phase==='draw'?{wheel:e=>{this.resize(e.deltaY<0?1:-1);return true;}}:undefined;
 }
 private award(target:string){this.act('scribbleAward',{target,turn:this.s.index});}
 radial(id:string){const s=this.r?.scribble;return s&&this.live&&this.r.phase==='playing'&&s.phase==='draw'&&s.drawer===this.id&&id!==this.id&&!s.guessed.includes(id)?[{label:'Guessed it',icon:'star',tone:'good' as const,onClick:()=>this.award(id)}]:[];}
 /** Three cards on a line. Only the artist can read them. */
 private dealCards(r:View){
  const s=r.scribble!,{e,sfx}=this.t;for(const c of [...this.cards.children])e.tween(300,u=>{c.position.y+=u*.08;c.scale.setScalar(Math.max(.01,1-u));},{ease:ease.in,done:()=>c.removeFromParent()});
  if(s.phase!=='choose'||r.phase!=='playing')return;const words=s.choices?.length?s.choices:['','',''];words.forEach((w,i)=>{const g=new THREE.Group(),x=(i-1)*1.06,y=CY+.02,body=model(b=>{b.add(box(.92,.62,.03,.03),['#ffe9b8','#d8efe2','#f7d5d0'][i],{at:[0,-.42,0]});b.add(cyl(.006,.006,.2,5),'#7d5433',{at:[0,0,0]});b.add(torus(.02,.006,5,10),'#c9ced8',{at:[0,-.12,.012],kind:'metal'});b.add(box(.045,.09,.05,.01),'#d9a441',{at:[0,.1,0]});});
   const l=new Label(w||'?',{width:.86,height:.5,size:w?.16:.34,weight:800,color:w?'#3a2f3c':'#b9a58c',px:420});l.position.set(0,-.43,.018);g.add(body,l);g.position.set(CX+x,y+(i===1?.32:.55),CZ+.34);const k={over:false,phase:i*1.3};g.userData.sway=k;if(w)g.userData.pick={hover:(on:boolean)=>{if(on&&!k.over)sfx.play('hover');k.over=on;},click:()=>{sfx.play('card');this.act('scribbleChoose',{word:w});},tip:'Draw this'};
   g.scale.setScalar(.01);e.tween(420,u=>g.scale.setScalar(Math.max(.01,u)),{delay:120+i*110,ease:ease.back});this.cards.add(g);});
  this.cards.add(part(tube([[-1.75,CY+.98,CZ+.3],[0,CY+.4,CZ+.34],[1.75,CY+.98,CZ+.3]],.006,4,20),'#7d5433'));
 }
 /** One blank per letter along the top of the frame; they fill in at the reveal. */
 private syncSlots(r:View){
  const s=r.scribble!,open=s.phase==='result'&&!!s.word,key=s.index+'|'+s.letters+'|'+(open?s.word:'')+(s.phase==='choose');if(key===this.slotKey)return;this.slotKey=key;for(const c of [...this.slots.children])c.removeFromParent();if(s.phase==='choose'||s.phase==='draw'&&s.drawer===this.id)return;
  const chars=open?[...s.word!.toUpperCase()]:Array.from({length:s.letters},()=>'_'),w=chars.reduce((n,c)=>n+(c===' '?.12:.2),0);let x=-w/2;chars.forEach((c,i)=>{const cw=c===' '?.12:.2;x+=cw;if(c===' ')return;const g=new THREE.Group(),m=new THREE.Mesh(slotGeo,skin(open?'#fff6df':'#d9b98f'));m.castShadow=true;const l=letter('','#3a2f3c');if(open&&c!=='_')l.material=glyph(c,'#3a2f3c',.74);l.position.z=.017;l.scale.setScalar(.17);g.add(m,l);g.position.set(x-cw/2,CY+H/2+.27,CZ+.02);this.slots.add(g);const flip=s.phase==='result';this.t.e.tween(380,u=>{g.rotation.y=flip?(1-u)*Math.PI:0;g.scale.setScalar(flip?1:Math.max(.01,u));},{delay:i*55,ease:ease.back});});
 }
 private giveStar(id:string){if(this.stars.has(id))return;const m=new THREE.Mesh(starGeo,skin('#ffc83d',{rough:.25,glow:.35}));m.scale.setScalar(.01);m.castShadow=true;m.raycast=()=>{};this.add(m);this.stars.set(id,m);}
 event(ev:GameEvent){
  const {sfx,fx,hud,stage}=this.t,d=ev.data as any,c=this.char(ev.actor);
  if(ev.kind==='scribbleTurn'){sfx.play('shuffle',{gain:.4});stage.gazeAll(new THREE.Vector3(0,1.7,CZ));}
  if(ev.kind==='scribbleStart'){sfx.play('bell',{gain:.5});stage.gazeAll(()=>this.tip);}
  if(ev.kind==='scribbleClear')sfx.play('whoosh',{gain:.5});
  if(ev.kind==='scribbleCorrect'&&ev.actor){sfx.play('correct');void c?.play('cheer');void this.char(ev.target)?.play('yes');hud.say(ev.actor,'Got it!',{tone:'good'});const at=stage.above(ev.actor);if(at){fx.sparks(at,'#ffd866',26);fx.text(`+${d.guessPoints}`,at.clone().setY(at.y+.2),{color:'#ffe08a',size:.17});}const a2=stage.above(ev.target??'');if(a2)fx.text(`+${d.drawingPoints}`,a2,{color:'#bfe8ff',size:.13});if(ev.actor===this.id)fx.confetti([0,2.6,-2.1],60);}
  if(ev.kind==='scribbleReveal'){sfx.play('reveal');this.syncSlots(this.r);for(const p of this.r.players)if(p.id!==ev.actor)void this.char(p.id)?.play(this.r.scribble?.guessed.includes(p.id)?'clap':'shrug');}
 }
 frame(dt:number,t:number){
  super.frame(dt,t);const r=this.r,s=this.live?r?.scribble:undefined,k=Math.min(1,dt*20);
  // Watching: the ink flows instead of arriving in lumps.
  if(this.queue.length){const left=this.queue.reduce((n,q)=>n+q.s.points.length-q.i,0);let take=Math.max(1,Math.ceil(left*Math.min(1,dt/.13)));while(take>0&&this.queue.length){const q=this.queue[0],from=q.i;q.i=Math.min(q.s.points.length,q.i+take);take-=q.i-from;this.paint({...q.s,points:q.s.points.slice(0,q.i)},from?from-1:0,true);const p=q.s.points[q.i-1];this.want.copy(this.world(p[0],p[1]));this.bristle.material=skin(q.s.color.toLowerCase()===paper?'#f3a7ad':q.s.color,{rough:.3});if(q.i>=q.s.points.length)this.queue.shift();}this.map.needsUpdate=true;this.touch=performance.now()+260;}
  const drawer=s?.drawer,ch=this.char(drawer),mine=this.canDraw();
  if(mine&&!this.drawing&&performance.now()>this.aimAt){this.aimAt=performance.now()+30;const p=this.t.e.pointerPx,over=Math.abs(this.t.e.pointer.x)<=1?this.uv(p.x,p.y):undefined;if(over&&over[0]>0&&over[0]<1&&over[1]>0&&over[1]<1){this.want.copy(this.world(...over));this.want.z+=.07;}}
  if(this.drawing)this.want.z=CZ+.02;else if(!mine&&performance.now()>this.touch&&s?.phase==='draw')this.want.z=CZ+.1;
  if(s&&s.phase!=='draw'&&ch){const h=ch.hand('r');this.want.set(h.x+.1,h.y+.32,h.z+.12);}
  this.tip.lerp(this.want,this.drawing?1:k);if(ch){ch.hand('r',this.grip);this.grip.y+=.05;}else this.grip.set(-2.1,1.0,CZ+.9);
  const dir=this.grip.clone().sub(this.tip);if(dir.lengthSq()<.01)dir.set(-.4,-.5,.6);dir.normalize();dir.z=Math.max(dir.z,mine?1.15:.7);dir.normalize();this.brush.position.copy(this.tip);this.brush.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir),this.live?Math.min(1,dt*10):1);
  if(ch&&s&&r.phase==='playing'){if(ch.overlay!==this.hold)ch.set(ch.stance,this.hold);}
  for(const p of r?.players??[]){const c=this.char(p.id);if(c&&c.overlay===this.hold&&(p.id!==drawer||r.phase!=='playing'))c.set(c.stance,undefined);}
  this.layTools(dt,mine);
  this.cards.children.forEach(c=>{const w=c.userData.sway;if(!w)return;c.rotation.z=Math.sin(t*1.5+w.phase)*.045;c.rotation.x=Math.sin(t*1.1+w.phase)*.05;const z=CZ+.34+(w.over?.16:0);c.position.z+=(z-c.position.z)*Math.min(1,dt*12);});
  if(this.wheel.visible)this.wheel.rotation.z=Math.sin(t*.8)*.02;
  for(const [id,m] of this.stars){const v=this.near(id,.34);m.visible=!!v&&!!this.r?.players.some(p=>p.id===id);if(v){m.position.copy(v);m.rotation.y=t*2;m.scale.setScalar(m.scale.x+(.075-m.scale.x)*Math.min(1,dt*7));}}
 }
 /** Paints lie on the easel's shelf; on a phone they come up on a painter's palette, big enough for a finger. */
 private layTools(dt:number,mine:boolean){
  const held=this.live&&mine&&this.tall,cam=this.t.e.camera as THREE.PerspectiveCamera,h=this.t.e.el.clientHeight,far=2,px=far*Math.tan(cam.fov*Math.PI/360)*2/h*Math.min(1.25,this.t.e.el.clientWidth/390)*100,pal=this.palette3;
  if(held){if(!pal.children.length)pal.add(model(b=>{b.add(box(3.62,1.84,.07,.03,3),'#c9935a',{at:[0,0,-.07]});b.add(box(3.46,1.68,.03,.012,3),'#dcae74',{at:[0,0,-.03]});},{cast:false}));if(!pal.parent)this.add(pal);pal.quaternion.copy(cam.quaternion);pal.position.set(0,-(h/2-232)*px/100,-far).applyQuaternion(cam.quaternion).add(cam.position);pal.scale.setScalar(px);pal.updateMatrixWorld();}
  pal.visible=held;const swap=held!==this.held;this.held=held;
  this.blobs.forEach((b,i)=>{b.press=Math.max(0,b.press-dt*4);const base=held?3.05*px*(b.act==='erase'?.8:1):mine?1.22:.95,up=base*(1+(b.over&&mine?held?.1:.22:0)-Math.sin(b.press*Math.PI)*.17);b.g.scale.setScalar(swap?up:b.g.scale.x+(up-b.g.scale.x)*Math.min(1,dt*16));if(held){b.g.position.set((i%6-2.5)*.58,(1-Math.floor(i/6))*.58,.01);pal.localToWorld(b.g.position);b.g.quaternion.copy(pal.quaternion).multiply(this.flat);}else if(swap){b.g.position.set(...b.home);b.g.quaternion.identity();}});
  [this.ringMark,this.sizeMark].forEach((m,i)=>{const b=this.picked[i];if(!b)return;m.position.copy(b.g.position);if(held){m.quaternion.copy(pal.quaternion);m.scale.setScalar(3.3*px);}else{m.position.y=.592;m.rotation.set(Math.PI/2,0,0);m.scale.setScalar(i===0&&erasing?1.35:1);}});
 }
 /** The artist's arm follows the brush across the sheet. */
 private hold:Clip=(t,p,c)=>{const r=this.r?.scribble;if(r?.phase!=='draw'){p.r=[-.1,p.hip[1]+.3,.32];p.rc=.8;p.l=[.2,p.hip[1]+.16,.22];p.lc=.6;return;}const h=this.tip.clone().add(new THREE.Vector3(0,1,0).applyQuaternion(this.brush.quaternion).multiplyScalar(.63)),v=c.reach(h);p.r=[clamp(v[0],-.5,-.04),clamp(v[1],.72,1.1),clamp(v[2],.42,.56)];p.rc=.85;p.l=[.22,p.hip[1]+.2,.24];p.lc=.6;p.body=[p.body[0]+.05,p.body[1]-clamp(v[0],-.6,.6)*.35,p.body[2]+Math.sin(t*2)*.01];p.k=18;};
 spot(i:number,n:number,p:PublicPlayer):Spot|undefined{const s=this.live?this.r?.scribble:undefined;if(s&&this.r.phase==='playing'&&p.id===s.drawer)return{at:[-2.18,0,-2.02],yaw:.95,pose:'stand'};return this.flank(this.ringIndex(i,n),{x:2.2,z:-1,dz:.6});}
 shot():Shot{const mine=this.camKey==='draw';if(this.tall){const d=this.away(W+.62,3.4);return{pos:[0,1.6,CZ+d],look:[0,mine?1.15:1.25,CZ],fov:40,free:mine?.05:.25};}const d=mine?this.away(W+1.3,3.42):this.away(W+1.9,3.85);return{pos:[0,1.86,CZ+d],look:[0,mine?1.62:1.74,CZ],fov:40,free:mine?.05:.3};}
 wide():Shot{return{pos:[2.9,2.6,3.4],look:[0,1.25,-1.7],fov:44,free:.6};}
 portrait():Shot{return this.small({pos:[1.75,1.9,2.2],look:[-.02,1.5,-2.4],fov:38});}
 badge(p:PublicPlayer){return`${p.score} pts`;}
 mark(p:PublicPlayer){return this.r?.scribble?.guessed.includes(p.id)?'got it':undefined;}
 isTurn(p:PublicPlayer){return this.r?.scribble?.drawer===p.id;}
 close(){this.t.e.raw=undefined;super.close();}
}
