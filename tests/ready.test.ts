import test from 'node:test';
import assert from 'node:assert/strict';
import {act,makeRoom,player,start,view} from '../server/engine';
import {defaults,games,type Game,type Rules} from '../shared/types';
import {holdup} from '../src/ui/ready';
import {runnersUp} from '../src/podium';

const table=(n:number,rules:Partial<Rules>)=>{const r=makeRoom('TEST','p0');r.players=Array.from({length:n},(_,i)=>player('p'+i,'P'+i,i));r.rules={...defaults,maxPlayers:8,...rules};return r;};
const variants:Partial<Rules>[]=[...(Object.keys(games) as Game[]).map(game=>({game})),{game:'cards',cardLayout:'solitaire'},{game:'cards',handSize:13,decks:1},{game:'pool',poolVariant:'nine'},{game:'pool',poolVariant:'cutthroat'},{game:'deepPicks',deepMode:'puffer'},{game:'trivia',triviaHostMode:'master'},{game:'trivia',triviaHostMode:'everyone'},{game:'werewolf',wolfCount:2}];
test('the lobby says a game can start exactly when the server would start it',()=>{
 for(const x of variants)for(let n=1;n<=8;n++){
  const r=table(n,x),said=holdup(view(r,'p0'));let refused='';try{start(r);}catch(e){refused=(e as Error).message;}
  assert.equal(!!said,!!refused,`${JSON.stringify(x)} with ${n}: lobby says "${said??'go'}", server says "${refused||'go'}"`);}
});
test('an absent friend and a charades pair too many hold up the start',()=>{
 const away=table(3,{game:'wordle'});away.players[1].connected=false;assert.equal(holdup(view(away,'p0')),'Waiting for P1 to come back');
 for(const [team,ok] of [[0,true],[1,true],[2,false],[3,false]] as [number,boolean][]){const r=table(4,{game:'charades'});act(r,'p0',{type:'charadeTeam',team});assert.equal(!holdup(view(r,'p0')),ok);if(ok)assert.doesNotThrow(()=>start(r));else assert.throws(()=>start(r));}
});
test('partners share a place, ties share a place and two rivals need no list',()=>{
 const over=(n:number,game:Game,change:(r:ReturnType<typeof table>)=>void)=>{const r=table(n,{game});r.phase='finished';r.winner='x';change(r);return runnersUp(view(r,'p0'));};
 assert.equal(over(4,'tarneeb',r=>{r.teamScores=[41,20];}),'2nd P1 & P3');
 assert.equal(over(6,'charades',r=>{r.charadeScores=[1,5,3];r.charadeTeams=[['p0','p1'],['p2','p3'],['p4','p5']];}),'2nd P4 & P5  ·  3rd P0 & P1');
 assert.equal(over(4,'trivia',r=>{r.players.forEach((p,i)=>p.score=[9,4,4,1][i]);}),'2nd P1  ·  2nd P2  ·  4th P3');
 assert.equal(over(2,'trivia',r=>{r.players[0].score=3;}),undefined);
});
