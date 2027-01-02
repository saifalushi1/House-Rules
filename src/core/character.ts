import * as THREE from 'three';
import {Batch,ball,blob,box,clamp,cone,cyl,damp,glow,hash,lerp,mats,mix,model,orb,paint,rng,smooth,taper,tone,torus,veiled,type V3} from './kit';
import {clips,type ClipName} from './clips';

import type {Look} from '../../shared/appearance';
export type {Look} from '../../shared/appearance';
const skins=['#f3cfb3','#e8b48f','#d69a70','#c18153','#a2683f','#7d4e2f','#5f3a25','#f0c29c'];
const hairs=['#241a17','#3a2620','#5a3825','#8a5a34','#c08a4a','#1b1d26','#6b2f24','#d9b36a','#8d8f99','#2c2440'];
const pants=['#2f3a52','#3c3f46','#4a3f36','#27303d','#56604a','#5b4a5e'];
const kicks=['#f2efe8','#e6503f','#2b2f38','#f0b53c','#4a90c9','#e9e4da'];
/** A stable look for a name, so a friend always turns up as the same person. */
export function lookFor(name:string,color:string):Look{
 const r=rng(hash(name.trim().toLowerCase()+'·house')),pick=<T>(a:T[])=>a[Math.floor(r()*a.length)];
 const style=Math.floor(r()*12);
 return{skin:pick(skins),hair:pick(hairs),style,top:color,outfit:Math.floor(r()*6),legs:pick(pants),shoes:pick(kicks),beard:[0,1,2,3,4,5,6].includes(style)&&r()<.38?1+Math.floor(r()*3):0,glasses:r()<.32?1+Math.floor(r()*3):0,extra:Math.floor(r()*7),height:lerp(.95,1.06,r()),width:lerp(.95,1.08,r())};
}

/** Full body pose in character space (metres). The body faces +Z; its right hand is at -X. */
export interface Pose{hip:V3;/** pitch forward, yaw, roll */body:V3;head:V3;l:V3;r:V3;lr:V3;rr:V3;fl:V3;fr:V3;/** finger curl 0 open … 1 fist */lc:number;rc:number;open:number;smile:number;brow:number;lids:number;/** smoothing speed */k:number}
const blank=():Pose=>({hip:[0,.62,0],body:[0,0,0],head:[0,0,0],l:[.27,.62,.05],r:[-.27,.62,.05],lr:[0,0,0],rr:[0,0,0],fl:[.09,.05,.02],fr:[-.09,.05,.02],lc:.35,rc:.35,open:0,smile:.35,brow:0,lids:1,k:13});
export type Clip=(t:number,p:Pose,c:Character)=>boolean|void;
export type Stance='stand'|'sit'|'lie'|'none';

const HEAD=.158,UPPER=.225,FORE=.215,THIGH=.29,SHIN=.29;
const headGeo=()=>{const g=box(.3,.3,.275,.095,3),p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i)/.15,z=p.getZ(i);const jaw=y<0?1-.13*y*y:1-.05*y*y;p.setX(i,p.getX(i)*jaw);if(z<0)p.setZ(i,z*(1+.06*Math.max(0,y)));if(y<-.4&&z>0)p.setZ(i,z*(1+.03*(-y-.4)));}return g;};
/** Hair cap cut from the head's own surface so it always fits. */
function shell(scale:number,keep:(x:number,y:number,z:number)=>boolean){const g=headGeo().toNonIndexed(),p=g.attributes.position,out:number[]=[];for(let i=0;i<p.count;i+=6){let x=0,y=0,z=0;for(let k=0;k<6;k++){x+=p.getX(i+k)/6;y+=p.getY(i+k)/6;z+=p.getZ(i+k)/6;}if(!keep(x/.15,y/.15,z/.14))continue;for(let k=0;k<6;k++)out.push(p.getX(i+k)*scale,p.getY(i+k)*scale+.006,p.getZ(i+k)*scale-.003);}const r=new THREE.BufferGeometry();r.setAttribute('position',new THREE.Float32BufferAttribute(out,3));r.computeVertexNormals();return r;}
const clump=(b:Batch,w:number,h:number,d:number,at:V3,rot:V3,c:THREE.ColorRepresentation)=>b.add(box(w,h,d,Math.min(w,h,d)*.42),c,{at,rot,jitter:.07});

