import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import * as THREE from 'three';
import {backgrounds} from '../shared/expansion.js';
import {defaults,games,type Game} from '../shared/types.js';

// Only geometry matters here, so everything that draws, sounds or talks to the network is a silent stand-in.
const mute:unknown=new Proxy(()=>mute,{get:(_t,k)=>k==='measureText'?()=>({width:10}):k===Symbol.toPrimitive?()=>0:k===Symbol.iterator?function*(){}:k==='then'?undefined:k==='getImageData'?(_x:number,_y:number,w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):mute,set:()=>true,apply:()=>mute});
const node=():Record<string,unknown>=>({width:1,height:1,style:{setProperty(){}},dataset:{},classList:{add(){},remove(){},toggle(){},contains:()=>false},getContext:()=>mute,addEventListener(){},append(){},replaceChildren(){},remove(){},querySelector:()=>null,querySelectorAll:()=>[],setAttribute(){}});
Object.assign(globalThis,{document:{createElement:node,createElementNS:node,body:node(),addEventListener(){}},localStorage:{getItem:()=>null,setItem(){}},addEventListener(){},removeEventListener(){}});
Object.assign(globalThis,{window:globalThis});
// Styles mean nothing outside a browser.
registerHooks({load:(url,context,next)=>url.endsWith('.css')?{format:'module',source:'',shortCircuit:true}:next(url,context)});
const {makeWorld}=await import('../src/world/index');
const {makeGame}=await import('../src/games/index');
const engine={scene:new THREE.Scene(),time:0,portrait:false,rand:Math.random,after:()=>()=>{},tween:()=>({}),every:()=>()=>{},onFrame:()=>()=>{},el:{clientWidth:1440,clientHeight:900},renderer:{domElement:node()},camera:new THREE.PerspectiveCamera(),bloom:{},grade:{uniforms:{}}} as never;
/** One invalid corner is enough to blank the picture on some graphics cards. */
function sound(root:THREE.Object3D,what:string){let seen=0;root.traverse(o=>{const p=(o as THREE.Mesh).geometry?.attributes?.position;if(!p)return;seen++;for(let i=0;i<p.array.length;i++)if(!Number.isFinite(p.array[i]))assert.fail(`${what}: a ${o.type} has an invalid corner at ${i} of ${p.array.length}`);});assert.ok(seen>3,`${what} built only ${seen} shapes`);}

for(const key of Object.keys(backgrounds) as (keyof typeof backgrounds)[])test(key+' has only valid shapes',()=>{const w=makeWorld(key,engine);w.build();sound(w,key);});
const looks:[Game,Partial<typeof defaults>][]=[...(Object.keys(games) as Game[]).map(g=>[g,{}] as [Game,object]),['cards',{cardLayout:'solitaire'}],['pool',{poolVariant:'nine'}],['pool',{poolVariant:'cutthroat'}],['rpg',{rpgMap:'ruins'}],['rpg',{rpgMap:'cavern'}],['deepPicks',{deepMode:'puffer'}],['beerpong',{pongCups:10}]];
const room=makeWorld('garage',engine);
for(const [g,x] of looks)test(`${games[g].name} ${Object.values(x).join(' ')} has only valid shapes`,()=>{const v=makeGame({e:engine,stage:mute,hud:mute,sfx:mute,fx:mute,net:mute,chat:mute,world:room} as never,{...defaults,game:g,...x});v.build();sound(v.group,g);});
