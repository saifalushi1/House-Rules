import * as THREE from 'three';
import {Batch,ball,box,canvas,clamp,cyl,ease,FONT,glow,Label,lerp,mats,model,paint,part,rng,roundedRect,taper,tone,torus,type V3} from './kit';
import type {Engine} from './engine';

/** What furniture is made of in the current world; every game table picks these up. */
export interface Palette{wood:string;dark:string;metal:string;felt:string;seat:string;accent:string}
const TABLE_Y=.72;
export {TABLE_Y};
/** Round table with a padded rim, inlay and turned pedestal. */
export function roundTable(r:number,p:Palette,o:{felt?:string;rim?:boolean}={}){return model(b=>{
 const y=TABLE_Y,seg=Math.round(20+r*12);
 b.add(cyl(r,r-.05,.055,seg,.018),p.wood,{at:[0,y-.03,0],jitter:.05});b.add(cyl(r-.09,r-.09,.012,seg,.003),o.felt??p.felt,{at:[0,y+.001,0],jitter:.025});
 b.add(torus(r-.045,.03,6,seg*2),p.dark,{at:[0,y+.004,0],rot:[Math.PI/2,0,0],scale:[1,1,.7],jitter:.05});
 b.add(torus(r*.62,.006,3,seg),p.accent,{at:[0,y+.006,0],rot:[Math.PI/2,0,0],scale:[1,1,.3],kind:'gloss'});
 b.add(cyl(r*.16,r*.24,.12,10),p.dark,{at:[0,y-.12,0]});b.add(cyl(r*.1,r*.13,y-.24,10),p.wood,{at:[0,(y-.12)/2+.02,0]});b.add(cyl(r*.2,r*.34,.07,10),p.dark,{at:[0,.035,0]});
 for(let i=0;i<4;i++){const a=i*Math.PI/2+.78;b.add(taper(.09,.24,.06,.16,.07,.02),p.dark,{at:[Math.cos(a)*r*.42,.035,Math.sin(a)*r*.42],rot:[0,-a+Math.PI/2,0]});}
});}
/** Rounded rectangular table (poker, boards). */
export function slabTable(w:number,d:number,p:Palette,o:{felt?:string;legs?:boolean;round?:number;y?:number}={}){return model(b=>{const y=o.y??TABLE_Y,r=o.round??Math.min(w,d)*.24,plate=(sw:number,sd:number,h:number,rr:number)=>{const g=new THREE.ExtrudeGeometry(roundedRect(sw,sd,rr),{depth:h,bevelEnabled:true,bevelSize:.012,bevelThickness:.012,bevelSegments:1,curveSegments:5});g.rotateX(-Math.PI/2);return g;};
 b.add(plate(w,d,.05,r),p.wood,{at:[0,y-.07,0],jitter:.05});b.add(plate(w-.17,d-.17,.012,Math.max(.02,r-.08)),o.felt??p.felt,{at:[0,y-.019,0],jitter:.02});
 b.add(box(w*.55,.05,d*.5),p.dark,{at:[0,y-.1,0]});for(const sx of[-1,1])for(const sz of[-1,1]){b.add(taper(.075,.075,.115,.115,y-.1,.02),p.dark,{at:[sx*(w/2-.26),(y-.1)/2,sz*(d/2-.24)],rot:[sz*.05,0,-sx*.05]});b.add(cyl(.045,.055,.03,8),p.metal,{at:[sx*(w/2-.23),.015,sz*(d/2-.21)],kind:'metal'});}
});}
/** Stool-height chair with a curved back. */
export function chair(p:Palette,back=true){return model(b=>{
 b.add(cyl(.19,.175,.055,12,.02),p.seat,{at:[0,.455,0]});b.add(cyl(.185,.185,.02,12),p.dark,{at:[0,.42,0]});
 for(let i=0;i<4;i++){const a=i*Math.PI/2+.785;b.add(cyl(.017,.022,.43,6),p.wood,{at:[Math.cos(a)*.15,.21,Math.sin(a)*.15],rot:[Math.sin(a)*.13,0,-Math.cos(a)*.13]});}
 b.add(torus(.145,.01,5,14),p.dark,{at:[0,.17,0],rot:[Math.PI/2,0,0]});
 if(back){for(const s of[-1,0,1])b.add(cyl(.013,.016,.32,6),p.wood,{at:[s*.105,.6,-.165-(s?0:.02)],rot:[-.13,0,s*-.04]});b.add(torus(.2,.026,6,10,1.6),p.wood,{at:[0,.75,-.02],rot:[Math.PI/2,0,-Math.PI/2-.8]});}
});}

