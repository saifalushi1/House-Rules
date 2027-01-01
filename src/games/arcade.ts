import * as THREE from 'three';
import {catalog,includes,newArcade,symbols,swatches,teamGame,clamp,type Sport,type Arcade} from '../../shared/arcade';
import type {View,PublicPlayer} from '../../shared/types';
import {GameView,type Table,type Shot} from './base';
import {model,box,ball,cyl} from '../core/kit';
import {el,esc} from '../ui/hud';
import {renderField,tint} from './fields';
import './arcade.css';

const moving=(g:Sport)=>includes(g,'bumpers','swords','airHockey','tableTennis','lava','giant','panic','catchCoins');
const buttons:Partial<Record<Sport,string[]>>={
 swords:['Strike','Guard'],giant:['Strike'],bridges:['Build','Break','Shield'],tug:['Pull','Heave'],bumpers:['Boost'],derby:['Swing'],catchCoins:['Shove'],curling:['Sweep'],
 treasure:['River','Ridge','Boots · 4','Shield · 3','Raid · 2']
};
const tips:Record<Sport,string>={
 bowling:'Aim up the lane and release to roll',miniGolf:'Tap where the putt should stop · Bank off obstacles',
 archery:'Lead the target by ½ second · Allow for drift',shootout:'Tap ahead of the hoop · One second of flight',
 derby:'Swing in the gold zone',frisbee:'Aim upwind to curve around trees',curling:'Tap to slide · Sweep to go farther',
 tableTennis:'Drag your paddle · Return at an angle',airHockey:'Drag to defend your goal and hit the puck',
 lava:'Run off flashing tiles',panic:'Reach the called symbol',catchCoins:'Drag to catch coins · Avoid bombs',
 bumpers:'Hold to steer · Release to coast',swords:'Move into reach · Guard reflects a hit',giant:'Strike the giant together',
 bridges:'Build on gold for triple planks · Break targets the leader',tug:'Tap rapidly · Heave on gold',
 treasure:'Shop first, then take a route · Raid steals up to 5 coins'
};
export class ArcadeView extends GameView{
 private root=el('section','arcade');
 private canvas=el('canvas');
 private clock=el('strong');
 private cue=el('div','arc-cue');
 private scores=el('div','arc-scores');
 private controls=el('div','arc-controls');
 private heading=el('b');
 private label=el('div','arc-count');
 private aim?:{x:number;y:number};
 private dragging=false;private lastAim=false;private last=0;private serial=-1;private scoreKey='';private drawn?:Arcade;
 private keys=new Set<string>();
 constructor(t:Table,private game:Sport){super(t);}
 portrait():Shot{return {pos:[0,3.58,1.2],look:[0,.8,0],fov:34};}
 build(){
  const canvas=this.canvas;canvas.width=1200;canvas.height=720;
  canvas.getContext('2d')!.scale(1.5,1.5);
  canvas.setAttribute('aria-label',catalog[this.game][0]+' playfield');
  const preview=newArcade(this.game,['a','b','c','d'],3);
  preview.wind=38;preview.warning=[3,6,12,25,34];if(this.game==='bridges')preview.people.forEach((p,i)=>p.line=5+i*6);
  if(this.game==='catchCoins')for(let i=0;i<13;i++)preview.pieces.push({x:70+i*54,y:40+i*173%310,vx:0,vy:0,type:i%4?'coin':'bomb',owner:-1,age:0});
  renderField(canvas.getContext('2d')!,preview,0);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const face=new THREE.Mesh(new THREE.PlaneGeometry(2.25,1.35),new THREE.MeshBasicMaterial({map:texture}));
  face.rotation.x=-Math.PI/2;face.position.y=.822;
  // Raised arcade cabinet with brushed rails, paired button banks and illuminated corners.
  const base=model(b=>{
   b.add(box(2.48,.16,1.64,.06),'#22233d',{at:[0,.73,0]});
   for(const s of [-1,1]){
    b.add(box(2.33,.045,.048),'#82ddd9',{at:[0,.81,s*.708],kind:'metal'});
    b.add(box(.06,.055,1.39),'#82ddd9',{at:[s*1.17,.81,0],kind:'metal'});
    for(const end of [-1,1])b.add(cyl(.037,.04,.034),'#f3c55a',{at:[s*1.17,.838,end*.71],kind:'gloss'});
   }
  });
  this.add(base,face);
  for(const sign of [-1,1])this.add(model(b=>{
   for(let k=0;k<3;k++)b.add(cyl(.028,.031,.028),['#f96c61','#ffc451','#5ce9be'][k],{at:[sign*(.64+.083*k),.823,.771]});
   b.add(cyl(.012,.018,.074),'#171725',{at:[sign*.52,.85,.77]});
   b.add(ball(.041,2),sign<0?'#69cbff':'#ff6565',{at:[sign*.52,.904,.77]});
  }));
  if(!this.live)return;
  const header=el('header'),field=el('div','arc-field');
  header.append(this.heading,this.clock);field.append(canvas,this.label);
  this.root.append(header,this.scores,field,this.cue,this.controls);
  this.t.hud.root.append(this.root);
  const point=(e:PointerEvent)=>{
   const rect=canvas.getBoundingClientRect();
   return {x:clamp((e.clientX-rect.left)*800/rect.width,0,800),y:clamp((e.clientY-rect.top)*480/rect.height,0,480)};
  };
  canvas.onpointerdown=e=>{
   if(!this.me||this.dragging||e.button!==0)return;
   canvas.setPointerCapture(e.pointerId);this.dragging=true;this.aim=point(e);
   if(moving(this.r.arcade!.event))this.send('aim');
  };
  canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))this.aim=point(e);};
  canvas.onpointerup=e=>{
   if(!canvas.hasPointerCapture(e.pointerId))return;
   this.aim=point(e);this.dragging=false;
   const g=this.r.arcade!.event;
   if(g==='bumpers')this.send('stop');
   else if(!includes(g,'bridges','tug','treasure'))this.send(g==='derby'?'act':'aim');
   this.aim=undefined;
  };
  canvas.onpointercancel=()=>{this.aim=undefined;this.dragging=false;};
  const up=(e:KeyboardEvent)=>{if(this.keys.delete(e.key.toLowerCase())&&!this.keys.size&&this.r?.arcade?.event==='bumpers')this.send('stop');},reset=()=>{this.keys.clear();this.aim=undefined;this.dragging=false;};
  window.addEventListener('keyup',up);window.addEventListener('blur',reset);
  this.offs.push(()=>{window.removeEventListener('keyup',up);window.removeEventListener('blur',reset);this.root.remove();});
 }
 private send(key:string){
  const a=this.r.arcade;
  if(!this.me||!a||a.phase!=='play'||this.t.net.now()<a.start||this.r.phase!=='playing')return;
  if(key==='aim'&&performance.now()-this.last<65&&moving(a.event))return;
  this.last=performance.now();
  if(key!=='stop'&&(key!=='aim'||!moving(a.event)))this.t.sfx.play('clack',{gain:.45});
  this.act('arcInput',{gameInstance:this.r.gameInstance,serial:a.serial,key,...(key==='aim'?this.aim:{})});
 }
 key(e:KeyboardEvent){
  if(this.root.hidden||this.t.hud.root.querySelector('.sheet:not(.out)')||!this.me)return;
  const k=e.key.toLowerCase();
  if(['w','a','s','d','arrowup','arrowleft','arrowdown','arrowright'].includes(k)&&moving(this.r.arcade!.event)){
   this.keys.add(k);return true;
  }
  const slot=e.code==='Space'?0:Number(k)-1;
  const b=this.controls.querySelectorAll('button')[slot];
  if(b){if(!e.repeat)b.click();return true;}
 }
 isTurn(){return false;}
 badge(p:PublicPlayer){return String(this.r.arcade?.people.find(q=>q.id===p.id)?.total??p.score)+' pts';}
 sync(r:View){
  this.root.hidden=r.phase!=='playing'||!r.arcade;
  if(!this.root.hidden){this.t.hud.actions([]);this.t.hud.hint();this.t.hud.status();}
 }
 frame(){
  if(!this.live||this.root.hidden)return;
  const a=this.r.arcade;if(!a)return;
  const now=this.t.net.now(),g=a.event,seat=a.people.findIndex(p=>p.id===this.id),p=a.people[seat],result=a.phase==='result';
  const seconds=Math.ceil((a.end-now)/1000),wait=now<a.start;
  if(this.serial!==a.serial){
   this.serial=a.serial;this.aim=undefined;this.dragging=false;this.keys.clear();this.controls.replaceChildren();
   this.heading.textContent=(this.game==='treasure'&&g!=='treasure'?'Treasure Rush · ':'')+catalog[g][0]+'   '+a.round+' / '+a.limit;
   if(p)(buttons[g]??[]).forEach((text,i)=>{
    const action=g==='treasure'?['river','ridge','boots','shield','raid'][i]:['act','alt','guard'][i];
    const button=el('button','',g==='giant'&&seat===a.giant?'Slam':text);
    button.onclick=()=>this.send(action);this.controls.append(button);
   });
  }
  if(p&&moving(g)&&!result&&performance.now()-this.last>80){
   if(this.keys.size){
    const has=(k:string,dir:string)=>+(this.keys.has(k)||this.keys.has('arrow'+dir));
    this.aim={x:p.x+(has('d','right')-has('a','left'))*80,y:p.y+(has('s','down')-has('w','up'))*80};
    this.send('aim');this.aim=undefined;
   }else if(this.dragging&&this.aim)this.send('aim');
  }
  this.clock.textContent=result?'Results':Math.max(0,seconds)+'s';
  this.controls.hidden=result||!p;
  const title=wait?'Get ready · '+Math.ceil((a.start-now)/1000):result?a.people.map((q,i)=>(this.player(q.id)?.name??'Seat '+(i+1))+'   '+(q.points>=0?'+':'')+q.points+(q.note?'  '+q.note:'')).join('\n'):'';
  this.label.hidden=!title;this.label.textContent=title;
  let tip=tips[g];
  if(p&&g==='giant'&&seat===a.giant)tip='You are the giant · Slam nearby runners';
  if(g==='panic')tip=symbols[a.target]+'  '+['RED','BLUE','GOLD','GREEN'][a.target]+'   ·   '+Math.max(0,a.next-a.time).toFixed(1)+' s';
  if(p&&teamGame(g))tip=(p.team?'Red · right':'Blue · left')+'  /  '+tip;
  if(p&&g==='treasure')tip=p.coins+' coins · '+p.steps+' steps '+(p.boots?' · Boots':'')+(p.shield?' · Shield':'')+'  /  '+(p.route?'Locked in':tips[g]);
  if(p&&!p.hp)tip='Knocked out · Watching';
  this.cue.style.color=g==='panic'?swatches[a.target]:'#fff1ce';
  this.cue.textContent=result?'Round complete':tip;
  if(p)Array.from(this.controls.querySelectorAll('button')).forEach((b,i)=>{
   b.disabled=wait||!p.hp||(g==='treasure'?!!p.route||[false,false,p.boots||p.coins<4,p.shield||p.coins<3,!!p.attempts||p.coins<2][i]:
    i===0?p.cool>0||g==='curling'&&p.power>0:g==='swords'?p.guard> -1.3:p.power>0);
  });
  const scoreKey=a.people.map(q=>[q.hp,q.total,q.points,q.line,q.coins,q.steps].join()).join('|')+g+result;
  if(scoreKey!==this.scoreKey){
   this.scoreKey=scoreKey;
   this.scores.innerHTML=a.people.map((q,i)=>{
    const name=this.player(q.id)?.name??'Guest';
    const value=result?q.total:g==='treasure'?q.steps+' ⚑':g==='bridges'?q.line+'/30':q.points;
    return '<span class="'+(seat===i?'mine':'')+'" style="--team:'+tint(a,i)+'"><i>'+(i+1)+'</i><b>'+esc(name)+'</b><strong>'+value+'</strong></span>';
   }).join('');
  }
  if(this.drawn!==a||this.aim||this.lastAim){
   renderField(this.canvas.getContext('2d')!,a,seat,this.aim);
   this.drawn=a;this.lastAim=!!this.aim;
  }
 }
}
