import type { DeepRecapPage } from '../shared/deep-picks';
import type { Action, GameEvent, Rules, View } from '../shared/types';

const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]!));

export function deepSettings(rules: Rules, locked: boolean) {
  const disabled = locked ? 'disabled' : '';
  return `<label class="rule-text"><span>Mode</span><select data-rule="deepMode" ${disabled}>
    <option value="points" ${rules.deepMode === 'points' ? 'selected' : ''}>Rare answers</option>
    <option value="puffer" ${rules.deepMode === 'puffer' ? 'selected' : ''}>Puffer Showdown</option></select></label>
    <label class="rule-text"><span>Starting seconds per turn</span><input type="number" min="6" max="60" data-rule="deepSeconds" value="${rules.deepSeconds}" ${disabled}></label>
    <label class="rule-text"><span>Categories per match (Rare answers)</span><input type="number" min="1" max="6" data-rule="deepRounds" value="${rules.deepRounds}" ${disabled}></label>
    <label class="rule-text"><span>Lives per player (Puffer Showdown)</span><input type="number" min="1" max="5" data-rule="deepLives" value="${rules.deepLives}" ${disabled}></label>
    <p class="rule-callout">Earn up to three points for a deeper answer, or play Puffer Showdown with 2–8 players. In Showdown, pass the puffer by naming an unused answer before your clock runs out. Lose a life if time expires. The clock shortens as the game goes on.</p>`;
}

export function deepPlay(room: View, id: string) {
  const state = room.deep;
  if (!state || room.phase === 'lobby') return '';
  const active = room.players[room.turn];
  const mine = active?.id === id && room.phase === 'playing' && !room.spectating;
  const puffer = state.mode === 'puffer';
  return `<section class="gameplay deep-panel">
    <div class="deep-heading"><div><small class="eyebrow">${puffer ? 'PUFFER SHOWDOWN' : 'RARE ANSWERS'} · CATEGORY ${state.round}</small><h3>${esc(state.prompt)}</h3></div>
    ${room.phase === 'playing' ? `<b data-countdown="${state.ends}"></b>` : ''}</div>
    <p>${room.phase === 'finished' ? 'Match complete' : mine ? (puffer ? 'You have the puffer!' : 'Your answer') : esc(active?.name) + (puffer ? ' has the puffer' : ' is answering')}</p>
    ${mine ? `<form id="deep-answer-form"><input id="deep-answer" aria-label="Category answer" placeholder="Type an unused answer" maxlength="80" autocomplete="off" required><button class="primary">Submit</button>${room.rules.allowSkipping ? '<button type="button" class="secondary" data-deep-pass>Pass</button>' : ''}</form>` : ''}
    <p class="deep-result" aria-live="polite">${esc(state.last)}</p>
    ${state.used.length ? `<div class="deep-used" aria-label="Used answers">${state.used.slice(-32).map(a => `<span>${esc(a.label)}${a.points ? ' · ' + a.points + ' pts' : ''}</span>`).join('')}</div>` : ''}
    ${room.phase === 'finished' ? deepRecap(room) : ''}
    <div class="deep-roster">${room.players.map(p => `<span><b>${esc(p.name)}</b> ${puffer ? (state.lives[p.id] ? state.lives[p.id] + ' lives' : 'Out') : p.score + ' pts'}</span>`).join('')}</div>
  </section>`;
}

export function bindDeep(app: HTMLElement, getRoom: () => View | undefined, send: (action: Action) => void) {
  app.addEventListener('submit', event => {
    if (!(event.target instanceof HTMLFormElement) || event.target.id !== 'deep-answer-form') return;
    event.preventDefault();
    const input = event.target.querySelector<HTMLInputElement>('input')!;
    send({ type: 'deepAnswer', text: input.value, serial: getRoom()?.deep?.serial });
    input.select();
  });
  app.addEventListener('click', event => {
    if (!(event.target instanceof HTMLElement)) return;
    const room = getRoom();
    if (event.target.closest('[data-open-deep-recap]') && room) { openDeepRecap(room,send); return; }
    if (!event.target.closest('[data-deep-pass]')) return;
    send({ type: 'deepPass', serial: getRoom()?.deep?.serial });
  });
}

export function showDeepCorrection(label: string, serial: number, room?: View) {
  if (room?.phase !== 'playing' || room.deep?.serial !== serial) return;
  const input = document.querySelector<HTMLInputElement>('#deep-answer');
  if (!input) return;
  input.value = label;
  input.focus();
  input.select();
}