function hair(b:Batch,l:Look){
 const c=l.hair,hi=tone(c,.045),cap=(s:number,front=.42)=>b.add(shell(s,(x,y,z)=>y>.42||z<-.12&&y>-.55||y>front&&z>.2||Math.abs(x)>.62&&y>.05&&z<.25),c,{jitter:.07});
 const fringe=(n:number,drop:number,lean:number)=>{for(let i=0;i<n;i++){const u=(i/(n-1)-.5)*2;clump(b,.27/n+.02,.075+drop*(1-Math.abs(u)*.3),.05,[u*.118,.115-drop*.3,.136],[-.16,0,lean+u*.22],i%2?c:hi);}};
 switch(l.style){
  case 0:cap(1.085);fringe(5,.02,.25);for(let i=0;i<4;i++)clump(b,.075,.05,.22,[-.1+i*.067,.166,-.005],[-.08,0,.08-i*.04],i%2?hi:c);break;
  case 1:cap(1.07);for(let i=0;i<5;i++)clump(b,.066,.085,.24,[-.11+i*.055,.176+Math.sin(i/4*Math.PI)*.02,.015],[-.26,0,.12-i*.05],i%2?hi:c);clump(b,.23,.07,.07,[.01,.165,.135],[-.5,0,-.08],hi);break;
  case 2:cap(1.09);fringe(6,.035,0);for(const s of[-1,1]){clump(b,.06,.24,.2,[s*.152,-.03,-.02],[0,0,s*.04],c);clump(b,.05,.2,.08,[s*.147,-.02,.085],[0,0,s*.03],hi);}clump(b,.28,.27,.08,[0,-.02,-.135],[.05,0,0],c);break;
  case 3:cap(1.09);fringe(4,.03,.4);for(const s of[-1,1])clump(b,.055,.36,.12,[s*.15,-.1,-.03],[0,0,s*.05],c);clump(b,.29,.44,.085,[0,-.11,-.142],[.06,0,0],c);clump(b,.13,.42,.07,[.06,-.13,-.168],[.06,0,.05],hi);break;
  case 4:cap(1.075);fringe(4,.015,.3);b.add(blob(.085,1,.1,4),hi,{at:[0,.2,-.09]});b.add(torus(.05,.013,5,10),l.top,{at:[0,.162,-.075],rot:[1.2,0,0]});break;
  case 5:cap(1.08);fringe(5,.02,-.25);for(let i=0;i<4;i++)clump(b,.1-i*.012,.12,.085-i*.01,[0,.06-i*.088,-.185-Math.sin(i*.9)*.02],[.25-i*.1,0,0],i%2?hi:c);b.add(torus(.04,.014,5,9),l.top,{at:[0,.095,-.168],rot:[.35,0,0]});break;
  case 6:{const r=rng(9);cap(1.06);for(let i=0;i<30;i++){const a=r()*Math.PI*2,e=.05+r()*1.5,R=.155,x=Math.cos(a)*Math.cos(e)*R,z=Math.sin(a)*Math.cos(e)*R,y=Math.sin(e)*R+.02;if(z>.085&&y<.11)continue;b.add(blob(.05+r()*.024,0,.12,i+1),i%3?c:hi,{at:[x*1.04,y,z*1.02-.012]});}break;}
  case 7:b.add(shell(1.035,(x,y,z)=>y>.38||z<-.1&&y>-.45||Math.abs(x)>.62&&y>.0&&z<.25),c,{jitter:.03});break;
  case 8:{// Hijab: wrapped cloth framing the face, with a soft drape on the shoulders.
   const cloth=mix(l.top,'#f3ead9',.35),deep=tone(cloth,-.07);b.add(shell(1.12,(x,y,z)=>!(z>.35&&Math.abs(x)<.72&&y<.62&&y>-.95)),cloth,{jitter:.04});b.add(torus(.128,.026,6,18),deep,{at:[0,-.008,.118],scale:[1,1.08,.8]});b.add(taper(.36,.32,.25,.24,.12,.04),cloth,{at:[0,-.2,-.005]});b.add(box(.13,.17,.03,.012),deep,{at:[.05,-.245,.148],rot:[-.18,0,.25]});break;}
  case 9:cap(1.05,.75);{const knit=mix(l.top,'#20242e',.45);b.add(shell(1.13,(_x,y)=>y>.22),knit,{jitter:.05});b.add(torus(.153,.03,6,16),tone(knit,.05),{at:[0,.062,0],rot:[Math.PI/2,0,0],scale:[1,.95,1.2]});b.add(blob(.04,1,.2,2),'#efe6d6',{at:[0,.198,-.01]});for(const s of[-1,1])clump(b,.04,.12,.09,[s*.148,-.01,-.02],[0,0,0],c);}break;
  case 10:cap(1.05,.75);{const cp=mix(l.top,'#ffffff',.08);b.add(shell(1.1,(_x,y)=>y>.3),cp,{jitter:.03});b.add(box(.24,.022,.16,.01),tone(cp,-.09),{at:[0,.075,.2],rot:[.14,0,0]});b.add(cyl(.016,.016,.016,6),'#f1e9d8',{at:[0,.172,0]});}break;
  default:cap(1.085);for(let i=0;i<7;i++){const a=(i/6-.5)*2.3;clump(b,.06,.12,.06,[Math.sin(a)*.11,.165+Math.cos(a)*.015,.02+Math.cos(i*2)*.05],[.15*Math.cos(i),0,-a*.75],i%2?hi:c);}fringe(5,.03,-.35);
 }
}
function buildHead(l:Look){return model(b=>{
 const dark=tone(l.skin,-.055);
 b.add(headGeo(),l.skin,{jitter:.018});
 for(const s of[-1,1]){b.add(box(.04,.075,.05,.017),l.skin,{at:[s*.153,-.01,-.005],rot:[0,s*.2,0]});b.add(box(.02,.04,.02,.008),dark,{at:[s*.168,-.008,.005]});}
 b.add(taper(.05,.05,.03,.03,.05,.012),dark,{at:[0,-.018,.147],rot:[.22,0,0],jitter:.01});
 for(const s of[-1,1])b.add(cyl(.022,.022,.004,8,0),mix(l.skin,'#e2605a',.1),{at:[s*.094,-.042,.1375],rot:[Math.PI/2,0,0],jitter:0});
 hair(b,l);
 const beard=tone(l.hair,-.01);
 if(l.beard===1){b.add(shell(1.055,(x,y,z)=>y<-.42&&z>-.2||Math.abs(x)>.7&&y<0&&z>-.15&&z<.6),beard,{jitter:.07});b.add(box(.1,.02,.02,.008),beard,{at:[0,-.052,.147]});}
 if(l.beard===2){b.add(box(.105,.022,.022,.009),beard,{at:[0,-.052,.147]});for(const s of[-1,1])b.add(box(.03,.018,.018,.007),beard,{at:[s*.06,-.06,.143],rot:[0,0,s*.5]});}
 if(l.beard===3){b.add(taper(.09,.05,.14,.06,.09,.025),beard,{at:[0,-.152,.112]});b.add(shell(1.05,(x,y,z)=>y<-.62&&z>-.1),beard,{jitter:.07});b.add(box(.1,.02,.02,.008),beard,{at:[0,-.052,.147]});}
 if(l.glasses){const c=['#23262e','#b98b3d','#d8493c'][l.glasses-1];for(const s of[-1,1]){if(l.glasses===1)b.add(torus(.043,.006,4,14),c,{at:[s*.062,.022,.156],kind:'gloss'});else{for(const [w,h,x,y] of[[.088,.009,0,.036],[.088,.009,0,-.036],[.009,.08,.042,0],[.009,.08,-.042,0]] as const)b.add(box(w,h,.009,.003),c,{at:[s*.062+x,.022+y,.156],kind:'gloss'});}b.add(box(.007,.008,.15,.002),c,{at:[s*.153,.03,.08],kind:'gloss'});}b.add(box(.03,.008,.008,.003),c,{at:[0,.03,.158],kind:'gloss'});}
 if(l.extra===0&&![8,9].includes(l.style)){const c=tone(l.top,-.12);b.add(torus(.182,.014,5,16,Math.PI),c,{at:[0,.01,-.01],kind:'gloss'});for(const s of[-1,1])b.add(cyl(.05,.05,.04,10),'#23262e',{at:[s*.178,-.005,-.005],rot:[0,0,Math.PI/2],kind:'gloss'});}
 if(l.extra===1&&l.style!==8)b.add(ball(.011,0),'#f2c14e',{at:[.157,-.052,.01],kind:'metal'});
});}
function buildTorso(l:Look){return model(b=>{
 const c=l.top,d=tone(c,-.075),w=.33*l.width,cream='#f2ead9';
 b.add(taper(.255*l.width,.18,w,.2,.36,.055,2),c,{at:[0,.2,0],jitter:.035});
 b.add(cyl(.058,.062,.1,8),l.skin,{at:[0,.4,0]});
 switch(l.outfit){
  case 0:b.add(torus(.095,.042,6,12),d,{at:[0,.365,-.03],rot:[1.15,0,0],scale:[1.15,1.1,1]});b.add(blob(.1,1,.08,3,.7),d,{at:[0,.33,-.115]});b.add(box(.17,.085,.03,.012),d,{at:[0,.12,.095]});for(const s of[-1,1])b.add(cyl(.005,.005,.09,5,0),cream,{at:[s*.035,.28,.115],rot:[.05,0,s*.06]});break;
  case 1:b.add(torus(.068,.012,5,12),d,{at:[0,.375,.005],rot:[1.35,0,0]});b.add(box(.2,.055,.012,.004),cream,{at:[0,.235,.1],rot:[-.03,0,0]});break;
  case 2:for(const s of[-1,1])b.add(box(.075,.03,.07,.008),cream,{at:[s*.045,.385,.052],rot:[.5,s*.5,s*.35]});b.add(box(.022,.31,.012,.004),d,{at:[0,.2,.101],rot:[-.03,0,0]});for(let i=0;i<4;i++)b.add(ball(.008,0),cream,{at:[0,.1+i*.075,.112]});break;
  case 3:b.add(taper(.27*l.width,.05,w*1.02,.05,.33,.015),cream,{at:[0,.21,.075]});for(const s of[-1,1]){b.add(box(.105*l.width,.34,.05,.016),c,{at:[s*.115*l.width,.2,.088],rot:[-.03,0,s*.02]});b.add(box(.045,.12,.02,.006),d,{at:[s*.068,.31,.112],rot:[0,0,s*.32]});b.add(box(.05,.04,.014,.004),d,{at:[s*.115,.235,.117]});}break;
  case 4:for(let i=0;i<3;i++)b.add(taper((.27+i*.018)*l.width,.19+i*.003,(.275+i*.018)*l.width,.195+i*.003,.036,.012),i===1?cream:d,{at:[0,.12+i*.075,0]});b.add(torus(.07,.022,6,12),d,{at:[0,.385,0],rot:[Math.PI/2,0,0]});break;
  default:b.add(torus(.068,.018,5,12),d,{at:[0,.378,.003],rot:[1.4,0,0]});b.add(box(.012,.3,.012,.003),'#c9ccd4',{at:[0,.2,.102],rot:[-.03,0,0],kind:'metal'});for(const s of[-1,1])b.add(box(.012,.33,.17,.004),cream,{at:[s*.158*l.width,.2,0],rot:[0,0,-s*.1]});
 }
 if(l.extra===2)b.add(torus(.082,.008,5,14),'#f2c14e',{at:[0,.335,.045],rot:[.95,0,0],kind:'metal'});
 if(l.extra===3){const s=tone(l.shoes,-.02);b.add(torus(.084,.032,6,12),s,{at:[0,.385,.005],rot:[1.45,0,0]});b.add(box(.06,.16,.028,.01),s,{at:[.05,.29,.118],rot:[-.05,0,.12]});}
 b.add(taper(.25*l.width,.175,.255*l.width,.18,.09,.03),l.legs,{at:[0,.0,0]});
 b.add(box(.26*l.width,.026,.187,.008),'#2a2421',{at:[0,.044,0]});b.add(box(.04,.03,.01,.003),'#d9b45a',{at:[0,.044,.096],kind:'metal'});
});}
const limb=(build:(b:Batch)=>void)=>{const g=model(build);return g;};
const shortSleeve=(l:Look)=>l.outfit===1;
function buildUpper(l:Look){return limb(b=>{b.add(blob(.057,1,.015,2),l.top,{at:[0,-.004,0]});if(shortSleeve(l)){b.add(cyl(.05,.056,.11,8),l.top,{at:[0,-.055,0]});b.add(cyl(.036,.036,UPPER,8),l.skin,{at:[0,-UPPER/2,0]});}else b.add(cyl(.054,.044,UPPER,8),l.top,{at:[0,-UPPER/2,0]});});}
function buildFore(l:Look){return limb(b=>{const skin=shortSleeve(l),c=skin?l.skin:l.top;b.add(blob(.043,1,.02,3),c,{});b.add(cyl(skin?.036:.044,skin?.029:.038,FORE-.02,8),c,{at:[0,-(FORE-.02)/2,0]});if(!skin)b.add(cyl(.041,.041,.03,8),tone(l.top,-.08),{at:[0,-FORE+.025,0]});if(l.extra===4)b.add(cyl(.038,.038,.022,9),'#2b2f38',{at:[0,-FORE+.008,0],kind:'gloss'});});}
function buildHand(l:Look,s:number){
 const g=new THREE.Group(),palm=model(b=>{b.add(taper(.062,.034,.052,.03,.07,.014),l.skin,{at:[0,-.036,0],rot:[0,0,Math.PI],jitter:.02});b.add(box(.02,.05,.022,.009),l.skin,{at:[s*.037,-.036,.01],rot:[.25,0,s*.6],jitter:.02});}),fingers=new THREE.Group();
 fingers.position.set(0,-.068,0);fingers.add(model(b=>{for(let i=0;i<4;i++)b.add(box(.0142,[.046,.054,.052,.042][i],.0185,.006),l.skin,{at:[(i-1.5)*.0158,-.024,0],jitter:.03});}));g.add(palm,fingers);return{g,fingers};
}
function buildThigh(l:Look){return limb(b=>{b.add(cyl(.072,.056,THIGH,8),l.legs,{at:[0,-THIGH/2,0]});b.add(blob(.056,1,.02,4),l.legs,{at:[0,-THIGH,0]});});}
function buildShin(l:Look){return limb(b=>{b.add(cyl(.056,.047,SHIN-.045,8),l.legs,{at:[0,-(SHIN-.045)/2,0]});b.add(cyl(.05,.052,.028,8),tone(l.legs,-.05),{at:[0,-SHIN+.052,0]});});}
function buildFoot(l:Look){return model(b=>{const c=l.shoes;b.add(taper(.088,.19,.07,.125,.062,.026,2),c,{at:[0,.005,.035]});b.add(box(.098,.024,.205,.01),'#f4f0e6',{at:[0,-.036,.035]});b.add(box(.05,.014,.07,.005),tone(c,-.12),{at:[0,.034,.055],rot:[.28,0,0]});for(let i=0;i<2;i++)b.add(box(.055,.007,.01,.002),'#ffffff',{at:[0,.044-i*.008,.045+i*.03],rot:[.28,0,0]});});}

