import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRoom, player, start, act, tick, view } from '../server/engine.js';
import { defaults, type Rules, type Room } from '../shared/types.js';
import { matchDeepAnswer, DeepCorrection } from '../server/deep-matching.js';
import { deepCategories, recordPick, rarityFor } from '../server/deep-picks-bank.js';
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
  assert.throws(() => answer(room, 'Hawks', 'p1'), /turn/);
  answer(room, 'Hawks');
  assert.throws(() => answer(room, 'Atlanta Hawks'), /already/);
  assert.throws(() => answer(room, 'moon rock'), /outside/);
  answer(room, 'Lakers');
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
  answer(room, 'Hawks');
  applyChaosDie(room, 1);
  answer(room, 'Jazz');
  assert.equal(room.players[1].score, 6);
  assert.equal(room.winner, 'Player 1');
});

test('all playable prompts have distinct answer sets and at least eighteen canonical answers', () => {
  assert.ok(deepCategories.length >= 1000);
  assert.equal(new Set(deepCategories.map(c => c.prompt)).size, deepCategories.length);
  const signatures = new Set<string>();
  for (const category of deepCategories) {
    assert.ok(category.answers.length >= 18, category.prompt);
    const canonical = category.answers.map(a => a.keys[0]);
    assert.equal(new Set(canonical).size, canonical.length, category.prompt);
    const signature = canonical.sort().join('|');
    assert.ok(!signatures.has(signature), category.prompt);
    signatures.add(signature);
  }
});

test('both modes draw new categories over long matches, even after exhausting a topic', () => {
  const rare = game('points', 8, { deepRounds: 6 });
  for (let turn = 0; turn < 48; turn++) {
    act(rare, rare.players[rare.turn].id, { type: 'deepPass', serial: rare.deep!.serial });
  }
  assert.equal(rare.phase, 'finished');
  assert.equal(new Set(rare.deep!.seen).size, 6);
  const showdown = game('puffer', 8);
  for (let round = 0; round < 12; round++) {
    const category = deepCategories[showdown.deep!.index];
    for (const pick of category.answers) answer(showdown, pick.label);
  }
  assert.equal(new Set(showdown.deep!.seen).size, 13);
});

test('aliases, typo suggestions and duplicate protection work in both modes', () => {
  for (const mode of ['points', 'puffer'] as const) {
    const room = game(mode);
    const state = room.deep!;
    state.index = 0;
    assert.throws(() => answer(room, 'Oklahmoa City Thunder'), error => error instanceof DeepCorrection && error.correction === 'Oklahoma City Thunder' && !error.accepted);
    assert.equal(state.serial, 0);
    answer(room, 'OKC');
    assert.equal(state.used[0].label, 'Oklahoma City Thunder');
    assert.throws(() => answer(room, 'Oklahoma City Thunder'), /already/);
    assert.equal(state.serial, 1);
  }
  assert.equal(matchDeepAnswer(deepCategories[1], 'mbc kids').answer?.label, 'MBC Kids Channel');
  assert.equal(matchDeepAnswer(deepCategories[1], 'mbc kdis').correction, 'MBC Kids Channel');
  const words = deepCategories.find(c => c.family === 'Words')!;
  assert.deepEqual(matchDeepAnswer(words, 'qzzzz'), {});
  const ambiguous = { prompt: 'test', answers: ['Martha','Marsha'].map(label => ({ label, keys:[label.toLowerCase()], points:1 })) };
  assert.deepEqual(matchDeepAnswer(ambiguous, 'Marha'), {});
});

test('local popularity data uses prompt-specific counts after a minimum sample', () => {
  const index = 2;
  assert.deepEqual(rarityFor(index), {});
  for (let i = 0; i < 8; i++) recordPick(index, 'Jalapeño');
  for (let i = 0; i < 3; i++) recordPick(index, 'Pequin');
  recordPick(index, 'Fatalii');
  assert.deepEqual(['Jalapeño','Pequin','Fatalii','Datil'].map(label => rarityFor(index)[label]), [1,2,3,3]);
  assert.deepEqual(rarityFor(3), {});
});
