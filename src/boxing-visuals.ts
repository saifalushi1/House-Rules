import * as THREE from 'three';
import type {GameScene} from './scene';
const V=THREE.Vector3;
const up=new V(0,1,0);
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const ease=(x:number)=>{const t=clamp(x);return t*t*(3-2*t)};

// Connect two moving joints without stretching the gloves or boots.
function link(mesh:THREE.Mesh,a:THREE.Vector3,b:THREE.Vector3){
 const delta=b.clone().sub(a);
 mesh.position.lerpVectors(a,b,.5);
 mesh.scale.y=delta.length();
 mesh.quaternion.setFromUnitVectors(up,delta.normalize());
}
function boxer(s:GameScene,side:number){
 const body=new THREE.Group(),torso=new THREE.Group();
 const red=side===0,accent=red?0xb51d20:0x1554bf,trim=red?0xf34430:0x2987ff;
 const box=(w:number,h:number,d:number,c:number,x:number,y:number,z:number)=>s.mesh(new THREE.BoxGeometry(w,h,d),c,x,y,z);
 const skin=0xd5a37a;
 body.name=red?'Red corner':'Blue corner';
 body.rotation.y=red?-Math.PI/2:Math.PI/2;
 torso.position.y=.77;torso.rotation.order='YXZ';body.add(torso);
 torso.add(s.mesh(new THREE.CylinderGeometry(.35,.255,.54,7),skin,0,.36,0),
   box(.54,.25,.47,accent,0,.03,0),box(.56,.085,.48,0xffefcf,0,.16,0),
   box(.11,.09,.03,0xe6ac46,0,.16,-.25));
 const head=new THREE.Group();head.position.set(0,.91,-.08);torso.add(head);
 head.add(s.mesh(new THREE.DodecahedronGeometry(.285),skin),
   s.mesh(new THREE.CylinderGeometry(.275,.3,.16,7),0x282126,0,.19,0),
   box(.52,.12,.5,accent,0,.12,.01),box(.08,.07,.075,skin,0,-.045,-.25));
 const limbs=[-1,1].map(hand=>{
   head.add(box(.045,.049,.04,0x291e24,hand*.088,.02,-.246),
     box(.105,.21,.19,accent,hand*.248,0,0));
   const foot=new V(hand*.215,.09,hand*.26);
   const boot=box(.23,.16,.36,0x151a27,foot.x,.08,foot.z-.065);
   body.add(boot,box(.218,.19,.235,trim,foot.x,.19,foot.z),
     box(.22,.05,.24,0xffedc5,foot.x,.253,foot.z));
   const thigh=box(.229,1,.26,accent,0,0,0),shin=box(.17,1,.18,skin,0,0,0);
   body.add(thigh,shin);
   const upper=box(.18,1,.18,skin,0,0,0),lower=box(.155,1,.165,skin,0,0,0);
   const glove=new THREE.Group();
   glove.name=hand===-1?'Lead glove':'Rear glove';
   glove.add(s.mesh(new THREE.DodecahedronGeometry(.204),trim),
     box(.24,.12,.2,accent,0,-.124,.05),box(.235,.044,.205,0xffeaca,0,-.162,.05),
     s.mesh(new THREE.IcosahedronGeometry(.102,1),accent,-hand*.112,-.04,.06));
   torso.add(upper,lower,glove);
   return {hand,foot,thigh,shin,upper,lower,glove};
 });
 function pose(move:string,bounce:number,wind:number,strike:number,recoil:number,claim:number){
   const hook=move==='hook',guard=move==='block'?strike:0;
   const attack=hook||move==='jab'?strike:0;
   torso.position.set(0,.79+bounce-.09*wind-.055*guard,.09*wind-.12*attack+.11*recoil);
   torso.rotation.set(-.08-.12*attack+.26*recoil-.13*guard,(hook?-1:1)*(.16+.42*attack-.43*wind),-.12*wind);
   head.rotation.x=-.1-.32*recoil+.22*guard;
   for(const {hand:h,foot,thigh,shin,upper,lower,glove} of limbs){
     const hip=torso.position.clone().add(new V(h*.153,0,0));
     const knee=new V(h*.215,.47+bounce*.35,foot.z*.5-.16-.12*wind-.07*attack);
     link(thigh,hip,knee);link(shin,knee,foot);
     const hit=(hook?h===1:h===-1)?attack:0;
     const shoulder=new V(h*.28,.552,0);
     const elbow=new V(h*(.39+(hook?.22:.02)*hit),.268+.31*hit+.35*claim,-.145-.32*hit+.1*wind);
     const fist=new V(h*(.29-.125*guard-.165*hit+(hook?.31*Math.sin(hit*Math.PI):0)),.68+.07*hit+.16*guard+.57*claim-.11*wind,
       -.43-.43*hit+.13*wind+.19*claim);
     link(upper,shoulder,elbow);link(lower,elbow,fist);
     glove.position.copy(fist);glove.rotation.set(.4+hit*1.12,0,h*(guard*.33+claim*.45));
   }
 }
 return {body,pose};
}

