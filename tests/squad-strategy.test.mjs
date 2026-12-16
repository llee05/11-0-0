import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import {resolveBoard} from '../dist/engine-match.js';
import {playerFit, candidateFit, squadFit, reserveOptions, restTradeoff} from '../dist/squad-strategy.js';
import {configureCatalogue, initialState, completeDraft, random, startTournament, simulateRound,
  previewRound, rotateReserve, setBoardOrder, roundFixtures, validSave, restoreSave,
  drawOffer, selectPlayer, quickSim, canDraft, playerById} from '../dist/engine.js';
import {nextFatigue} from '../dist/player-profile.js';

const db = openDatabase(':memory:');
configureCatalogue(await readCatalogue(db));
db.close();
const profile = style => ({style, stamina: 3, consistency: 3, form: 0});
const player = (style, trait = null) => ({rating: 2720, style, trait});
const context = kind => ({kind, ending: null, timePressure: false});
const score = board => board.probabilities.win + board.probabilities.draw / 2;
const userMatch = matches => matches.find(m => m.a === 'YOU' || m.b === 'YOU');

test('draft fit identifies complementary conditions and shared options using style rules alone', () => {
  const traits = {a: null}, profiles = {a: profile('attacking')}, squad = ['a', null, null, null, null];
  assert.deepEqual(playerFit(null, profiles.a).conditions, ['sharp']);
  const positional = candidateFit(null, profile('positional'), squad, traits, profiles);
  assert.deepEqual(positional.adds, ['quiet', 'rook', 'minor']);
  assert.deepEqual(candidateFit('tactician', profile('attacking'), squad, traits, profiles).adds, []);
  assert.ok(candidateFit('counterattacker', profile('defensive'), squad, traits, profiles).addsCounters.includes('attacking'));
  assert.deepEqual(playerFit(null, null), {conditions: [], counters: [], cautions: []});
  assert.deepEqual(playerFit('universal', profile('universal')).conditions, []);
  assert.deepEqual(squadFit([null], {}, {}), []);
  // Readiness and source/game strength never create a hidden ranking in Expert.
  assert.deepEqual(playerFit(null, profile('attacking')), playerFit(null, {...profile('attacking'), form: -2, stamina: 5, consistency: 1, rating: 2000}));
});

test('complementary board assignments improve the simulated expectation through existing effects', () => {
  const attacker = player('attacking'), positional = player('positional'), other = player('universal');
  const suited = [resolveBoard(attacker, other, context('sharp'), true), resolveBoard(positional, other, context('quiet'), false)];
  const swapped = [resolveBoard(positional, other, context('sharp'), true), resolveBoard(attacker, other, context('quiet'), false)];
  assert.deepEqual(suited.map(b => b.a.styleBonus), [16, 12]);
  assert.deepEqual(swapped.map(b => b.a.styleBonus), [-6, -8]);
  assert.ok(suited.reduce((n, b) => n + score(b), 0) > swapped.reduce((n, b) => n + score(b), 0));
  // Both colours use the same specialist effect; colour itself stays in the resolver.
  for (const white of [false, true]) {
    const counter = player('defensive', 'counterattacker');
    const attacking = resolveBoard(counter, player('attacking', 'attacker'), context('sharp'), white);
    const opening = resolveBoard(counter, player('positional', 'preparation'), context('sharp'), white);
    assert.equal(attacking.a.styleBonus, 12);assert.equal(attacking.a.traitBonus, 64);
    assert.equal(opening.a.styleBonus, 0);assert.equal(opening.a.traitBonus, 0);
    const withoutCounter = resolveBoard(player('defensive'), player('attacking', 'attacker'), context('sharp'), white);
    assert.ok(score(attacking) > score(withoutCounter));
    assert.ok(playerFit(counter.trait, profile(counter.style)).counters.includes('attacking'));
  }
});

test('specialist and counter notes retain existing tradeoffs and blocking interactions', () => {
  assert.deepEqual(playerFit('rook', profile('positional')).conditions, ['rook']);
  assert.ok(playerFit('practical', profile('defensive')).conditions.includes('pressure'));
  assert.ok(playerFit('specialist', profile('attacking')).cautions.includes('unorthodox'));
  assert.ok(playerFit('innovator', profile('attacking')).counters.includes('theory'));
  assert.ok(playerFit('attacker', profile('attacking')).cautions.includes('prophylaxis'));
  const sharp = context('sharp');
  assert.equal(resolveBoard(player('attacking', 'attacker'), player('universal'), sharp, true).a.traitBonus, 64);
  assert.equal(resolveBoard(player('attacking', 'attacker'), player('defensive', 'prophylaxis'), sharp, true).a.traitBonus, 32);
});

