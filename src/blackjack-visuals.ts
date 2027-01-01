import * as THREE from 'three';
import {blackjackMotion} from '../shared/club';
import type {Card,View} from '../shared/types';
import type {GameScene} from './scene';

type Slide={mesh:THREE.Object3D;end:THREE.Vector3;angle:number;at:number};
const shoe=new THREE.Vector3(.46,1.04,-1.73);
const idle=new THREE.Vector3(.45,1.06,-1.92);
const shoulder=new THREE.Vector3(.29,1.47,-2.49);
const smooth=(t:number)=>t*t*(3-2*t);

/** The dealer takes the reserved space behind the felt. The dealing rig stays upright. */
export class BlackjackVisuals{
 readonly group=new THREE.Group();
 private readonly felt=new THREE.Group();
 private readonly cards=new THREE.Group();
 private readonly upper:THREE.Mesh;
 private readonly forearm:THREE.Mesh;
 private readonly hand:THREE.Mesh;
 private readonly idleAssets=new THREE.Group();
 private key='';
 private slides:Slide[]=[];

 constructor(private s:GameScene,private face:(c:Card|null)=>THREE.Mesh){
  this.group.add(this.felt,this.cards,this.idleAssets);
  const torso=s.mesh(new THREE.CylinderGeometry(.36,.29,.60,6),0x22394a,0,1.26,-2.56);
  torso.scale.z=.68;
  const neck=s.mesh(new THREE.CylinderGeometry(.091,.10,.12,7),0xb27e5f,0,1.59,-2.56);
  const head=s.mesh(new THREE.DodecahedronGeometry(.225,0),0xbb8766,0,1.79,-2.56);
  const hair=s.mesh(new THREE.SphereGeometry(.229,7,4,0,Math.PI*2,0,Math.PI*.43),0x362b2a,0,1.834,-2.57);
  const shirt=s.mesh(new THREE.BoxGeometry(.21,.24,.035),0xe9dfc7,0,1.46,-2.34);
  const tie=s.mesh(new THREE.BoxGeometry(.067,.175,.027),0xa85a4f,0,1.46,-2.308);
  const leftSleeve=s.mesh(new THREE.CylinderGeometry(.086,.083,1,7),0x294355);
  const leftForearm=s.mesh(new THREE.CylinderGeometry(.074,.071,1,7),0x294355);
  const leftHand=s.mesh(new THREE.BoxGeometry(.137,.095,.145),0xbb8766,-.46,1.04,-1.99);
  this.segment(leftSleeve,new THREE.Vector3(-.29,1.47,-2.49),new THREE.Vector3(-.49,1.16,-2.36));
  this.segment(leftForearm,new THREE.Vector3(-.49,1.16,-2.36),leftHand.position);
  this.upper=s.mesh(new THREE.CylinderGeometry(.088,.083,1,7),0x294355);
  this.forearm=s.mesh(new THREE.CylinderGeometry(.078,.07,1,7),0x294355);
  this.hand=s.mesh(new THREE.BoxGeometry(.137,.09,.178),0xbb8766);
  this.felt.add(torso,neck,head,hair,shirt,tie,leftSleeve,leftForearm,leftHand,this.upper,this.forearm,this.hand);
  for(const x of [-.085,.085]){
   this.felt.add(s.mesh(new THREE.BoxGeometry(.033,.031,.018),0x2b2424,x,1.80,-2.357));
   this.felt.add(s.mesh(new THREE.BoxGeometry(.19,.62,.23),0x202e37,x*1.55,.66,-2.57));
   this.felt.add(s.mesh(new THREE.BoxGeometry(.18,.16,.33),0x292723,x*1.55,.26,-2.47));
  }
  const stack=s.mesh(new THREE.BoxGeometry(.30,.064,.44),0xdbcfae,shoe.x,.99,shoe.z);
  const back=this.face(null);
  back.position.copy(shoe).setY(1.03);
  back.scale.setScalar(.92);
  this.felt.add(stack,back);
  const mark=s.label('DEALER','','#d7b77e',.87,.39);
  mark.position.set(-.37,.95,-1.68);
  this.felt.add(mark);
  this.pose(idle);
 }

