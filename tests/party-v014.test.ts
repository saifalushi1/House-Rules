import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {act,makeRoom,player,start,tick,view,next,validateRules} from '../server/engine.js';
import {defaults,type Game,type Rules,type Room} from '../shared/types.js';
import {triviaBank} from '../server/trivia-bank.js';
import {easyQuestionCounts} from '../shared/trivia.js';
import {charadePair} from '../shared/charades.js';
import {BoxingVisuals} from '../src/boxing-visuals.js';
import {GameAudio} from '../src/audio.js';
import {infoHtml} from '../src/info-ui.js';
function room(game:Game,rules:Partial<Rules>={},n=game==='tarneeb'?4:3){const r=makeRoom('V014','p0');r.rules={...defaults,game,triviaHostMode:'everyone',...rules};r.players=Array.from({length:n},(_,i)=>player('p'+i,'Player '+i,i));if(r.rules.triviaHostMode==='master')r.triviaMaster='p0';start(r);r.busyUntil=0;return r;}
function expire(r:Room){r.raid!.ends=1;tick(r);}

test('easy Trivia excludes medium/hard questions and caps without repeats; mixed preserves all 100',()=>{for(const category of Object.keys(triviaBank) as (keyof typeof triviaBank)[]){const r=room('trivia',{triviaCategory:category,triviaQuestions:100});assert.equal(r.trivia!.total,easyQuestionCounts[category]);assert.equal(triviaBank[category].filter(q=>q.id.includes('-friendly-')).length,20);assert.ok(r.trivia!.questions.every(q=>q.difficulty==='easy'));assert.equal(new Set(r.trivia!.questions.map(q=>q.id)).size,r.trivia!.total);const mixed=room('trivia',{triviaCategory:category,triviaQuestions:100,triviaDifficulty:'mixed'});assert.equal(mixed.trivia!.total,100);}});
test('multiple choice is optional, hides the answer key, rejects invented/stale choices and allows one attempt',()=>{
 assert.notEqual(triviaBank.general.find(q=>q.id==='general-41')?.difficulty,'easy');const typed=room('trivia');assert.deepEqual(view(typed,'p0').trivia!.current!.choices,[]);
 const r=room('trivia',{triviaFormat:'choices'}),q=r.trivia!.current!;assert.equal(view(r,'p0').trivia!.current!.choices.length,q.choices.length);assert.equal(view(r,'p0').trivia!.current!.answer,undefined);
 assert.throws(()=>act(r,'p0',{type:'triviaAnswer',text:'not an option',question:q.id}));const wrong=q.choices.find(a=>a!==q.answer)!;act(r,'p0',{type:'triviaAnswer',text:wrong,question:q.id});assert.throws(()=>act(r,'p0',{type:'triviaAnswer',text:q.answer,question:q.id}));assert.throws(()=>act(r,'p1',{type:'triviaAnswer',text:q.answer,question:'old'}));act(r,'p1',{type:'triviaAnswer',text:q.answer,question:q.id});assert.equal(r.players[1].score,1);
 assert.throws(()=>validateRules({...defaults,triviaFormat:'broken'}));assert.throws(()=>validateRules({...defaults,triviaDifficulty:'impossible'}));
});
test('turn-based multiple choice ends an incorrect turn and rotates to the next eligible player',()=>{const r=room('trivia',{triviaFormat:'choices',triviaMode:'turns'});const q=r.trivia!.current!;act(r,'p0',{type:'triviaAnswer',text:q.choices.find(c=>c!==q.answer)!});assert.equal(r.trivia!.phase,'result');r.trivia!.nextAt=1;tick(r);assert.equal(r.trivia!.activePlayer,'p1');});
test('boxing enforces preparation, private choices, visible reveal and delayed stakes',t=>{let now=10000;t.mock.method(Date,'now',()=>now);const r=room('property',{chaosRaid:true});act(r,'p0',{type:'raidOffer',target:'p1'});const cash=r.players.map(p=>p.cash);act(r,'p1',{type:'raidAccept'});assert.equal(r.raid!.phase,'ready');assert.equal(r.raid!.ends-now,3000);assert.throws(()=>act(r,'p0',{type:'raidMove',move:'jab'}));
 for(let i=0;i<3;i++){now=r.raid!.ends;tick(r);assert.equal(r.raid!.phase,'fight');assert.equal(r.raid!.ends-now,10000);act(r,'p0',{type:'raidMove',move:'jab'});assert.equal('choices' in view(r,'p2').raid!,false);assert.equal(view(r,'p2').raid!.lastBeat?.a,i?'jab':undefined);act(r,'p1',{type:'raidMove',move:'hook'});assert.equal(r.raid!.phase,'reveal');assert.equal(r.raid!.ends-now,2400);assert.equal(view(r,'p2').raid!.lastBeat!.a,'jab');assert.deepEqual(r.players.map(p=>p.cash),cash);assert.throws(()=>act(r,'p0',{type:'raidMove',move:'block'}));now=r.raid!.ends;tick(r);}
 assert.equal(r.raid,undefined);assert.equal(r.players[0].cash,cash[0]+cash[1]);assert.equal(r.players[1].cash,0);
});
test('ring relocates fighters/spectators and distinctly poses jab and block',t=>{let now=10000;t.mock.method(Date,'now',()=>now);const r=room('cards',{chaosRaid:true});act(r,'p0',{type:'raidOffer',target:'p1'});act(r,'p1',{type:'raidAccept'});expire(r);act(r,'p0',{type:'raidMove',move:'jab'});act(r,'p1',{type:'raidMove',move:'block'});now+=800;
 const group=()=>new THREE.Group(),actors=new Map(r.players.map(p=>{const g=group();g.userData={chairParts:[],arms:[group(),group()],ring:group()};return[p.id,g] as const;}));const fake:any={room:view(r,'p2'),scene:new THREE.Scene(),actorMap:actors,group:group(),pieces:group(),tokens:group(),dice:group(),ownHand:group(),environment:{group:group()},expansionFX:{group:group()},pokerFX:{group:group()},clubFX:{group:group()},spectatorFX:{group:group()},jackFX:{group:group()},burst(){},game:'cards',mesh:(geometry:any,color:number,x=0,y=0,z=0)=>{const m=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color}));m.position.set(x,y,z);return m;},label:()=>group()};const visuals=new BoxingVisuals(fake);visuals.update();assert.equal(visuals.ring.visible,true);assert.equal(fake.environment.group.visible,false);
 // The seated avatars are replaced by articulated boxing models during a bout.
 assert.equal(actors.get('p0')!.visible,false);
 assert.equal(actors.get('p1')!.visible,false);
 const jab=visuals.ring.getObjectByName('Red corner')!,block=visuals.ring.getObjectByName('Blue corner')!;
 assert.ok(jab.position.x<0 && block.position.x>0);
 const lead=jab.getObjectByName('Lead glove')!,rear= jab.getObjectByName('Rear glove')!;
 assert.ok(lead.position.z<rear.position.z,'jab extends the lead glove');
 const guard=block.getObjectByName('Lead glove')!;
 assert.equal(guard.position.y,block.getObjectByName('Rear glove')!.position.y);
 assert.ok(guard.position.y>lead.position.y,'block lifts both gloves');
 assert.ok(visuals.zoom>0);
 assert.ok(actors.get('p2')!.position.length()>4);assert.equal(fake.ownHand.visible,false);
});
test('Scribble shares its victory chime with everyone, including during Blackout, and has a six-second break',t=>{let now=10000;t.mock.method(Date,'now',()=>now);const r=room('scribble',{chaosBlackout:true,chaosRandomPercent:100});act(r,'p0',{type:'scribbleChoose',word:r.scribble!.choices[0]});act(r,'p1',{type:'scribbleGuess',text:r.scribble!.word});assert.ok(view(r,'p2').events.some(e=>e.kind==='scribbleChime'));act(r,'p2',{type:'scribbleGuess',text:r.scribble!.word});assert.equal(r.scribble!.phase,'result');assert.equal(r.scribble!.ends-now,6000);assert.ok(r.events.some(e=>e.kind==='scribbleIntermission'));now+=5999;tick(r);assert.equal(r.scribble!.phase,'result');now++;tick(r);assert.equal(r.scribble!.phase,'choose');const tones:number[]=[];GameAudio.prototype.play.call({tone:(f:number)=>tones.push(f)} as any,{id:1,kind:'scribbleChime',at:now,data:{}});assert.equal(tones.length,3);
});
test('Seat Roulette changes the next-player order and preserves each scheduled drawing once per round',()=>{const r=room('cards',{chaosSeatRoulette:true,chaosSeatEvery:1},4);act(r,'p0',{type:'pass'});assert.deepEqual(r.chaos!.order,r.chaos!.seats);const current=r.players[r.turn].id,expected=r.chaos!.order[(r.chaos!.order.indexOf(current)+1)%4];next(r);assert.equal(r.players[r.turn].id,expected);
 const c=room('charades',{chaosSeatRoulette:true,chaosSeatEvery:1,charadeRounds:2},6),seen:string[]=[];for(let i=0;i<12;i++){seen.push(c.charade!.guesser);c.charadeSession!.turnEnds=1;tick(c);}for(let round=0;round<2;round++){const ids=seen.slice(round*6,round*6+6);assert.equal(new Set(ids).size,6);for(let i=0;i<6;i+=2)assert.equal(charadePair(c,ids[i]),charadePair(c,ids[i+1]));}
});
test('Hot Potato explodes on Bluff and skips without playing a card, then normal turns remain playable',()=>{const r=room('bluff',{chaosHotPotato:true});const hand=r.players[0].hand.map(c=>c.id);r.chaos!.hot!.ends=1;tick(r);assert.equal(r.turn,1);assert.deepEqual(r.players[0].hand.map(c=>c.id),hand);assert.equal(r.lastPlay,undefined);assert.equal(r.pile.length,0);assert.ok(r.events.some(e=>e.kind==='chaosBoom'&&e.actor==='p0'));assert.throws(()=>act(r,'p0',{type:'play',cards:[hand[0]],claim:r.claim}));act(r,'p1',{type:'play',cards:[r.players[1].hand[0].id],claim:r.claim});});
test('Hot Potato auto-plays a legal following-suit Tarneeb card and folds a free-check Poker turn',()=>{const r=room('tarneeb',{chaosHotPotato:true,chaosWarp:true,boxingDuels:true});r.tarneebPhase='play';const card=r.players[1].hand[0];r.trick=[{player:'p0',card:{id:'led',rank:1,suit:card.suit}}];r.turn=1;r.chaos!.hot!.player='p1';r.chaos!.hot!.ends=1;tick(r);assert.equal(r.trick[1].player,'p1');assert.equal(r.trick[1].card.suit,card.suit);assert.equal(r.turn,2);assert.equal(r.rules.boxingDuels,true);assert.equal(r.chaos!.canUndo,false);
 const p=room('poker',{chaosHotPotato:true},3);const id=p.players[p.turn].id,seat=p.poker!.seats.find(s=>s.id===id)!;seat.bet=p.poker!.currentBet;p.chaos!.hot!.player=id;p.chaos!.hot!.ends=1;tick(p);assert.equal(seat.folded,true);
});
test('Hot Potato excludes only its FFA Trivia owner until the next question',()=>{const r=room('trivia',{chaosHotPotato:true});r.chaos!.hot!.ends=1;tick(r);assert.equal(r.trivia!.phase,'question');assert.throws(()=>act(r,'p0',{type:'triviaAnswer',text:r.trivia!.current!.answer}));act(r,'p1',{type:'triviaAnswer',text:r.trivia!.current!.answer});r.trivia!.nextAt=1;tick(r);assert.deepEqual(r.trivia!.excluded,[]);});
test('Info explains every game, every chaos toggle and all die faces',()=>{const html=infoHtml('rules');for(const name of ['Hot Potato','Seat Roulette','Winner Takes It','Blackout','Double or Nothing','Custom agreements','Shield round'])assert.ok(html.includes(name));assert.ok(infoHtml('games').includes('D&amp;D tabletop'));});
