import * as THREE from 'three';
import type {GameEvent,PublicPlayer,View} from '../../shared/types';
import type {Engine,Shot} from '../core/engine';
import type {Fx} from '../core/fx';
import type {Stage,Spot} from '../core/stage';
import {ringSpot} from '../core/stage';
import type {ActionButton,Hud,RadialItem} from '../ui/hud';
import type {Net} from '../net';
import type {Sfx} from '../audio/sfx';
import type {World} from '../world/base';
import {dispose} from '../core/kit';

/** Everything a game needs from the rest of the app. */
export interface Table{e:Engine;fx:Fx;hud:Hud;sfx:Sfx;net:Net;stage:Stage;world:World}
/**
 * One game on the table. `build` makes the set (also used as the lobby preview),
 * `sync` reconciles it with server state, `event` plays what just happened.
 * Games never decide outcomes; they turn state into things you can touch.
 */
export abstract class GameView{
 group=new THREE.Group();protected offs:(()=>void)[]=[];/** False while only the lobby preview is showing. */live=false;
 constructor(protected t:Table){}
 protected add(...o:THREE.Object3D[]){this.group.add(...o);return o[0];}
 protected get r():View{return this.t.net.room!;}
 protected get id(){return this.t.net.id;}
 /** The seated local player; undefined for spectators. */
 protected get me():PublicPlayer|undefined{return this.r?.players.find(p=>p.id===this.id);}
 protected get myIndex(){return this.r?.players.findIndex(p=>p.id===this.id)??-1;}
 protected get current():PublicPlayer|undefined{return this.r?.players[this.r.turn];}
 protected get myTurn(){return !!this.me&&this.current?.id===this.id;}
 protected name(id?:string){return id===this.id?'You':this.r?.players.find(p=>p.id===id)?.name??'Someone';}
 protected player(id?:string){return this.r?.players.find(p=>p.id===id);}
 /** Send a game action. */
 protected act(type:string,data:Record<string,unknown>={}){this.t.net.send({type,...data});}
 private queued='';
 /** Like `act`, but a click during someone's animation counts as soon as the table is ready instead of being refused. */
 protected actSoon(type:string,data:Record<string,unknown>={}){const wait=this.r.busyUntil-this.t.net.now(),key=type+JSON.stringify(data);if(wait<=0){this.act(type,data);return;}if(this.queued===key)return;this.queued=key;this.t.e.after(wait+60,()=>{this.queued='';if(this.r.phase==='playing'&&this.myTurn)this.act(type,data);});}
 protected char(id?:string){return this.t.stage.char(id);}
 /** Rotation that puts the local player on the near side of a ring. */
 protected ringIndex(i:number,n:number){const m=this.myIndex<0?0:this.myIndex;return(i-m+n)%n;}
 spot(i:number,n:number,_p:PublicPlayer):Spot|undefined{return ringSpot(this.ringIndex(i,n),n,1.42);}
 /** The seat camera. */
 shot():Shot{return{pos:[0,2.35,3.35],look:[0,.72,-.12],fov:40};}
 /** The whole-table camera. */
 wide():Shot{return{pos:[0,4.1,4.3],look:[0,.55,0],fov:40};}
 /** The photo of this set used on the game shelf. */
 portrait():Shot{return{pos:[1.7,2.35,2.9],look:[0,.62,0],fov:32};}
 /** Milliseconds the last move still needs on screen before the winners are called up. */
 winding(){return 0;}
 abstract build():void;
 sync(_r:View,_before?:View){}
 event(_e:GameEvent){}
 frame(_dt:number,_t:number){}
 gesture(_from:string,_kind:string,_data:any){}
 /** Short text on a player's nameplate. */
 badge(_p:PublicPlayer):string|undefined{return undefined;}
 /** Change this to forget the player's own camera orbit when the shot changes meaning. */
 camKey='';
 /** Whose nameplate glows. */
 isTurn(p:PublicPlayer){return this.current?.id===p.id;}
 /** Where a nameplate goes when the spot above the head is in the way. */
 plateAt(_id:string):THREE.Vector3|undefined{return undefined;}
 /** The colour a player has in this game, when it differs from their own. */
 pieceColor(_p:PublicPlayer):string|undefined{return undefined;}
 /** Small label beside a name, e.g. a team. */
 mark(_p:PublicPlayer):string|undefined{return undefined;}
 /** Extra lobby buttons, for games that need a choice before starting. */
 lobby():ActionButton[]{return[];}
 /** Extra choices when clicking a player. */
 radial(_id:string):RadialItem[]{return[];}
 key(_e:KeyboardEvent):boolean|void{}
 protected every(f:(dt:number,t:number)=>void){this.offs.push(this.t.e.onFrame(f));}
 close(){this.offs.forEach(f=>f());this.offs=[];this.t.e.raw=undefined;dispose(this.group);}
}
export type {ActionButton,Shot,Spot,RadialItem};
