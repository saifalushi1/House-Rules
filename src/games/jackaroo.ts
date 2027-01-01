import * as THREE from 'three';
import {JACK_HOME,JACK_LEG,JACK_TRACK,jackBurnTarget,jackCell,jackControlled,jackHome,jackMoves,jackOptional,jackPartner,jackPath,jackPoint,jackSimulate,jackSquare,jackStuck,type JackMarble,type JackMove} from '../../shared/jackaroo';
import type {Card,GameEvent,PublicPlayer,View} from '../../shared/types';
import {CardMesh,CT,flat} from '../core/cards';
import {ball,box,canvas,clear,cyl,ease,extrude,Label,model,rng,scatter,tone,torus,type Place,type V3} from '../core/kit';
import {halo} from '../core/props';
import type {ActionButton,RadialItem,Shot,Spot} from './base';
import {hop} from './boardkit';
import {CardView,TOP} from './cardbase';
import {ringSpot} from '../core/stage';

let soft:THREE.Texture|undefined;
/** A soft light around something that can be used now; reads on any colour of wood. */
function shine(at:THREE.Vector3,color:string,size:number){soft??=canvas(128,128,c=>{const g=c.createRadialGradient(64,64,4,64,64,64);g.addColorStop(0,'rgba(255,255,255,.95)');g.addColorStop(.35,'rgba(255,255,255,.5)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,128,128);});soft.userData.shared=true;const s=new THREE.Sprite(new THREE.SpriteMaterial({map:soft,color,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false}));s.scale.setScalar(size);s.position.copy(at);s.position.y+=.012;s.raycast=()=>{};s.onBeforeRender=()=>{s.material.opacity=.42+.24*Math.sin(performance.now()/210);};return s;}
/** Metres per step of the shared board coordinates. */
const S=.086,DECK=TOP+.031,REST=DECK+.03,HOLE=.04,HALF=1.165;
/** Marbles have colours of their own: the players' softer ones would vanish against the wood. */
const boardYaw=-Math.atan2(jackSquare.x,jackSquare.z);
const demo=['#e8283c','#1689ff','#22b14c','#a53cf2'];
const eight=(half:number,cut:number):[number,number][]=>[[half-cut,-half],[half,cut-half],[half,half-cut],[half-cut,half],[cut-half,half],[-half,half-cut],[-half,cut-half],[cut-half,-half]];
const diamond=(r:number):[number,number][]=>[[0,-r],[r,0],[0,r],[-r,0]];
/** A flat frame lying on the board: one outline with another cut out of it. */
function frame(outer:[number,number][],inner:[number,number][],height:number,bevel=.002){const path=(p:[number,number][])=>p.map(q=>new THREE.Vector2(...q)),shape=new THREE.Shape(path(outer));shape.holes.push(new THREE.Path(path(inner)));const g=new THREE.ExtrudeGeometry(shape,{depth:height,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1});g.rotateX(-Math.PI/2);return g;}
interface Mark{key:string;at:THREE.Vector3;color:string;text?:string;small?:boolean;play:()=>void}
/**
 * Jackaroo on the traditional eight-sided board: a star of 76 holes, home lanes in its points, a square of marbles in front of every player.
 * Choose a card and the marbles it can move light up;
 * choose a marble and ghosts show every place it may land.
 */
export class JackarooView extends CardView{
 protected radius=1.32;
 private marbles=new Map<string,THREE.Group>();private paint=new THREE.Group();private tintKey='';private lights=new THREE.Group();private lightKey='';private pile:CardMesh[]=[];private deck=new THREE.Group();private deckN=-1;
 private moving=new Set<string>();private card?:Card;private marble?:string;private split?:number;private legal=new Map<string,JackMove[]>();private hover='';private spin=0;
 build(){
  super.build();if(this.live)this.offs.push(()=>this.t.hud.closeSheet('jack-burn'));if(this.live)document.querySelector('.hud-bottom')?.classList.add('beside');const wood='#ab8664',light='#dcb996',dark='#54301b',flatten:V3=[-Math.PI/2,0,0];
  const board=model(b=>{
   b.add(extrude(eight(HALF,.42),.02,.004),dark,{at:[0,TOP+.013,0],rot:flatten,jitter:.04});b.add(extrude(eight(1.112,.39),.004),wood,{at:[0,DECK-.002,0],rot:flatten,jitter:.02});
   b.add(frame(eight(HALF,.42),eight(1.105,.392),.02,.004),light,{at:[0,DECK-.002,0],jitter:.03});
   // Grain, so the big face is a piece of wood and not a sheet of colour.
   const q=rng(23);for(let i=0;i<44;i++){const x=(q()-.5)*1.5,z=(q()-.5)*2.05,len=.16+q()*.5;if(Math.abs(x)+len/2+Math.abs(z)>1.72||Math.abs(x)+len/2>1.06)continue;b.add(box(len,.0006,.0025+q()*.004),q()<.5?'#9f7a59':'#b7916f',{at:[x,DECK+.0003,z]});}
   b.add(extrude(eight(.385,.125),.003),'#7d5539',{at:[0,DECK,0],rot:flatten,jitter:.03});b.add(frame(eight(.41,.137),eight(.38,.123),.008,.003),light,{at:[0,DECK-.001,0]});
   // One arrowhead per side shows the way round.
   for(let i=0;i<4;i++)b.at({at:[0,0,0],rot:[0,i*Math.PI/2,0]},b=>{for(const x of[-.06,.06])b.add(extrude([[-.045,0],[.015,.036],[.002,0],[.015,-.036]],.004,.001),dark,{at:[x,DECK+.001,.735],rot:flatten});});
  });
  board.rotation.y=boardYaw;this.add(board);
  const spot=(pos:number)=>{
   const p=jackPoint({id:'',owner:'0',index:0,pos},['0','1','2','3']);
   return new THREE.Vector3(p.x,0,p.z).applyAxisAngle(new THREE.Vector3(0,1,0),boardYaw);
  },track:Place[]=Array.from({length:JACK_TRACK},(_,pos)=>{const p=spot(pos);return{at:[p.x*S,DECK+.0015,p.z*S]};});
  this.add(scatter(b=>{b.add(cyl(HOLE,HOLE,.004,20,.0006),'#4a2917');b.add(torus(HOLE+.0015,.0042,5,22),light,{at:[0,.002,0],rot:[Math.PI/2,0,0]});},track,{cast:false}));
  this.add(this.numbers(spot));
  const catcher=new THREE.Mesh(new THREE.CircleGeometry(1.3,40),new THREE.MeshBasicMaterial({visible:false}));catcher.rotation.x=-Math.PI/2;catcher.position.y=DECK-.002;catcher.userData.pick={enabled:()=>this.live&&this.can()&&(!!this.near||this.under().length>0),click:()=>this.tap(),cursor:'pointer'};this.add(catcher);
  this.add(this.paint,this.lights,this.deck);this.paintSeats();
  this.hand.onClick=c=>this.pick(c);this.hand.onDrop=c=>{const m=this.legal.get(c.id);this.card=c;this.marble=this.split=undefined;const one=this.only(m??[]);if(one&&!jackOptional(this.r.jackaroo!,one))this.play(one);else if(!m?.length&&!this.must())this.discard(c);else this.controls();};
  this.hand.dim=c=>this.live&&this.myTurn&&!this.busy()&&this.anyLegal()&&(this.must()||!!this.marble)&&!this.usable(c).length;
  if(!this.live){const spots=[[-1,-1,9,JACK_HOME+3],[-1,3,27,-1],[-1,14,JACK_HOME+2,JACK_HOME+3],[-1,-1,47,7]];spots.forEach((row,s)=>row.forEach((pos,i)=>this.piece(`d${s}:${i}`,demo[s]).position.copy(this.where(s,i,pos))));for(let i=0;i<5;i++)this.stack(this.lay({id:'x'+i,rank:[7,1,11,4,13][i],suit:(['♥','♠','♦','♣','♥'] as const)[i]}));this.setDeck(20);}
 }
 spot(i:number,n:number,_p:PublicPlayer):Spot|undefined{const k=this.ringIndex(i,n);return ringSpot(k,n,this.radius+(k||this.myIndex<0?.33:this.t.e.portrait?.92:.5));}
 /** Leans in on a prank for a moment, but never while its viewer is choosing a card or marble. */
 private scene?:Shot;
 shot():Shot{if(this.scene&&!this.card&&!this.marble)return this.scene;if(!this.t.e.portrait)return{pos:[0,4.2,2.35],look:[0,.72,.2],fov:45};const {x,z,k}=this.near??{x:0,z:.2,k:1};return{pos:[x,.72+3.8*k,z+1.5*k],look:[x,.72,z],fov:49};}
 /** On a tall screen the board is small, so the camera leans in on a chosen marble and the places it may go. */
 private near?:{x:number;z:number;k:number};
 private lean(at:THREE.Vector3[],least=.48){if(at.length<2){this.near=undefined;return;}const b=new THREE.Box3().setFromPoints(at),c=b.getCenter(new THREE.Vector3()),size=b.getSize(new THREE.Vector3()),k=Math.max(least,Math.max(size.x+.5,size.z*.8+.5)/2.2);this.near=k<.92?{x:c.x,z:c.z+.2*k,k}:undefined;}
 /** Playable marbles and landing spots under the pointer, nearest first: fingers are wider than marbles. */
 private under(){const {e}=this.t,p=e.pointerPx,reach=innerWidth<760?30:20,out:{d:number;at:THREE.Vector3;go:()=>void}[]=[],take=(at:THREE.Vector3,go:()=>void)=>{const s=e.screen(at),d=Math.hypot(s.x-p.x,s.y-p.y);if(d<reach)out.push({d,at,go});};
  for(const o of this.lights.children)if(o.userData.go)take(o.position,o.userData.go);for(const [id,g] of this.marbles)if(!this.moving.has(id)&&this.clickable(id))take(g.position,()=>this.touch(id));return out.sort((a,b)=>a.d-b.d);}
 /** When a finger covers two choices on a small screen, lean in on them first and let the next tap decide. */
 private tap(hit?:()=>void){const all=this.under(),two=all.filter(o=>o.d<all[0].d+14);if(!all.length){if(hit)hit();else this.near=undefined;return;}if(this.t.e.portrait&&innerWidth<760&&!this.near&&two.length>1){this.lean(two.map(o=>o.at.clone()),.3);this.t.sfx.play('tap');return;}all[0].go();}
 wide():Shot{return{pos:[0,3.95,1.9],look:[0,.7,.12],fov:41};}
 portrait():Shot{return{pos:[1.35,2.25,1.95],look:[.02,.68,.02],fov:36};}
 /** On a tall screen the names of the players left and right would lie on their marbles, so they stand behind the board. */
 plateAt(id:string){if(!this.live||!this.t.e.portrait)return undefined;const i=this.ids.indexOf(id),side=i<0?0:this.ringIndex(i,4);return side===1||side===3?new THREE.Vector3(side===1?1:-1,TOP+.05,-1.24):undefined;}
 private get ids(){return this.r?.players.map(p=>p.id)??[];}
 private get seat0(){return this.live&&this.myIndex>0?this.myIndex:0;}
 /** Where a marble with this board position sits in the world. */
 private where(seat:number,index:number,pos:number){const p=jackPoint({id:'',owner:String(seat),index,pos},['0','1','2','3']),a=boardYaw-this.seat0*Math.PI/2,x=p.x*S,z=p.z*S;return new THREE.Vector3(x*Math.cos(a)+z*Math.sin(a),REST,-x*Math.sin(a)+z*Math.cos(a));}
 private whereIs(m:JackMarble){return this.where(this.ids.indexOf(m.owner),m.index,m.pos);}
 private color(seat:number){return demo[seat]??demo[0];}
 pieceColor(p:PublicPlayer){return this.live?demo[this.ids.indexOf(p.id)]:undefined;}
 /** Restart the count at each start. Leave the approach and home lanes bare. */
 private numbers(spot:(pos:number)=>{x:number;z:number}){
  const size=2.72,px=2496,map=canvas(px,px,c=>{c.textAlign='center';c.textBaseline='middle';const write=(text:string,p:{x:number;z:number},color:string)=>{c.font=`700 ${text.length>1?39:43}px "Segoe UI",system-ui,sans-serif`;c.fillStyle=color;c.fillText(text,px/2+p.x*S/size*px,px/2+p.z*S/size*px+2);};
   for(let pos=0;pos<JACK_TRACK;pos++){const step=pos%JACK_LEG+1;if(step<=15)write(String(step),spot(pos),'#ffe6c2');}});
  const m=new THREE.Mesh(new THREE.PlaneGeometry(size,size),new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity:.92}));m.rotation.x=-Math.PI/2;m.position.y=DECK+.0042;m.renderOrder=1;m.raycast=()=>{};return m;
 }
 /** Lanes, start holes and waiting squares in the marbles' colours. */
 private paintSeats(){
  const key=String(this.seat0);if(key===this.tintKey)return;this.tintKey=key;clear(this.paint);const holes:Place[]=[],near=(pos:number)=>jackPoint({id:'',owner:'0',index:0,pos},['0','1','2','3']);
  this.paint.add(model(b=>{for(let s=0;s<4;s++){const c=this.color(s),deep=tone(c,-.2),start=near(0);b.at({at:[0,DECK,0],rot:[0,boardYaw+(s-this.seat0)*Math.PI/2,0]},b=>{
   for(let i=0;i<4;i++){const p=near(JACK_HOME+i);b.add(cyl(HOLE+.012,HOLE+.012,.004,22,.001),c,{at:[p.x*S,.0015,p.z*S],kind:'gloss'});b.add(cyl(HOLE-.001,HOLE-.001,.004,20,.0006),deep,{at:[p.x*S,.002,p.z*S]});}
   b.add(frame(diamond(.082),diamond(.061),.004),c,{at:[start.x*S,.001,start.z*S],kind:'gloss'});
   b.at({at:[jackSquare.x*S,0,jackSquare.z*S]},b=>{b.add(extrude(diamond(.146),.008),'#7a5238',{at:[0,.003,0],rot:[-Math.PI/2,0,0],jitter:.03});b.add(frame(diamond(.157),diamond(.143),.007),c,{at:[0,.001,0],kind:'gloss'});});});
   for(let i=0;i<4;i++){const p=this.where(s,i,-1);holes.push({at:[p.x,DECK+.0085,p.z]});}}},{cast:false}));
  this.paint.add(scatter(b=>{b.add(cyl(HOLE-.002,HOLE-.002,.004,18,.0006),'#3a2012');b.add(torus(HOLE-.001,.0036,4,20),'#d9a873',{at:[0,.002,0],rot:[Math.PI/2,0,0]});},holes,{cast:false}));
 }
 private piece(id:string,color:string){let g=this.marbles.get(id);if(g)return g;g=new THREE.Group();g.add(model(b=>{b.add(ball(.039,2),color,{kind:'gloss',jitter:.05,top:tone(color,.04)});b.add(torus(.0297,.0105,5,16),tone(color,.17),{rot:[.7,.5,0],scale:[1,1,.8],kind:'gloss'});}));const hit=new THREE.Mesh(new THREE.SphereGeometry(.056,8,6),new THREE.MeshBasicMaterial({visible:false}));g.add(hit);
  g.userData.pick={enabled:()=>this.live&&this.can()&&!this.moving.has(id)&&(this.clickable(id)),click:()=>this.tap(()=>this.touch(id)),hover:(on:boolean)=>{this.hover=on?id:this.hover===id?'':this.hover;}};this.marbles.set(id,g);this.add(g);return g;}
 // --- cards in the middle ------------------------------------------------------
 private lay(card?:Card){const c=new CardMesh(card);const i=this.pile.length,to=this.pileAt(i);c.position.set(...to.p);c.rotation.set(...(card?to.r:flat(i*.4,false)));this.add(c);return c;}
 private pileAt(i:number){const a=(i*2.399)%1-.5;return{p:[-.1+a*.035,DECK+.006+i*CT*1.2,.01+((i*1.7)%1-.5)*.035] as V3,r:flat(a*.6+(this.live?0:.5),true) as V3};}
 private stack(c:CardMesh){this.pile.push(c);if(this.pile.length>7){this.pile.shift()?.removeFromParent();this.pile.forEach((c,i)=>{c.position.y=DECK+.006+i*CT*1.2;});}}
 private setDeck(n:number){if(n===this.deckN)return;this.deckN=n;this.deck.clear();for(let i=0;i<Math.min(18,Math.ceil(n/2));i++){const c=new CardMesh();c.position.set(.13,DECK+.005+i*CT*1.3,.0);c.rotation.set(...flat(.12+Math.sin(i*7)*.03,false));this.deck.add(c);}}
 // --- choosing ------------------------------------------------------------------
 private busy(){return this.r.busyUntil>this.t.net.now()||this.isDealing();}
 private can(){const j=this.r?.jackaroo;return !!j&&this.r.phase==='playing'&&this.myTurn&&!this.busy()&&!j.burns[this.id];}
 private anyLegal(){return[...this.legal.values()].some(m=>m.length);}
 /** Moves a card still offers, given a marble chosen first. */
 private usable(c:Card){const m=this.legal.get(c.id)??[];return this.card||!this.marble?m:m.filter(x=>x.steps[0]?.marble===this.marble);}
 /** Something on the board has to be played; marbles that are home and burning to get out are only offers. */
 private must(){const j=this.r.jackaroo!;return[...this.legal.values()].some(l=>l.some(m=>!jackOptional(j,m)));}
 /** The one thing a card can do. Which waiting marble comes out makes no difference. */
 private only(m:JackMove[]){return m.length===1||m.length>1&&m.every(x=>x.kind==='enter'&&!x.burnout)?m[0]:undefined;}
 private get moves(){return this.card?this.legal.get(this.card.id)??[]:[];}
 private clickable(id:string){if(this.card)return this.moves.some(m=>m.steps.some((s,i)=>s.marble===id&&(i===0||this.split!==undefined))||m.target===id&&m.steps[0].marble===this.marble);return[...this.legal.values()].some(l=>l.some(m=>m.steps[0]?.marble===id));}
 private pick(c:Card){
  if(!this.can()){return;}const {hud,sfx}=this.t;sfx.play('card',{gain:.6});
  if(!this.anyLegal()){if(this.card?.id===c.id)return this.discard(c);this.card=c;this.controls();return;}
  const m=this.legal.get(c.id)??[];if(!m.length&&this.must()){hud.toast('That card cannot move anything right now.');return;}
  if(this.card?.id===c.id){const one=this.only(m);if(one)return this.play(one);this.card=this.marble=this.split=undefined;this.controls();return;}
  const keep=!this.card&&this.marble&&m.some(x=>x.steps[0]?.marble===this.marble)?this.marble:undefined;this.card=c;this.split=undefined;this.marble=keep;
  const from=[...new Set(m.filter(x=>x.steps.length).map(x=>x.steps[0].marble))];if(!this.marble&&from.length===1)this.marble=from[0];this.controls();
 }
 private touch(id:string){
  const {sfx}=this.t;sfx.play('clack',{gain:.5});if(!this.card){this.marble=this.marble===id?undefined:id;this.controls();return;}
  if(this.marble){const swap=this.moves.find(m=>m.kind==='swap'&&m.steps[0].marble===this.marble&&m.target===id);if(swap)return this.play(swap);
   if(this.split!==undefined){const m=this.moves.find(m=>m.steps.length===2&&m.steps[0].marble===this.marble&&m.steps[0].count===this.split&&m.steps[1].marble===id);if(m)return this.play(m);}
   if(this.marble===id){const only=this.moves.filter(m=>m.steps[0]?.marble===id);if(only.length===1)return this.play(only[0]);this.marble=this.split=undefined;this.controls();return;}}
  // A waiting marble has one place to go, so there is nothing left to ask.
  const out=this.moves.find(m=>m.kind==='enter'&&m.steps[0].marble===id);if(out)return this.play(out);
  this.marble=id;this.split=undefined;this.controls();
 }
 private play(m:JackMove,pick?:{target:string;slot:number}){const j=this.r.jackaroo!,card=this.card;if(!card||!this.can())return;
  if(m.kind==='burn'&&!pick)return this.chooseBurn(m,card);
  this.t.hud.closeSheet('jack-burn');
  this.sent=this.hand.take(card.id);this.act('jackarooPlay',{...pick,card:card.id,move:m.key,gameInstance:this.r.gameInstance,hand:j.handNumber});this.clearLights();}
 private discard(c:Card){if(!this.can())return;this.sent=this.hand.take(c.id);this.thrown=c;this.act('jackarooDiscard',{card:c.id,gameInstance:this.r.gameInstance,hand:this.r.jackaroo!.handNumber});}
 private sent?:{p:THREE.Vector3;q:THREE.Quaternion;s:number};private thrown?:Card;
 key(e:KeyboardEvent){if(e.key==='Escape'&&(this.card||this.marble)){if(this.split!==undefined)this.split=undefined;else if(this.marble&&this.card)this.marble=undefined;else this.card=this.marble=undefined;this.controls();return true;}const n=Number(e.key);if(n>=1&&n<=this.hand.cards.length&&this.can()){const c=this.hand.cards[n-1].mesh.card;if(c)this.pick(c);return true;}}
 /** The next player still holding cards, who a ten would burn. */
 private victim(){
  const r=this.r;
  return jackBurnTarget(r.players,this.id,r.rules.reverseTurns!==!!r.chaos?.reversed,r.chaos?.order,p=>p.handCount>0);
 }
 private chooseBurn(m:JackMove,card:Card){
  const target=this.victim(),{hud}=this.t;
  if(!target)return;
  const body=hud.sheet('jack-burn',{title:'Pick a card to burn',side:'center',sub:target.name+' loses the card you choose and skips this turn.'});
  if(!body)return;
  const row=document.createElement('div');
  row.className='jack-backs';body.append(row);
  for(let slot=0;slot<target.handCount;slot++){
   const button=document.createElement('button');
   button.type='button';button.setAttribute('aria-label','Burn face-down card '+(slot+1)+' of '+target.handCount);
   button.onclick=()=>{
    if(!hud.sheetOpen('jack-burn'))return;
    hud.closeSheet('jack-burn');
    if(!this.can()||this.card?.id!==card.id||this.victim()?.id!==target.id||this.victim()?.handCount!==target.handCount)return;
    this.play(m,{target:target.id,slot});
   };
   row.append(button);
  }
  row.querySelector('button')?.focus();
 }
 private burn(){return this.moves.find(m=>m.kind==='burn');}
 radial(id:string):RadialItem[]{const b=this.live&&this.can()?this.burn():undefined;return b&&this.victim()?.id===id?[{label:'Burn a card',icon:'bolt',tone:'bad',onClick:()=>this.play(b)}]:[];}
 // --- lights on the board --------------------------------------------------------
 private clearLights(){clear(this.lights);this.lightKey='';this.near=undefined;}
 private showLights(){
  const j=this.r?.jackaroo;if(!j||!this.can()||!this.anyLegal()){if(this.lightKey)this.clearLights();return;}
  const key=[this.card?.id,this.marble,this.split,j.handNumber,this.r.turn,this.r.pileCount].join('|');if(key===this.lightKey)return;this.clearLights();this.lightKey=key;const ids=this.ids,by=(id:string)=>j.marbles.find(m=>m.id===id)!,col=(m:JackMarble)=>this.color(ids.indexOf(m.owner));
  const wide=this.t.e.portrait?1.3:1,ring=(m:JackMarble,color:string,r0=.052)=>{const r=r0*wide,h=halo(r,color),p=this.whereIs(m);h.position.set(p.x,DECK+.012,p.z);this.lights.add(h,shine(p,color,r*4));};
  if(!this.card){if(this.marble)ring(by(this.marble),'#ffd37a',.058);return;}
  const moves=this.moves,marks:Mark[]=[],hit=new Set<string>(),after=(m:JackMove,id:string)=>jackSimulate(j,ids,this.r.rules,m,this.card!,this.id)!.marbles.find(x=>x.id===id)!;
  const threat=(m:JackMove)=>{for(const x of jackSimulate(j,ids,this.r.rules,m,this.card!,this.id)!.marbles)if(x.pos===-1&&by(x.id).pos!==-1)hit.add(x.id);};
  if(!this.marble){for(const id of new Set(moves.filter(m=>m.steps.length).map(m=>m.steps[0].marble)))ring(by(id),'#ffd37a');}
  else{
   const me=by(this.marble),mine=moves.filter(m=>m.steps[0]?.marble===this.marble);ring(me,'#ffffff',.056);
   for(const id of new Set(moves.filter(m=>m.steps.length&&m.steps[0].marble!==this.marble).map(m=>m.steps[0].marble)))if(this.split===undefined)ring(by(id),'#c69a4c',.044);
   if(this.split!==undefined){const pair=mine.filter(m=>m.steps.length===2&&m.steps[0].count===this.split);if(pair[0]){const a=after(pair[0],me.id);marks.push({key:'a',at:this.whereIs(a),color:col(me),text:String(this.split),small:true,play:()=>{this.split=undefined;this.controls();}});}for(const m of pair){const b=after(m,m.steps[1].marble);ring(by(b.id),'#ffd37a');threat(m);marks.push({key:m.key,at:this.whereIs(b),color:col(b),text:String(m.steps[1].count),play:()=>this.play(m)});}}
   else{const single=mine.filter(m=>m.steps.length===1);for(const m of single)if(m.kind==='swap')ring(by(m.target!),'#ff9d6b',.058);else{threat(m);const a=after(m,me.id),n=m.steps[0].count;marks.push({key:m.key,at:this.whereIs(a),color:col(me),text:m.kind==='enter'?'in':String(Math.abs(n)),play:()=>this.play(m)});}
    for(const n of new Set(mine.filter(m=>m.steps.length===2).map(m=>m.steps[0].count))){const m=mine.find(m=>m.steps.length===2&&m.steps[0].count===n)!,sim=jackSimulate(j,ids,this.r.rules,{...m,steps:[m.steps[0]]},this.card,this.id)!.marbles.find(x=>x.id===me.id)!;marks.push({key:'n'+n,at:this.whereIs(sim),color:col(me),text:String(n),small:true,play:()=>{this.split=n;const next=moves.filter(m=>m.steps.length===2&&m.steps[0].marble===this.marble&&m.steps[0].count===n);if(next.length===1&&single.length===0&&mine.length===1)this.play(next[0]);else this.controls();}});}}
  }
  for(const id of hit)ring(by(id),'#ff4a45',.056);
  if(this.marble&&!moves.some(m=>m.kind==='swap'))this.lean([this.whereIs(by(this.marble)),...marks.map(m=>m.at)]);
  marks.forEach((m,i)=>{const g=new THREE.Group(),s=m.small?.72:1,orb=new THREE.Mesh(new THREE.IcosahedronGeometry(.031*s,2),new THREE.MeshStandardMaterial({color:m.color,emissive:m.color,emissiveIntensity:.35,transparent:true,opacity:.8,flatShading:true,depthWrite:false})),h=halo(.052*s,'#ffffff'),l=new Label(m.text??'',{width:(m.text??'').length>1?.105:.08,height:.075,size:.056,weight:800,color:m.small?'#ffffff':'#1c2136',bg:m.small?'rgba(28,33,54,.88)':'rgba(255,255,255,.96)',radius:.0375,px:700}),touch=new THREE.Mesh(new THREE.SphereGeometry(.05*s,8,6),new THREE.MeshBasicMaterial({visible:false}));
   h.position.y=-.008;l.position.y=.082;l.material.depthTest=false;l.renderOrder=12;l.raycast=()=>{};g.add(orb,h,l,touch,shine(new THREE.Vector3(),'#ffffff',.27*s));g.position.copy(m.at);g.userData.label=l;g.userData.go=()=>{this.t.sfx.play('clack',{gain:.5});m.play();};g.userData.pick={click:()=>this.tap(g.userData.go),hover:(on:boolean)=>{g.userData.on=on;},cursor:'pointer'};g.scale.setScalar(.01);this.t.e.tween(260,t=>g.scale.setScalar(Math.max(.01,t)),{delay:i*22,ease:ease.back});this.lights.add(g);});
 }
 // --- state ---------------------------------------------------------------------
 sync(r:View){
  const j=r.jackaroo;if(!this.live||!j)return;if(!this.myTurn||r.phase!=='playing')this.t.hud.closeSheet('jack-burn');this.paintSeats();this.syncHands(r,{game:'jackaroo',from:new THREE.Vector3(.13,TOP+.08,0)});
  for(const m of j.marbles){const g=this.piece(m.id,this.color(this.ids.indexOf(m.owner)));if(!this.moving.has(m.id))g.position.copy(this.whereIs(m));}
  for(const [id,g] of this.marbles)if(!j.marbles.some(m=>m.id===id)){g.removeFromParent();this.marbles.delete(id);}
  this.setDeck(Math.max(0,52-r.pileCount-r.players.reduce((n,p)=>n+p.handCount,0)));if(!r.pileCount&&this.pile.length&&!this.isDealing()){this.pile.forEach(c=>c.removeFromParent());this.pile=[];}
  if(!this.stacked&&!this.isDealing()){this.stacked=true;for(let i=0;i<Math.min(6,r.pileCount);i++)this.stack(this.lay());}
  if(this.turnKey!==j.handNumber+':'+r.pileCount){this.t.hud.closeSheet('jack-burn');this.turnKey=j.handNumber+':'+r.pileCount;this.card=this.marble=this.split=undefined;}
  this.legal.clear();if(this.me&&!r.spectating&&this.myTurn)for(const c of r.hand){this.legal.set(c.id,jackMoves(j,this.ids,r.rules,this.id,c,!!this.victim()));}
  this.controls();
 }
 private stacked=false;private turnKey='';private waited=false;
 private controls(){
  const r=this.r,j=r.jackaroo,{hud}=this.t;if(!j)return;this.hand.selected.clear();if(this.card)this.hand.selected.add(this.card.id);const wait=this.busy();this.waited=wait;/* The waiting square is close to the cards, so they duck while a marble has to be chosen. */this.hand.lowered=this.scene&&!this.card?.6:!this.myTurn&&!wait?.3:this.card&&this.can()&&this.moves.some(m=>m.kind!=='burn')&&!this.only(this.moves)?.34:0;this.showLights();
  if(r.phase!=='playing')return;
  const cur=this.current,mine=this.myTurn,home=(p?:PublicPlayer)=>p?jackHome(j,p.id):0,i=this.myIndex<0?0:this.myIndex,us=home(r.players[i])+home(r.players[(i+2)%4]),them=home(r.players[(i+1)%4])+home(r.players[(i+3)%4]),score=this.me?`Home: us ${us} of 8 · them ${them} of 8`:`Home: ${us} of 8 · ${them} of 8`;
  const time={ends:wait?undefined:j.ends,total:r.rules.jackarooSeconds};
  if(!mine||!this.me){hud.status({title:j.burns[cur?.id??'']?`${this.name(cur?.id)} must burn a card`:`${this.name(cur?.id)} ${cur?.id===this.id?'are':'is'} thinking`,sub:score,...time,tone:'plain'});hud.actions([]);hud.hint();return;}
  if(j.burns[this.id]){hud.status({title:'A ten burned your turn',sub:'One of your cards goes too',tone:'bad'});hud.actions([]);hud.hint();return;}
  if(wait){hud.status({title:'Your turn',sub:score,tone:'main'});hud.actions([]);hud.hint();return;}
  const acts:ActionButton[]=[],any=this.anyLegal(),helping=jackControlled(j,this.ids,this.id)!==this.id,m=this.moves,burn=this.burn(),seven=this.split!==undefined,must=this.must(),one=this.only(m),out=m.find(x=>x.kind==='enter'),waited=j.stuck[this.id]??0,limit=r.rules.jackarooStuckRounds;
  if(!any){hud.status({title:'Nothing can move',sub:limit&&jackStuck(j,this.ids,this.id)&&waited<limit?`Throw a card away. ${limit-waited===1?'After this round':`After ${limit-waited} more rounds`} any card gets you out`:'Click a card to throw it away',...time,tone:'main'});if(this.card)acts.push({id:'discard',label:'Throw it away',icon:'trash',tone:'main',key:'Enter',onClick:()=>this.discard(this.card!)});hud.actions(acts);hud.hint();return;}
  if(burn)acts.push({id:'burn',label:`Burn ${this.victim()?.name??'next'}’s card`,icon:'bolt',tone:'bad',key:'b',onClick:()=>this.play(burn)});
  if(out)acts.push({id:'out',label:out.burnout?'Burn it, bring one out':'Bring a marble out',icon:out.burnout?'bolt':'play',tone:'main',key:'Enter',onClick:()=>this.play(out)});
  else if(one&&!burn)acts.push({id:'play',label:one.kind==='swap'?'Swap them':'Play it',icon:'play',tone:'main',key:'Enter',onClick:()=>this.play(one)});
  // An ace or king with one marble on the track: every choice is a button too.
  const walks=m.filter(x=>x.kind==='move');if(out&&walks.length&&walks.length<3&&new Set(walks.map(x=>x.steps[0].marble)).size===1)for(const w of walks)acts.push({id:'walk'+w.steps[0].count,label:`Move ${w.steps[0].count}`,icon:'play',onClick:()=>this.play(w)});
  if(this.card&&!must)acts.push({id:'discard',label:'Throw it away',icon:'trash',onClick:()=>this.discard(this.card!)});
  const swap=m.some(x=>x.kind==='swap'),title=!this.card?'Your turn':!this.marble?(out?.burnout?'Burn this card?':!m.length?'Throw it away?':m.every(x=>x.kind==='burn')?'Burn a card':out&&walks.length?'Bring one out, or move':out?'Bring a marble out':'Choose a marble'):seven?`Now ${7-this.split!} with another marble`:swap?'Swap with whom?':'Where to?';
  const partner=this.r.players.find(p=>p.id===jackPartner(this.ids,this.id))?.name,tip=!must&&!seven?([...this.legal.values()].some(l=>l.some(x=>x.burnout))?`${limit} rounds without a marble out: any card can bring one out`:'Your home marbles may stay. Move one, or throw a card away'):!this.card?(helping?`Move ${partner}’s marbles now`:this.marble?'Pick a card for that marble':'Pick a bright card'):one?'Click the card again to play it':swap&&this.marble?'Click a marble to swap with':this.card.rank===7&&this.marble&&!seven&&m.some(x=>x.steps.length===2)?'All 7, or split with another':seven?'Click a glowing spot':score;
  hud.status({title,sub:tip,...time,tone:'main'});hud.actions(acts);hud.hint();
 }
 event(e:GameEvent){
  const {sfx,fx,hud,stage}=this.t,E=this.t.e,d=(e.data??{}) as any,yaw=e.actor?this.yawOf(e.actor):0;
  if(e.kind==='jackarooDeal'){this.card=this.marble=this.split=undefined;this.deal(Number(d.count)||4,this.ids);}
  if(e.kind==='jackarooMove'&&e.actor){const card:Card={id:'t'+e.id,rank:d.rank,suit:d.suit},i=this.pile.length,to=this.pileAt(i),mine=e.actor===this.id;const c=this.throwFrom(e.actor,card,to.p,flat(yaw+(to.r[2]||0)*.2,true),{from:mine?this.sent:undefined,ms:360,done:()=>sfx.play('card')});this.stack(c);this.sent=undefined;void this.char(e.actor)?.play('placeCard');this.clearLights();this.travel(e.actor,d.rank,d.changed??[]);
   if(d.burned)E.after(300,()=>{sfx.play('fire');fx.burst(new THREE.Vector3(...to.p),{n:20,color:'#ff9a3c',speed:.45,up:1,size:.016,life:.7,gravity:-.6,glow:2.4});hud.say(e.actor!,'Burned it to get out!',{ms:1700});});
   if(!(d.changed??[]).length){const v=this.r.players.find(p=>this.r.jackaroo?.burns[p.id]);E.after(380,()=>{sfx.play('fire');hud.banner('Burned!',{sub:v?`${this.name(v.id)} ${v.id===this.id?'lose':'loses'} a card and the turn`:undefined,tone:'warm',ms:1400});if(v){const p=stage.above(v.id);if(p)fx.burst(this.fanPos(v.id),{n:22,color:'#ff9a3c',speed:.5,up:1.1,size:.018,life:.7,gravity:-.6,glow:2.4});void this.char(v.id)?.play('gasp');}});}}
  if(e.kind==='jackarooDiscard'&&e.actor){const i=this.pile.length,to=this.pileAt(i),card=e.actor===this.id?this.thrown:undefined,c=this.throwFrom(e.actor,card,to.p,card?to.r:flat(yaw,false),{from:e.actor===this.id?this.sent:undefined,ms:420,done:()=>sfx.play('card')});this.stack(c);this.sent=this.thrown=undefined;void this.char(e.actor)?.play('waveOff');hud.say(e.actor,/burn/i.test(d.text)&&/forced/i.test(d.text)?'Burned!':'Nothing moves',{ms:1500});}
 }
 /** Walk every changed marble through the cells it crossed, knocking others flying on the way. */
 private travel(actor:string,rank:number,changed:{id:string;owner:string;index:number;from:number;to:number}[]){
  const {sfx,fx,hud}=this.t,E=this.t.e,ids=this.ids,seat=(o:string)=>ids.indexOf(o),lost=changed.filter(c=>c.to===-1),movers=changed.filter(c=>c.to!==-1),cell=(owner:string,pos:number)=>jackCell({owner,pos},ids),gone=new Set<string>();
  for(const c of changed)this.moving.add(c.id);const free=(id:string)=>{this.moving.delete(id);const m=this.r?.jackaroo?.marbles.find(m=>m.id===id),g=this.marbles.get(id);if(m&&g)g.position.copy(this.whereIs(m));};
  const knock=(c:typeof changed[number])=>{if(gone.has(c.id))return;gone.add(c.id);const g=this.marbles.get(c.id);if(!g)return free(c.id);const from=g.position.clone(),to=this.where(seat(c.owner),c.index,-1);sfx.play('clack');sfx.play('hit',{gain:.45});E.shake(.05);fx.burst(from,{n:16,color:this.color(seat(c.owner)),speed:.8,up:1.1,size:.014,life:.6,glow:1.8});fx.ring([from.x,DECK+.02,from.z],'#ff8d7a',.22,420);
   E.tween(760,t=>{g.position.lerpVectors(from,to,ease.out(t));g.position.y=REST+Math.sin(t*Math.PI)*.62;g.rotation.x=t*17;g.rotation.z=t*11;},{ease:ease.linear,done:()=>{g.rotation.set(0,0,0);sfx.play('clack',{gain:.6});fx.puff([to.x,DECK+.02,to.z],'#e8d3ad',6);free(c.id);}});
   if(c.owner!==actor){void this.char(c.owner)?.play(Math.random()<.5?'facepalm':'angry');this.char(c.owner)?.express(-1,-.6,3);if(seat(c.owner)%2!==seat(actor)%2){void this.char(actor)?.play('laugh');hud.say(actor,lost.length>1?'Clean sweep!':'Back you go!',{ms:1700});}}};
  if(rank===11&&movers.length===2){const own=jackControlled(this.r.jackaroo!,ids,actor),victim=movers.find(c=>c.owner!==own);if(victim)E.after(1100,()=>void this.prank(actor,victim.owner));const [a,b]=movers.map(c=>({c,g:this.marbles.get(c.id)!}));E.after(330,()=>{sfx.play('whoosh');for(const [x,y,s] of[[a,b,1],[b,a,-1]] as const){const from=x.g.position.clone(),to=this.where(seat(x.c.owner),x.c.index,x.c.to),side=new THREE.Vector3(to.z-from.z,0,from.x-to.x).normalize().multiplyScalar(.16*s);E.tween(780,t=>{x.g.position.lerpVectors(from,to,t);x.g.position.y=REST+Math.sin(t*Math.PI)*.3;x.g.position.addScaledVector(side,Math.sin(t*Math.PI));},{done:()=>{sfx.play('clack');fx.ring([to.x,DECK+.02,to.z],'#ffd37a',.2,380);free(x.c.id);}});void y;}});return;}
  let delay=300;for(const c of movers){const g=this.marbles.get(c.id);if(!g){this.moving.delete(c.id);continue;}
   if(c.from===-1){const to=this.where(seat(c.owner),c.index,c.to),from=g.position.clone();E.after(delay,()=>{sfx.play('pop',{gain:.6});E.tween(520,t=>{g.position.lerpVectors(from,to,t);g.position.y=REST+Math.sin(t*Math.PI)*.26;},{ease:ease.inOut,done:()=>{sfx.play('clack');fx.ring([to.x,DECK+.02,to.z],this.color(seat(c.owner)),.24,460);for(const x of lost)if(cell(x.owner,x.from)===cell(c.owner,c.to))knock(x);lost.forEach(knock);free(c.id);}});});delay+=540;continue;}
   const back=rank===4,steps=jackPath(c.from,c.to,back),n=steps.length,path=steps.map(p=>this.where(seat(c.owner),c.index,p)),per=Math.max(80,Math.min(190,980/Math.max(1,n)));
   E.after(delay,()=>{hop(this.t,g,path,per,{lift:.055,step:k=>{sfx.play('clack',{gain:.32,rate:1+k*.03});if(rank===13){const p=path[k];fx.burst([p.x,REST,p.z],{n:5,color:'#ffcf5e',speed:.35,up:.5,size:.012,life:.5,glow:2.6});}for(const x of lost)if(cell(x.owner,x.from)===cell(c.owner,steps[k])&&(rank===13||k===n-1))knock(x);},done:()=>{free(c.id);if(c.to>=JACK_HOME&&c.from<JACK_HOME){sfx.play('correct');const p=path[path.length-1];fx.burst(p,{n:26,color:this.color(seat(c.owner)),speed:.7,up:1.3,size:.014,life:.9,glow:2.2});const all=this.r?.jackaroo&&jackHome(this.r.jackaroo,c.owner)===4;if(all)hud.banner('All home!',{sub:`${this.name(c.owner)} can now help ${this.name(jackPartner(ids,c.owner))}`,tone:'good',ms:1800});void this.char(c.owner)?.play('cheer');}}});});delay+=per*n+60;}
  E.after(delay+60,()=>lost.forEach(knock));
 }
 /** A jack is a theft: the thief strolls over, cuffs the victim round the back of the head and shows off the loot. */
 private prank(actor:string,target:string){
  const {stage,sfx,fx,hud}=this.t,E=this.t.e,pause=(ms:number)=>new Promise<void>(done=>E.after(ms,()=>done()));let view:Shot|undefined;
  return stage.visit(actor,target,async(thief,victim)=>{
   const v=victim.position,g=thief.position,far=Math.hypot(v.x,v.z)||1,ox=v.x/far,oz=v.z/far,s=(g.x-v.x)*oz-(g.z-v.z)*ox>0?-1:1,wide=this.t.e.portrait?1.35:1;
   this.scene=view={pos:[v.x-ox*1.25*wide+oz*1.25*s*wide,1.95,v.z-oz*1.25*wide-ox*1.25*s*wide],look:[v.x-oz*.16*s,1.02,v.z+ox*.16*s],fov:this.t.e.portrait?52:42};this.controls();await pause(380);
   const back=()=>thief.reach(victim.head.localToWorld(new THREE.Vector3(0,.2,-.17)));
   sfx.play('whoosh',{gain:.5});void thief.play((t,p)=>{const at=back(),up:V3=[at[0]-.3,at[1]+.16,at[2]-.16],m=(a:V3,b:V3,k:number):V3=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k];p.r=t<.34?m(p.r,up,ease.inOut(t/.34)):t<.46?m(up,at,(t-.34)/.12):m(at,p.r,Math.min(1,(t-.5<0?0:t-.5)/.35));p.rc=.05;p.body=[p.body[0]+(t>.34&&t<.6?.14:0),p.body[1]+(t<.34?-.25:.2),p.body[2]];p.smile=.9;p.brow=-.3;p.k=36;return t>=.85;});
   await pause(450);void victim.play('hit');sfx.play('punch',{gain:.7});E.shake(.04);fx.burst(victim.head.getWorldPosition(new THREE.Vector3()).setY(victim.top(new THREE.Vector3()).y-.2),{n:16,color:['#ffd66b','#ffffff'],speed:1.2,up:.8,size:.016,life:.5,glow:1.8});
   await pause(420);const loot=model(b=>b.add(ball(.034,2),this.color(this.ids.indexOf(target)),{kind:'gloss'}));thief.hold(loot,'r',[0,-.1,.02]);hud.say(actor,'Yoink!',{ms:1600});sfx.play('pop',{gain:.6});void victim.play(Math.random()<.5?'facepalm':'angry');victim.express(-1,-.6,2.5);
   await thief.play((t,p)=>{const k=Math.min(1,t/.2,Math.max(0,(1.5-t)/.25));p.r=[p.r[0]+(-.2-p.r[0])*k,p.r[1]+(1.36+Math.abs(Math.sin(t*9))*.05-p.r[1])*k,p.r[2]+(.12-p.r[2])*k];p.rc=.8;p.smile=1;p.open=.45*k;p.head=[p.head[0]-.12*k,p.head[1],p.head[2]+.08*k];p.k=24;return t>=1.5;});
   loot.removeFromParent();
  }).finally(()=>{if(view&&this.scene===view){this.scene=undefined;if(this.r)this.controls();}});
 }
 badge(p:PublicPlayer){const j=this.r.jackaroo;return j?`${jackHome(j,p.id)}/4 home`:undefined;}
 mark(p:PublicPlayer){if(!this.me||p.id===this.id)return undefined;return jackPartner(this.ids,this.id)===p.id?'partner':undefined;}
 frame(_dt:number,t:number){
  this.t.hud.root.classList.toggle('lean',this.live&&!!(this.near||this.scene&&!this.card));const q=this.t.e.camera.quaternion;for(const o of this.lights.children){const l=o.userData.label as Label|undefined;if(l){l.quaternion.copy(q);const s=o.userData.on?1.28:1;if(o.scale.x>.9)o.scale.setScalar(o.scale.x+(s-o.scale.x)*.2);}}
  if(!this.live){this.spin+=.002;return;}if(!this.r?.jackaroo)return;
  // The board wakes up the moment the previous move has finished.
  if(this.waited&&!this.busy())this.controls();
  const lit=this.can()?new Set(this.card?this.moves.flatMap(m=>m.steps.slice(0,1).map(s=>s.marble)):[]):new Set<string>();
  for(const [id,g] of this.marbles){if(this.moving.has(id))continue;const up=(id===this.marble?.024+Math.sin(t*5)*.007:0)+(this.hover===id?.012:0)+(lit.has(id)&&!this.marble?Math.max(0,Math.sin(t*4+g.position.x*3))*.012:0);g.position.y+=(REST+up-g.position.y)*.25;}
 }
 close(){this.t.hud.root.classList.remove('lean');document.querySelector('.hud-bottom')?.classList.remove('beside');this.pile.forEach(c=>c.removeFromParent());super.close();}
}
