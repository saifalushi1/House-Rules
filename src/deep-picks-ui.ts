import type { Action, Rules, View } from '../shared/types';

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
    if (!(event.target instanceof HTMLElement) || !event.target.closest('[data-deep-pass]')) return;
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
