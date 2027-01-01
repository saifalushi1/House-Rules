import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {WebSocket} from 'ws';
import {act,makeRoom,player,start,tick,view} from '../server/engine.js';
import {addSpectator} from '../server/spectators.js';
import {defaults} from '../shared/types.js';
import {gripSway} from '../shared/club.js';

for(const game of ['darts','beerpong'] as const){
 const prefix=game==='darts'?'dart':'pong';
 const setup=(t:{mock:{method:(o:object,k:string,f:()=>number)=>void}})=>{let now=50000;t.mock.method(Date,'now',()=>now);const r=makeRoom('HANDS','p0');r.rules={...defaults,game,rooftopAntics:false,soreLoser:false};r.players=[player('p0','One',0),player('p1','Two',1)];start(r);r.busyUntil=0;const g=r.darts||r.pong!;const packet=(more={})=>({gameInstance:r.gameInstance,aimAt:g.aimAt,at:now,...more});return{r,g,packet,pass:(ms:number)=>{now+=ms;}};};
 test(game+': raising, steadying and letting go lands where the hand really was',t=>{
  const {r,g,packet,pass}=setup(t);pass(200);act(r,'p0',{type:prefix+'Grip',...packet()});assert.equal(g.aimLock!.grip,true);
  pass(900);const sway=gripSway(900,1);act(r,'p0',{type:prefix+'Throw',...packet({x:.2,y:-.3})});
  const hit=(r.darts?.recent||r.pong?.recent)!.at(-1)!;assert.ok(Math.abs(hit.x-(.2+sway.x))<.02&&Math.abs(hit.y-(-.3+sway.y))<.02);assert.equal(g.aimLock,undefined);
 });
 test(game+': the arm can be lowered again, but nobody else can touch it and wild coordinates are refused',t=>{
  const {r,g,packet,pass}=setup(t);pass(200);assert.throws(()=>act(r,'p1',{type:prefix+'Grip',...packet()}));act(r,'p0',{type:prefix+'Grip',...packet()});
  pass(500);for(const bad of [{x:9,y:0},{x:NaN,y:0},{x:'0',y:0},{}])assert.throws(()=>act(r,'p0',{type:prefix+'Throw',...packet(bad)}),/Aim/);
  act(r,'p0',{type:prefix+'Lower',...packet()});assert.equal(g.aimLock,undefined);assert.equal((r.darts?.recent||r.pong?.recent)!.length,0);
 });
}
test('a steady second gives the best aim, holding too long tires the arm',()=>{
 const spread=(ms:number)=>{let worst=0;for(let i=0;i<40;i++){const s=gripSway(ms+i*37,1);worst=Math.max(worst,Math.hypot(s.x,s.y));}return worst;};
 assert.ok(spread(1000)<spread(0)*.6);assert.ok(spread(9000)>spread(1000));
});
test('chat remembers who spoke, and the house speaking has no author',()=>{
 const r=makeRoom('TALK','p0');r.rules={...defaults,game:'cards'};r.players=[player('p0','One',0),player('p1','Two',1)];start(r);addSpectator(r,'s','Watcher');
 act(r,'p1',{type:'chat',text:'Hello'});act(r,'s',{type:'chat',text:'From the bench'});
 const said=view(r,'p0').messages.filter(m=>m.by);assert.deepEqual(said.map(m=>m.by),['p1','s']);assert.ok(view(r,'p0').messages.some(m=>!m.by));
});
test('real server: gestures reach the others at the table, never the sender or another room, and junk is dropped',async()=>{
 const proc=spawn(process.execPath,['dist-server/server/index.js'],{env:{...process.env,PORT:'3204'},stdio:'pipe'}),sockets:WebSocket[]=[];
 try{
  await new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Server did not start')),20000);proc.stdout.once('data',()=>{clearTimeout(timer);resolve();});proc.once('error',reject);});
  const join=async()=>{const ws=new WebSocket('ws://127.0.0.1:3204/ws'),got:any[]=[];sockets.push(ws);ws.on('message',d=>got.push(JSON.parse(d.toString())));await new Promise<void>(ok=>ws.on('open',ok));const send=(v:unknown)=>ws.send(JSON.stringify(v)),until=async(f:(v:any)=>boolean)=>{for(let i=0;i<200;i++){const v=got.find(f);if(v)return v;await new Promise(r=>setTimeout(r,25));}throw Error('Timed out');};send({type:'hello'});await until(v=>v.type==='session');return{send,until,got};};
  const [a,b,c]=[await join(),await join(),await join()];a.send({type:'create',name:'A'});const code=(await a.until(v=>v.type==='state')).room.code;b.send({type:'join',code,name:'B'});await b.until(v=>v.type==='state');c.send({type:'create',name:'C'});await c.until(v=>v.type==='state');
  b.send({type:'gesture',kind:'hack',data:{x:1}});b.send({type:'gesture',kind:'aim',data:'x'.repeat(900)});b.send({type:'gesture',kind:'emote',data:{clip:'wave'}});
  const seen=await a.until(v=>v.type==='gesture');assert.equal(seen.kind,'emote');assert.deepEqual(seen.data,{clip:'wave'});await new Promise(r=>setTimeout(r,150));
  assert.equal(a.got.filter(v=>v.type==='gesture').length,1);assert.equal(b.got.concat(c.got).filter(v=>v.type==='gesture').length,0);
 }finally{sockets.forEach(s=>s.close());proc.kill();}
});
