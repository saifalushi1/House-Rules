import * as THREE from 'three';
import {games,type Game,type Rules} from '../../shared/types';
import type {Engine,Shot} from '../core/engine';
import {ball,box,cyl,dispose,ease,glow,Label,mats,model,paint,TAU} from '../core/kit';
import type {Sfx} from '../audio/sfx';
import type {GameView} from '../games/base';
import {el,esc,segment,type Hud} from './hud';
import {icon} from './icons';
const cache=new Map<string,string>();
export const tint:Record<string,[string,string]>={CARDS:['#5b4a8f','#2b2449'],PARTY:['#a2556b','#4a2438'],TABLETOP:['#3f7a72','#1e3a40']};
/** Photograph a game's real set for its tile on the shelf. */
export function photograph(e:Engine,make:()=>GameView,game:Game,w=420,h=300){
 const hit=cache.get(game);if(hit)return hit;const view=make(),scene=new THREE.Scene(),[a,b]=tint[games[game].category],r=e.renderer,ratio=r.getPixelRatio();
 try{view.build();}catch(err){console.error(err);}scene.add(view.group);scene.background=new THREE.Color(a);scene.fog=new THREE.Fog(a,9,20);scene.environment=e.scene.environment;scene.environmentIntensity=.55;scene.add(new THREE.HemisphereLight('#fff4e2',b,1.5));const sun=new THREE.DirectionalLight('#fff0d8',2.4);sun.position.set(3,6,4);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-3,right:3,top:3,bottom:-3});sun.shadow.bias=-.0006;sun.shadow.normalBias=.02;scene.add(sun);const floor=new THREE.Mesh(new THREE.CircleGeometry(12,48),new THREE.MeshStandardMaterial({color:new THREE.Color(a).multiplyScalar(.8),roughness:1}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
 const s:Shot=view.portrait(),cam=new THREE.PerspectiveCamera(s.fov??30,w/h,.05,60);cam.position.set(...s.pos);cam.lookAt(...s.look);
 r.setRenderTarget(null);r.setViewport(0,0,w/ratio,h/ratio);r.setScissorTest(false);r.render(scene,cam);const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d')!;g.drawImage(r.domElement,0,r.domElement.height-h,w,h,0,0,w,h);const url=c.toDataURL('image/webp',.86);cache.set(game,url);
 r.setViewport(0,0,e.el.clientWidth,e.el.clientHeight);sun.shadow.map?.dispose();floor.geometry.dispose();view.group.removeFromParent();view.close();return url;
}
/** Every game as a little set you can pick up. */
export function openShelf(hud:Hud,e:Engine,current:Game,make:(g:Game)=>GameView,choose:(g:Game)=>void,spin?:()=>void){
 const body=hud.sheet('shelf',{title:spin?'Pick a game':'Suggest a game',sub:spin?undefined:'The host gets to say yes or no',icon:'grid',side:'center',wide:true,onClose:()=>stop()});if(!body)return;let filter='ALL';const grid=el('div','shelf'),bar=el('div','shelf-bar'),keys=Object.keys(games) as Game[];const imgs=new Map<Game,HTMLElement>();
 const lucky=el('button','pill small tone-warm',icon('wheel',18)+'<span>Spin the wheel</span>');lucky.hidden=!spin;lucky.onclick=()=>{hud.closeSheet('shelf');spin?.();};
 bar.append(segment([['ALL','All'],['CARDS','Cards'],['PARTY','Party'],['TABLETOP','Tabletop']],'ALL',v=>{filter=v;show();}),lucky);body.append(bar,grid);
 for(const g of keys){const m=games[g],b=el('button','tile'+(g===current?' on':''));const [a,c]=tint[m.category];b.innerHTML=`<i class="shot" style="background:linear-gradient(${a},${c})"></i><div><strong>${esc(m.name)}</strong><small>${esc(m.players)} ${m.players==='1'?'player':'players'}</small></div><p>${esc(m.description)}</p>`;b.dataset.cat=m.category;b.onclick=()=>{hud.closeSheet('shelf');choose(g);};imgs.set(g,b.querySelector('.shot')!);const hit=cache.get(g);if(hit)imgs.get(g)!.style.backgroundImage=`url(${hit})`;grid.append(b);}
 const show=()=>{for(const b of Array.from(grid.children) as HTMLElement[])b.hidden=filter!=='ALL'&&b.dataset.cat!==filter;};
 const queue=keys.filter(g=>!cache.has(g));let wait=0;const stop=e.onFrame(()=>{if(++wait%4)return;const g=queue.shift();if(!g){stop();return;}imgs.get(g)!.style.backgroundImage=`url(${photograph(e,()=>make(g),g)})`;});
}
/** A real prize wheel rolls in and picks for you. Every game is equally likely. */
export class PrizeWheel extends THREE.Group{
 private disc=new THREE.Group();private flap:THREE.Object3D;busy=false;
 constructor(private e:Engine,private sfx:Sfx){
  super();const keys=Object.keys(games) as Game[],n=keys.length,colors=['#e8b04b','#d9545c','#4fa39a','#7a5bb5','#f0ece2','#3f6fb5'];
  this.add(model(b=>{b.add(box(1.5,.1,.7,.04),'#4b3426',{at:[0,.05,0]});for(const s of[-1,1])b.add(box(.12,2,.12,.03),'#6a4a34',{at:[s*.42,1,-.16],rot:[0,0,s*.21]});b.add(cyl(.08,.08,.3,14),'#e6bd6e',{at:[0,1.75,-.05],rot:[Math.PI/2,0,0],kind:'metal'});}));
  this.disc.position.set(0,1.75,.12);this.add(this.disc);
  keys.forEach((k,i)=>{const a0=i/n*TAU,s=new THREE.Shape();s.moveTo(0,0);for(let j=0;j<=6;j++){const a=a0+j/6*TAU/n;s.lineTo(Math.sin(a)*1.02,Math.cos(a)*1.02);}const m=new THREE.Mesh(paint(new THREE.ExtrudeGeometry(s,{depth:.05,bevelEnabled:false}),colors[i%(n%6===1&&i===n-1?5:6)]),mats.matte);m.castShadow=true;this.disc.add(m);const mid=a0+.5/n*TAU,l=new Label(games[k].name.replace(' / Mafia','').replace('The Game of ',''),{width:.62,height:.13,size:.085,weight:750,color:i%6===4?'#2b2f3d':'#ffffff',align:'right',px:400});l.position.set(Math.sin(mid)*.63,Math.cos(mid)*.63,.058);l.rotation.z=Math.PI/2-mid;this.disc.add(l);const peg=new THREE.Mesh(paint(ball(.022,1),'#fff3d0'),mats.metal);peg.position.set(Math.sin(a0)*1.0,Math.cos(a0)*1.0,.07);this.disc.add(peg);});
  this.disc.add(model(b=>{b.add(new THREE.TorusGeometry(1.05,.045,8,48),'#e6bd6e',{at:[0,0,.03],kind:'metal'});b.add(cyl(.13,.13,.1,20),'#fff3d0',{at:[0,0,.06],rot:[Math.PI/2,0,0]});}));
  this.flap=model(b=>{b.add(new THREE.ConeGeometry(.07,.2,4),'#d9545c',{at:[0,-.08,0],rot:[Math.PI,0,0]});b.add(ball(.05,1),'#fff3d0');});this.flap.position.set(0,2.92,.2);this.add(this.flap);const bulbs=model(b=>{for(let i=0;i<24;i++){const a=i/24*TAU;b.add(ball(.022,1),glow('#ffdf9a',2.2),{at:[Math.sin(a)*1.05,1.75+Math.cos(a)*1.05,.2],kind:'glow'});}});this.add(bulbs);
 }
 spin(done:(g:Game)=>void){
  const keys=Object.keys(games) as Game[],n=keys.length,random=new Uint32Array(1),limit=Math.floor(2**32/n)*n;do{crypto.getRandomValues(random);}while(random[0]>=limit);const pick=random[0]%n,jitter=.2+.6*Math.random(),end=TAU*6+(pick+jitter)/n*TAU,start=this.disc.rotation.z%TAU;this.busy=true;let last=0;
  this.e.tween(5200,t=>{const z=start+(end-start)*t;this.disc.rotation.z=z;const k=Math.floor(z/(TAU/n));if(k!==last){last=k;this.sfx.play('tick',{gain:.7});this.flap.rotation.z=-.5;}this.flap.rotation.z*=.82;},{ease:t=>1-Math.pow(1-t,3.4),done:()=>{this.busy=false;done(keys[pick]);}});
 }
 roll(on:boolean){const y0=on?-3.4:0,y1=on?0:-3.4;this.visible=true;this.e.tween(620,t=>this.position.y=y0+(y1-y0)*t,{ease:on?ease.back:ease.in,done:()=>{if(!on)dispose(this);}});}
}
export type {Rules};