 private segment(mesh:THREE.Mesh,from:THREE.Vector3,to:THREE.Vector3){
  const direction=to.clone().sub(from);
  mesh.position.copy(from).addScaledVector(direction,.5);
  mesh.scale.y=direction.length()+.045;
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());
 }

 private pose(wrist:THREE.Vector3){
  const aim=wrist.clone().sub(shoulder);
  const distance=aim.length();
  aim.normalize();
  const bend=new THREE.Vector3(1,-.6,0);
  bend.addScaledVector(aim,-bend.dot(aim)).normalize();
  const elbow=shoulder.clone().lerp(wrist,.5).addScaledVector(bend,Math.sqrt(Math.max(.008,.61**2-(distance*.5)**2)));
  this.segment(this.upper,shoulder,elbow);
  this.segment(this.forearm,elbow,wrist);
  this.hand.position.copy(wrist);
 }

 reset(){this.key='';this.slides=[];}

 update(r?:View){
  this.group.visible=this.s.game==='blackjack'&&!r?.raid;
  if(!this.group.visible)return;
  const b=r?.blackjack;
  const key=JSON.stringify([r?.gameInstance,b?.round,b?.dealer,b?.seats.map(s=>s.hands.map(h=>h.cards)),r?.chaos?.seats,r?.players.map(p=>[p.id,p.cash])]);
  if(key===this.key)return;
  this.key=key;
  this.s.clear(this.cards);
  this.s.clear(this.idleAssets);
  this.slides=[];
  if(!r||!b)return;

  const motions=new Map<string,number>();
  const cardsDealt=b.seats.filter(s=>s.hands.length);
  const clock=Date.now()-(r.serverNow??Date.now());
  const newestFirst=[...r.events].reverse();
  const betting=newestFirst.findIndex(e=>e.kind==='bjBetting');
  const events=(betting<0?newestFirst:newestFirst.slice(0,betting)).filter(e=>Date.now()-(e.at+clock)<3600);
  const opening=events.find(e=>e.kind==='bjDeal');
  if(opening){
   const width=cardsDealt.length+1;
   for(let pass=0;pass<2;pass++){
    cardsDealt.forEach((s,i)=>motions.set(`${s.id}/0/${pass}`,opening.at+clock+(pass*width+i)*blackjackMotion.interval));
    motions.set(`dealer/${pass}`,opening.at+clock+(pass*width+width-1)*blackjackMotion.interval);
   }
  }
  const latest=events.find(e=>['bjHit','bjSplit','bjDealerHit'].includes(e.kind));
  if(latest&&(!opening||latest.id>opening.id)){
   const at=latest.at+clock;
   if(latest.kind==='bjDealerHit')motions.set(`dealer/${b.dealer.length-1}`,at);
   else if(latest.kind==='bjSplit'){
    motions.set(`${latest.actor}/0/1`,at);
    motions.set(`${latest.actor}/1/1`,at+blackjackMotion.interval);
   }else{
    const index=Number(latest.data.hand),hand=b.seats.find(s=>s.id===latest.actor)?.hands[index];
    if(hand)motions.set(`${latest.actor}/${index}/${hand.cards.length-1}`,at);
   }
  }
  const reveal=events.find(e=>e.kind==='bjDealer');
  const add=(card:Card|null,end:THREE.Vector3,angle:number,id:string)=>{
   const at=motions.get(id);
   const flipping=id==='dealer/1'&&card&&reveal&&Date.now()-(reveal.at+clock)<330;
   const mesh=this.face(card);
   mesh.position.copy(end);
   mesh.rotation.y=angle;
   mesh.scale.setScalar(.77);
   if(flipping){
    const back=this.face(null);
    back.position.copy(end);
    back.scale.copy(mesh.scale);
    this.cards.add(back);
    mesh.visible=false;
    this.s.tween(330,t=>{
     back.visible=t<.5;
     back.rotation.z=Math.PI*t;
     mesh.visible=t>=.5;
     mesh.rotation.z=Math.PI*(t-1);
     mesh.position.y=end.y+Math.sin(t*Math.PI)*.13;
    },()=>this.s.remove(back));
   }
   this.cards.add(mesh);
   if(at!==undefined&&Date.now()<at+blackjackMotion.slide){
    mesh.visible=false;
    this.slides.push({mesh,end,angle,at});
   }
  };
  b.dealer.forEach((c,i)=>add(c,new THREE.Vector3((i%2===0?-1:1)*(Math.floor(i%6/2)+.5)*.25,1.01,-.57+Math.floor(i/6)*.37),0,`dealer/${i}`));
  r.players.forEach((p,index)=>{
   const a=this.s.seatAngle(index),seat=b.seats.find(s=>s.id===p.id);
   const at=(distance:number,offset:number,y:number)=>new THREE.Vector3(Math.sin(a)*distance+Math.cos(a)*offset,y,Math.cos(a)*distance-Math.sin(a)*offset);
   for(let i=0;i<Math.min(8,Math.ceil(p.cash/150));i++){
    const pos=at(1.74,.36,.97+i*.037);
    this.idleAssets.add(this.s.mesh(new THREE.CylinderGeometry(.10,.10,.031,12),i%2?0xe4c580:p.color,pos.x,pos.y,pos.z));
   }
   seat?.hands.forEach((hand,h)=>hand.cards.forEach((c,j)=>{
    const horizontal=(j%5-2)*.18;
    const distance=1.49-h*.40-Math.floor(j/5)*.17;
    add(c,at(distance,horizontal,1.01+j*.002),a,`${p.id}/${h}/${j}`);
   }));
  });
 }

 frame(){
  if(!this.group.visible)return;
  const now=Date.now();
  const wrist=idle.clone();
  for(const slide of this.slides){
   const elapsed=now-slide.at;
   const toward=slide.end.clone().sub(shoe).setY(0).normalize();
   const release=shoe.clone().addScaledVector(toward,.21).setY(1.13);
   if(elapsed>=-80&&elapsed<150){
    if(elapsed<0)wrist.lerp(shoe,smooth(1+elapsed/80));
    else if(elapsed<65)wrist.copy(shoe).lerp(release,smooth(elapsed/65));
    else wrist.copy(release).lerp(idle,smooth((elapsed-65)/85));
    wrist.y+=.032;
   }
   if(elapsed<0)continue;
   const progress=Math.min(1,elapsed/blackjackMotion.slide);
   const mesh=slide.mesh;
   mesh.visible=true;
   if(elapsed<65)mesh.position.copy(shoe).lerp(release,smooth(elapsed/65));
   else{
    const glide=smooth((progress-65/blackjackMotion.slide)/(1-65/blackjackMotion.slide));
    mesh.position.copy(release).lerp(slide.end,glide);
    mesh.position.y+=Math.sin(glide*Math.PI)*.07;
   }
   mesh.rotation.y=slide.angle*smooth(progress);
  }
  this.slides=this.slides.filter(slide=>now<slide.at+blackjackMotion.slide);
  this.pose(wrist);
 }
}
