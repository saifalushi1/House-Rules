import * as THREE from 'three';
import {resultLosers,resultUnits} from '../shared/aftermath';
import type {PublicPlayer,View} from '../shared/types';
import {ball,box,clear,cyl,glow,lathe,model,torus,tube,type V3} from './core/kit';
import type {Shot,Spot} from './games/base';
import type {App} from './main';
const TOP=.52,ORDINAL=['','2nd','3rd','4th','5th','6th','7th','8th'];
/** Winners first, then everyone else from closest to furthest behind. */
export function standings(r:View):{winners:PublicPlayer[];rest:PublicPlayer[]}{
 const out=new Set(resultLosers(r)),value=new Map<string,number>();for(const u of resultUnits(r))for(const id of u.players)value.set(id,u.value);
 const rest=r.players.filter(p=>out.has(p.id)).sort((a,b)=>(value.get(b.id)??-1e9)-(value.get(a.id)??-1e9));
 return{winners:r.players.filter(p=>!out.has(p.id)),rest};
}
/** Second place downwards. Partners share a place, ties share a place, and werewolf has no places at all. */
export function runnersUp(r:View){
 if(r.rules.game==='werewolf')return;const out=new Set(resultLosers(r)),all=resultUnits(r).filter(u=>u.players.length),lost=all.filter(u=>out.has(u.players[0])).sort((a,b)=>b.value-a.value);
 if(!lost.length||lost.length===1&&lost[0].players.length===1)return;
 return lost.slice(0,3).map(u=>`${ORDINAL[Math.min(7,all.filter(o=>o.value>u.value).length)]} ${u.players.map(id=>r.players.find(p=>p.id===id)?.name).filter(Boolean).join(' & ')}`).join('  ·  ');
}
/** The last scene of a game: steps, a trophy and everybody who was beaten to it. */
export class Podium extends THREE.Group{
 open=false;private set=new THREE.Group();private winners:string[]=[];private rest:string[]=[];private cups:THREE.Object3D[]=[];private rain=0;private since=0;
 constructor(private app:App){super();this.visible=false;this.add(this.set);}
 private build(color:string){
  clear(this.set);const wide=Math.max(1,this.winners.length)*.3;
  this.set.add(model(b=>{
   const step=(w:number,d:number,y:number,h:number,c:string)=>{b.add(box(w,h,d,.035,2),c,{at:[0,y+h/2,0]});b.add(box(w-.1,.012,d-.1,.004),'#cdbfae',{at:[0,y+h+.004,0]});};
   step(2.1+wide*2,1.62,0,.17,'#3a3156');step(1.35+wide*2,1.18,.17,.17,'#4b3f72');step(.62+wide*2,.78,.34,.17,color);
   for(const s of[-1,1]){b.add(torus(.1,.018,6,20),'#f3cf76',{at:[s*(wide+.17),.43,.402],kind:'metal'});b.add(cyl(.045,.075,2.7,8),'#5a4a7a',{at:[s*(1.75+wide),1.35,-.95]});b.add(ball(.085,1),'#f3cf76',{at:[s*(1.75+wide),2.76,-.95],kind:'metal'});}
   const span=1.75+wide,arch:V3[]=Array.from({length:13},(_,i)=>{const t=i/12*2-1;return[t*span,2.7+.62*(1-t*t),-.95];});b.add(tube(arch,.022,6),'#5a4a7a');
   arch.forEach(([x,y,z],i)=>{b.add(ball(.052,1),glow(i%2?'#ffd98a':'#fff4d8',2.6),{at:[x,y-.07,z+.03],kind:'glow'});if(i<12&&i>0)b.add(new THREE.ConeGeometry(.085,.2,3),[color,'#f7ecd6','#56b6c2'][i%3],{at:[x,y-.24,z],rot:[Math.PI,0,0],scale:[1,1,.18]});});
  }));
  const lamp=new THREE.SpotLight('#fff0cf',9,8,.5,.7,1.2);lamp.position.set(0,4.8,2);lamp.target.position.set(0,TOP+.5,0);this.set.add(lamp,lamp.target);
 }
 spot(id:string):Spot{
  const w=this.winners.indexOf(id),half=this.winners.length*.3;if(w>=0)return{at:[(w-(this.winners.length-1)/2)*.6,TOP,.06],yaw:0,pose:'stand'};
  const i=Math.max(0,this.rest.indexOf(id)),side=i%2?1:-1,k=Math.floor(i/2);return{at:[side*(half+.98+k*.58),0,.62-k*.34],yaw:-side*(.62+k*.12),pose:'stand'};
 }
 shot():Shot{const n=this.winners.length+this.rest.length*.6,p=this.app.e.portrait;return{pos:[0,1.18,(p?5.9:3.9)+n*.12],look:[0,p?1.35:1.27,0],fov:p?46:40,free:.45,k:2.2};}
 start(r:View){
  const {winners,rest}=standings(r);this.winners=winners.map(p=>p.id);this.rest=rest.map(p=>p.id);if(!this.winners.length)return;this.open=true;const {app}=this;
  app.blink(()=>{if(!this.open)return;this.build(winners[0].color);this.visible=true;if(app.view)app.view.group.visible=false;app.reseat(true);this.since=app.e.time;this.rain=0;this.cheer();});
 }
 private cheer(){
  const {app}=this,at=()=>this.app.stage.char(this.winners[0])?.top(new THREE.Vector3());
  for(const id of this.winners){const c=app.stage.char(id);if(!c)continue;const cup=this.cup(this.winners.length>1?.85:1.15);c.hold(cup,'r',[0,.02,.02],[Math.PI,0,0]);this.cups.push(cup);c.express(1,.4,30);void c.play('cheer').then(()=>this.open?c.play('cheer'):undefined);}
  for(const id of this.rest){const c=app.stage.char(id);if(!c)continue;c.gaze=at;c.userData.looking=false;c.express(.25,.1,20);app.e.after(200+Math.random()*500,()=>{if(this.open)void c.play('clap');});}
  app.sfx.play('clap',{gain:.7});
 }
 private cup(scale:number){const g=model(b=>{b.add(lathe([[0,0],[.062,0],[.066,.014],[.03,.026],[.014,.06],[.02,.075],[.05,.1],[.068,.145],[.074,.2],[.064,.2],[.056,.15],[0,.11]],14),'#f6c945',{kind:'metal'});for(const s of[-1,1])b.add(torus(.032,.007,6,16),'#f6c945',{at:[s*.078,.152,0],kind:'metal'});b.add(cyl(.07,.076,.035,10),'#4a3426',{at:[0,-.016,0]});});g.scale.setScalar(scale);return g;}
 frame(dt:number){
  if(!this.open||!this.visible)return;const {app}=this,age=app.e.time-this.since;this.rain-=dt;
  if(this.rain<0){this.rain=age<7?.34:4.5;const x=(Math.random()-.5)*2.6;app.fx.confetti([x,2.9,-.3+Math.random()*.8],age<7?34:26);}
  if(age>5&&Math.random()<dt*.22){const all=[...this.winners,...this.rest],id=all[Math.floor(Math.random()*all.length)],won=this.winners.includes(id);void app.stage.char(id)?.play(won?(['cheer','cheer','laugh','jump'] as const)[Math.floor(Math.random()*4)]:(['clap','nodAlong','shrug','laugh'] as const)[Math.floor(Math.random()*4)]);}
 }
 stop(blink=true){
  if(!this.open)return;this.open=false;const {app}=this,end=()=>{this.cups.forEach(c=>c.removeFromParent());this.cups=[];if(this.open)return;this.visible=false;app.stage.gazeAll(undefined);if(app.view)app.view.group.visible=!app.boxing.open;app.reseat(true);app.refresh();};
  if(blink)app.blink(end);else end();
 }
}