const down=new THREE.Vector3(0,-1,0),va=new THREE.Vector3(),vb=new THREE.Vector3(),vc=new THREE.Vector3(),vd=new THREE.Vector3(),mtx=new THREE.Matrix4(),X=new THREE.Vector3(),Y=new THREE.Vector3(),Z=new THREE.Vector3(),eul=new THREE.Euler(),quat=new THREE.Quaternion(),inv=new THREE.Quaternion();
function aimSegment(o:THREE.Object3D,from:THREE.Vector3,to:THREE.Vector3,pole:THREE.Vector3){o.position.copy(from);Y.copy(from).sub(to).normalize();Z.copy(pole).addScaledVector(Y,-pole.dot(Y));if(Z.lengthSq()<1e-6)Z.set(0,0,1);Z.normalize();X.crossVectors(Y,Z).normalize();mtx.makeBasis(X,Y,Z);o.quaternion.setFromRotationMatrix(mtx);}
/** Two-bone IK. Returns the joint; `target` is pulled in if it is out of reach. */
function bend(a:THREE.Vector3,target:THREE.Vector3,l1:number,l2:number,pole:THREE.Vector3,out:THREE.Vector3){vd.copy(target).sub(a);let d=vd.length();const max=(l1+l2)*.999;if(d>max){vd.multiplyScalar(max/d);target.copy(a).add(vd);d=max;}d=Math.max(d,Math.abs(l1-l2)+.01);vd.normalize();const cos=clamp((l1*l1+d*d-l2*l2)/(2*l1*d),-1,1),h=Math.sqrt(1-cos*cos)*l1;out.copy(pole).addScaledVector(vd,-pole.dot(vd)).normalize().multiplyScalar(h).addScaledVector(vd,cos*l1).add(a);}