export function showDeepPoints(event: GameEvent, ownId: string) {
  if (event.actor !== ownId || event.kind !== 'deepCorrect' || typeof event.data.points !== 'number') return;
  const badge = document.createElement('div');
  badge.className = 'deep-points-reveal';
  badge.setAttribute('role', 'status');
  badge.textContent = `+${event.data.points} ${event.data.points === 1 ? 'point' : 'points'}`;
  document.querySelector('.deep-points-reveal')?.remove();
  document.querySelector('.table-area')?.append(badge);
  setTimeout(() => badge.remove(), 1900);
}

export function deepRecap(room: View) {
  if (!room.deep?.recapPrompts?.length) return '';
  return `<button type="button" class="secondary" data-open-deep-recap>Match recap</button>`;
}

export function openDeepRecap(room: View, send: (action: Action) => void) {
  const prompts = room.deep?.recapPrompts;
  if (!prompts?.length) return;
  const root = document.querySelector('#modal-root')!;
  root.innerHTML = `<div class="modal-backdrop"><section class="modal deep-recap-modal" role="dialog" aria-modal="true" aria-labelledby="deep-recap-title"><button class="modal-close" data-action="closeHelp" aria-label="Close recap">×</button><h2 id="deep-recap-title">Deep Picks recap</h2>
    <p>${room.deep!.mode === 'puffer' ? 'Puffer Showdown scores lives. Point values below are rarity ratings.' : 'Value is the prompt rating. Earned includes any chaos adjustments.'} Pick counts are for this match.</p>
    <label>Prompt<select id="deep-recap-prompt">${prompts.map((p,i)=>`<option value="${i}">${i+1}. ${esc(p)}</option>`).join('')}</select></label>
    <label>Answers<select id="deep-recap-filter"><option value="picked">Picked this match</option><option value="common">Common picks</option><option value="rare">Rare picks</option><option value="all">All answers</option></select></label>
    <form id="deep-recap-search"><input aria-label="Search recap answers" maxlength="80" placeholder="Find an answer"><button class="secondary">Search</button></form>
    <div id="deep-recap-rows" aria-live="polite"></div><div class="deep-recap-nav"><button class="secondary" data-recap-prev>Previous</button><span></span><button class="secondary" data-recap-next>Next</button></div></section></div>`;
  const modal = root.querySelector<HTMLElement>('.deep-recap-modal')!;
  const prompt = modal.querySelector<HTMLSelectElement>('#deep-recap-prompt')!;
  const filter = modal.querySelector<HTMLSelectElement>('#deep-recap-filter')!;
  const search = modal.querySelector<HTMLInputElement>('#deep-recap-search input')!;
  let page = 0;
  let requestId = 0;
  const load = (start: number) => {
    page = start;
    modal.dataset.request = String(++requestId);
    modal.dataset.instance = String(room.gameInstance);
    modal.querySelector('#deep-recap-rows')!.textContent = 'Loading answers…';
    modal.querySelectorAll<HTMLButtonElement>('[data-recap-prev],[data-recap-next]').forEach(button => button.disabled = true);
    send({ type: 'deepRecap', index: Number(prompt.value), start, filter: filter.value, query: search.value, request: requestId });
  };
  prompt.onchange = filter.onchange = () => load(0);
  modal.querySelector<HTMLFormElement>('form')!.onsubmit = event => { event.preventDefault(); load(0); };
  modal.querySelector<HTMLButtonElement>('[data-recap-prev]')!.onclick = () => load(Math.max(0,page-50));
  modal.querySelector<HTMLButtonElement>('[data-recap-next]')!.onclick = () => load(page+50);
  load(0);
  prompt.focus();
}

export function showDeepRecapPage(page: DeepRecapPage & { request: number }) {
  const modal = document.querySelector<HTMLElement>('.deep-recap-modal');
  if (!modal || modal.dataset.instance !== String(page.instance) || modal.dataset.request !== String(page.request)) return;
  modal.querySelector('#deep-recap-rows')!.innerHTML = page.rows.length ? `<table><thead><tr><th>Answer</th><th>Players</th><th>Value</th><th>Earned</th></tr></thead><tbody>${page.rows.map(row => `<tr><td>${esc(row.label)}</td><td>${row.picks}</td><td>${row.value}</td><td>${row.earned ?? '—'}</td></tr>`).join('')}</tbody></table>` : '<p>No answers match this filter.</p>';
  modal.querySelector('.deep-recap-nav span')!.textContent = page.total ? `${page.start+1}–${page.start+page.rows.length} of ${page.total}` : '0 answers';
  modal.querySelector<HTMLButtonElement>('[data-recap-prev]')!.disabled = page.start === 0;
  modal.querySelector<HTMLButtonElement>('[data-recap-next]')!.disabled = page.start + page.rows.length >= page.total;
}