export class BoxingVisuals {
 readonly ring=new THREE.Group();
 private fighters;
 private rays=new THREE.Group();
 private active=false;
 private clock=0;
 private lastRoom?:GameScene['room'];
 private lastHit=0;
 private reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
 zoom=0;
 constructor(private s:GameScene){
   this.fighters=[boxer(s,0),boxer(s,1)];
   const box=(w:number,h:number,d:number,c:number,x:number,y:number,z:number)=>s.mesh(new THREE.BoxGeometry(w,h,d),c,x,y,z);
   this.ring.add(...this.fighters.map(f=>f.body),this.rays,
     box(40,.14,40,0x101723,0,-.52,0),box(8,.25,8,0x26384d,0,-.15,0),
     box(7.6,.04,7.6,0x466181,0,-.02,0),box(48,18,.5,0x0d1425,0,3,-9));
   for(const x of [-3.68,3.68]){
     this.ring.add(box(.21,2.25,.21,x<0?0xb03732:0x2458b5,x,1.1,-3.68));
     for(let i=0;i<3;i++){
       const y=.55+i*.47,c=[0x2358aa,0xeeddb8,0xc03633][i];
       this.ring.add(box(.05,.05,7.4,c,x,y,0));
       if(x<0)this.ring.add(box(7.4,.05,.05,c,0,y,-3.68));
     }
   }
   for(let i=-9;i<=9;i++){
     const x=i*.75;
     this.ring.add(box(.58,4,.12,0x111d32,x,1,-8.5));
     const light=box(.42,.09,.08,0xffdfa5,x,2.6,-8.36);
     light.material.emissive.setHex(0xffd194);this.ring.add(light);
   }
   const line=s.mesh(new THREE.TorusGeometry(1.94,.016,4,64),0xd3ba83,0,.012,0);
   line.rotation.x=Math.PI/2;this.ring.add(line);
   for(let i=0;i<12;i++){
     const ray=s.mesh(new THREE.ConeGeometry(.045,i%2?.3:.51,4),0xffca55);
     const angle=i*Math.PI/6;
     ray.rotation.z=-angle;ray.position.set(Math.sin(angle)*.38,Math.cos(angle)*.38,0);
     ray.material.emissive.setHex(0xe69626);this.rays.add(ray);
   }
   this.ring.visible=false;s.scene.add(this.ring);
 }
 update(){
   const s=this.s,r=s.room,d=r?.phase==='playing'?r.raid:undefined;
   if(!d||d.phase==='offer'){
     if(this.active){
       this.active=this.ring.visible=false;
       s.spectatorFX.group.visible=true;
       s.environment.group.visible=true;s.group.visible=s.game!=='pool';s.dice.visible=true;
       s.expansionFX.update(r);s.pokerFX.update(r);s.clubFX.update(r);s.jackFX.update(r);
       s.tokens.visible=!r?.solitaire&&!['pool','rpg','jackaroo'].includes(s.game);
       for(const [id,g] of s.actorMap){
         const a=g.userData.baseAngle;
         g.position.set(Math.sin(a)*s.radius,-.38,Math.cos(a)*s.radius);g.rotation.set(0,a,0);
         g.userData.arms.forEach((arm:THREE.Group)=>arm.rotation.set(.5,0,0));
         g.userData.ring.visible=r?.players[r.turn]?.id===id;
       }
     }
     return;
   }
   if(r!==this.lastRoom){this.clock=(r?.serverNow??Date.now())-performance.now();this.lastRoom=r}
   this.active=this.ring.visible=true;
   for(const group of [s.environment.group,s.spectatorFX.group,s.group,s.pieces,s.tokens,s.dice,s.ownHand,s.expansionFX.group,s.pokerFX.group,s.clubFX.group,s.jackFX.group])group.visible=false;
   const beat=d.phase==='reveal'?d.lastBeat:undefined,now=performance.now()+this.clock;
   const ms=beat?Math.max(0,now-beat.at):0;
   const wind=Math.sin(Math.PI*clamp(ms/350));
   const strike=ease((ms-255)/250)*(1-ease((ms-650)/430));
   const recoil=Math.sin(Math.PI*clamp((ms-495)/605));
   const salute=ease((ms-1100)/360)*(1-ease((ms-1970)/400));
   const winner=beat?.winner??-1;
   const reduced=this.reduced?.matches;
   this.zoom=reduced?0:.54*strike+.27*recoil;
   const moves=[beat?.a??'',beat?.b??''];
   this.fighters.forEach(({body,pose},i)=>{
     const sign=i===0?-1:1,won=winner===i;
     const hit=winner>=0&&!won?recoil:0;
     const bob=reduced?0:Math.sin(now*.009+i*2)*.032;
     const advance=moves[i]==='missed'?0:moves[i]==='block'?.09:won?.52:.31;
     body.position.set(sign*(1.025+bob+.1*wind-advance*strike+.26*hit),0,0);
     // An interrupted punch stops short. A hook swings in from outside the guard.
     const extension=winner>=0&&!won&&moves[i]!=='block'?strike*.42:strike;
     pose(moves[i],bob,wind,extension,hit,won?salute:0);
   });
   const contact=winner===0?.44:winner===1?-.44:0;
   this.rays.visible=!!beat&&ms>=490&&ms<845&&!moves.every(m=>m==='missed'||m==='block');
   if(this.rays.visible){
     this.rays.position.set(contact,1.55,.33);
     this.rays.scale.setScalar(Math.sin(Math.PI*(ms-490)/355));
     if(beat&&this.lastHit!==beat.at&&!reduced){
       this.lastHit=beat.at;s.shake=.038;s.burst(new V(contact,1.55,.24),0xffc96a);
     }
   }
   let index=0;
   for(const [id,g] of s.actorMap){
     g.visible=id!==d.from&&id!==d.to;
     if(!g.visible)continue;
     g.userData.ring.visible=false;
     g.userData.chairParts.forEach((o:THREE.Object3D)=>o.visible=false);
     const x=(index++%2?1:-1)*(2.95-Math.floor((index-1)/2)*.96);
     g.position.set(x,-.35+(reduced?0:Math.abs(Math.sin(now*.009+x))*.17*salute),-4.4);
     g.rotation.y=Math.PI-x*.14;
     g.userData.arms.forEach((arm:THREE.Group)=>arm.rotation.x=.7+salute*1.85);
   }
 }
}