// --- chips --------------------------------------------------------------------
const chipValues:[number,string][]=[[1000,'#2b2f3d'],[500,'#7a4fb0'],[100,'#23272f'],[50,'#d98a2b'],[25,'#2f8f5b'],[10,'#3373c4'],[5,'#cf3f45'],[1,'#e9e3d6']];
const chipGeo=new Map<string,THREE.BufferGeometry>();
function chipShape(color:string){if(!chipGeo.has(color)){const b=new Batch(),light=color==='#e9e3d6'?'#8d93a5':'#f4efe4';b.add(cyl(.036,.036,.0095,16,.0016),color,{jitter:.02});for(let i=0;i<6;i++){const a=i*Math.PI/3;b.add(box(.0145,.0099,.007,.001),light,{at:[Math.cos(a)*.0335,0,Math.sin(a)*.0335],rot:[0,-a+Math.PI/2,0],jitter:0});}b.add(cyl(.022,.022,.0104,12,.001),light,{jitter:0});b.add(cyl(.019,.019,.0108,12,.001),color,{jitter:0});const g=b.geometry();g.userData.shared=true;chipGeo.set(color,g);}return chipGeo.get(color)!;}
/** Fewest chips for an amount, capped so a table never drowns in them. */
export function chipsFor(amount:number,max=26){const out:string[]=[];let left=Math.floor(amount);for(const [v,c] of chipValues)while(left>=v&&out.length<max){out.push(c);left-=v;}return out;}
export function chip(color='#cf3f45'){const m=new THREE.Mesh(chipShape(color),mats.gloss);m.castShadow=m.receiveShadow=true;return m;}
export class ChipStack extends THREE.Group{
 amount=-1;constructor(private max=22,private perStack=8){super();}
 set(amount:number){if(amount===this.amount)return;this.amount=amount;this.clear();const list=chipsFor(amount,this.max),r=rng(Math.floor(amount)+7);const slots:[number,number][]=[[0,0],[.078,.012],[-.076,.02],[.038,.074],[-.04,.077],[.0,-.078],[.08,-.066],[-.08,-.06]];list.forEach((c,i)=>{const s=Math.floor(i/this.perStack),[x,z]=slots[s%slots.length],m=chip(c);m.position.set(x+(r()-.5)*.005,.005+(i%this.perStack)*.0098,z+(r()-.5)*.005);m.rotation.y=r()*6;this.add(m);});}
 height(){return Math.min(this.children.length,this.perStack)*.0098;}
}

