import type {View} from '../shared/types';

const escapeName=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const moves=['jab','hook','block'] as const;
const glove='<path fill="currentColor" d="M19 37V19Q19 8 30 8H40Q51 8 51 19V29Q51 35 45 38L43 42H24Z"/><path d="M25 30Q25 21 18 22Q12 23 15 32L24 42" fill="currentColor"/><path fill="#fff1cc" d="M23 41H44V51H23Z"/><path d="M26 18Q26 13 33 13" stroke="#fff1cc"/>';
const drawings=[
 '<path d="M4 20H18M9 27H16M4 34H20" stroke="currentColor"/><g transform="rotate(90 32 30)">'+glove+'</g>',
 '<path d="M9 39Q-1 12 27 6L22 2M27 6L22 13" stroke="currentColor"/><g transform="rotate(-34 32 30) translate(2 4)">'+glove+'</g>',
 '<path d="M32 4Q46 12 53 12V25Q53 43 32 54Q11 43 11 25V12Q19 12 32 4Z" fill="currentColor"/><path d="M32 11V46Q47 37 47 24V17Z" fill="#fff1cc"/>'
];
export function moveCards(locked:boolean,ready:boolean,raid=true,selected=''){
 return `<div class="move-cards">${moves.map((move,i)=>`<button class="move-card ${move}" ${raid?'data-raid-move':'data-boxing'}="${move}" ${locked||!ready?'disabled':''} aria-pressed="${selected===move}">
 <svg viewBox="0 0 64 60" fill="none" stroke="#201f22" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${drawings[i]}</svg>
 <strong>${move}</strong><small>Beats ${moves[(i+1)%3]}</small></button>`).join('')}</div>`;
}

export function ringside(r:View,id:string,selected=''){
 const d=r.raid!;
 const ids=[d.from,d.to],names=ids.map(key=>escapeName(r.players.find(p=>p.id===key)?.name||'Player'));
 const fighter=ids.includes(id),locked=d.ready.includes(id),beat=d.phase==='reveal'?d.lastBeat:undefined;
 const corner=(i:number)=>`<div class="corner"><span>${names[i]}${ids[i]===id?' · You':''}</span><b>${d.wins[i]}</b></div>`;
 const stake=d.stake==='hand'?'Hand swap':r.pong?'Cup advantage':r.darts?'Checkout progress':r.rpg?'Gold':d.stake==='cash'?'Winner takes cash':'Winner takes points';
 const time=Math.max(0,d.ends-(r.serverNow??Date.now()));
 const prompt=d.phase==='ready'?'Get ready':!fighter?'Waiting for the fighters':locked?'Move locked · Waiting for opponent':'Choose your move in secret';
 return `<div class="bout-score">${corner(0)}<div><small>ROUND ${d.round} / 3</small><strong data-bell="${time}">${Math.ceil(time/1000)}s</strong></div>${corner(1)}</div>
 <div class="bout-prompt" aria-live="polite">${beat?`<strong>${beat.winner<0?'Draw':names[beat.winner]+' wins the round'}</strong><span>${names[0]} · ${beat.a} &nbsp; / &nbsp; ${names[1]} · ${beat.b}</span>`:
 `<div class="bout-caption">${prompt}<small>${stake}</small></div>${fighter?moveCards(locked,d.phase==='fight',true,locked?selected:''):''}`}</div>`;
}
