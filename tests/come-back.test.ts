import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {WebSocket} from 'ws';
import {defaults} from '../shared/types.js';
test('leaving a running game keeps the seat, and a new tab can take it back',async()=>{
 const port=3187,proc=spawn(process.execPath,['dist-server/server/index.js'],{env:{...process.env,PORT:String(port)},stdio:'pipe'}),open:WebSocket[]=[];
 const client=async(hello:Record<string,unknown>={})=>{
  const ws=new WebSocket(`ws://127.0.0.1:${port}/ws`);open.push(ws);const seen:any[]=[],waiting:(()=>void)[]=[];ws.on('message',d=>{seen.push(JSON.parse(String(d)));waiting.splice(0).forEach(f=>f());});
  const wait=async(ok:(m:any)=>boolean,what:string)=>{const end=Date.now()+5000;for(;;){const i=seen.findIndex(ok);if(i>=0)return seen.splice(0,i+1).at(-1);if(Date.now()>end)throw Error('Timed out: '+what+' '+JSON.stringify(seen.filter(m=>m.type!=='state')));await Promise.race([new Promise<void>(r=>waiting.push(r)),new Promise(r=>setTimeout(r,200))]);}};
  const send=(m:unknown)=>ws.send(JSON.stringify(m));await new Promise<void>(r=>ws.on('open',()=>r()));send({type:'hello',...hello});const session=await wait(m=>m.type==='session','session');
  return{ws,send,wait,session,room:(ok:(r:any)=>boolean,what:string)=>wait(m=>m.type==='state'&&ok(m.room),what).then(m=>m.room)};};
 try{
  await new Promise<void>((ok,no)=>{const t=setTimeout(()=>no(Error('Server did not start')),20000);proc.stdout.once('data',()=>{clearTimeout(t);ok();});});
  const host=await client();host.send({type:'create',name:'Host'});const {code}=await host.room(()=>true,'create');
  const guest=await client();guest.send({type:'join',code,name:'Guest'});await guest.room(()=>true,'join');const third=await client();third.send({type:'join',code,name:'Third'});await host.room(r=>r.players.length===3,'three players');
  host.send({type:'start',rules:{...defaults,game:'cards'}});const before=await guest.room(r=>r.phase==='playing','start');
  // Leaving on purpose, then coming back from a brand new tab with the invite link.
  guest.send({type:'leave'});await guest.wait(m=>m.type==='left','left');const without=await host.room(r=>r.players.some((p:any)=>!p.connected),'empty seat');assert.equal(without.players.length,3);guest.ws.close();await new Promise(r=>setTimeout(r,120));
  const again=await client({last:guest.session.token,room:code});assert.equal(again.session.id,guest.session.id);again.send({type:'join',code,name:'Anyone'});const back=await again.room(r=>r.phase==='playing','seat back');assert.equal(back.players.find((p:any)=>p.id===guest.session.id).name,'Guest');assert.deepEqual(back.hand,before.hand);
  // A closed tab, reopened, goes straight back to the table.
  again.ws.close();await host.room(r=>r.players.some((p:any)=>!p.connected),'closed tab');const reopened=await client({last:guest.session.token});await reopened.room(r=>r.players.every((p:any)=>p.connected),'reopened');
  // A second tab beside an open one is somebody new.
  const second=await client({last:guest.session.token,room:code});assert.notEqual(second.session.id,guest.session.id);second.send({type:'join',code,name:'Stranger'});await second.wait(m=>m.type==='error'&&/has started/.test(m.message),'refused');
  // The host leaves mid-game: someone else can end it, and the empty seat goes in the lobby.
  host.send({type:'leave'});const led=await reopened.room(r=>r.host!==host.session.id,'new host');const next=led.host===guest.session.id?reopened:third;next.send({type:'lobby'});const lobby=await next.room(r=>r.phase==='lobby','lobby');assert.equal(lobby.players.length,2);
  // Refreshing the page in the lobby does not cost you the host seat.
  const token=next===reopened?guest.session.token:third.session.token;next.ws.close();await new Promise(r=>setTimeout(r,900));const fresh=await client({token});const kept=await fresh.room(()=>true,'refresh');assert.equal(kept.host,fresh.session.id);
 }finally{open.forEach(w=>w.close());proc.kill();}
});
