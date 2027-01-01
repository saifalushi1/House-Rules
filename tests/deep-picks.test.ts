import { createHash } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRoom, player, start, act, tick, view } from '../server/engine.js';
import { defaults, type Rules, type Room } from '../shared/types.js';
import { matchDeepAnswer, DeepCorrection } from '../server/deep-matching.js';
import { deepCategories, recordPick, rarityFor } from '../server/deep-picks-bank.js';
import { deepRecapPage } from '../server/deep-picks.js';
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

test('Showdown changes the category after two laps and whenever the puffer pops', () => {
  const room = game('puffer', 3, { deepLives: 3 });
  const state = room.deep!;
  const next = () => answer(room, deepCategories[state.index].answers.find(a => !state.used.some(u => u.label === a.label))!.label);
  const first = state.prompt;
  for (let turn = 0; turn < 5; turn++) { next(); assert.equal(state.prompt, first); }
  next();
  assert.notEqual(state.prompt, first);
  assert.equal(state.round, 2);
  assert.deepEqual(state.used, []);
  assert.ok(state.ends > Date.now() + 15000, 'a new category comes with time to read it');
  const second = state.prompt;
  next();
  assert.equal(state.prompt, second);
  state.ends = 1;
  tick(room);
  assert.notEqual(state.prompt, second);
  const third = state.prompt;
  act(room, room.players[room.turn].id, { type: 'deepPass', serial: state.serial });
  assert.notEqual(state.prompt, third);
  assert.equal(new Set(state.seen).size, 4);
  const quick = game('puffer', 2, { deepLaps: 1 });
  const start = quick.deep!.prompt;
  for (let turn = 0; turn < 2; turn++) answer(quick, deepCategories[quick.deep!.index].answers[turn].label);
  assert.notEqual(quick.deep!.prompt, start);
});

test('Showdown rotates exhausted prompts, shortens clocks, and skips eliminated players', () => {
  const room = game('puffer', 3, { deepLives: 1, deepSeconds: 12 });
  const state = room.deep!;
  state.index = 4;
  state.seen = [4];
  state.serial = 4;
  state.lives.p2 = 0;
  state.used = deepCategories[4].answers.slice(0, -1).map(pick => ({ label: pick.label, player: 'p0', points: 0 }));
  answer(room, deepCategories[4].answers.at(-1)!.label);
  assert.equal(state.round, 2);
  assert.notEqual(state.index, 4);
  assert.notEqual(room.turn, 2);
  assert.ok(state.ends <= Date.now() + 13000);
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

test('all playable prompts have distinct answer sets and the minimum for their topic', () => {
  assert.ok(deepCategories.length >= 1000);
  assert.equal(new Set(deepCategories.map(c => c.prompt)).size, deepCategories.length);
  const signatures = new Set<string>();
  for (const category of deepCategories) {
    assert.ok(category.answers.length >= (category.limited ? 18 : 1000), category.prompt);
    const canonical = category.answers.map(a => a.keys[0]);
    assert.equal(new Set(canonical).size, canonical.length, category.prompt);
    const signature = createHash('sha256').update(canonical.sort().join('|')).digest('hex');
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
    const state = showdown.deep!;
    const category = deepCategories[state.index];
    state.used = category.answers.slice(0,-1).map(pick => ({label:pick.label,player:'p0',points:0}));
    answer(showdown, category.answers.at(-1)!.label);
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

test('recap gates the catalog until the match ends and preserves prompt ratings, picks and chaos-adjusted awards', () => {
  const room = game('points', 2, {deepRounds:2,chaosTableFlip:true});
  const state = room.deep!;
  state.index = 0;
  state.prompt = deepCategories[0].prompt;
  state.seen = [0];
  state.rarity = {};
  assert.throws(() => deepRecapPage(room,0,0,'all',''), /match ends/);
  assert.equal(view(room,'p0').deep?.recapPrompts,undefined);
  applyChaosDie(room,1);
  answer(room,'OKC');
  answer(room,'Lakers');
  assert.equal(state.recap.length,1);
  act(room,'p0',{type:'endGame'});
  assert.equal(view(room,'p0').deep?.recapPrompts?.length,2);
  const found = deepRecapPage(room,0,0,'picked','OKC');
  assert.deepEqual(found.rows,[{label:'Oklahoma City Thunder',picks:1,value:2,earned:4}]);
  assert.ok(deepRecapPage(room,0,0,'rare','').rows.every(row=>row.value===3));
  assert.ok(deepRecapPage(room,0,0,'common','').rows.every(row=>row.value===1));
  assert.throws(() => deepRecapPage(room,2,0,'all',''), /played prompt/);
});

test('Showdown recap paginates broad answer banks and distinguishes value from earned points', () => {
  const room = game('puffer',2,{deepLives:1});
  const index = deepCategories.findIndex(c => !c.limited);
  room.deep!.index = index;
  const pick = deepCategories[index].answers[0];
  answer(room,pick.label);
  room.deep!.ends=1;
  tick(room);
  const first = deepRecapPage(room,0,0,'all','');
  const second = deepRecapPage(room,0,50,'all','');
  assert.ok(first.total>=1000);
  assert.equal(first.rows.length,50);
  assert.equal(first.rows[0].picks,1);
  assert.equal(first.rows[0].earned,0);
  assert.ok(!second.rows.some(row => first.rows.some(a => a.label===row.label)));
});
