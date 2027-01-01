import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {WebSocket} from 'ws';

test('call signaling requires two opted-in seats in the same room', {timeout:15000}, async t=>{
 const server=fork('dist-server/server/index.js',[],{env:{...process.env,PORT:'0'},silent:true});
 t.after(()=>server.kill());
 const [{port}]=await once(server,'message');
 async function client(){
   const ws=new WebSocket('ws://127.0.0.1:'+port+'/ws');
   t.after(()=>ws.terminate());
   await once(ws,'open');
   const send=(data:unknown)=>ws.send(JSON.stringify(data));
   const messages:any[]=[];
   ws.on('message',raw=>messages.push(JSON.parse(raw.toString())));
   async function wait(type:string,pred:(m:any)=>boolean=()=>true){
     for(;;){
       const index=messages.findIndex(m=>m.type===type&&pred(m));
       if(index>=0)return messages.splice(index,1)[0];
       await once(ws,'message');
     }
   }
   send({type:'hello'});
   return {send,wait,messages,id:(await wait('session')).id};
 }
 const a=await client(),b=await client(),other=await client(),guest=await client();
 a.send({type:'create',name:'A'});
 const code=(await a.wait('state')).room.code;
 b.send({type:'join',code,name:'B'});
 other.send({type:'create',name:'Other'});
 guest.send({type:'watch',code,name:'Guest'});
 for(const p of [b,other,guest])await p.wait('state');
 const join={type:'call',join:true,mic:true,camera:false};
 const signal={type:'callSignal',from:'spoof',event:'retry',to:a.id};
 a.send(join);
 await a.wait('callRoster',m=>m.members.length===1);
 for(const p of [guest,other,b]){
   if(p!==b)p.send(join);
   p.send(signal);
   p.send({type:'hello'}); // Processing barrier on this socket.
   await p.wait('error');
 }
 b.send(join);
 const roster=await a.wait('callRoster',m=>m.members.length===2);
 assert.deepEqual(roster.members.map((p:any)=>p.id),[a.id,b.id]);
 assert.equal(a.messages.some(m=>m.type==='callSignal'),false);
 b.send(signal);
 assert.equal((await a.wait('callSignal')).from,b.id);
 b.send({type:'call',join:false});
 assert.equal((await a.wait('callRoster',m=>m.members.length===1)).members[0].id,a.id);
});

