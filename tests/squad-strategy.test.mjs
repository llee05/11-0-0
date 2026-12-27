import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import {resolveBoard} from '../dist/engine-match.js';
import {playerFit, candidateFit, squadFit, reserveOptions, restTradeoff} from '../dist/squad-strategy.js';
import {configureCatalogue, initialState, completeDraft, random, startTournament, simulateRound,
  previewRound, rotateReserve, setBoardOrder, roundFixtures, validSave, restoreSave,
  drawOffer, selectPlayer, quickSim, canDraft, playerById, NATIONS, sortBoards, draftEstimates,
  rankedCandidates, planLineup} from '../dist/engine.js';
import {careerProfile} from '../dist/traits.js';
import {signed} from '../dist/app-markup.js';
import {nextFatigue, fixedProfile} from '../dist/player-profile.js';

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

// Concrete offers where a strictly lower-rated condition specialist suits the
// squad better. Traits and profiles are fixed here; none of these players has
// a career trait. The forecast check uses production fixtures (with their
// steered conditions) and the board resolver, averaged over round-robin seeds.
const specialistOffers = [
  {name: 'sharp squad', top: ['ESP-2020:fide:2205530', 'endgame', 'positional'], pick: ['ESP-2020:fide:2285525', 'sacrificer', 'attacking'],
    squad: [['attacker', 'attacking'], ['tactician', 'attacking'], ['dynamic', 'attacking']]},
  {name: 'technical squad', top: ['CZE-2014:fide:309095', 'attacker', 'attacking'], pick: ['CZE-2014:fide:316385', 'endgame', 'positional'],
    squad: [['endgame', 'positional'], ['rook', 'positional'], ['grinder', 'positional']]},
  {name: 'quiet squad', top: ['YUG-1956:chessmetrics:58111', 'tactician', 'attacking'], pick: ['YUG-1956:chessmetrics:44611', 'positional', 'positional'],
    squad: [['positional', 'positional'], ['coordinator', 'positional'], ['exchange', 'positional']]},
];
const drafted = ['AZE-2026:fide:13401653', 'AZE-2026:fide:13402129', 'AZE-2026:fide:13413937'], filler = 'NOR-2026:fide:1503707';
function specialistState({top, pick, squad}) {
  const nation = top[0].split(':')[0], players = NATIONS.find(n => n.id === nation).players;
  const offer = {nation, players: [...players],
    traits: Object.fromEntries(players.map(id => [id, id === top[0] ? top[1] : id === pick[0] ? pick[1] : careerProfile(playerById(id))?.trait ?? null])),
    profiles: Object.fromEntries(players.map(id => [id, id === top[0] ? profile(top[2]) : id === pick[0] ? profile(pick[2]) :
      {...profile('universal'), ...fixedProfile(playerById(id))}]))};
  return {...initialState(), squad: [...drafted, null, null], offer,
    traits: Object.fromEntries(drafted.map((id, i) => [id, squad[i][0]])),
    profiles: Object.fromEntries(drafted.map((id, i) => [id, profile(squad[i][1])]))};
}
const roundOneForecast = (state, [id, trait, style], seeds = 48) => {
  const squad = sortBoards([...drafted, id, filler]);
  const traits = {...state.traits, [id]: trait, [filler]: null}, profiles = {...state.profiles, [id]: profile(style), [filler]: profile('universal')};
  let total = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const match = previewRound(startTournament(squad, 'T', seed, traits, profiles, 'round-robin', 'normal'));
    total += match.boards.reduce((sum, b) => sum + (match.a === 'YOU' ? b.probabilities.win : b.probabilities.loss) + b.probabilities.draw / 2, 0);
  }
  return total / seeds;
};

