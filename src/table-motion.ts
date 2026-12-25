import * as THREE from 'three';
import type {GameEvent} from '../shared/types';
import type {GameScene} from './scene';

/** Animate only public actions. Hidden roles and private guesses never drive idle poses. */
export class TableMotion {
 private reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
 constructor(private s:GameScene){}
 centerpiece(){
   const s=this.s,prop=new THREE.Group();
   prop.userData.prop=true;
   const base=s.mesh(new THREE.CylinderGeometry(.48,.54,.09,12),0x9f7038,0,.99,0);
   s.pieces.add(base,prop);
   if(s.game==='charades'){
     const board=s.mesh(new THREE.BoxGeometry(.89,.49,.11),0x192e30);
     const hinge=new THREE.Group();
     hinge.position.set(-.44,.27,0);
     hinge.add(s.mesh(new THREE.BoxGeometry(.89,.11,.13),0x18292c,.44,0,0));
     for(let i=0;i<4;i++){
       const stripe=s.mesh(new THREE.BoxGeometry(.111,.111,.136),0xfce6b3,.11+i*.218,0,0);
       stripe.rotation.z=.31;hinge.add(stripe);
     }
     for(let i=0;i<2;i++)board.add(s.mesh(new THREE.BoxGeometry(i?.43:.67,.03,.02),0xbfcbb0,-i*.12,.07-i*.15,.06));
     prop.add(board,hinge);prop.userData.hinge=hinge;
   }else{
     const tile=s.mesh(new THREE.BoxGeometry(.59,.64,.12),0x225c54);
     const label=s.label('?','','#ffd580',2.9,3.25);
     label.rotation.x=0;label.position.set(0,-.71,.065);tile.add(label);prop.add(tile);
   }
 }
 frame(now:number){
   const s=this.s,r=s.room;
   if(!r||r.phase!=='playing'||r.duel||r.raid||this.reduced?.matches)return;
   const gem=s.pieces.children.find(p=>p.userData.gem);
   if(gem){
     const seat=s.actorMap.get(r.players[r.turn]?.id);
     if(seat){
       gem.position.x=THREE.MathUtils.lerp(gem.position.x,seat.position.x*.39,.13);
       gem.position.z=THREE.MathUtils.lerp(gem.position.z,seat.position.z*.39,.13);
     }
     gem.rotation.set(.18,now*.0015,.28);
     gem.position.y=1.37+.09*Math.sin(now*.004);
   }
   if(s.game==='werewolf'){
     const moon=s.clubFX.group.children[0]?.children[0];
     if(moon){
       moon.scale.setScalar(1.12+.09*Math.sin(now*.002));
       moon.rotation.z=now*.0004;
     }
   }
   const prop=s.pieces.children.find(p=>p.userData.prop);
   if(prop){
     prop.position.y=1.48+.045*Math.sin(now*.003);
     prop.quaternion.copy(s.camera.quaternion);
     prop.rotateY(.22*Math.sin(now*.002));
     if(prop.userData.hinge)prop.userData.hinge.rotation.z=.5*Math.max(0,Math.sin(now*.003))**3;
   }
   for(const [id,g] of s.actorMap){
     if(s.moving.has(id))continue;
     const ring=g.userData.ring;
     if(ring.visible)ring.scale.setScalar(1+.075*Math.sin(now*.005));
     const head=g.userData.face;
     const phase=g.userData.baseAngle+now*.002;
     head.rotation.y=.115*Math.sin(phase*.63);
     head.position.y=1.64+.016*Math.sin(phase);
     head.rotation.x=.045*Math.cos(phase);
     if(s.game==='charades'||s.game==='scribble'){
       const acting=r.charade?.actor===id||r.scribble?.drawer===id;
       const arms=g.userData.arms as THREE.Group[];
       for(const [i,arm] of arms.entries()){
         const wave=Math.sin(now*.006+i*2.7);
         arm.rotation.x=acting?(s.game==='charades'?1.55+.9*wave:i?.52:1.2+.16*wave):.5;
         arm.rotation.z=acting?(i?1:-1)*(.42+.28*wave):0;
       }
     }
   }
 }
 react(e:GameEvent){
   const s=this.s,g=s.actorMap.get(e.actor||'');
   if(!g||this.reduced?.matches||s.room?.raid||s.room?.duel||s.moving.has(e.actor!))return;
   const success=['win','triviaCorrect','deepCorrect','puzzleCorrect','correct','scribbleCorrect','raidEnd','duelEnd','jackarooCapture','rpgVictory'].includes(e.kind);
   const miss=['deepMiss','puzzleMiss','puzzleTimeout','timeout','dartMiss','chaosBoom'].includes(e.kind);
   const reach=['play','draw','collect','bid','trump','jackarooMove','buy','sell','roll','bjBet','rpgRoll','solitaireDraw'].includes(e.kind);
   const head=g.userData.face as THREE.Group;
   if(miss){
     s.tween(850,t=>{head.rotation.z=Math.sin(t*Math.PI*4)*.24*(1-t)},()=>head.rotation.z=0);
   }
   if(success||reach){
     const arms=g.userData.arms as THREE.Group[];
     const duration=success?1180:490;
     s.tween(duration,t=>{
       if(s.moving.has(e.actor!)||s.room?.duel||s.room?.raid)return;
       const lift=success?Math.sin(t*Math.PI)**.6:Math.sin(t*Math.PI);
       arms.forEach((arm,i)=>{
         if(!success&&i===1)return;
         arm.rotation.x=.5+lift*(success?2+.22*Math.sin(t*Math.PI*5):.93);
         arm.rotation.z=lift*(i?1:-1)*(success?.52:.12);
       });
     },()=>arms.forEach(arm=>arm.rotation.set(.5,0,0)));
   }
   if(e.kind==='win'){
     const center=new THREE.Vector3(0,1.32,0);
     for(let i=0;i<28;i++){
       const flake=s.mesh(new THREE.BoxGeometry(.066,.12,.015),[0xeeb553,0x87b6bb,0xdb795f,0xfbf0d7][i%4]);
       const a=2.4*i,d=1.5+i%5*.35;
       s.fx.add(flake);
       s.tween(1750,t=>{
         flake.position.copy(center).add(new THREE.Vector3(Math.cos(a)*d*t,Math.sin(t*Math.PI)*(.95+i%4*.46)-t*.45,Math.sin(a)*d*t));
         flake.rotation.set(12*t,a+7*t,15*t);flake.scale.setScalar(Math.min(1,(1-t)*5));
       },()=>s.remove(flake),i%6*42);
     }
   }
 }
}
