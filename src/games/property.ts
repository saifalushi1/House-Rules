import * as THREE from 'three';
import type {GameEvent,PublicPlayer,Tile,View} from '../../shared/types';
import {ball,blob,box,canvas,clear,cone,cyl,ease,extrude,FONT,glow,Label,model,part,rng,taper,tone,torus,wrap,type Batch} from '../core/kit';
import {roundTable} from '../core/props';
import {ringSpot} from '../core/stage';
import {el,esc,stepper} from '../ui/hud';
import {icon} from '../ui/icons';
import {GameView,type ActionButton,type RadialItem,type Shot,type Spot,type Table} from './base';
import {cash,coins,DiceHand,hop,money,piece,Pin,replate,TOP,keepClear,letGo} from './boardkit';

export const groups=['#c9825a','#6db7d6','#d0679f','#ee9148','#dd5350','#e7bb3c','#4fa668','#5a6fd0'];
const H=.7325,C=.27,W=.185,names=['Maple Lane','Moon Market','Cedar Grove','Sunset Row','King’s Court','Cloud Corner'];
/** The same street the server deals, for the shelf and lobby. */
const sample:Tile[]=Array.from({length:24},(_,i)=>i===0?{name:'Home',type:'start',price:0,rent:0}:i%6===0?{name:'Rest stop',type:'rest',price:0,rent:0}:i%5===0?{name:'Plot twist',type:'event',price:0,rent:0}:i%7===0?{name:'Taxes',type:'tax',price:0,rent:0}:{name:names[i%6],type:'property',price:100+Math.floor(i/3)*50,rent:20+Math.floor(i/3)*10} as Tile);
interface Plot{g:THREE.Group;lift:number;to:number;hover:boolean;flag?:THREE.Group;owner?:string;edge:THREE.Mesh;glow:THREE.Mesh;building:THREE.Group;at:THREE.Vector3}
interface Deal{to:string;give:Set<number>;want:Set<number>;cash:number;ask:number;el:HTMLElement;lists:[HTMLElement,HTMLElement]}
/**
 * Block Party. A little town around the edge of the table; you own the houses you can see.
 * Every price, sale and trade happens on the tiles themselves.
 */