const white=new THREE.MeshBasicMaterial({color:'#f7f4ee'}),pupil=new THREE.MeshBasicMaterial({color:'#1d1a20'}),spark=new THREE.MeshBasicMaterial({color:'#ffffff'}),mouthMat=new THREE.MeshBasicMaterial({color:'#5a1f27',side:THREE.DoubleSide});
[white,pupil,spark,mouthMat].forEach(m=>m.userData.shared=true);
const eyeGeo=orb(1,12,8),shadowGeo=new THREE.CircleGeometry(1,20);eyeGeo.userData.shared=shadowGeo.userData.shared=true;

export class Character extends THREE.Group{
 torso=new THREE.Group();head=new THREE.Group();private parts:Record<string,THREE.Object3D>={};private hands!:{l:{g:THREE.Group;fingers:THREE.Group};r:{g:THREE.Group;fingers:THREE.Group}};
 private eyes:THREE.Object3D[]=[];private pupils:THREE.Object3D[]=[];private brows:THREE.Object3D[]=[];private mouth!:THREE.Mesh;
 pose=blank();private want=blank();private clip?:{f:Clip;t:number;done:()=>void;loop:boolean;name?:string};
 stance:Stance='stand';/** Extra pose applied after the stance: holding cards, a cue, a brush… */overlay?:Clip;private overlayT=0;
 /** Hip height when seated, and where the resting hands lie. */
 seatY=.5;rest:{l:V3;r:V3}={l:[.16,.755,.37],r:[-.16,.755,.37]};
 gaze?:THREE.Vector3|(()=>THREE.Vector3|undefined);private glance={x:0,y:0,next:0};private blinkAt=2;private talking=0;private mood={smile:0,brow:0,until:0};
 private walking?:{path:THREE.Vector3[];i:number;speed:number;done:()=>void;face?:number;phase:number};
 private phase:number;private idleAt:number;asleep=false;ghost=false;fidgets=true;moving=0;
 constructor(public looks:Look){
  super();const l=looks,s=l.height;this.scale.setScalar(s);this.phase=(hash(l.top+l.skin+l.style+l.legs)%1000)/160;this.idleAt=4+this.phase;
  this.add(this.torso);this.torso.add(buildTorso(l));this.head.position.set(0,.43,0);this.torso.add(this.head);
  const h=buildHead(l);h.position.y=HEAD;this.head.add(h);this.face(h,l);
  const p=this.parts;p.ul=buildUpper(l);p.ur=buildUpper(l);p.ll=buildFore(l);p.lr=buildFore(l);p.tl=buildThigh(l);p.tr=buildThigh(l);p.sl=buildShin(l);p.sr=buildShin(l);p.fl=buildFoot(l);p.fr=buildFoot(l);
  this.hands={l:buildHand(l,1),r:buildHand(l,-1)};this.add(...Object.values(p),this.hands.l.g,this.hands.r.g);
  this.update(.016,0);
 }
 private face(h:THREE.Object3D,l:Look){
  for(const s of[-1,1]){const eye=new THREE.Group();eye.position.set(s*.062,.022,.134);const w=new THREE.Mesh(eyeGeo,white);w.scale.set(.031,.037,.012);const pu=new THREE.Group(),d=new THREE.Mesh(eyeGeo,pupil);d.scale.set(.0205,.0255,.008);const sp=new THREE.Mesh(eyeGeo,spark);sp.scale.set(.0065,.0075,.003);sp.position.set(.007,.01,.0072);pu.add(d,sp);pu.position.z=.0072;eye.add(w,pu);h.add(eye);this.eyes.push(eye);this.pupils.push(pu);
   const brow=new THREE.Mesh(paint(box(.056,.0135,.016,.005),l.style===8?'#2c211c':tone(l.hair,-.02)),mats.matte);brow.position.set(s*.063,.076,.143);h.add(brow);this.brows.push(brow);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(9*2*3),3));const idx:number[]=[];for(let i=0;i<8;i++)idx.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);g.setIndex(idx);this.mouth=new THREE.Mesh(g,mouthMat);this.mouth.position.set(0,-.078,.1405);this.mouth.frustumCulled=false;h.add(this.mouth);
 }
 // --- control --------------------------------------------------------------
 play(clip:ClipName|Clip,o:{loop?:boolean}={}):Promise<void>{const f=typeof clip==='string'?clips[clip]:clip;this.clip?.done();return new Promise(done=>{this.clip={f,t:0,done,loop:!!o.loop,name:typeof clip==='string'?clip:undefined};});}
 stop(){this.clip?.done();this.clip=undefined;}
 get busy(){return !!this.clip||!!this.walking;}get clipName(){return this.clip?.name;}
 set(stance:Stance,overlay?:Clip){this.stance=stance;if(overlay!==this.overlay){this.overlay=overlay;this.overlayT=0;}}
 express(smile:number,brow=0,seconds=2.5){this.mood={smile,brow,until:this.time+seconds};}
 talk(seconds:number){this.talking=Math.max(this.talking,seconds);}
 /** Walk through points (parent space). Resolves on arrival. */
 walk(path:V3[],o:{speed?:number;face?:number}={}):Promise<void>{this.walking?.done();this.stance='stand';return new Promise(done=>{this.walking={path:path.map(p=>new THREE.Vector3(...p)),i:0,speed:o.speed??1.5,done,face:o.face,phase:0};});}
 get travelling(){return !!this.walking;}
 place(at:V3,yaw:number){this.walking?.done();this.walking=undefined;this.position.set(...at);this.rotation.y=yaw;}
 hold(o:THREE.Object3D,hand:'l'|'r'='r',at:V3=[0,-.07,.02],rot:V3=[0,0,0]){o.position.set(...at);o.rotation.set(...rot);this.hands[hand].g.add(o);return o;}
 hand(side:'l'|'r'='r',out=new THREE.Vector3()){return this.hands[side].g.localToWorld(out.set(0,-.07,.02));}
 /** For looking out of someone's own eyes: everything but their arms steps aside. */
 armsOnly(on:boolean){this.torso.visible=!on;for(const k of['tl','tr','sl','sr','fl','fr'])this.parts[k].visible=!on;}
 private solid?:Map<THREE.Mesh,THREE.Material>;private seen=1;
 /** Fade this body and whatever it carries: 1 is solid. */
 veil(opacity:number){
  const step=Math.round(opacity*8)/8;if(step===this.seen)return;this.seen=step;
  if(step>=1){this.solid?.forEach((m,o)=>o.material=m);this.solid=undefined;return;}
  const solid=this.solid??=new Map<THREE.Mesh,THREE.Material>();
  this.traverse(x=>{const o=x as THREE.Mesh;if(!o.isMesh||Array.isArray(o.material))return;const m=solid.get(o)??o.material;if(!m.userData.shared||m.transparent)return;solid.set(o,m);o.material=veiled(m,step);});
 }
 top(out=new THREE.Vector3()){return this.head.localToWorld(out.set(0,.42,0));}
 face3(out=new THREE.Vector3()){return this.head.localToWorld(out.set(0,.16,.12));}
 /** Character-space point for a world position: use it to reach for things. */
 reach(world:THREE.Vector3):V3{const v=this.worldToLocal(world.clone());return[v.x,v.y,v.z];}
 private time=0;
 // --- animation ------------------------------------------------------------
 private base(p:Pose,t:number){
  const b=Math.sin(t*1.7+this.phase),slow=Math.sin(t*.43+this.phase*2);
  if(this.stance==='sit'){p.hip=[slow*.008,this.seatY+.07,-.02];p.body=[.1+b*.012,slow*.05,slow*.018];p.l=[this.rest.l[0],this.rest.l[1]+.01,this.rest.l[2]];p.r=[this.rest.r[0],this.rest.r[1]+.01,this.rest.r[2]];p.lc=p.rc=.3;p.fl=[.1,.05,.3+slow*.01];p.fr=[-.1,.05,.26];}
  else if(this.stance==='stand'){p.hip=[slow*.02,.615+b*.004,0];p.body=[.02+b*.012,slow*.05,-slow*.03];p.l=[.255,.6+b*.006,.06];p.r=[-.255,.6-b*.006,.06];p.fl=[.095,.05,.02];p.fr=[-.095,.05,-.01];}
  else if(this.stance==='lie'){p.hip=[0,.16,0];p.body=[-1.45,0,.05];p.head=[.15,.4,0];p.l=[.2,.3,-.2];p.r=[-.2,.3,-.15];p.fl=[.09,.1,.5];p.fr=[-.09,.1,.48];}
 }
 private walkStep(dt:number,p:Pose){
  const w=this.walking!;const target=w.path[w.i];va.copy(target).sub(this.position);const d=Math.hypot(va.x,va.z),step=w.speed*dt;
  if(d<=step){this.position.copy(target);if(++w.i>=w.path.length){this.walking=undefined;if(w.face!==undefined)this.turnTo=w.face;w.done();}return;}
  this.position.addScaledVector(va,step/d);const yaw=Math.atan2(va.x,va.z);let dy=yaw-this.rotation.y;dy=Math.atan2(Math.sin(dy),Math.cos(dy));this.rotation.y+=dy*damp(9,dt);
  w.phase+=dt*w.speed*5.4;const a=w.phase,s=Math.sin(a),run=w.speed>2.4?1.5:1;p.hip=[Math.sin(a)*.012,.6+Math.abs(Math.cos(a))*.025*run,0];p.body=[.07*run,s*.1,0];p.fl=[.085,.05+Math.max(0,Math.cos(a))*.1*run,s*.19*run];p.fr=[-.085,.05+Math.max(0,-Math.cos(a))*.1*run,-s*.19*run];p.l=[.25,.66,-s*.17*run+.03];p.r=[-.25,.66,s*.17*run+.03];p.k=22;this.moving=1;
 }
 turnTo?:number;
 update(dt:number,t:number){
  this.time=t;const p=this.want,d=blank();Object.assign(p,d);this.moving=0;
  this.base(p,t);this.fidget(t);
  if(this.walking)this.walkStep(dt,p);
  else if(this.turnTo!==undefined){let dy=this.turnTo-this.rotation.y;dy=Math.atan2(Math.sin(dy),Math.cos(dy));this.rotation.y+=dy*damp(8,dt);if(Math.abs(dy)<.01)this.turnTo=undefined;}
  this.lookAround(p,t);
  if(this.overlay){this.overlayT+=dt;this.overlay(this.overlayT,p,this);}
  if(t<this.mood.until){p.smile=this.mood.smile;p.brow=this.mood.brow;}
  if(this.asleep){p.lids=.04;p.head=[.32,p.head[1]*.2,.18];p.body=[p.body[0]+.12,p.body[1],p.body[2]];p.open=.12+Math.sin(t*1.2)*.08;p.smile=0;}
  if(this.clip){const c=this.clip;c.t+=dt;const end=c.f(c.t,p,this);if(end&&this.clip===c){if(c.loop)c.t=0;else{this.clip=undefined;c.done();}}}
  if(this.talking>0){this.talking-=dt;p.open=Math.max(p.open,.18+.4*Math.abs(Math.sin(t*15+this.phase)*Math.sin(t*6.3)));p.head=[p.head[0]+Math.sin(t*7)*.035,p.head[1],p.head[2]+Math.sin(t*3.1)*.03];}
  if(t>this.blinkAt){if(t>this.blinkAt+.13)this.blinkAt=t+1.6+Math.random()*4;else p.lids=Math.min(p.lids,.06);}
  this.apply(p,dt);
 }
 private fidget(t:number){if(!this.fidgets||this.clip||this.walking||this.asleep||t<this.idleAt)return;this.idleAt=t+9+Math.random()*16;if(this.overlay)return;const list:ClipName[]=this.stance==='sit'?['drum','scratch','stretch','chin','nodAlong']:['shift','scratch','stretch','lookAround'];void this.play(list[Math.floor(Math.random()*list.length)]);}
 private lookAround(p:Pose,t:number){
  if(this.asleep)return;const g=typeof this.gaze==='function'?this.gaze():this.gaze;let yaw:number,pitch:number;
  if(g){va.copy(g);this.worldToLocal(va);const hy=p.hip[1]+.6;yaw=Math.atan2(va.x-p.hip[0],Math.max(.05,va.z));pitch=-Math.atan2(va.y-hy,Math.hypot(va.x,va.z));if(va.z<0)yaw=Math.sign(va.x||1)*1.25;}
  else{if(t>this.glance.next){this.glance={x:(Math.random()-.5)*1.1,y:(Math.random()-.4)*.35,next:t+1.5+Math.random()*3.5};}yaw=this.glance.x;pitch=this.glance.y+(this.stance==='sit'?.12:0);}
  yaw=clamp(yaw,-1.25,1.25);pitch=clamp(pitch,-.6,.7);p.head=[p.head[0]+pitch*.72-p.body[0]*.6,p.head[1]+yaw*.74-p.body[1]*.5,p.head[2]+yaw*.05];this.pupilX=clamp(yaw*.35,-1,1);this.pupilY=clamp(-pitch*.6,-1,1);
 }
 private pupilX=0;private pupilY=0;private px=0;private py=0;
 private apply(w:Pose,dt:number){
  const s=this.pose,k=damp(w.k,dt),v=(a:V3,b:V3,f=k)=>{a[0]+=(b[0]-a[0])*f;a[1]+=(b[1]-a[1])*f;a[2]+=(b[2]-a[2])*f;};
  v(s.hip,w.hip);v(s.body,w.body);v(s.head,w.head);v(s.l,w.l);v(s.r,w.r);v(s.lr,w.lr);v(s.rr,w.rr);v(s.fl,w.fl);v(s.fr,w.fr);
  s.lc+=(w.lc-s.lc)*k;s.rc+=(w.rc-s.rc)*k;s.smile+=(w.smile-s.smile)*k;s.brow+=(w.brow-s.brow)*k;s.open+=(w.open-s.open)*damp(26,dt);s.lids+=(w.lids-s.lids)*damp(38,dt);
  const T=this.torso;T.position.set(...s.hip);T.rotation.set(s.body[0],s.body[1],s.body[2],'YXZ');this.head.rotation.set(s.head[0],s.head[1],s.head[2],'YXZ');T.updateMatrix();
  const P=this.parts,w2=this.looks.width;
  this.arm(P.ul,P.ll,this.hands.l,vb.set(.178*w2,.335,0),s.l,s.lr,s.lc,1);this.arm(P.ur,P.lr,this.hands.r,vb.set(-.178*w2,.335,0),s.r,s.rr,s.rc,-1);
  this.leg(P.tl,P.sl,P.fl,vb.set(.072*w2,-.02,0),s.fl,1);this.leg(P.tr,P.sr,P.fr,vb.set(-.072*w2,-.02,0),s.fr,-1);
  const e=damp(14,dt);this.px+=(this.pupilX-this.px)*e;this.py+=(this.pupilY-this.py)*e;
  for(let i=0;i<2;i++){this.eyes[i].scale.y=clamp(s.lids*(1+Math.max(0,s.brow)*.14),.05,1.3);this.pupils[i].position.x=this.px*.0125;this.pupils[i].position.y=this.py*.012;const side=i?1:-1;this.brows[i].position.y=.077+s.brow*.016-(s.lids<.5?.008:0);this.brows[i].rotation.z=side*(s.brow<0?-s.brow*.5:-s.brow*.18)*1;}
  this.drawMouth(s.smile,s.open);
 }
 private drawMouth(smile:number,open:number){const p=this.mouth.geometry.attributes.position as THREE.BufferAttribute,w=.034+Math.abs(smile)*.014-open*.006;for(let i=0;i<9;i++){const u=i/4-1,mid=smile*.02*(u*u-.45),edge=Math.sqrt(Math.max(0,1-u*u)),th=.0034+.0022*edge;p.setXYZ(i*2,u*w,mid+th+open*.012*edge,0);p.setXYZ(i*2+1,u*w,mid-th-open*.042*edge,0);}p.needsUpdate=true;}
 private pole=new THREE.Vector3();private joint=new THREE.Vector3();private goal=new THREE.Vector3();private start=new THREE.Vector3();
 private arm(u:THREE.Object3D,f:THREE.Object3D,h:{g:THREE.Group;fingers:THREE.Group},from:THREE.Vector3,to:V3,rot:V3,curl:number,side:number){
  this.start.copy(from).applyMatrix4(this.torso.matrix);this.goal.set(...to);this.pole.set(side*.62,-.7,-.42);if(to[1]>this.start.y+.05)this.pole.set(side*.9,-.25,-.3);
  bend(this.start,this.goal,UPPER,FORE,this.pole,this.joint);aimSegment(u,this.start,this.joint,this.pole);aimSegment(f,this.joint,this.goal,this.pole);h.g.position.copy(this.goal);h.g.quaternion.copy(f.quaternion).multiply(quat.setFromEuler(eul.set(rot[0],rot[1],rot[2])));h.fingers.rotation.x=-curl*1.7;
 }
 private leg(u:THREE.Object3D,f:THREE.Object3D,foot:THREE.Object3D,from:THREE.Vector3,to:V3,side:number){
  this.start.copy(from).applyMatrix4(this.torso.matrix);this.goal.set(to[0],to[1]+.045,to[2]);this.pole.set(side*.12,.12,1);bend(this.start,this.goal,THIGH,SHIN,this.pole,this.joint);aimSegment(u,this.start,this.joint,this.pole);aimSegment(f,this.joint,this.goal,this.pole);foot.position.copy(this.goal);foot.position.y-=.0;foot.rotation.set(clamp((to[1]-.05)*1.6,0,.7),side*.12,0);
 }
}
