import * as THREE from 'three';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {GTAOPass} from 'three/examples/jsm/postprocessing/GTAOPass.js';
import {clamp,damp,ease,wind,type V3} from './kit';

export interface Shot{pos:V3;look:V3;fov?:number;/** How far the player may orbit away from this shot. */free?:number;/** Damping. */k?:number}
/** Attach to `object.userData.pick`. The nearest visible ancestor with one receives the pointer. */
export interface Pick{
 click?:(hit:THREE.Intersection,e:PointerEvent)=>void;menu?:(hit:THREE.Intersection,e:PointerEvent)=>void;
 hover?:(on:boolean,hit?:THREE.Intersection)=>void;
 /** Return handlers to take over the drag; the camera then stays still. */
 grab?:(hit:THREE.Intersection,e:PointerEvent)=>Drag|void;
 enabled?:()=>boolean;cursor?:string;tip?:string;
}
export interface Drag{move?:(e:PointerEvent)=>void;up?:(e:PointerEvent)=>void;cancel?:()=>void}
interface Tween{start:number;ms:number;step:(t:number)=>void;done?:()=>void;ease:(t:number)=>number}

const grade={uniforms:{tDiffuse:{value:null},uVignette:{value:.34},uTint:{value:new THREE.Color(1,1,1)},uSat:{value:1.06},uDark:{value:0},uNight:{value:0},/** Screen centre and radius of the only light left during a blackout. */uSpot:{value:new THREE.Vector3(.5,.5,.2)},uAspect:{value:1}},
 vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`uniform sampler2D tDiffuse;uniform float uVignette,uSat,uDark,uNight,uAspect;uniform vec3 uTint,uSpot;varying vec2 vUv;
 void main(){vec4 c=texture2D(tDiffuse,vUv);float n=c.r+c.g+c.b;if(isnan(n)||isinf(n))c=vec4(0.,0.,0.,1.);float l=dot(c.rgb,vec3(.2126,.7152,.0722));c.rgb=mix(vec3(l),c.rgb,uSat)*uTint;vec2 d=vUv-.5;c.rgb*=1.-uVignette*smoothstep(.12,.78,dot(d,d)*1.7);vec2 s=(vUv-uSpot.xy)*vec2(uAspect,1.);float lit=max(1.-smoothstep(uSpot.z*.45,uSpot.z,length(s)),.75*(1.-smoothstep(.1,.3,vUv.y)));c.rgb*=1.-uNight*(1.-lit);c.rgb*=1.-uDark;gl_FragColor=c;}`};

