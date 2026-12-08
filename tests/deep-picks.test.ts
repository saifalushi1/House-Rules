import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRoom, player, start, act, tick, view } from '../server/engine.js';
import { defaults, type Rules, type Room } from '../shared/types.js';
import { deepCategories } from '../server/deep-picks-bank.js';
import { validateRules } from '../shared/rules.js';
import { chaosRules, type ChaosToggle } from '../shared/chaos.js';
import { availableDieFaces, chaosUnavailable } from '../shared/chaos-policy.js';
import { applyChaosDie } from '../server/chaos.js';

function game(mode: Rules['deepMode'], count = 2, options: Partial<Rules> = {}) {
  const room = makeRoom('DEEP', 'p0');
  room.rules = validateRules({ ...defaults, game: 'deepPicks', deepMode: mode, ...options });
  room.players = Array.from({ length: count }, (_, i) => player(`p${i}`, `Player ${i}`, i));
  start(room);
  return room;
}

function answer(room: Room, text: string, id = room.players[room.turn].id) {
  act(room, id, { type: 'deepAnswer', text, serial: room.deep!.serial });
}

test('points mode records deeper picks, rejects reused aliases and finishes after one turn each', () => {
  const room = game('points', 2, { deepRounds: 1 });
  const state = room.deep!;
  state.index = 0;
  assert.throws(() => answer(room, 'U', 'p1'), /turn/);
  answer(room, 'W');
  assert.throws(() => answer(room, 'tungsten'), /already/);
  assert.throws(() => answer(room, 'moon rock'), /outside/);
  answer(room, 'hydrogen');
  assert.equal(room.winner, 'Player 0');
  assert.deepEqual(room.players.map(p => p.score), [3, 1]);
  assert.equal('index' in view(room, 'p1').deep!, false);
});

test('Puffer Showdown passes on a correct answer, rejects stale turns and eliminates on timeout', () => {
  assert.throws(() => game('puffer', 1), /two players/);
  const room = game('puffer', 2, { deepLives: 1 });
  const state = room.deep!;
  answer(room, deepCategories[state.index].answers[0].label);
  assert.equal(room.turn, 1);
  assert.throws(() => act(room, 'p1', { type: 'deepPass', serial: 0 }), /turn changed/);
  state.ends = 1;
  tick(room);
  assert.equal(state.lives.p1, 0);
  assert.equal(room.winner, 'Player 0');
});

test('Showdown rotates exhausted prompts, shortens clocks, and skips eliminated players', () => {
  const room = game('puffer', 3, { deepLives: 1, deepSeconds: 12 });
  const state = room.deep!;
  state.index = 4;
  state.seen = [4];
  state.serial = 4;
  state.lives.p2 = 0;
  for (const pick of deepCategories[4].answers) answer(room, pick.label);
  assert.equal(state.round, 2);
  assert.notEqual(state.index, 4);
  assert.notEqual(room.turn, 2);
  assert.ok(state.ends <= Date.now() + 11000);
});

test('all chaos toggles and die faces respect each mode', () => {
  for (const mode of ['points', 'puffer'] as const) {
    const rules = { ...defaults, game: 'deepPicks' as const, deepMode: mode };
    for (const key of Object.keys(chaosRules) as ChaosToggle[]) {
      assert.equal(validateRules({ ...rules, [key]: true })[key], !chaosUnavailable(key, rules));
    }
    const room = game(mode, 3, { chaosTableFlip: true });
    const faces = availableDieFaces(rules, 3);
    assert.deepEqual(faces.map(f => f.face), mode === 'puffer' ? [3, 9, 10, 12] : [1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12]);
    for (const face of faces) {
      applyChaosDie(room, face.face);
      assert.equal(room.chaos!.modifier!.face, face.face);
      assert.deepEqual(Object.values(room.deep!.lives), [2, 2, 2]);
    }
  }
});

test('Hot Potato forfeits a points answer, and Showdown dares and Table Flip respect lives', () => {
  const points = game('points', 2, { chaosHotPotato: true });
  points.chaos!.hot!.ends = 1;
  tick(points);
  assert.equal(points.turn, 1);
  assert.equal(points.players[0].score, 0);
  const puffer = game('puffer', 3, { chaosTableFlip: true, chaosDare: true });
  puffer.deep!.ends = 1;
  tick(puffer);
  assert.equal(puffer.deep!.lives.p0, 1);
  assert.ok(puffer.chaos!.dares!.p0);
  assert.throws(() => act(puffer, 'p1', { type: 'chaosFlip' }), /lowest/);
  act(puffer, 'p0', { type: 'chaosFlip' });
  assert.equal(puffer.phase, 'finished');
  assert.equal(puffer.winner, undefined);
});

test('final points winner reflects chaos scoring', () => {
  const room = game('points', 2, { deepRounds: 1, chaosTableFlip: true });
  room.deep!.index = 0;
  answer(room, 'W');
  applyChaosDie(room, 1);
  answer(room, 'Y');
  assert.equal(room.players[1].score, 6);
  assert.equal(room.winner, 'Player 1');
});
