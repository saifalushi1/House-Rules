import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {backgrounds} from '../shared/expansion.js';

// Worlds paint a few signs on canvas; a silent stand-in is enough to build their geometry.
const ink:unknown=new Proxy(()=>ink,{get:(_t,k)=>k==='measureText'?()=>({width:10}):k===Symbol.toPrimitive?()=>0:k==='getImageData'?(_x:number,_y:number,w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):ink,set:()=>true,apply:()=>ink});
Object.assign(globalThis,{document:{createElement:()=>({width:1,height:1,style:{},getContext:()=>ink,addEventListener(){}}),createElementNS:()=>({style:{}})}});
const {makeWorld}=await import('../src/world/index');
const engine={scene:new THREE.Scene(),time:0,portrait:false,rand:Math.random,after:()=>()=>{},tween:()=>({}),every:()=>()=>{},fx:new Proxy({},{get:()=>()=>{}}),renderer:{},camera:new THREE.PerspectiveCamera(),bloom:{},grade:{uniforms:{}}} as never;

for(const key of Object.keys(backgrounds) as (keyof typeof backgrounds)[])test(key+' builds, stays alive for a minute and keeps residents out of the players’ way',()=>{
 const world=makeWorld(key,engine);world.build();
 let meshes=0;world.traverse(o=>{if((o as THREE.Mesh).isMesh)meshes++;});
 assert.ok(meshes>8,`${key} has only ${meshes} meshes`);
 const start=snapshot(world);
 for(let i=0,t=0;i<600;i++,t+=.1){world.frame(.1,t);
  if(i%20===0){world.updateMatrixWorld(true);world.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),`${key}: ${o.name||o.type} lost its place at ${t.toFixed(1)}s`));
   for(const c of world.folk){const p=c.getWorldPosition(new THREE.Vector3());assert.ok(Math.hypot(p.x,p.z)>2.6||p.y>2.5,`${key}: a resident stands in the game at ${t.toFixed(1)}s`);}}}
 assert.ok(snapshot(world).some((v,i)=>Math.abs(v-(start[i]??0))>1e-3),key+' is frozen');
});
function snapshot(w:THREE.Object3D){w.updateMatrixWorld(true);const out:number[]=[];w.traverse(o=>out.push(o.matrixWorld.elements[12],o.matrixWorld.elements[13],o.matrixWorld.elements[0]));return out;}