export type Quality='auto'|'high'|'medium'|'low';
export class Engine{
 renderer:THREE.WebGLRenderer;scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(42,1,.03,240);
 composer:EffectComposer;bloom:UnrealBloomPass;grade:ShaderPass;ao?:GTAOPass;
 time=0;dt=.016;now=0;
 pointer=new THREE.Vector2(9,9);pointerPx={x:0,y:0};ray=new THREE.Raycaster();
 /** Roots searched for interactive objects, in priority order. */
 pickRoots:THREE.Object3D[]=[];
 /** The active game may claim raw pointer input before picking. */
 raw?:{down?:(e:PointerEvent)=>Drag|boolean|void;move?:(e:PointerEvent)=>void;wheel?:(e:WheelEvent)=>boolean|void;/** Right click. */menu?:()=>boolean|void};
 onTip?:(text:string|undefined,x:number,y:number)=>void;
 private frames=new Set<(dt:number,t:number)=>void>();private tweens:Tween[]=[];
 private shot:Shot={pos:[0,3,6],look:[0,1,0]};private cur={pos:new THREE.Vector3(0,3,8),look:new THREE.Vector3(0,1,0),fov:42};private orbit={yaw:0,pitch:0,zoom:1,ty:0,tp:0,tz:1};private shotKey='';private shakeAmount=0;private hovered?:Pick;private drag?:Drag;private camDrag?:{x:number;y:number;moved:boolean};private pressed?:{pick:Pick;hit:THREE.Intersection;x:number;y:number};
 quality:Quality='auto';private scale=1;private slow=0;private fast=0;private level:'high'|'medium'|'low'='medium';private hiddenAt=0;fps=60;
 constructor(public el:HTMLElement){
  const r=this.renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance',stencil:false});
  r.localClippingEnabled=true;r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;r.toneMapping=THREE.NeutralToneMapping;r.outputColorSpace=THREE.SRGBColorSpace;el.append(r.domElement);
  const target=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:4});
  this.composer=new EffectComposer(r,target);this.composer.addPass(new RenderPass(this.scene,this.camera));
  this.bloom=new UnrealBloomPass(new THREE.Vector2(256,256),.42,.5,1.15);
  // One invalid pixel would be blurred over the whole screen, so the glow never sees it.
  const bright=this.bloom.materialHighPassFilter;bright.fragmentShader=bright.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );','vec4 texel = texture2D( tDiffuse, vUv );float sum=texel.r+texel.g+texel.b;if(isnan(sum)||isinf(sum))texel=vec4(0.,0.,0.,1.);texel.rgb=min(texel.rgb,vec3(24.));');
  this.composer.addPass(this.bloom);
  this.composer.addPass(new OutputPass());this.grade=new ShaderPass(grade);this.composer.addPass(this.grade);
  this.scene.add(this.camera);
  const canvas=r.domElement;canvas.style.touchAction='none';
  new ResizeObserver(()=>this.resize()).observe(el);
  canvas.addEventListener('pointerdown',e=>this.down(e));window.addEventListener('pointermove',e=>this.move(e));window.addEventListener('pointerup',e=>this.up(e));window.addEventListener('pointercancel',()=>this.cancel());window.addEventListener('blur',()=>this.cancel());
  canvas.addEventListener('contextmenu',e=>{e.preventDefault();this.aim(e);if(this.raw?.menu?.())return;const hit=this.pick();hit?.pick.menu?.(hit.hit,e as PointerEvent);});
  canvas.addEventListener('wheel',e=>{e.preventDefault();if(this.raw?.wheel?.(e))return;this.orbit.tz=clamp(this.orbit.tz*(1+Math.sign(e.deltaY)*.09),.5,1.7);},{passive:false});
  canvas.addEventListener('pointerleave',()=>{if(!this.drag)this.pointer.set(9,9);});
  try{this.quality=(localStorage.getItem('hr3d-quality') as Quality)||'auto';}catch{}
  this.setQuality(this.quality);this.resize();
  r.setAnimationLoop(t=>this.tick(t));
 }
 setQuality(q:Quality){this.quality=q;try{localStorage.setItem('hr3d-quality',q);}catch{}this.level=q==='auto'?'medium':q;this.scale=1;this.apply();}
 private apply(){
  const l=this.level,want=l==='high';
  if(want&&!this.ao){this.ao=new GTAOPass(this.scene,this.camera,64,64);this.ao.blendIntensity=.75;this.ao.updateGtaoMaterial({radius:.32,distanceExponent:1.4,thickness:1,scale:1.1,samples:12,distanceFallOff:1,screenSpaceRadius:false});this.composer.insertPass(this.ao,1);}
  if(this.ao)this.ao.enabled=want;this.bloom.enabled=l!=='low';this.renderer.shadowMap.enabled=true;this.resize();
 }
 resize(){const w=Math.max(2,this.el.clientWidth),h=Math.max(2,this.el.clientHeight),ratio=Math.min(devicePixelRatio||1,this.level==='low'?1:this.level==='high'?2:1.6)*this.scale;this.renderer.setPixelRatio(ratio);this.renderer.setSize(w,h);this.composer.setPixelRatio(ratio);this.composer.setSize(w,h);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();
  // Resizing wipes the canvas after this frame was drawn, so draw again before the browser shows it.
  if(this.now)this.composer.render(0);}
 get portrait(){return this.camera.aspect<.85;}
 onFrame(f:(dt:number,t:number)=>void){this.frames.add(f);return()=>{this.frames.delete(f);};}
 tween(ms:number,step:(t:number)=>void,o:{delay?:number;ease?:(t:number)=>number;done?:()=>void}={}){const t:Tween={start:this.now+(o.delay??0),ms:Math.max(1,ms),step,done:o.done,ease:o.ease??ease.inOut};this.tweens.push(t);return()=>{this.tweens=this.tweens.filter(x=>x!==t);};}
 after(ms:number,f:()=>void){return this.tween(1,()=>{},{delay:ms,done:f});}
 stopTweens(){this.tweens=[];}
 // --- camera ---------------------------------------------------------------
 /** Glide to a shot. Re-sending the same key keeps the player's own orbit. */
 look(key:string,shot:Shot,snap=false){if(key!==this.shotKey){this.shotKey=key;this.camDrag=undefined;Object.assign(this.orbit,{ty:0,tp:0,tz:1});if(snap)Object.assign(this.orbit,{yaw:0,pitch:0,zoom:1});}this.shot=shot;if(snap){this.cur.pos.set(...shot.pos);this.cur.look.set(...shot.look);this.cur.fov=shot.fov??42;}}
 shake(a:number){this.shakeAmount=Math.max(this.shakeAmount,a);}
 private frameCamera(dt:number){
  const s=this.shot,k=damp(s.k??3.4,dt),o=this.orbit;this.cur.pos.lerp(tmp.set(...s.pos),k);this.cur.look.lerp(tmp.set(...s.look),k);
  // Narrow screens need a wider lens to keep the table in frame.
  const wide=this.camera.aspect<1?1+(1-this.camera.aspect)*.75:1;this.cur.fov+=((s.fov??42)*wide-this.cur.fov)*k;
  const ok=damp(9,dt);o.yaw+=(o.ty-o.yaw)*ok;o.pitch+=(o.tp-o.pitch)*ok;o.zoom+=(o.tz-o.zoom)*ok;
  offset.copy(this.cur.pos).sub(this.cur.look);const sph=spherical.setFromVector3(offset);sph.theta+=o.yaw+Math.sin(this.time*.21)*.006;sph.phi=clamp(sph.phi+o.pitch+Math.sin(this.time*.17)*.004,.08,1.62);sph.radius*=o.zoom;
  this.camera.position.setFromSpherical(sph).add(this.cur.look);if(this.camera.position.y<.12)this.camera.position.y=.12;
  if(this.shakeAmount>.001){const a=this.shakeAmount;this.camera.position.x+=(Math.random()-.5)*a;this.camera.position.y+=(Math.random()-.5)*a;this.shakeAmount*=Math.exp(-dt*7);}
  this.camera.lookAt(this.cur.look);if(Math.abs(this.camera.fov-this.cur.fov)>.01){this.camera.fov=this.cur.fov;this.camera.updateProjectionMatrix();}
 }
 // --- pointer --------------------------------------------------------------
 private aim(e:{clientX:number;clientY:number}){const b=this.renderer.domElement.getBoundingClientRect();this.pointerPx={x:e.clientX,y:e.clientY};this.pointer.set((e.clientX-b.left)/b.width*2-1,-(e.clientY-b.top)/b.height*2+1);this.ray.setFromCamera(this.pointer,this.camera);}
 /** Pointer position on a horizontal (default) or arbitrary plane. */
 onPlane(y=0,plane?:THREE.Plane){return this.ray.ray.intersectPlane(plane??flat.set(up,-y),new THREE.Vector3());}
 pick(){
  if(Math.abs(this.pointer.x)>1||Math.abs(this.pointer.y)>1)return;this.ray.setFromCamera(this.pointer,this.camera);
  for(const root of this.pickRoots){if(!shown(root))continue;for(const hit of this.ray.intersectObject(root,true)){if(!shown(hit.object))continue;let o:THREE.Object3D|null=hit.object;while(o){const p=o.userData.pick as Pick|undefined;if(p&&(p.enabled?.()??true))return{pick:p,hit};if(o===root)break;o=o.parent;}}}
 }
 private down(e:PointerEvent){
  if(e.button!==0)return;this.aim(e);(document.activeElement as HTMLElement|null)?.blur?.();
  const raw=this.raw?.down?.(e);if(raw){if(typeof raw==='object')this.drag=raw;return;}
  const hit=this.pick();if(hit){const d=hit.pick.grab?.(hit.hit,e);if(d){this.drag=d;return;}if(hit.pick.click){this.pressed={...hit,x:e.clientX,y:e.clientY};return;}}
  this.camDrag={x:e.clientX,y:e.clientY,moved:false};
 }
 private move(e:PointerEvent){
  this.aim(e);if(this.drag){this.drag.move?.(e);return;}
  if(this.pressed&&Math.hypot(e.clientX-this.pressed.x,e.clientY-this.pressed.y)>14){this.camDrag={x:e.clientX,y:e.clientY,moved:true};this.pressed=undefined;}
  if(this.camDrag){const free=this.shot.free??1;this.orbit.ty=clamp(this.orbit.ty-(e.clientX-this.camDrag.x)*.0055,-Math.PI*free,Math.PI*free);this.orbit.tp=clamp(this.orbit.tp-(e.clientY-this.camDrag.y)*.004,-1.1*free,.7*free);this.camDrag={x:e.clientX,y:e.clientY,moved:true};return;}
  this.raw?.move?.(e);
 }
 private up(e:PointerEvent){this.aim(e);if(this.drag){const d=this.drag;this.drag=undefined;d.up?.(e);return;}if(this.pressed){const p=this.pressed;this.pressed=undefined;p.pick.click?.(p.hit,e);}this.camDrag=undefined;}
 private cancel(){this.drag?.cancel?.();this.drag=undefined;this.pressed=undefined;this.camDrag=undefined;}
 get dragging(){return !!this.drag;}
 private hover(){
  const over=document.elementFromPoint(this.pointerPx.x,this.pointerPx.y)===this.renderer.domElement,hit=!this.drag&&!this.camDrag&&over?this.pick():undefined;
  if(hit?.pick!==this.hovered){this.hovered?.hover?.(false);this.hovered=hit?.pick;this.onTip?.(hit?.pick.tip,this.pointerPx.x,this.pointerPx.y);}
  if(hit)hit.pick.hover?.(true,hit.hit);
  this.renderer.domElement.style.cursor=this.drag?'grabbing':hit?hit.pick.cursor??(hit.pick.grab?'grab':'pointer'):this.camDrag?.moved?'grabbing':'default';
 }
 screen(p:THREE.Vector3){const v=p.clone().project(this.camera),b=this.el;return{x:(v.x*.5+.5)*b.clientWidth,y:(-v.y*.5+.5)*b.clientHeight,visible:v.z<1&&v.z>-1,depth:p.distanceTo(this.camera.position)};}
 private tick(ms:number){
  const raw=(ms-this.now)/1000;this.now=ms;this.dt=clamp(raw,.001,.14);this.time+=this.dt;wind.value=this.time;
  // A backgrounded tab resumes without a burst of stale animation.
  for(const t of [...this.tweens]){if(ms<t.start)continue;const u=clamp((ms-t.start)/t.ms);t.step(t.ease(u));if(u>=1){const i=this.tweens.indexOf(t);if(i>=0)this.tweens.splice(i,1);t.done?.();}}
  for(const f of [...this.frames])f(this.dt,this.time);
  this.frameCamera(this.dt);if(Math.round(this.time*60)%2===0)this.hover();
  this.composer.render(this.dt);
  if(raw>0&&raw<.5){this.fps+=(1/raw-this.fps)*.04;this.adapt();}
 }
 /** Hold a smooth frame rate by trading resolution first, then effects. */
 private adapt(){
  if(this.quality!=='auto'||document.hidden)return;
  if(this.fps<46){this.fast=0;if(++this.slow>90){this.slow=0;if(this.scale>.72)this.scale-=.12;else if(this.level!=='low')this.level='low';else return;this.apply();}}
  else if(this.fps>57){this.slow=0;if(++this.fast>900&&this.scale<1){this.fast=0;this.scale=Math.min(1,this.scale+.06);this.apply();}}else this.slow=this.fast=0;
 }
}
const tmp=new THREE.Vector3(),offset=new THREE.Vector3(),spherical=new THREE.Spherical(),up=new THREE.Vector3(0,1,0),flat=new THREE.Plane(up,0);
function shown(o:THREE.Object3D|null){while(o){if(!o.visible)return false;o=o.parent;}return true;}