test('three concrete offers prefer a strictly lower-rated specialist in the estimate, forecasts and comparison', async () => {
  const {ui} = await import('../dist/app-state.js');
  const {compareDraft} = await import('../dist/app-draft.js');
  const {copy} = await import('../dist/content.js');
  const nodes = new Map(), previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document'), previousState = ui.state;
  Object.defineProperty(globalThis, 'document', {configurable: true, value: {activeElement: {dataset: {}}, querySelector(selector) {
    if (!nodes.has(selector)) nodes.set(selector, {innerHTML: '', open: false, scrollTop: 0, classList: {toggle() {}}, focus() {}, showModal() {this.open = true;}});
    return nodes.get(selector);
  }}});
  try {
    for (const scenario of specialistOffers) {
      const state = specialistState(scenario), top = playerById(scenario.top[0]), pick = playerById(scenario.pick[0]);
      for (const id of [...drafted, filler, top.id, pick.id]) assert.equal(careerProfile(playerById(id)), undefined, id);
      const eligible = state.offer.players.filter(id => canDraft(playerById(id), state.squad)).map(playerById);
      assert.equal(Math.max(...eligible.map(p => p.rating)), top.rating, scenario.name);
      assert.ok(top.rating > pick.rating, scenario.name);
      const before = structuredClone(state), estimates = draftEstimates(state.offer, state.squad, state.traits, state.profiles);
      assert.deepEqual(state, before);
      assert.equal(estimates[0].id, pick.id, scenario.name);
      assert.equal(rankedCandidates(state.offer, state.squad, state.traits, state.profiles)[0], pick.id);
      const own = estimates[0], rival = estimates.find(e => e.id === top.id);
      assert.ok(own.individual < rival.individual, 'the specialist is weaker on their own');
      assert.ok(own.composition > rival.composition, 'and adds more to this squad');
      assert.ok(roundOneForecast(state, scenario.pick) > roundOneForecast(state, scenario.top), scenario.name);
      // Quick Draft follows the estimate for the same offer.
      assert.equal(completeDraft({...state, squad: [...drafted, null, null]}, random(1)).squad.includes(pick.id), true);
      ui.state = {...state, mode: 'classic'};
      compareDraft();
      const html = document.querySelector('#dialog-content').innerHTML;
      const tradeoff = copy.strategy.tradeoff(top.name, top.rating - pick.rating, signed(Number(((own.value - rival.value) * 100).toFixed(1))));
      assert.ok(html.includes(tradeoff.replaceAll('’', '’')), `${scenario.name}: ${tradeoff}`);
      assert.ok(html.includes(copy.strategy.bestFit));
      assert.ok(html.includes(copy.strategy.steers(copy.strategy.kinds[scenario.pick[1] === 'sacrificer' ? 'sharp' : scenario.pick[1] === 'endgame' ? 'technical' : 'quiet'])));
      ui.state = {...state, mode: 'expert'};
      compareDraft();
      const expert = document.querySelector('#dialog-content').innerHTML;
      assert.equal(expert.includes(copy.draft.squadEstimate), false);
      assert.equal(expert.includes(String(top.rating - pick.rating) + ' Elo below'), false);
    }
  } finally {
    ui.state = previousState;
    if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument); else delete globalThis.document;
  }
});

test('the close Spanish offer keeps the rating leader when both candidates overlap the sharp specialists', () => {
  const scenario = specialistOffers[0], state = specialistState(scenario);
  const [leader, specialist] = [scenario.top[0], scenario.pick[0]];
  state.offer.traits[leader] = state.offer.traits[specialist];
  state.offer.profiles[leader] = {...state.offer.profiles[specialist]};
  const {offer, squad, traits, profiles} = state;
  assert.deepEqual(candidateFit(offer.traits[leader], offer.profiles[leader], squad, traits, profiles).adds, []);
  const [best] = draftEstimates(offer, squad, traits, profiles);
  assert.equal(best.id, leader);
  const seed = 36, completed = completeDraft(state, random(seed ^ 0x5153494D)), result = quickSim(state, seed);
  assert.ok(completed.squad.includes(leader));
  assert.deepEqual(result.squad, completed.squad);
  assert.deepEqual(result.traits, completed.traits);
  assert.deepEqual(result.profiles, completed.profiles);
  assert.ok(validSave(result));
});

test('a close reserve decision flips when the stronger starter carries more fatigue than the rating gap', () => {
  const {top: [starter], pick: [reserve]} = specialistOffers[0];
  const roster = ['NOR-2022:fide:1503014', 'RUS-1998:fide:4100018', 'IND-2012:fide:5000017', starter, reserve];
  const team = startTournament(roster, 'T', 36).teams.find(t => t.id === 'YOU');
  for (const id of [starter, reserve]) {
    team.traits[id] = null;
    team.profiles[id] = profile('universal');
    team.forms[id] = 0;
  }
  const gap = playerById(starter).rating - playerById(reserve).rating;
  assert.ok(gap > 0 && gap < 38);
  // One remaining round, a neutral opponent and identical specialist profiles
  // isolate readiness. The other three players are clear rating leaders.
  assert.equal(planLineup(team, 1)[4], reserve);
  team.loads[starter] = 100;
  const before = structuredClone(team), trade = restTradeoff(team, starter);
  assert.equal(trade.restLoad, 70);
  assert.equal(trade.playPenalty, 38);
  assert.equal(planLineup(team, 1)[4], starter);
  assert.deepEqual(team, before);
});
