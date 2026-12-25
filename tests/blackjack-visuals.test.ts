import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as THREE from 'three';
import {BlackjackVisuals} from '../src/blackjack-visuals.js';
import type {GameScene} from '../src/scene.js';
import {act,makeRoom,player,start,view} from '../server/engine.js';
import {blackjackMotion} from '../shared/club.js';

test('the dealer releases one card at a time from the shoe to the player and dealer in order',t=>{
 t.mock.timers.enable({apis:['Date'],now:10000});
 const r=makeRoom('DEAL','p0');
 r.players.push(player('p0','Player',0));
 r.rules.game='blackjack';
 start(r);
 act(r,'p0',{type:'bjBet',bet:20});

 const mesh=(geometry:THREE.BufferGeometry,color:THREE.ColorRepresentation,x=0,y=0,z=0)=>{
  const m=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color}));
  m.position.set(x,y,z);
  return m;
 };
 const scene={game:'blackjack',mesh,label:()=>new THREE.Group(),seatAngle:()=>0,clear:(g:THREE.Group)=>g.clear()} as unknown as GameScene;
 const visuals=new BlackjackVisuals(scene,c=>{
  const card=mesh(new THREE.BoxGeometry(.3,.016,.44),c?'white':'blue');
  card.userData.hidden=c===null;
  return card;
 });
 visuals.update(view(r,'p0'));
 const [dealer,current]=visuals.group.children;
 const cards=current.children;
 assert.equal(cards.length,4);
 assert.equal(cards[1].userData.hidden,true);
 assert.equal(cards.filter(c=>c.visible).length,0);
 visuals.frame();
 const first=cards[2];
 assert.deepEqual(cards.map(c=>c.visible),[false,false,true,false]);
 assert.deepEqual(first.position.toArray(),[.46,1.04,-1.73]);
 t.mock.timers.tick(blackjackMotion.interval);
 visuals.frame();
 assert.deepEqual(cards.map(c=>c.visible),[true,false,true,false]);
 assert.ok(first.position.z>-1.73);
 t.mock.timers.tick(3*blackjackMotion.interval+blackjackMotion.slide);
 visuals.frame();
 assert.ok(cards.every(c=>c.visible));
 assert.ok(Math.abs(first.position.z-1.49)<1e-9);
 assert.ok(dealer.children.every(part=>part.position.toArray().every(Number.isFinite)));
});