test('reserve alternatives match played forecasts and exact-slot recovery in both formats without mutations', () => {
  const draft = completeDraft(initialState(), random(36));
  for (const format of ['swiss', 'round-robin']) {
    let t = startTournament(draft.squad, draft.teamName, 36, draft.traits, draft.profiles, format);
    for (let round = 0; round < 4; round++) t = simulateRound(t);
    t = setBoardOrder(t, t.squad.slice(0, 4).reverse());
    const before = structuredClone(t), fixtures = roundFixtures(t), current = previewRound(t);
    const baseline = simulateRound(t), own = t.teams.find(team => team.id === 'YOU');
    const options = reserveOptions(t);
    assert.equal(options.length, 4);assert.deepEqual(t, before);
    for (const option of options) {
      const changed = rotateReserve(t, option.slot), forecast = previewRound(changed);
      assert.equal(changed.squad[option.slot], t.squad[4]);assert.equal(changed.squad[4], option.rest);
      assert.deepEqual(roundFixtures(changed), fixtures);
      const result = simulateRound(changed), match = userMatch(result.rounds.at(-1));
      const us = match.a === 'YOU', played = us ? match.boards[option.slot].a : match.boards[option.slot].b;
      const priorBoard = current.boards[option.slot], priorScore = (us ? priorBoard.probabilities.win : priorBoard.probabilities.loss) + priorBoard.probabilities.draw / 2;
      assert.equal(played.id, option.incoming);assert.equal(played.rating, option.player.rating);
      assert.deepEqual(match.boards[option.slot].probabilities, forecast.boards[option.slot].probabilities);
      assert.equal(option.change, option.score - priorScore);
      const trade = restTradeoff(own, option.rest);
      assert.equal(trade.playLoad, baseline.loads[option.rest]);
      assert.equal(trade.restLoad, result.loads[option.rest]);
      for (const [next, penalty] of [[baseline, trade.playPenalty], [rotateReserve(result, option.slot), trade.restPenalty]]) {
        const future = previewRound(next);
        const returning = future.boards[option.slot][future.a === 'YOU' ? 'a' : 'b'];
        assert.equal(returning.id, option.rest);
        assert.equal(returning.fatigue, penalty);
      }
      assert.equal(result.loads[option.rest], nextFatigue(t.loads[option.rest], false, own.profiles[option.rest]));
      assert.equal(result.loads[option.incoming], nextFatigue(t.loads[option.incoming], true, own.profiles[option.incoming]));
      for (let i = 0; i < 4; i++) if (i !== option.slot) assert.deepEqual(match.boards[i], userMatch(baseline.rounds.at(-1)).boards[i]);
      assert.deepEqual(result.rounds.at(-1).filter(m => m.a !== 'YOU' && m.b !== 'YOU'), baseline.rounds.at(-1).filter(m => m.a !== 'YOU' && m.b !== 'YOU'));
    }
    assert.deepEqual(t, before);
  }
  assert.deepEqual(reserveOptions(null), []);
  assert.deepEqual(reserveOptions({round: 11}), []);
});

test('strategy notes and reserve previews leave existing version-four saves unchanged across restore', () => {
  const draft = completeDraft(initialState(), random(71));
  const active = {...draft, phase: 'tournament', tournament: startTournament(draft.squad, draft.teamName, 71, draft.traits, draft.profiles)};
  const completed = quickSim(draft, 71);
  for (const original of [initialState(), draft, active, completed]) {
    const json = JSON.stringify(original), restored = restoreSave(JSON.parse(json));
    assert.ok(validSave(restored));assert.equal(JSON.stringify(restored), json);
    squadFit(restored.squad, restored.traits, restored.profiles);
    reserveOptions(restored.tournament);
    assert.equal(JSON.stringify(restored), json);
    assert.equal(Object.hasOwn(restored, 'strategy'), false);
    assert.equal(Object.hasOwn(restored, 'format'), false);
  }
});

test('reading fit notes throughout a seeded draft and after reload keeps offers and results deterministic', () => {
  let a = initialState(), b = restoreSave(JSON.parse(JSON.stringify(a)));
  const rngA = random(731), rngB = random(731);
  for (let slot = 0; slot < 5; slot++) {
    a = drawOffer(a, rngA);b = drawOffer(b, rngB);
    assert.deepEqual(a.offer, b.offer);
    const before = structuredClone(a);
    for (const id of a.offer.players) candidateFit(a.offer.traits[id], a.offer.profiles[id], a.squad, a.traits, a.profiles);
    assert.deepEqual(a, before);
    const id = a.offer.players.find(id => canDraft(playerById(id), a.squad));
    a = selectPlayer(a, id, slot);b = selectPlayer(b, id, slot);
    a = restoreSave(JSON.parse(JSON.stringify(a)));
    assert.deepEqual(a, b);
  }
  const one = quickSim(a, 1), two = quickSim(b, 1);
  assert.deepEqual(one, two);assert.ok(validSave(one));
});

test('rest costs compare the next round after playing or sitting, including grinders and caps', () => {
  const team = {profiles: {a: {stamina: 3}, b: {stamina: 5}, c: {stamina: 1}},
    traits: {a: null, b: 'grinder', c: null}, loads: {a: 47, b: 60, c: 6}};
  assert.deepEqual(restTradeoff(team, 'a'), {restLoad: 17, playLoad: 58, restPenalty: 0, playPenalty: 17});
  assert.deepEqual(restTradeoff(team, 'b'), {restLoad: 30, playLoad: 69, restPenalty: 1.5, playPenalty: 11.25});
  assert.deepEqual(restTradeoff(team, 'c'), {restLoad: 0, playLoad: 19, restPenalty: 0, playPenalty: 0});
  team.loads.c = 99;
  assert.deepEqual(restTradeoff(team, 'c'), {restLoad: 69, playLoad: 100, restPenalty: 22.5, playPenalty: 38});
  assert.equal(team.loads.c, 99);
});