// --- dice ---------------------------------------------------------------------
const dieTex=(sides:number,n:number,fg:string)=>canvas(96,96,c=>{c.fillStyle=fg;if(sides===6){const at=(x:number,y:number)=>{c.beginPath();c.arc(x,y,9.5,0,7);c.fill();},L=25,M=48,R=71;if(n%2)at(M,M);if(n>1){at(L,L);at(R,R);}if(n>3){at(R,L);at(L,R);}if(n===6){at(L,M);at(R,M);}}else{c.font=`800 ${n>9?40:48}px ${FONT}`;c.textAlign='center';c.textBaseline='middle';c.fillText(String(n)+(n===6||n===9?'.':''),48,50);}});
interface DieShape{geo:THREE.BufferGeometry;faces:{n:THREE.Vector3;c:THREE.Vector3;r:number}[]}
const dieShapes=new Map<number,DieShape>();
function dieShape(sides:number):DieShape{
 if(dieShapes.has(sides))return dieShapes.get(sides)!;let g:THREE.BufferGeometry,per=1;
 if(sides===4)g=new THREE.TetrahedronGeometry(1.15);else if(sides===6)g=new THREE.BoxGeometry(1.35,1.35,1.35);else if(sides===8)g=new THREE.OctahedronGeometry(1.1);else if(sides===12){g=new THREE.DodecahedronGeometry(1);per=3;}else if(sides===20)g=new THREE.IcosahedronGeometry(1.08);
 else{// d10 / d100: a pentagonal trapezohedron.
  const pts:number[]=[],ring=Array.from({length:10},(_,i)=>new THREE.Vector3(Math.cos(i*Math.PI/5),(i%2?-1:1)*.105,Math.sin(i*Math.PI/5))),topV=new THREE.Vector3(0,1.05,0),bot=new THREE.Vector3(0,-1.05,0);for(let i=0;i<10;i++){const a=ring[i],b=ring[(i+1)%10],c=ring[(i+2)%10],apex=i%2?bot:topV;const f=i%2?[apex,a,b,apex,b,c]:[apex,b,a,apex,c,b];f.forEach(v=>pts.push(v.x,v.y,v.z));}g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));per=2;}
 if(sides===6)per=2;if(g.index)g=g.toNonIndexed();g.computeVertexNormals();const p=g.attributes.position,faces:DieShape['faces']=[];
 for(let i=0;i<p.count;i+=per*3){const c=new THREE.Vector3(),a=new THREE.Vector3(p.getX(i),p.getY(i),p.getZ(i)),b=new THREE.Vector3(p.getX(i+1),p.getY(i+1),p.getZ(i+1)),d=new THREE.Vector3(p.getX(i+2),p.getY(i+2),p.getZ(i+2));for(let k=0;k<per*3;k++)c.add(new THREE.Vector3(p.getX(i+k),p.getY(i+k),p.getZ(i+k)));c.divideScalar(per*3);faces.push({n:b.clone().sub(a).cross(d.clone().sub(a)).normalize(),c,r:({4:.62,6:.92,8:.56,12:.62,20:.42} as Record<number,number>)[sides]??.5});}
 const s={geo:g,faces};dieShapes.set(sides,s);return s;
}
/** A numbered die of any polyhedral size that can be shown resting on a given result. */
export class Die extends THREE.Group{
 private body:THREE.Group;/** Size lives on the inner body, so `scale` stays free for animation. */private unit=1;constructor(public sides=6,public size=.045,color='#f5efe2',ink='#23283a'){super();this.body=new THREE.Group();this.add(this.body);const s=dieShape(sides),m=new THREE.Mesh(paint(s.geo.clone(),color,{jitter:.03}),mats.gloss);m.castShadow=true;this.body.add(m);if(sides===6){m.geometry.dispose();m.geometry=paint(box(1.38,1.38,1.38,.16,2),color,{jitter:.015});}
  const values=this.values();s.faces.forEach((f,i)=>{const l=new THREE.Mesh(new THREE.PlaneGeometry(f.r,f.r),new THREE.MeshBasicMaterial({map:dieTex(sides,values[i]%(sides===10?10:1000)||values[i],ink),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));l.position.copy(f.n).multiplyScalar(f.c.dot(f.n)+(sides===6?.018:.004)).add(f.c.clone().sub(f.n.clone().multiplyScalar(f.c.dot(f.n))));l.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),f.n);this.body.add(l);});this.unit=size/1.35*2*.72;this.body.scale.setScalar(this.unit);}
 private values(){const n=dieShape(this.sides).faces.length;if(this.sides===6)return[3,4,6,1,2,5];if(this.sides===100)return Array.from({length:n},(_,i)=>i*10+10);return Array.from({length:n},(_,i)=>i+1);}
 /** Orientation that puts `value` on top. */
 rest(value:number,yaw=0){const s=dieShape(this.sides),v=this.values();let i=v.indexOf(value);if(i<0)i=value%v.length;const n=this.sides===4?s.faces[i].n.clone().negate():s.faces[i].n;return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yaw).multiply(new THREE.Quaternion().setFromUnitVectors(n.clone().normalize(),new THREE.Vector3(0,1,0)));}
 show(value:number,yaw=.4){this.body.quaternion.copy(this.rest(value,yaw));}
 get height(){return this.unit*this.scale.x*(({4:.38,6:.69,8:.63,12:.79,20:.86} as Record<number,number>)[this.sides]??.7);}
 /** Tumble from a hand to a resting place, landing on `value`. */
 roll(e:Engine,from:THREE.Vector3,to:THREE.Vector3,value:number,o:{ms?:number;delay?:number;bounce?:()=>void;done?:()=>void}={}){
  const end=this.rest(value,Math.random()*6),axis=new THREE.Vector3(to.z-from.z,.3,from.x-to.x).normalize(),q=new THREE.Quaternion(),turns=9+Math.random()*5;let hits=0;this.position.copy(from);
  e.tween(o.ms??1050,t=>{const x=ease.out(t);this.position.lerpVectors(from,to,x);const drop=ease.bounce(clamp(t*1.25)),b=clamp(t*1.25);this.position.y=lerp(from.y,to.y+this.height,drop);if(b>1/2.75*(1+hits)&&hits<3){hits++;o.bounce?.();}q.setFromAxisAngle(axis,turns*(1-ease.out(t)));this.body.quaternion.copy(q).multiply(end);},{delay:o.delay,ease:ease.linear,done:()=>{this.show2(end);o.done?.();}});
 }
 private show2(q:THREE.Quaternion){this.body.quaternion.copy(q);}
}
/** Physical press-button for the world: bobs, presses, glows on hover. */
export class WorldButton extends THREE.Group{
 private cap:THREE.Group;private label:Label;private on=false;private down=0;
 constructor(private e:Engine,text:string,color:string,click:()=>void,o:{r?:number;enabled?:()=>boolean}={}){super();const r=o.r??.085;this.add(model(b=>{b.add(cyl(r*1.18,r*1.28,.02,18),'#23262e');b.add(torus(r*1.1,.007,5,22),'#cfd3dc',{at:[0,.011,0],rot:[Math.PI/2,0,0],kind:'metal'});}));this.cap=model(b=>b.add(cyl(r*.94,r,.034,18,.01),color,{at:[0,.026,0],kind:'gloss',jitter:.02}));this.add(this.cap);this.label=new Label(text,{width:r*1.7,height:r*.9,size:r*.5,color:'#fff',weight:800,px:900});this.label.rotation.x=-Math.PI/2;this.label.position.y=.0445;this.cap.add(this.label);this.userData.pick={enabled:o.enabled,hover:(v:boolean)=>{this.on=v;},click:()=>{e.tween(180,t=>{this.down=Math.sin(t*Math.PI);});click();}};e.onFrame(dt=>{const s=this.on?1.06:1;this.cap.scale.x+=(s-this.cap.scale.x)*Math.min(1,dt*14);this.cap.scale.z=this.cap.scale.x;this.cap.position.y=-this.down*.018;});}
 set(text:string){this.label.set(text);}
}
/** Soft pulsing marker under something that can be used now. */
export function halo(r=.09,color:THREE.ColorRepresentation='#ffd37a'){const m=new THREE.Mesh(new THREE.RingGeometry(r*.8,r,28),new THREE.MeshBasicMaterial({color:glow(color,1.7),transparent:true,opacity:.9,depthWrite:false}));m.rotation.x=-Math.PI/2;m.raycast=()=>{};m.onBeforeRender=()=>{const t=performance.now()/1000;m.material.opacity=.55+.35*Math.sin(t*4);};return m;}
export const trophy=()=>model(b=>{b.add(cyl(.05,.06,.03,10),'#2b2f3d');b.add(cyl(.012,.02,.06,8),'#f2c14e',{at:[0,.045,0],kind:'metal'});b.add(taper(.05,.05,.1,.1,.08,.02),'#f2c14e',{at:[0,.11,0],kind:'metal'});for(const s of[-1,1])b.add(torus(.026,.006,5,10),'#f2c14e',{at:[s*.056,.115,0],kind:'metal'});});
export {ball,part,tone};
export type {V3};
