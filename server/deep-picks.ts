import { randomInt } from 'node:crypto';
import type { Action, Room } from '../shared/types.js';
import { deepCategories, rarityFor, recordPick } from './deep-picks-bank.js';
import { DeepCorrection, matchDeepAnswer, answerKey } from './deep-matching.js';
import { emit } from './interactions.js';

import type { DeepState } from '../shared/deep-picks.js';

function nextPrompt(state: DeepState, playerCount: number) {
  const seen = new Set(state.seen);
  const families = new Map<string, number[]>();
  for (const [index, category] of deepCategories.entries()) {
    if (seen.has(index) || (category.size ?? category.answers.length) < playerCount) continue;
    const family = category.family ?? 'General knowledge';
    const choices = families.get(family) ?? [];
    choices.push(index);
    families.set(family, choices);
  }
  if (!families.size) return false;
  const previous = state.seen.length ? deepCategories[state.index].family : undefined;
  if (previous && families.size > 1) families.delete(previous);
  const groups = [...families.values()];
  const choices = groups[randomInt(groups.length)];
  state.index = choices[randomInt(choices.length)];
  state.rarity = rarityFor(state.index);
  state.seen.push(state.index);
  state.prompt = deepCategories[state.index].prompt;
  state.used = [];
  state.passes = 0;
  return true;
}

function resetClock(room: Room, reading = 0) {
  const state = room.deep!;
  const seconds = state.mode === 'puffer' ? Math.max(4, room.rules.deepSeconds - Math.floor(state.serial / 4)) : room.rules.deepSeconds;
  state.ends = Date.now() + (seconds + reading) * 1000;
}

export function startDeep(room: Room) {
  if (room.rules.game !== 'deepPicks') return;
  room.deep = { mode: room.rules.deepMode, prompt: '', index: 0, round: 1, serial: 0, ends: 0, lives: Object.fromEntries(room.players.map(p => [p.id, room.rules.deepLives])), seen: [], acted: [], passes: 0, rarity: {}, recap: [], used: [], last: 'Name an answer that fits the category.' };
  nextPrompt(room.deep, room.players.length);
  resetClock(room);
}

function finish(room: Room, winners: string[]) {
  room.phase = 'finished';
  room.winner = winners.map(id => room.players.find(p => p.id === id)!.name).join(' + ');
  emit(room, 'win', undefined, undefined, { winner: room.winner });
}

function advance(room: Room, popped = false) {
  const state = room.deep!;
  const alive = room.players.filter(p => state.lives[p.id] > 0);
  state.serial++;
  if (state.mode === 'puffer' && alive.length === 1) return finish(room, [alive[0].id]);
  const category = deepCategories[state.index];
  const categoryFull = state.used.length === (category.size ?? category.answers.length);
  const newRound = state.mode === 'points' ? state.acted.length === room.players.length : popped || categoryFull || state.passes >= room.rules.deepLaps * alive.length;
  if (newRound) {
    const previous = { index: state.index, rarity: state.rarity, used: state.used };
    if ((state.mode === 'points' && state.round >= room.rules.deepRounds) || !nextPrompt(state, room.players.length)) {
      if (state.mode === 'puffer') {
        const best = Math.max(...alive.map(p => state.lives[p.id]));
        return finish(room, alive.filter(p => state.lives[p.id] === best).map(p => p.id));
      }
      const best = Math.max(...room.players.map(p => p.score));
      return finish(room, room.players.filter(p => p.score === best).map(p => p.id));
    }
    state.recap.push(previous);
    state.round++;
    room.round = state.round;
    state.acted = [];
  }
  const order = room.chaos?.order ?? room.players.map(p => p.id);
  const from = order.indexOf(room.players[room.turn].id);
  const step = room.rules.reverseTurns !== !!room.chaos?.reversed ? -1 : 1;
  for (let offset = 1; offset <= order.length; offset++) {
    const id = order[(from + order.length + step * offset) % order.length];
    const eligible = state.mode === 'puffer' ? state.lives[id] > 0 : !state.acted.includes(id);
    if (eligible) { room.turn = room.players.findIndex(p => p.id === id); break; }
  }
  // Showdown clocks get short, so a new category comes with a moment to read it.
  resetClock(room, newRound && state.mode === 'puffer' ? 2 : 0);
}

