import '../ui/games-cards.css';
import * as THREE from 'three';
import type {Card,PublicPlayer,View} from '../../shared/types';
import {orderCards} from '../../shared/rules';
import {BackFan,CardMesh,CH,CT,flat,fly,Hand} from '../core/cards';
import {ease,rng,type V3} from '../core/kit';
import {roundTable,TABLE_Y} from '../core/props';
import {holdCards} from '../core/clips';
import {ringSpot} from '../core/stage';
import {GameView,type Shot,type Spot,type Table} from './base';

export const TOP=TABLE_Y+.009;
/** Games played with cards in hand: your fan, everyone else's backs, dealing and flying cards. */
export abstract class CardView extends GameView{
 hand:Hand;fans=new Map<string,BackFan>();protected radius=1.05;private dealt=false;protected dealing=0;
 constructor(t:Table){super(t);this.hand=new Hand(t.e);this.every(dt=>{this.hand.frame(dt);});}
 build(){this.add(roundTable(this.radius,this.t.world.palette,{felt:this.felt()}));}
 protected felt():string|undefined{return undefined;}
 spot(i:number,n:number,_p:PublicPlayer):Spot|undefined{return ringSpot(this.ringIndex(i,n),n,this.radius+.36);}
 shot():Shot{return this.t.e.portrait?{pos:[0,4.6,3.3],look:[0,.7,.5],fov:50}:{pos:[0,2.72,2.56],look:[0,.7,-.04],fov:43};}
 wide():Shot{return{pos:[0,3.9,3.1],look:[0,.6,-.05],fov:41};}
 /** Table point in front of a player, `d` metres in from the rim. */
 before(id:string,d=.3,side=0):V3{const s=this.t.stage.spot(id);if(!s)return[0,TOP,0];const r=Math.max(.05,this.radius-d),a=Math.atan2(s.at[0],s.at[2]);return[Math.sin(a)*r+Math.cos(a)*side,TOP,Math.cos(a)*r-Math.sin(a)*side];}
 yawOf(id:string){const s=this.t.stage.spot(id);return s?s.yaw+Math.PI:0;}
 /** World position of a player's fan. */
 fanPos(id:string){const f=this.fans.get(id);if(f){f.updateWorldMatrix(true,false);return f.getWorldPosition(new THREE.Vector3());}return this.char(id)?.hand('l')??new THREE.Vector3(0,1,0);}
 /** Keep the fans and your own hand matching the state. */
 protected syncHands(r:View,o:{game?:'bluff'|'tarneeb'|'cards'|'poker'|'jackaroo';show?:boolean;from?:THREE.Vector3;/** Cards a player visibly holds, when that differs from the hand size (folded, laid down). */count?:(p:PublicPlayer)=>number}={}){
  const live=o.show??true,mineHeld=live&&!r.spectating&&(!o.count||!!this.me&&o.count(this.me)>0);for(const p of r.players){const c=this.char(p.id);if(!c)continue;let f=this.fans.get(p.id);if(!f){f=new BackFan();this.fans.set(p.id,f);c.hold(f,'l',[0,-.055,.02],[-1.45,0,0]);}const n=live?o.count?.(p)??p.handCount:0,mine=p.id===this.id&&!r.spectating;f.set(n,mine?orderCards(r.hand,r.rules.game).slice(0,14):undefined);f.visible=n>0&&!this.isDealing();c.set(c.stance==='none'?'sit':c.stance,n>0?holdCards:undefined);}
  for(const [id,f] of this.fans)if(!r.players.some(p=>p.id===id)){f.removeFromParent();this.fans.delete(id);}
  if(performance.now()<this.dealing)return;this.hand.set(mineHeld?orderCards(r.hand,r.rules.game):[],o.from??new THREE.Vector3(0,TOP+.05,0));this.hand.enabled=this.live;
  const below=document.querySelector('.hud-bottom')?.classList;below?.toggle('above-hand',mineHeld&&r.hand.length>0);/* A phone stacks more than seven cards in two rows. */below?.toggle('two-rows',mineHeld&&r.hand.length>7&&this.t.e.portrait);
 }
 /** Flick cards from a deck to every seat. */
 protected deal(per:number,order:string[],o:{gap?:number;then?:()=>void}={}){
  const e=this.t.e,deck=new THREE.Group();this.add(deck);const r=rng(5);for(let i=0;i<16;i++){const c=new CardMesh();c.position.set((r()-.5)*.003,TOP+i*CT*1.5,(r()-.5)*.003);c.rotation.set(...flat(0,false));deck.add(c);}
  const total=Math.min(per,9)*order.length,gap=o.gap??Math.min(70,2200/total),end=620+total*gap;this.dealing=performance.now()+end-120;this.t.sfx.play('shuffle');
  for(const f of this.fans.values())f.visible=false;this.hand.set([]);
  for(let i=0;i<total;i++){const id=order[i%order.length],to=this.before(id,.2),c=new CardMesh();c.position.set(0,TOP+.045,0);c.rotation.set(...flat(0,false));c.visible=false;this.add(c);e.after(560+i*gap,()=>{c.visible=true;this.t.sfx.play('slide',{gain:.7});fly(e,c,[to[0]+(r()-.5)*.08,TOP+.004+Math.floor(i/order.length)*CT,to[2]+(r()-.5)*.08],flat(this.yawOf(id)+(r()-.5)*.5,false),{ms:330,lift:.09,spin:3,ease:ease.out});});e.after(end+120,()=>{c.removeFromParent();});}
  const live=e.onFrame(()=>{const left=1-Math.max(0,Math.min(1,(performance.now()+end-this.dealing-120)/end));deck.scale.y=Math.max(.05,left);});
  e.after(end,()=>{live();deck.removeFromParent();for(const id of order)void this.char(id)?.play('drawCard');this.dealing=0;for(const f of this.fans.values())f.visible=true;o.then?.();if(this.r)this.sync(this.r,this.r);});
 }
 protected isDealing(){return performance.now()<this.dealing;}
 /** Send a card mesh from a player's hand to the table. */
 protected throwFrom(id:string,card:Card|undefined,to:V3,rot:V3,o:{ms?:number;delay?:number;lift?:number;from?:{p:THREE.Vector3;q:THREE.Quaternion;s:number};/** Final size, for cards that must be read from across the table. */scale?:number;done?:()=>void}={}){
  const m=new CardMesh(card);this.add(m);if(o.from){m.position.copy(o.from.p);m.quaternion.copy(o.from.q);m.scale.setScalar(o.from.s);}else{m.position.copy(this.fanPos(id));const f=this.fans.get(id);if(f)f.getWorldQuaternion(m.quaternion);m.scale.setScalar(.72);}
  const s0=m.scale.x,s1=o.scale??1;this.t.e.tween((o.ms??460)*.9,t=>m.scale.setScalar(s0+(s1-s0)*t),{delay:o.delay});fly(this.t.e,m,to,rot,{ms:o.ms??460,delay:o.delay,lift:o.lift??.12,done:o.done});return m;
 }
 badge(p:PublicPlayer):string|undefined{return p.handCount?String(p.handCount):undefined;}
 close(){this.hand.set([]);this.hand.removeFromParent();for(const [id,f] of this.fans){f.removeFromParent();const c=this.char(id);if(c?.overlay===holdCards)c.set(c.stance);}document.querySelector('.hud-bottom')?.classList.remove('above-hand','two-rows');super.close();}
}
export {CH};
