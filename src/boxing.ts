import * as THREE from 'three';
import type {BoxingMove,GameEvent,View} from '../shared/types';
import {ball,box,cyl,glow,Label,model,part,tube} from './core/kit';
import type {Shot,Spot} from './games/base';
import type {ActionButton,Status} from './ui/hud';
import type {App} from './main';
export const RING=.34;
/** Any argument can be settled here: aces versus trumps, and Winner Takes It. */
export class Boxing extends THREE.Group{
 open=false;private ring?:THREE.Group;private a='';private b='';private until=0;private score?:Label;private gloves:THREE.Object3D[]=[];
 constructor(private app:App){super();this.visible=false;}
 private fight(r:View){return r.duel?{a:r.duel.acePlayer,b:r.duel.trumpPlayer,round:r.duel.round,score:r.duel.score,ends:r.duel.ends,ready:r.duel.ready,total:10,can:true}:r.raid&&r.raid.phase!=='offer'?{a:r.raid.from,b:r.raid.to,round:r.raid.round,score:r.raid.wins,ends:r.raid.ends,ready:r.raid.ready,total:r.raid.phase==='ready'?3:10,can:r.raid.phase==='fight'}:undefined;}
 private build(){
  this.ring=model(b=>{b.add(box(3,RING-.03,3,.03),'#2b3350',{at:[0,(RING-.03)/2,0]});b.add(box(2.86,.03,2.86,.01),'#b7ab98',{at:[0,RING-.015,0]});b.add(cyl(.42,.42,.004,28,.0005),'#d9545c',{at:[0,RING+.002,0]});b.add(cyl(.36,.36,.005,28,.0005),'#b7ab98',{at:[0,RING+.003,0]});
   const c=[[-1,-1],[1,-1],[1,1],[-1,1]] as const;c.forEach(([x,z],i)=>{b.add(cyl(.045,.045,1,10),i%2?'#d9545c':'#3f7ad6',{at:[x*1.36,RING+.5,z*1.36]});b.add(ball(.06,1),'#f3cf76',{at:[x*1.36,RING+1.02,z*1.36],kind:'metal'});b.add(box(.1,.6,.1,.03),i%2?'#d9545c':'#3f7ad6',{at:[x*1.29,RING+.55,z*1.29],rot:[0,.78,0]});const [x2,z2]=c[(i+1)%4];if(i!==2)for(const [k,h] of [.32,.58,.84].entries())b.add(tube([[x*1.32,RING+h,z*1.32],[(x+x2)*.66,RING+h-.015,(z+z2)*.66],[x2*1.32,RING+h,z2*1.32]],.014,5,10),['#d9545c','#f4f1ea','#3f7ad6'][k]);});});
  const top=new THREE.Mesh(new THREE.TorusGeometry(1.05,.02,6,40),new THREE.MeshBasicMaterial({color:glow('#ffe7b0',2)}));top.rotation.x=Math.PI/2;top.position.y=3.3;this.ring.add(top);this.score=new Label('0 : 0',{width:1.2,height:.34,size:.3,weight:850,color:'#ffffff',shadow:'rgba(0,0,0,.5)'});this.score.position.set(0,RING+1.85,-1.2);this.ring.add(this.score);const lamp=new THREE.SpotLight('#fff0d0',17,7,.62,.6,1.3);lamp.position.set(0,4.4,.4);lamp.target.position.set(0,RING,0);this.ring.add(lamp,lamp.target);this.add(this.ring);
 }
 /** Everyone else stands ringside. */
 spot(i:number,n:number,id:string):Spot{if(id===this.a)return{at:[-.44,RING,0],yaw:Math.PI/2,pose:'stand'};if(id===this.b)return{at:[.44,RING,0],yaw:-Math.PI/2,pose:'stand'};const a=Math.PI*(.62+.76*((i+.5)/Math.max(1,n)));return{at:[Math.sin(a)*2.25,0,Math.cos(a)*2.25],yaw:a+Math.PI,pose:'stand'};}
 shot():Shot{return{pos:[0,1.75,3.5],look:[0,1.02,0],fov:39,free:.4};}
 sync(r:View){
  const f=this.fight(r),{app}=this;
  if(f){this.a=f.a;this.b=f.b;this.until=performance.now()+2900;if(!this.open)this.start();this.score?.set(`${f.score[0]} : ${f.score[1]}`);}
  else if(this.open&&performance.now()>this.until)this.stop();else if(this.open)app.e.after(300,()=>{if(app.net.room)this.sync(app.net.room);});
 }
 private start(){this.open=true;if(!this.ring)this.build();this.visible=true;const {app}=this;this.visible=false;app.blink(()=>{if(!this.open)return;this.visible=true;if(app.view)app.view.group.visible=false;this.cards(false);app.reseat(true);});app.sfx.play('bell');app.hud.banner('Fight!',{tone:'bad',ms:1300});
  app.e.after(650,()=>{for(const [id,c] of [[this.a,'#3f7ad6'],[this.b,'#d9545c']] as const)for(const s of['l','r'] as const){const g=part(ball(.085,2),c,{kind:'gloss'});g.scale.set(1,1.15,1);app.stage.char(id)?.hold(g,s,[0,-.03,.01],[0,0,0]);this.gloves.push(g);}});
  for(const id of [this.a,this.b])app.stage.char(id)?.express(-.3,.5,60);}
 private stop(){this.open=false;const {app}=this;this.gloves.forEach(g=>g.removeFromParent());this.gloves=[];app.blink(()=>{if(this.open)return;this.visible=false;if(app.view)app.view.group.visible=true;this.cards(true);app.reseat(true);app.refresh();});}
 /** Nobody boxes with a hand of cards. */
 cards(on:boolean,all=false){const v=this.app.view as {hand?:THREE.Object3D;fans?:Map<string,THREE.Object3D>}|undefined;if(v?.hand)v.hand.visible=on;for(const id of all?[...(v?.fans?.keys?.()??[])]:[this.a,this.b]){const f=v?.fans?.get?.(id);if(f)f.visible=on;}}
 overlay(r:View):{status?:Status;actions:ActionButton[];hint?:string}|undefined{
  const f=this.fight(r),{app}=this;if(!f)return this.open?{status:{title:'And that settles it'},actions:[]}:undefined;const me=app.net.id,mine=me===f.a||me===f.b,chosen=f.ready.includes(me);const move=(m:BoxingMove,label:string,icon:string,key:string,note:string):ActionButton=>({id:m,label,icon,key,note,tone:'plain',onClick:()=>app.net.send({type:r.duel?'punch':'raidMove',move:m})});
  return{status:{title:`${app.name(f.a)} vs ${app.name(f.b)}`,sub:`Beat ${f.round} · ${f.score[0]} : ${f.score[1]}`,ends:f.ends,total:f.total,tone:mine?'main':'plain'},actions:mine&&f.can&&!chosen?[move('jab','Jab','jab','1','beats hook'),move('hook','Hook','hook','2','beats block'),move('block','Block','block','3','beats jab')]:[],hint:mine?chosen?'Locked in. Watch their shoulders.':f.can?'Pick in secret. You both move together.':'Gloves up…':undefined};
 }
 event(e:GameEvent){
  if(e.kind!=='raidBeat'&&e.kind!=='duelRound')return;const {app}=this,d=e.data as any,a=e.kind==='raidBeat'?d.a:d.ace,b=e.kind==='raidBeat'?d.b:d.trump;
  const beats:Record<string,string>={jab:'hook',hook:'block',block:'jab',miss:''},who=beats[a]===b||b==='miss'&&a!=='miss'?0:beats[b]===a||a==='miss'&&b!=='miss'?1:-1;
  const A=app.stage.char(this.a),B=app.stage.char(this.b),show=(c:typeof A,m:string)=>{if(m!=='miss')void c?.play(m as 'jab');};show(A,a);show(B,b);app.sfx.play('whoosh');
  app.e.after(230,()=>{app.sfx.play(who<0?'knock':'punch');if(who>=0){app.e.shake(.1);const loser=who?A:B,p=loser?.top(new THREE.Vector3());void loser?.play('hit');if(p)app.fx.burst(p.setY(p.y-.3),{n:16,color:['#ffd66b','#ffffff'],speed:1.6,up:.8,size:.02,life:.55,glow:2});}
   const at=new THREE.Vector3(0,RING+1.7,.2);app.fx.text(who<0?'Clash!':`${(who?b:a)==='miss'?'Free hit':String(who?b:a).toUpperCase()+' beats '+String(who?a:b)}`,at,{color:who<0?'#ffffff':'#ffe08a',size:.17,ms:1700});});
 }
}