export function missDeep(room: Room, id: string, hot = false) {
  const state = room.deep;
  if (!state || room.phase !== 'playing' || room.players[room.turn]?.id !== id) return;
  const player = room.players[room.turn];
  if (state.mode === 'points') state.acted.push(id);
  else state.lives[id]--;
  state.last = `${player.name} ${hot ? 'ran out of fuse time' : 'missed the turn'}${state.mode === 'puffer' ? state.lives[id] ? ' and lost a life.' : ' and is out.' : '.'}`;
  emit(room, 'deepMiss', id, undefined, { text: state.last, hot });
  advance(room, state.mode === 'puffer');
}

export function tickDeep(room: Room) {
  if (!room.deep || room.phase !== 'playing' || room.deep.ends > Date.now()) return false;
  missDeep(room, room.players[room.turn].id);
  return true;
}

export function handleDeep(room: Room, id: string, action: Action) {
  if (action.type !== 'deepAnswer' && action.type !== 'deepPass') return false;
  const state = room.deep;
  if (room.rules.game !== 'deepPicks' || !state || room.phase !== 'playing' || room.players[room.turn]?.id !== id) throw Error('Wait for your category turn.');
  if (action.serial !== state.serial || state.ends <= Date.now() || room.busyUntil > Date.now()) throw Error('The category turn changed.');
  if (action.type === 'deepPass') {
    if (!room.rules.allowSkipping) throw Error('Passing is disabled.');
    missDeep(room, id);
    return true;
  }
  if (typeof action.text !== 'string' || action.text.length > 80) throw Error('Enter an answer of up to 80 characters.');
  const { answer, correction } = matchDeepAnswer(deepCategories[state.index], action.text);
  if (correction) throw new DeepCorrection(correction, state.serial);
  if (!answer) throw Error('That answer is outside this prompt’s answer list. Try again.');
  if (state.used.some(previous => previous.label === answer.label)) throw Error('That answer has already been used.');
  const player = room.players[room.turn];
  const points = state.mode === 'points' ? state.rarity[answer.label] ?? answer.points : 0;
  recordPick(state.index, answer.label);
  player.score += points;
  state.used.push({ label: answer.label, player: id, points });
  state.acted.push(id);
  state.passes++;
  state.last = `${player.name} answered ${answer.label}${points ? ` for ${points} ${points === 1 ? 'point' : 'points'}` : ' and passed the puffer'}.`;
  emit(room, 'deepCorrect', id, undefined, { text: state.last, ...(state.mode === 'points' ? { points } : {}) });
  advance(room);
  return true;
}

export function deepView(room: Room) {
  if (!room.deep || room.phase === 'lobby') return;
  const { index, seen, acted, rarity, recap, ...publicState } = room.deep;
  return { ...publicState, used: publicState.used.slice(-32), ...(room.phase === 'finished' ? { recapPrompts: [...recap.map(round => deepCategories[round.index].prompt), publicState.prompt] } : {}) };
}

export function deepRecapPage(room: Room, index: unknown, start: unknown, filter: unknown, query: unknown) {
  const state = room.deep;
  if (room.phase !== 'finished' || room.rules.game !== 'deepPicks' || !state) throw Error('The recap opens when the match ends.');
  if (typeof index !== 'number' || !Number.isSafeInteger(index) || index < 0 || index > state.round - 1) throw Error('Choose a played prompt.');
  if (typeof start !== 'number' || !Number.isSafeInteger(start) || start < 0) throw Error('Choose a valid answer page.');
  const round = state.recap[index] ?? { index: state.index, rarity: state.rarity, used: state.used };
  const category = deepCategories[round.index];
  const gate = new Map(round.used.map(pick => [pick.label, pick]));
  const search = typeof query === 'string' ? answerKey(query.slice(0, 80)) : '';
  const rows = category.answers.flatMap(answer => {
    const value = round.rarity[answer.label] ?? answer.points;
    const pick = gate.get(answer.label);
    if ((filter === 'picked' && !pick) || (filter === 'common' && value !== 1) || (filter === 'rare' && value !== 3)) return [];
    if (search && !answer.keys.some(key => key.includes(search))) return [];
    return [{ label: answer.label, picks: pick ? 1 : 0, value, earned: pick?.awarded ?? pick?.points }];
  });
  rows.sort((a,b) => b.picks - a.picks || (filter === 'common' ? a.value - b.value : b.value - a.value) || a.label.localeCompare(b.label));
  return { index, start, total: rows.length, rows: rows.slice(start, start + 50), instance: room.gameInstance };
}