export class PropertyView extends GameView{
 private plots:Plot[]=[];private pieces=new Map<string,THREE.Group>();private dice!:DiceHand;private deed?:{pin:Pin;tile:number;key:string};private closed=-1;private deal?:Deal;private shown=new Map<string,number>();private travelling='';private pot=new THREE.Group();private potN=-1;private potSign!:Label;private out=new Set<string>();private trayKey='';private trayEl=el('div','trade-wrap');private first=true;private waited=false;
 constructor(t:Table){super(t);}
 private get tiles(){return this.live&&this.r?.tiles?.length?this.r.tiles:sample;}
 /** Centre and outward direction of a tile. */
 private place(i:number){const s=Math.floor(i/6),k=i%6,d=H-C/2,along=k?H-C-W*(k-.5):d,yaw=[0,-Math.PI/2,Math.PI,Math.PI/2][s],p=[[along,d],[-d,along],[-along,-d],[d,-along]][s];return{x:p[0],z:p[1],side:yaw,corner:!k};}
 build(){
  const P=this.t.world.palette;this.add(roundTable(1.2,P));
  this.add(model(b=>{b.add(box(H*2+.06,.022,H*2+.06,.02),P.dark,{at:[0,TOP+.008,0]});b.add(box(H*2+.028,.024,H*2+.028,.014),'#cdb78d',{at:[0,TOP+.012,0],jitter:.02});
   const q=(H-C-.155)*2;b.add(box(q+.05,.02,q+.05,.02),'#8fc27a',{at:[0,TOP+.018,0],jitter:.04});b.add(cyl(.205,.21,.012,28,.003),'#e6d3ab',{at:[0,TOP+.03,.09],jitter:.05});
   const r=rng(12);for(let i=0;i<26;i++){const a=r()*6.28,R=.235+r()*.05,x=Math.cos(a)*R*1.05,z=.0+Math.sin(a)*R*1.05;if(Math.hypot(x,z-.09)<.225||Math.abs(x)<.09&&z<-.1)continue;b.add(cyl(.004,.005,.03,5),'#7a5638',{at:[x,TOP+.04,z]});b.add(blob(.018+r()*.012,1,.16,i+3),i%4?'#5da35d':'#e5a84a',{at:[x,TOP+.066,z]});}}));
  this.tiles.forEach((t,i)=>this.plot(t,i));this.pot.position.set(0,TOP+.03,-.165);this.add(this.pot);
  this.potSign=new Label('Jackpot',{width:.24,height:.06,size:.034,weight:760,color:'#fff4d6',bg:'#8c4a34',radius:.018,px:900});this.potSign.position.set(0,TOP+.052,-.082);this.potSign.rotation.x=-.75;this.add(this.potSign);this.setPot(this.live?this.r.boardPot:300);
  this.dice=new DiceHand(this.t,this.group,{n:2,size:.052,rest:()=>[0,TOP,.94],land:()=>[0,TOP+.028,.09],can:()=>this.canRoll(),throw:()=>this.act('roll'),id:()=>this.id});
  if(!this.live){['#e4596a','#3f8fd6','#4fae67','#efae3a'].forEach((c,i)=>{const g=piece(i,c);g.position.copy(this.stand([2,7,20,0][i],i));this.add(g);});[1,2,3,8,9,16,19,22].forEach((i,k)=>this.own(i,'x'+k%3,['#e4596a','#3f8fd6','#efae3a'][k%3]));}
 }
 spot(i:number,n:number,_p:PublicPlayer):Spot|undefined{const k=this.ringIndex(i,n);return ringSpot(k,n,k||this.myIndex<0?1.54:1.92);}
 shot():Shot{if(this.t.e.portrait)return this.deal?{pos:[0,4.4,2.5],look:[0,.72,.5],fov:41}:{pos:[0,3.45,3.15],look:[0,.72,.2],fov:39};return this.deal?{pos:[0,3.4,1.75],look:[0,.72,.24],fov:39}:{pos:[0,2.86,2.42],look:[0,.72,.14],fov:39};}
 wide():Shot{return{pos:[0,4,2.2],look:[0,.7,.1],fov:40};}
 portrait():Shot{return{pos:[1.05,1.9,1.75],look:[.03,.74,.05],fov:33};}
 // --- town ----------------------------------------------------------------------
 private plot(t:Tile,i:number){
  const p=this.place(i),g=new THREE.Group(),w=p.corner?C:W,color=groups[Math.floor(i/3)],top=TOP+.024;g.position.set(p.x,top,p.z);g.rotation.y=p.side;
  g.add(model(b=>{b.add(box(w-.008,.02,C-.008,.007),t.type==='property'?'#d9c8a6':t.type==='start'?'#e8bd68':t.type==='rest'?'#a4c8d6':t.type==='tax'?'#bfb3d2':'#dda5b0',{at:[0,.01,0],jitter:.015});
   if(t.type==='property')b.add(box(w-.022,.008,.04,.003),color,{at:[0,.021,-C/2+.03],kind:'gloss'});
   if(!p.corner)b.add(box(w-.012,.016,.142,.005),t.type==='property'?'#86bb70':'#d9cdb4',{at:[0,.008,-C/2-.074],jitter:.05});}));
  const face=new THREE.Mesh(new THREE.PlaneGeometry(w-.02,p.corner?w-.02:.19),new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,map:canvas(p.corner?360:300,p.corner?360:340,(c,cw,ch)=>{c.textAlign='center';c.textBaseline='middle';c.fillStyle='#2b2436';
   if(p.corner){c.font=`800 48px ${FONT}`;c.fillText(t.name,cw/2,ch/2+92);return;}
   c.font=`780 52px ${FONT}`;const lines=wrap(c,t.name,cw-24);lines.forEach((l,k)=>c.fillText(l,cw/2,62+k*54));c.font=`720 50px ${FONT}`;c.fillStyle='#5d4f5f';c.fillText(t.type==='property'?'$'+t.price:t.type==='tax'?'−$100':'?',cw/2,ch-52);})}));
  face.rotation.x=-Math.PI/2;face.position.set(0,.0212,p.corner?0:.035);face.raycast=()=>{};if(p.corner)face.rotation.z=Math.PI/4;g.add(face);
  const building=model(b=>{const tier=Math.floor(i/3);b.at(p.corner?{at:[-.035,.02,-.035]}:{at:[0,.016,-C/2-.074],scale:.94+tier*.02},b=>this.landmark(b,t,i,color));});g.add(building);
  const edge=part(box(w-.02,.012,.02,.004),'#ffffff',{at:[0,.02,C/2-.022],kind:'gloss'});edge.visible=false;g.add(edge);
  const shine=new THREE.Mesh(new THREE.PlaneGeometry(w+.03,C+(p.corner?.03:.17)),new THREE.MeshBasicMaterial({color:glow('#ffd37a',1.5),transparent:true,opacity:0,depthWrite:false}));shine.rotation.x=-Math.PI/2;shine.position.set(0,.002,p.corner?0:-.07);shine.raycast=()=>{};g.add(shine);
  const plot:Plot={g,lift:0,to:0,hover:false,edge,glow:shine,building,at:new THREE.Vector3(p.x,top,p.z)};g.userData.pick={click:()=>this.press(i),hover:(on:boolean)=>{if(on&&!plot.hover)this.t.sfx.play('hover',{gain:.4});plot.hover=on;},enabled:()=>this.live,tip:t.name};this.plots.push(plot);this.add(g);
 }
 /** Every address has its own building, so you can read the street from your chair. */
 private landmark(b:Batch,t:Tile,i:number,c:string){
  const cream='#f7ecd6',wood='#8a5b3a',roof=(w:number,d:number,h:number,y:number,color:string,x=0,z=0)=>b.add(extrude([[-w/2,0],[w/2,0],[0,h]],d,.002),color,{at:[x,y,z]}),win=(x:number,y:number,z:number,s=.014)=>b.add(box(s,s*1.15,.004,.001),glow('#ffdf9a',1.25),{at:[x,y,z],kind:'glow'}),tree=(x:number,z:number,s:number,color:string,tall=false)=>{b.add(cyl(.004,.005,.03*s,5),wood,{at:[x,.015*s,z]});tall?[0,1,2].forEach(k=>b.add(cone((.021-k*.005)*s,.032*s,7),color,{at:[x,(.034+k*.019)*s,z]})):b.add(blob(.02*s,1,.16,i+3),color,{at:[x,.042*s,z]});};
  if(t.type==='start'){b.add(box(.12,.075,.09,.006),'#fff3da',{at:[0,.038,0]});roof(.15,.11,.056,.075,'#e4596a');b.add(box(.018,.05,.018,.003),'#b5654b',{at:[.036,.118,-.012]});b.add(box(.024,.042,.006,.002),'#3f7fb0',{at:[0,.021,.047]});win(-.037,.043,.047,.02);win(.037,.043,.047,.02);b.add(box(.034,.004,.03,.001),'#c9b48f',{at:[0,.002,.062]});tree(-.082,.02,1.15,'#6bb068');tree(.085,-.02,1,'#8ac06c');return;}
  if(t.type==='rest'){const k=i/6;if(k===1){b.add(box(.16,.045,.06,.005),'#ffe9c9',{at:[0,.022,-.02]});b.add(box(.172,.01,.09,.003),'#2f9fa8',{at:[0,.05,-.012]});for(const x of[-.055,0,.055]){b.add(box(.018,.032,.004,.001),'#e4746a',{at:[x-.012,.016,.012]});win(x+.013,.024,.012);}b.add(cyl(.004,.004,.1,6),'#d8d3c6',{at:[.075,.05,.04]});b.add(box(.05,.026,.008,.004),'#e4596a',{at:[.075,.105,.04]});tree(-.085,.045,1,'#6bb068');}
   else if(k===2){b.add(cyl(.05,.055,.014,20),'#cbbd9d',{at:[0,.007,0]});b.add(cyl(.043,.043,.004,20),'#5fc0dc',{at:[0,.0145,0],kind:'gloss'});b.add(cyl(.006,.009,.034,8),'#e9dfc8',{at:[0,.028,0]});b.add(cyl(.02,.008,.008,12),'#e9dfc8',{at:[0,.047,0]});b.add(ball(.008,1),'#bfeaf5',{at:[0,.056,0],kind:'gloss'});for(const a of[.5,2.1,3.9,5.3]){tree(Math.cos(a)*.088,Math.sin(a)*.088,1.05,a>3?'#6bb068':'#8ac06c');}b.add(box(.04,.004,.012,.001),wood,{at:[0,.014,.074]});}
   else{b.add(box(.1,.05,.07,.005),'#ffd9c2',{at:[0,.025,0]});b.add(cyl(.062,.072,.026,4,.002),'#5b8f6a',{at:[0,.063,0],rot:[0,Math.PI/4,0]});b.add(box(.106,.006,.03,.002),'#e4596a',{at:[0,.036,.047],rot:[.35,0,0]});for(const x of[-.03,.03])win(x,.022,.036,.018);for(const x of[-.05,.0,.05]){b.add(cyl(.013,.013,.003,10),cream,{at:[x,.02,.07]});b.add(cyl(.002,.002,.02,5),wood,{at:[x,.01,.07]});}tree(.086,-.02,1.1,'#6bb068');}return;}
  if(t.type==='tax'){b.add(box(.15,.012,.1,.003),'#d9d3c8',{at:[0,.006,0]});b.add(box(.12,.06,.066,.003),'#efe9dc',{at:[0,.042,-.01]});for(let k=0;k<5;k++)b.add(cyl(.0062,.0072,.056,8),'#fffaf0',{at:[-.052+k*.026,.04,.036]});b.add(box(.14,.01,.1,.002),'#d9d3c8',{at:[0,.074,0]});roof(.14,.098,.032,.079,'#efe9dc');b.add(cyl(.013,.013,.005,14),'#f4c24d',{at:[0,.09,.052],rot:[Math.PI/2,0,0],kind:'metal'});return;}
  if(t.type==='event'){b.add(cyl(.058,.064,.05,10,.002),'#fff1e6',{at:[0,.025,0]});for(let k=0;k<5;k++)b.add(taper(.02,.004,.018,.004,.05,.001),'#e4596a',{at:[Math.sin(k*1.2566)*.0605,.025,Math.cos(k*1.2566)*.0605],rot:[0,k*1.2566,0]});b.add(cone(.076,.06,10),'#e4596a',{at:[0,.08,0]});b.add(cone(.0765,.0605,5),'#ffd98f',{at:[0,.0785,0],rot:[0,.3,0]});b.add(cyl(.002,.002,.03,5),wood,{at:[0,.12,0]});b.add(extrude([[0,0],[.028,.008],[0,.016]],.002),'#5a6fd0',{at:[0,.12,0]});b.add(box(.026,.036,.004,.002),'#59314a',{at:[0,.018,.063]});return;}
  switch(names.indexOf(t.name)){
   case 0:b.add(box(.074,.048,.056,.004),cream,{at:[-.026,.024,0]});roof(.09,.068,.036,.048,c,-.026);b.add(box(.012,.028,.012,.002),'#b5654b',{at:[-.046,.078,-.01]});b.add(box(.016,.028,.004,.001),wood,{at:[-.036,.014,.029]});win(-.01,.026,.029);tree(.052,.0,1.75,'#e27a3f');tree(.06,.045,.8,'#efa446');break;
   case 1:b.add(box(.13,.038,.05,.003),'#5c4a72',{at:[0,.019,-.02]});for(const x of[-.058,.058])b.add(cyl(.003,.003,.062,6),cream,{at:[x,.031,.036]});for(let k=0;k<7;k++)b.add(box(.0192,.005,.07,.001),k%2?cream:c,{at:[-.0576+k*.0192,.062,.008],rot:[.24,0,0]});b.add(box(.12,.022,.02,.003),wood,{at:[0,.011,.022]});['#e4596a','#f0b13e','#7cc06a','#e4596a','#f0b13e'].forEach((k,n)=>b.add(ball(.0085,1),k,{at:[-.044+n*.022,.027,.022]}));b.add(torus(.017,.0052,6,14,4.2),glow('#ffe9a8',1.3),{at:[0,.1,-.02],rot:[0,0,2.7],kind:'glow'});break;
   case 2:for(let k=0;k<5;k++)b.add(cyl(.0062,.0062,.084,6),k%2?'#a06a42':wood,{at:[-.022,.006+k*.0105,.024],rot:[0,0,Math.PI/2]});b.add(box(.08,.053,.046,.003),'#95613d',{at:[-.022,.027,0]});roof(.066,.098,.034,.052,c,0,0);b.add(box(.016,.03,.004,.001),'#5b3a26',{at:[-.022,.015,.031]});tree(.055,-.012,1.55,'#3f7f5b',true);tree(.074,.032,1.05,'#4d9268',true);tree(-.08,.03,.95,'#3f7f5b',true);break;
   case 3:[[-.047,.056,'#f2a65e'],[0,.068,'#ef7f6a'],[.047,.05,'#f5c36b']].forEach(([x,h,k],n)=>{const X=Number(x),Y=Number(h);b.add(box(.044,Y,.054,.003),String(k),{at:[X,Y/2,0]});roof(.05,.06,.026,Y,n===1?tone(c,-.08).getStyle():c,X);win(X-.009,Y*.68,.028,.011);win(X+.009,Y*.68,.028,.011);b.add(box(.013,.024,.004,.001),'#6d4152',{at:[X,.012,.028]});});break;
   case 4:b.add(box(.088,.05,.05,.003),'#d8cfc0',{at:[0,.025,0]});for(const x of[-.05,.05])for(const z of[-.022,.022]){b.add(cyl(.015,.017,.074,8,.001),'#e6dece',{at:[x,.037,z]});b.add(cone(.02,.034,8),c,{at:[x,.091,z]});}b.add(box(.03,.09,.03,.002),'#e6dece',{at:[0,.045,-.012]});b.add(cone(.028,.036,4),c,{at:[0,.108,-.012],rot:[0,Math.PI/4,0]});for(let k=0;k<4;k++)b.add(box(.011,.01,.05,.001),'#d8cfc0',{at:[-.033+k*.022,.054,0]});b.add(box(.022,.03,.004,.002),'#5b3a26',{at:[0,.015,.026]});b.add(ball(.004,1),'#f4c24d',{at:[0,.129,-.012],kind:'metal'});break;
   default:b.add(box(.05,.12,.046,.005),c,{at:[-.018,.06,0],kind:'gloss'});for(let y=0;y<5;y++)for(let x=0;x<3;x++)win(-.033+x*.015,.026+y*.02,.0245,.009);b.add(box(.036,.072,.04,.004),tone(c,.14),{at:[.036,.036,.004],kind:'gloss'});for(let y=0;y<3;y++)win(.036,.02+y*.02,.0255,.01);b.add(blob(.016,1,.14,3,.7),'#ffffff',{at:[-.05,.108,.02]});b.add(blob(.02,1,.14,5,.66),'#ffffff',{at:[-.03,.102,.032]});b.add(blob(.014,1,.14,7,.7),'#ffffff',{at:[-.01,.108,.03]});b.add(cyl(.0015,.0015,.03,5),'#e8e4da',{at:[-.018,.134,0]});
  }
 }
 private own(i:number,owner?:string,color?:string,pop=false){const p=this.plots[i];if(p.owner===owner)return;p.owner=owner;p.edge.visible=!!owner;if(p.flag){const f=p.flag;p.flag=undefined;this.t.e.tween(200,t=>f.scale.setScalar(Math.max(.01,1-t)),{done:()=>f.removeFromParent()});}if(!owner||!color)return;
  p.edge.removeFromParent();p.edge=part(box((i%6?W:C)-.014,.016,.062,.006),color,{at:[0,.0195,C/2-.038],kind:'gloss'});p.g.add(p.edge);const f=new THREE.Group();f.add(model(b=>{b.add(cyl(.0032,.0038,.17,6),'#f4efe2',{at:[0,.085,0]});b.add(ball(.0065,1),'#f4c24d',{at:[0,.172,0],kind:'metal'});b.add(extrude([[0,0],[.058,.004],[.046,.02],[.058,.036],[0,.04]],.003,.001),color,{at:[.003,.124,0],kind:'gloss'});}));f.position.set(.072*(i%6?1:1.3),.016,-C/2-.02);f.children[0].scale.setScalar(1.35);p.g.add(f);p.flag=f;if(pop){f.scale.setScalar(.01);this.t.e.tween(520,t=>f.scale.setScalar(Math.max(.01,t)),{ease:ease.elastic});p.lift=.05;}}
 private setPot(n:number){if(n===this.potN)return;this.potN=n;clear(this.pot);const on=this.live?this.r.rules.freeParking:true;this.potSign.visible=on;if(!on)return;this.potSign.set(n?`Jackpot ${money(n)}`:'Jackpot');this.pot.add(model(b=>{b.add(cyl(.075,.055,.032,18,.004),'#a5653c',{at:[0,.016,0]});b.add(torus(.075,.006,5,20),'#e2b65f',{at:[0,.032,0],rot:[Math.PI/2,0,0],kind:'metal'});const r=rng(4),k=Math.min(70,Math.round(n/14));for(let i=0;i<k;i++){const a=r()*6.28,R=Math.sqrt(r())*.06*(1-i/k*.62);b.add(cyl(.016,.016,.004,10,.001),i%5?'#f4c24d':'#ffe08c',{at:[Math.cos(a)*R,.028+i/k*.052,Math.sin(a)*R],rot:[(r()-.5)*.8,0,(r()-.5)*.8],kind:'metal'});}}));}
 /** Standing room for a player's piece on a tile. */
 private stand(i:number,slot:number){const p=this.place(i),x=p.corner?.045+(slot%3-1)*.056:(slot%3-1)*.052,z=(p.corner?.06:.052)+(Math.floor(slot/3)%2)*.054-(Math.floor(slot/6))*.05,c=Math.cos(p.side),s=Math.sin(p.side);return new THREE.Vector3(p.x+x*c+z*s,TOP+.045,p.z-x*s+z*c);}
 private slot(id:string){return Math.max(0,this.r.players.findIndex(p=>p.id===id));}
 private person(id:string,y=.95){return this.t.stage.above(id)?.setY(y)??new THREE.Vector3(0,1,0);}
 private lot(i:number){return this.plots[i].at.clone().setY(TOP+.1);}
 // --- rules of the moment ---------------------------------------------------------
 private busy(){return this.r.busyUntil>this.t.net.now()||!!this.travelling;}
 private canRoll(){return this.live&&this.r?.phase==='playing'&&this.myTurn&&!this.r.rolled&&!this.busy()&&!this.deal&&!this.me?.bankrupt;}
 private choosing(){const r=this.r;return this.myTurn&&!!r.rolled&&!this.busy();}
 private landed(){return this.me?this.r.tiles[this.me.position]:undefined;}
 private rent(t:Tile){return Math.round(t.rent*this.r.rules.rentMultiplier);}
 private worth(p:PublicPlayer){return p.cash+this.r.tiles.filter(t=>t.owner===p.id).reduce((n,t)=>n+t.price,0);}
 // --- deeds ------------------------------------------------------------------------
 private press(i:number){
  if(this.deal){const o=this.r.tiles[i].owner,set=o===this.id?this.deal.give:o===this.deal.to?this.deal.want:undefined;if(!set){this.t.hud.toast(o?`${this.name(o)} is not part of this deal.`:'Nobody owns that yet.');return;}if(set.has(i))set.delete(i);else set.add(i);this.t.sfx.play('tile');this.paintDeal();return;}
  if(this.deed?.tile===i){this.shut(i);return;}this.closed=-1;this.open(i);
 }
 private shut(i=-1){this.deed?.pin.close();this.deed=undefined;this.closed=i;this.controls();}
 private open(i:number,force=false){
  const r=this.r,t=r.tiles[i],offer=this.choosing()&&this.me!.position===i&&t.type==='property'&&!t.owner,key=[i,t.owner,offer,this.me?.cash,this.myTurn,r.boardPot,this.deal?1:0].join('|');if(this.deed?.key===key&&!force)return;const again=this.deed?.tile===i;
  if(!again)this.deed?.pin.close();const pin=again?this.deed!.pin:new Pin(this.t,'deed',()=>this.plots[i].at.clone().setY(TOP+.2+this.plots[i].lift),{dy:22});this.deed={pin,tile:i,key};const n=pin.el,color=t.type==='property'?groups[Math.floor(i/3)]:{start:'#dd9a2e',rest:'#3f9ab8',tax:'#7e6bb0',event:'#d45c78'}[t.type as 'start']??'#888',owner=this.player(t.owner),mine=t.owner===this.id&&!!this.me;n.style.setProperty('--g',color);
  const rows=t.type==='property'?`<dl><dt>Price</dt><dd>${money(t.price)}</dd><dt>Rent</dt><dd>${money(this.rent(t))}</dd>${owner?`<dt>Owner</dt><dd class="owner-dot" style="--c:${owner.color}">${esc(this.name(owner.id))}</dd>`:''}</dl>`:`<p>${esc({start:`Collect ${money(r.rules.salary)} every time you pass.`,rest:r.rules.freeParking?`Land here and the jackpot is yours. ${r.boardPot?`${money(r.boardPot)} is waiting.`:'It is empty for now.'}`:'Put your feet up. Nothing happens here.',tax:`Pay $100.${r.rules.freeParking?' It goes into the jackpot.':''}`,event:'A street festival pays $150, or the roof needs $75 of repairs. Even odds.'}[t.type as 'start'])}</p>`;
  n.innerHTML=`<div class="deed-top"><strong>${esc(t.name)}</strong><span>${t.type==='property'?(offer?'For sale. You are standing on it.':owner?mine?'Yours':'Taken':'For sale'):t.type==='start'?'Payday':t.type==='rest'?'Rest stop':t.type==='tax'?'Taxes':'Good news or bad news'}</span></div><button class="x" aria-label="Close">${icon('close',16)}</button>${rows}`;n.querySelector<HTMLElement>('.x')!.onclick=()=>this.shut(i);
  const row=el('div','row'),pill=(label:string,tone:string,f:()=>void,off=false)=>{const b=el('button','pill small tone-'+tone,`<span>${esc(label)}</span>`);b.disabled=off;b.onclick=f;row.append(b);};
  if(offer){const short=t.price-(this.me!.cash);pill(short>0?`${money(short)} short`:`Buy ${money(t.price)}`,'good',()=>this.act('buy'),short>0);pill('Pass','plain',()=>this.act('endTurn'));}
  else if(mine)pill(this.myTurn?`Sell for ${money(Math.floor(t.price*.75))}`:'Sell on your turn','warm',()=>void this.t.hud.confirm(`Sell ${t.name}?`,`The bank pays ${money(Math.floor(t.price*.75))}, three quarters of the price.`,'Sell it','warm').then(y=>{if(y)this.act('sell',{tile:i});}),!this.myTurn);
  else if(owner&&this.canTrade(owner.id))pill(`Trade with ${owner.name}`,'plain',()=>this.startDeal(owner.id,i));
  if(row.children.length)n.append(row);if(!again)this.t.sfx.play('page',{gain:.6});
 }
 // --- trading ------------------------------------------------------------------------
 private canTrade(id:string){const r=this.r,p=this.player(id);return this.live&&r.phase==='playing'&&r.rules.allowTrading&&!!this.me&&!this.me.bankrupt&&!!p&&!p.bankrupt&&p.connected&&id!==this.id;}
 radial(id:string):RadialItem[]{const p=this.player(id);if(!p||id===this.id||!this.r.rules.allowTrading||!this.me)return[];return[{label:'Trade',icon:'trade',tone:'main',disabled:!this.canTrade(id),onClick:()=>this.startDeal(id)}];}
 private startDeal(to:string,want?:number){
  if(this.r.tradeOffers.some(t=>t.from===this.id&&t.to===to)){this.t.hud.toast(`${this.name(to)} is still looking at your last offer.`);return;}this.shut();const them=this.player(to)!,box=el('div','deal glass'),side=(title:string,max:number,key:'cash'|'ask')=>{const d=el('div','',`<h4>${esc(title)}</h4>`),list=el('div','deal-list');d.append(list,stepper({now:true,value:0,min:0,max:Math.max(0,max),step:25,format:n=>money(n),label:'cash',onChange:n=>{if(this.deal){this.deal[key]=n;this.controls();}}}));return{d,list};};
  const a=side('You give',this.me!.cash,'cash'),b=side(`${them.name} gives`,them.cash,'ask');box.append(a.d,el('i','',icon('trade',22)),b.d);this.deal={to,give:new Set(),want:new Set(want===undefined?[]:[want]),cash:0,ask:0,el:box,lists:[a.list,b.list]};this.camKey='deal';this.t.sfx.play('bloom');this.paintDeal();
 }
 private chip(i:number,click?:()=>void){const n=el(click?'button':'span','deal-chip',esc(this.r.tiles[i].name));n.style.setProperty('--g',groups[Math.floor(i/3)]);if(click)(n as HTMLElement).onclick=click;return n;}
 private paintDeal(){const d=this.deal;if(!d)return;([[d.give,'Tap your own tiles on the board'],[d.want,`Tap ${this.name(d.to)}’s tiles on the board`]] as const).forEach(([set,empty],k)=>{d.lists[k].replaceChildren(...(set.size?[...set].map(i=>this.chip(i,()=>{set.delete(i);this.paintDeal();})):[el('small','',esc(empty))]));});this.controls();}
 private endDeal(){this.deal=undefined;this.camKey='';this.controls();}
 private offer(){const d=this.deal;if(!d)return;this.act('tradeOffer',{target:d.to,giveCash:d.cash,wantCash:d.ask,giveTiles:[...d.give],wantTiles:[...d.want]});this.endDeal();}
 key(e:KeyboardEvent){if(e.key==='Escape'){if(this.deal){this.endDeal();return true;}if(this.deed){this.shut(this.deed.tile);return true;}return;}if(this.deed&&this.choosing()&&this.me?.position===this.deed.tile&&!this.r.tiles[this.deed.tile].owner){if(e.key==='b'){const t=this.landed();if(t&&t.price<=this.me.cash)this.act('buy');return true;}if(e.key==='Enter'&&!e.repeat){this.act('endTurn');return true;}}return this.dice.key(e);}
 /** Everything that sits above the action pills: dice, incoming offers, the deal being made. */
 private tray(){
  const r=this.r,inbox=this.me?r.tradeOffers.filter(t=>t.to===this.id):[],sent=this.me?r.tradeOffers.filter(t=>t.from===this.id):[],roll=this.canRoll()||this.dice.mode==='hold'||this.dice.mode==='wait'&&this.myTurn&&!r.rolled,o=this.deal?undefined:inbox[0],key=JSON.stringify([!!this.deal,o,inbox.length,sent.map(s=>s.id),roll,this.r.spectating]);
  if(key===this.trayKey)return;this.trayKey=key;const out:HTMLElement[]=[];
  if(this.deal)out.push(this.deal.el);
  else{
   if(o){const box=el('div','deal'),side=(title:string,list:number[],cash:number)=>{const d=el('div','',`<h4>${esc(title)}</h4>`),l=el('div','deal-list');l.append(...list.map(i=>this.chip(i)));if(cash){const c=el('span','deal-chip cash',money(cash));l.append(c);}if(!list.length&&!cash)l.append(el('small','','Nothing'));d.append(l);return d;};box.append(side('You give',o.wantTiles,o.wantCash),el('i','',icon('trade',22)),side('You get',o.giveTiles,o.giveCash));const row=el('div','row'),no=el('button','pill tone-plain','<span>Decline</span>'),yes=el('button','pill tone-good','<span>Accept</span>');no.onclick=()=>this.act('tradeReject',{offer:o.id});yes.onclick=()=>this.act('tradeAccept',{offer:o.id});row.append(no,yes);const head=el('div','offer-head',`${esc(this.name(o.from))} offers you a deal${inbox.length>1?` · ${inbox.length-1} more waiting`:''} <span class="left"></span>`);head.dataset.ends=String(o.expires);const card=el('div','offer-card glass');card.append(head,box,row);out.push(card);}
   if(sent.length){const s=el('div','sent');for(const t of sent){const c=el('span','glass',`${esc(this.name(t.to))} is thinking about your offer`),x=el('button','','Take it back');x.onclick=()=>this.act('tradeCancel',{offer:t.id});c.append(x);s.append(c);}out.push(s);}
   if(roll)out.push(this.dice.button);
  }
  this.trayEl.replaceChildren(...out);this.t.hud.tray(out.length?this.trayEl:undefined);
 }
 // --- state ----------------------------------------------------------------------------
 sync(r:View){
  if(!this.live)return;const {hud}=this.t;
  for(const p of r.players){let g=this.pieces.get(p.id);if(!g){g=piece(this.slot(p.id),p.color);g.rotation.y=.5;this.pieces.set(p.id,g);this.add(g);g.position.copy(this.stand(p.position,this.slot(p.id)));}
   if(p.id!==this.travelling){g.position.copy(this.stand(p.position,this.slot(p.id)));this.shown.set(p.id,p.cash);}
   if(p.bankrupt&&!this.out.has(p.id)){this.out.add(p.id);const y=g.position.y;this.t.e.tween(500,t=>{g!.rotation.z=t*1.5;g!.position.y=y+.012*t;},{ease:ease.bounce});if(!this.first){hud.banner(p.id===this.id?'You are out!':`${p.name} is out!`,{sub:'Their streets are for sale again',tone:'bad'});this.t.sfx.play('lose');void this.char(p.id)?.play('collapse');}}
  }
  for(const [id,g] of this.pieces)if(!r.players.some(p=>p.id===id)){g.removeFromParent();this.pieces.delete(id);}
  if(!this.travelling)for(const p of r.players)this.shown.set(p.id,p.cash);
  r.tiles.forEach((t,i)=>this.own(i,t.owner,this.player(t.owner)?.color,!this.first));if(!this.travelling)this.setPot(r.boardPot);
  if(this.first&&r.rolled&&r.rollDice)this.dice.rest(r.rollDice);this.first=false;
  if(this.deal&&!this.canTrade(this.deal.to))this.endDeal();if(this.deal){for(const i of this.deal.give)if(r.tiles[i].owner!==this.id)this.deal.give.delete(i);for(const i of this.deal.want)if(r.tiles[i].owner!==this.deal.to)this.deal.want.delete(i);this.paintDeal();}
  this.controls();
 }
 private turnKey='';
 private controls(){
  const r=this.r,{hud}=this.t;if(!this.live||!r)return;this.waited=this.busy();const key=r.round+':'+r.turn;if(key!==this.turnKey){this.turnKey=key;this.closed=-1;if(this.deed&&!this.deal){this.deed.pin.close();this.deed=undefined;}}
  // The tile you are standing on makes its own offer.
  const t=this.landed();if(this.choosing()&&!this.deal&&t?.type==='property'&&!t.owner&&this.closed!==this.me!.position&&(!this.deed||this.deed.tile===this.me!.position))this.open(this.me!.position);else if(this.deed)this.open(this.deed.tile);
  this.tray();const lit=this.lit();this.plots.forEach((p,i)=>{p.to=lit.has(i)?.045:0;});
  if(r.phase!=='playing')return;const cur=this.current,me=this.me,round=`Round ${Math.min(r.round,r.rules.roundLimit)} of ${r.rules.roundLimit}`,purse=me?`${money(this.shown.get(me.id)??me.cash)} · `:'',acts:ActionButton[]=[];
  if(this.deal){const d=this.deal,ok=d.cash+d.ask+d.give.size+d.want.size>0;hud.status({title:`A deal with ${this.name(d.to)}`,sub:'Tap tiles on the board to add them',tone:'warm'});hud.actions([{id:'nodeal',label:'Never mind',tone:'plain',onClick:()=>this.endDeal()},{id:'offer',label:'Offer it',icon:'trade',tone:'main',disabled:!ok,key:'Enter',onClick:()=>this.offer()}]);hud.hint();return;}
  if(me?.bankrupt){hud.status({title:'You are out of money',sub:`${this.name(cur?.id)} ${r.rolled?'is moving':'is rolling'} · ${round}`});hud.actions([]);hud.hint('Stay and watch how it ends');return;}
  if(!this.myTurn||!me){const there=cur?r.tiles[cur.position]:undefined;hud.status({title:!cur?'':this.travelling?`${cur.name} is on the move`:r.rolled?`${cur.name} is at ${there?.name}`:`${cur.name} is about to roll`,sub:purse+round});hud.actions([]);hud.hint(me&&r.rules.allowTrading&&!r.tradeOffers.length?'Click a player to trade, or a tile to see its deed':undefined);return;}
  if(this.canRoll()){hud.status({title:'Your turn',sub:purse+round,tone:'main'});hud.actions([]);hud.hint('Pick the dice up off the table and shake them');return;}
  if(!this.choosing()){hud.status({title:r.rolled&&r.lastRoll?`You rolled ${r.lastRoll}`:r.rolled?'On the move':'Your turn',sub:purse+round,tone:'main'});hud.actions([]);hud.hint();return;}
  const debt=me.cash<0,offering=this.deed?.tile===me.position&&t?.type==='property'&&!t.owner;hud.status({title:debt?`You owe ${money(-me.cash)}`:offering?`${t!.name} is for sale`:`You are at ${t?.name}`,sub:purse+round,tone:debt?'bad':'main'});
  if(!offering)acts.push(debt?{id:'end',label:'Give up',icon:'close',tone:'bad',onClick:()=>void hud.confirm('Leave the game?','You are in debt. Sell a street or make a trade first, or you are out.','I’m out').then(y=>{if(y)this.act('endTurn');})}:{id:'end',label:'End turn',icon:'end',tone:'main',key:'Enter',onClick:()=>this.act('endTurn')});
  hud.actions(acts);hud.hint(debt?'Click one of your tiles to sell it, or a player to trade':undefined);
 }
 /** Tiles raised right now, because a deal is about them. */
 private lit(){const s=new Set<number>();if(this.deal){this.deal.give.forEach(i=>s.add(i));this.deal.want.forEach(i=>s.add(i));}else{const o=this.me&&this.r.tradeOffers.find(t=>t.to===this.id);o?.giveTiles.forEach(i=>s.add(i));o?.wantTiles.forEach(i=>s.add(i));}if(this.deed)s.add(this.deed.tile);return s;}
 // --- what just happened -----------------------------------------------------------------
 event(e:GameEvent){
  const {sfx,fx,hud}=this.t,E=this.t.e,d=(e.data??{}) as any,id=e.actor!;
  if(e.kind==='roll'&&id)this.walk(id,d.dice??[1,1],Number(d.from),Number(d.steps));
  if(e.kind==='buy'&&id){const i=Number(d.tile),t=this.r.tiles[i];if(!t)return;coins(this.t,this.person(id),this.lot(i),8);cash(this.t,id===this.id,this.person(id,1.3),-t.price);E.after(560,()=>{sfx.play('cash');fx.confetti([this.plots[i].at.x,TOP+.2,this.plots[i].at.z],22);});if(id!==this.id)hud.say(id,`${t.name} is mine!`,{ms:1900});void this.char(id)?.play('cheer');this.deed?.pin.close();this.deed=undefined;this.closed=i;}
  if(e.kind==='sell'&&id){const i=Number(d.tile),t=this.r.tiles[i];if(!t)return;coins(this.t,this.lot(i),this.person(id),7);cash(this.t,id===this.id,this.person(id,1.3),Math.floor(t.price*.75));sfx.play('cash');void this.char(id)?.play('shrug');this.deed?.pin.close();this.deed=undefined;}
  if(e.kind==='tradeOffer'&&id){if(id!==this.id)hud.say(id,e.target===this.id?'How about this?':`A deal for ${this.name(e.target)}`,{ms:2200});void this.char(id)?.play('pushChips');sfx.play('page');}
  if(e.kind==='tradeAccept'&&id&&e.target){sfx.play('correct');hud.banner('Deal!',{sub:`${this.name(e.target)} and ${this.name(id)==='You'?'you':this.name(id)} shake on it`,tone:'good',ms:1600});coins(this.t,this.person(id),this.person(e.target),6);coins(this.t,this.person(e.target),this.person(id),6);void this.char(id)?.play('yes');void this.char(e.target)?.play('cheer');for(const i of (d.tiles??[]) as number[]){this.plots[i].lift=.11;fx.ring([this.plots[i].at.x,TOP+.06,this.plots[i].at.z],'#ffd37a',.24,600);}}
  if(e.kind==='tradeReject'&&id){if(id!==this.id)hud.say(id,'No thanks',{ms:1600});if(e.target===this.id)hud.toast(`${this.name(id)} turned the deal down.`);void this.char(id)?.play('no');}
  if(e.kind==='tradeCancel'&&id&&e.target===this.id)hud.toast(`${this.name(id)} took the offer back.`);
 }
 private walk(id:string,dice:number[],from:number,steps:number){
  const {sfx,fx,hud,stage}=this.t,E=this.t.e,r=this.r,g=this.pieces.get(id)??undefined,to=(from+steps)%24,slot=this.slot(id),potWas=Math.max(0,this.potN);if(!g)return;this.travelling=id;this.closed=-1;this.deed?.pin.close();this.deed=undefined;g.position.copy(this.stand(from,slot));
  this.dice.land(id,dice,{ms:880,done:()=>{fx.text(String(steps),[0,TOP+.24,.09],{size:.14,ms:1000});if(dice[0]===dice[1])sfx.play('correct',{gain:.5});}});stage.gazeAll(()=>g.position);
  const path=Array.from({length:steps},(_,k)=>this.stand((from+k+1)%24,slot)),bank=(who:string,n:number,text=true)=>{this.shown.set(who,(this.shown.get(who)??0)+n);if(text&&n)cash(this.t,who===this.id,this.person(who,1.3),n);replate(this.t,this,this.r);if(who===this.id)this.controls();};
  E.after(960,()=>hop(this.t,g,path,155,{lift:.09,turn:true,step:k=>{sfx.play('step',{gain:.5,rate:1+k*.025});const at=(from+k+1)%24,p=this.plots[at];p.lift=-.008;if(at===0){const s=this.r.rules.salary;sfx.play('cash');coins(this.t,this.plots[0].at.clone().setY(TOP+.2),this.person(id),6);bank(id,s);}},done:()=>{
   const t=this.r.tiles[to],p=this.r.players.find(p=>p.id===id);if(!p){this.travelling='';return;}const diff=p.cash-(this.shown.get(id)??p.cash);fx.ring([this.plots[to].at.x,TOP+.055,this.plots[to].at.z],groups[Math.floor(to/3)],.24,520);
   if(t.type==='property'&&t.owner&&t.owner!==id&&diff<0){const o=t.owner;if(o!==this.id)hud.say(o,'Rent, please',{ms:1800});coins(this.t,this.person(id),this.person(o),10,()=>bank(o,-diff));bank(id,diff);sfx.play('coin');void this.char(o)?.play('laugh');void this.char(id)?.play('facepalm');}
   else if(t.type==='tax'&&diff<0){coins(this.t,this.person(id),new THREE.Vector3(0,TOP+.09,-.165),8,()=>this.setPot(this.r.boardPot));bank(id,diff);sfx.play('wrong',{gain:.6});void this.char(id)?.play('shrug');}
   else if(t.type==='rest'&&diff>0){hud.banner('Jackpot!',{sub:`${this.name(id)} ${id===this.id?'take':'takes'} ${money(potWas)}`,tone:'warm'});sfx.play('win');coins(this.t,new THREE.Vector3(0,TOP+.09,-.165),this.person(id),12);this.setPot(0);bank(id,diff);void this.char(id)?.play('cheer');}
   else if(t.type==='event'&&diff){const good=diff>0;hud.banner(good?'Street festival!':'Roof repairs!',{sub:`${this.name(id)} ${good?(id===this.id?'collect ':'collects ')+money(diff):(id===this.id?'pay ':'pays ')+money(-diff)}`,tone:good?'good':'bad',ms:1700});sfx.play(good?'correct':'wrong');bank(id,diff);void this.char(id)?.play(good?'dance':'angry');}
   else if(diff)bank(id,diff);
   this.travelling='';stage.gazeAll(undefined);this.t.e.after(20,()=>{this.sync(this.r);replate(this.t,this,this.r);});}}));
 }
 gesture(from:string,kind:string,data:any){if(kind==='aim'&&data?.shake&&from!==this.id)this.dice.watch(from);}
 badge(p:PublicPlayer){return p.bankrupt?undefined:money(this.shown.get(p.id)??p.cash);}
 mark(p:PublicPlayer){return p.bankrupt?'out':undefined;}
 frame(dt:number,t:number){if(this.live)keepClear(this.t);
  const k=Math.min(1,dt*10);this.plots.forEach((p,i)=>{p.lift+=((p.to||(p.hover?.014:0))-p.lift)*k;p.g.position.y=p.at.y+p.lift;const m=p.glow.material as THREE.MeshBasicMaterial,want=p.to?.75+Math.sin(t*4)*.15:p.hover?.3:0;m.opacity+=(want-m.opacity)*k;p.glow.position.y=.002-p.lift*.9;if(p.flag)p.flag.children[0].rotation.y=Math.sin(t*2+i)*.22;
   if(this.live&&p.lift>.01)for(const [pid,g] of this.pieces)if(pid!==this.travelling&&this.player(pid)?.position===i)g.position.y=TOP+.045+p.lift;});
  if(!this.live||!this.r)return;if(this.waited&&!this.busy())this.controls();
  const cur=this.current,g=cur&&this.pieces.get(cur.id);if(g&&this.travelling!==cur.id&&this.r.phase==='playing'&&!cur.bankrupt){g.position.y=TOP+.045+Math.max(this.plots[cur.position].lift,0)+Math.abs(Math.sin(t*3.2))*.012;}
  const head=this.trayEl.querySelector<HTMLElement>('.offer-head');if(head){const n=Math.max(0,Math.ceil((Number(head.dataset.ends)-this.t.net.now())/1000)),s=head.querySelector('.left')!,text=n+' s left';if(s.textContent!==text)s.textContent=text;}
 }
 close(){if(this.live)letGo(this.t);this.deed?.pin.close();this.dice.close();this.t.hud.tray();super.close();}
}
