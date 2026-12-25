import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import * as engine from '../dist/engine.js';
import {boardPlacementOptions, matchupStatus} from '../dist/squad-strategy.js';
import {resolveBoard} from '../dist/engine-match.js';
import {permutations, captainLineup, playPolicy, meanCI, summarize} from '../scripts/audit-captaincy.mjs';

const db = openDatabase(':memory:'); engine.configureCatalogue(await readCatalogue(db)); db.close();
const draft = engine.completeDraft(engine.initialState(), engine.random(41));
const userMatch = t => t.rounds.at(-1).find(m => m.a === 'YOU' || m.b === 'YOU');
const boardScore = (b, us) => (us ? b.probabilities.win : b.probabilities.loss) + b.probabilities.draw / 2;
const total = m => m.boards.reduce((sum, b) => sum + boardScore(b, m.a === 'YOU'), 0);

test('all starter swaps match the played forecast, retaining fixture, other boards and readiness', () => {
  const sides = new Set();
  for (const format of ['swiss', 'round-robin']) {
    let t = engine.startTournament(draft.squad, draft.teamName, 41, draft.traits, draft.profiles, format);
    for (let round = 0; round < 3; round++) {
      const before = structuredClone(t), current = engine.previewRound(t), fixtures = engine.roundFixtures(t);
      sides.add(current.a === 'YOU');
      const options = boardPlacementOptions(t);
      assert.equal(options.length, 4);
      for (const [slot, choices] of options.entries()) {
        assert.equal(choices.length, 3);
        for (const choice of choices) {
          const order = t.squad.slice(0, 4);
          [order[slot], order[choice.from]] = [order[choice.from], order[slot]];
          const moved = engine.setBoardOrder(t, order), forecast = engine.previewRound(moved);
          assert.deepEqual(engine.roundFixtures(moved), fixtures);
          const played = userMatch(engine.simulateRound(moved)), us = played.a === 'YOU';
          assert.deepEqual(played.boards.map(b => b.probabilities), forecast.boards.map(b => b.probabilities));
          assert.ok(Math.abs(choice.change - (total(played) - total(current))) < 1e-12);
          assert.equal(choice.score, boardScore(played.boards[slot], us));
          assert.equal(choice.here, boardScore(played.boards[slot], us) - boardScore(current.boards[slot], us));
          assert.equal(choice.there, boardScore(played.boards[choice.from], us) - boardScore(current.boards[choice.from], us));
          assert.deepEqual(choice.player, us ? forecast.boards[slot].a : forecast.boards[slot].b);
          assert.deepEqual(choice.opponent, us ? forecast.boards[slot].b : forecast.boards[slot].a);
          for (let i = 0; i < 4; i++) if (i !== slot && i !== choice.from) assert.deepEqual(played.boards[i].probabilities, current.boards[i].probabilities);
          for (const b of forecast.boards) for (const p of [b.a, b.b]) {
            const original = current.boards.flatMap(b => [b.a, b.b]).find(original => original.id === p.id && original.personId === p.personId);
            assert.equal(p.performance, original.performance);
            assert.equal(p.fatigueLoad, original.fatigueLoad);
          }
        }
      }
      assert.deepEqual(t, before);
      t = engine.simulateRound(t);
    }
  }
  assert.equal(sides.size, 2);
  assert.deepEqual(boardPlacementOptions(null), []);
  assert.deepEqual(boardPlacementOptions({round: 11}), []);
});

test('condition and opponent notes reflect conditional specialists and bounded counters', () => {
  const ready = (rating, trait, style) => ({rating, baseRating: rating, fatigue: 0, formBonus: 0, performance: 0, trait, style});
  const context = kind => ({kind, ending: null, timePressure: false});
  const attacker = ready(2700, 'attacker', 'attacking'), stronger = ready(2750, null, 'universal');
  for (const white of [true, false]) {
    const sharp = resolveBoard(attacker, stronger, context('sharp'), white);
    assert.ok(sharp.a.rating > sharp.b.rating);
    assert.equal(matchupStatus(sharp.a, sharp.b, sharp.context).condition, 'preferred');
    const quiet = resolveBoard(attacker, stronger, context('quiet'), white);
    assert.ok(quiet.a.rating < quiet.b.rating);
    assert.equal(matchupStatus(quiet.a, quiet.b, quiet.context).condition, 'other');
    const counter = resolveBoard(ready(2700, 'counterattacker', 'defensive'), attacker, context('sharp'), white);
    assert.equal(matchupStatus(counter.a, counter.b, counter.context).opponentEffect, 76);
    const blocked = resolveBoard(attacker, ready(2750, 'prophylaxis', 'defensive'), context('sharp'), white);
    assert.equal(matchupStatus(blocked.a, blocked.b, blocked.context).opponentEffect, -32);
  }
});

test('audit policies are pure, deterministic and Quick Sim uses the exact production policy', () => {
  assert.equal(permutations([1, 2, 3, 4, 5]).length, 120);
  assert.equal(new Set(permutations([1, 2, 3, 4, 5]).map(a => a.join(','))).size, 120);
  for (const format of ['swiss', 'round-robin']) for (const difficulty of ['normal', 'master', 'grandmaster']) {
    const d = {...draft, format, difficulty};
    const t = engine.startTournament(d.squad, d.teamName, 41, d.traits, d.profiles, format, difficulty), before = structuredClone(t);
    const quick = engine.applyRecommendedLineup(t), boards = captainLineup(engine, t, 'boards');
    const teams = engine.previewTeams(t), fixture = engine.roundFixtures(t).find(m => m.a === 'YOU' || m.b === 'YOU');
    const side = fixture.a === 'YOU' ? 'a' : 'b', own = t.teams[0];
    const matchup = {opponent: teams.find(team => team.id === (side === 'a' ? fixture.b : fixture.a)), boards: fixture.boards, side};
    assert.equal(boards.squad[4], quick.squad[4]);
    assert.ok(engine.lineupExpectation(own, boards.squad, matchup) >= engine.lineupExpectation(own, quick.squad, matchup) - 1e-12);
    assert.deepEqual(t, before);
    const row = playPolicy(engine, d, 41, 'quick'), completed = engine.quickSim(d, 41);
    assert.equal(row.mp, completed.tournament.teams[0].mp);
    assert.equal(row.bp, completed.tournament.teams[0].bp);
    assert.equal(row.wins, completed.tournament.teams[0].w);
    assert.ok(row.mp >= 0 && row.mp <= 22 && row.bp >= 0 && row.bp <= 44);
    assert.ok(row.place >= 1 && row.place <= (format === 'swiss' ? 50 : 12));
    assert.ok(engine.validSave(completed));
    assert.deepEqual(engine.restoreSave(structuredClone(completed)), completed);
  }
});

test('paired intervals use within-squad differences and distributions retain every trial', () => {
  assert.equal(meanCI([2, 2, 2]).mean, 2);
  assert.deepEqual(meanCI([2, 2, 2]).interval95, [2, 2]);
  assert.equal(meanCI([1]).interval95, null);
  const rows = [10, 12, 14].map(mp => ({outcomes: {quick: {mp, bp: mp * 2, place: 4, wins: 5, restChanges: 2, meanFatiguePenalty: 5},
    boards: {mp: mp + 1, bp: mp * 2 + 1, place: 3, wins: 6, restChanges: 3, meanFatiguePenalty: 4}}}));
  const report = summarize(rows, ['quick', 'boards']);
  assert.deepEqual(report[1].paired.mp, {mean: 1, interval95: [1, 1]});
  assert.deepEqual(report[1].paired.place, {mean: -1, interval95: [-1, -1]});
  assert.equal(Object.values(report[1].mpDistribution).reduce((n, v) => n + v), 3);
});

test('CLI captaincy results are identical across worker counts and snapshot their rules', () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const run = workers => JSON.parse(execFileSync(process.execPath, ['scripts/audit-captaincy.mjs', '--runs', '1', '--workers', String(workers),
    '--formats', 'round-robin', '--difficulties', 'normal,master', '--policies', 'quick,boards'], {cwd: root, encoding: 'utf8', timeout: 120000}));
  const a = run(1), b = run(2);
  assert.deepEqual(a, b);
  assert.equal(a.table.length, 2);
  assert.match(a.assignmentsHash, /^[a-f0-9]{64}$/);
  assert.ok(Object.hasOwn(a.hashes, 'engine-planning.js'));
});

test('recovery planning can deliberately accept a lower current-round expectation', () => {
  const d = engine.completeDraft(engine.initialState(), engine.random(5));
  // Tournament seed 43 reaches a ninth round where recovery and immediate planning
  // differ (seed 25 did under historical-fields-2, whose Swiss Normal field differs).
  let t = engine.startTournament(d.squad, d.teamName, 43, d.traits, d.profiles);
  for (let round = 0; round < 8; round++) t = engine.simulateRound(engine.applyRecommendedLineup(t));
  const own = t.teams[0], fixture = engine.roundFixtures(t).find(m => m.a === 'YOU' || m.b === 'YOU');
  const side = fixture.a === 'YOU' ? 'a' : 'b';
  const matchup = {opponent: engine.previewTeams(t).find(team => team.id === (side === 'a' ? fixture.b : fixture.a)), boards: fixture.boards, side};
  const immediate = engine.planLineup(own, 1, matchup, t.squad), recovery = engine.planLineup(own, 3, matchup, t.squad);
  assert.notEqual(immediate[4], recovery[4]);
  assert.ok(engine.lineupExpectation(own, immediate, matchup) > engine.lineupExpectation(own, recovery, matchup) + 0.06);
  assert.ok(own.loads[recovery[4]] > own.loads[immediate[4]]);
  const rested = engine.simulateRound(engine.applyRecommendedLineup(t));
  assert.equal(rested.loads[recovery[4]], Math.max(0, own.loads[recovery[4]] - 30));
  assert.equal(t.loads[recovery[4]], own.loads[recovery[4]]);
});

test('new read-only consequences preserve in-progress and completed saves byte for byte', () => {
  for (const format of ['swiss', 'round-robin']) {
    let state = {...draft, format, phase: 'tournament', tournament: engine.startTournament(draft.squad, draft.teamName, 41, draft.traits, draft.profiles, format)};
    for (let round = 0; round < 11; round++) {
      state.tournament = captainLineup(engine, state.tournament, 'boards');
      const saved = JSON.stringify(state);
      boardPlacementOptions(state.tournament);
      assert.equal(JSON.stringify(state), saved);
      assert.ok(engine.validSave(state));
      assert.equal(JSON.stringify(engine.restoreSave(JSON.parse(saved))), saved);
      state.tournament = engine.simulateRound(state.tournament);
    }
    state.phase = 'results';
    const saved = JSON.stringify(state);
    assert.ok(engine.validSave(state));
    assert.equal(JSON.stringify(engine.restoreSave(JSON.parse(saved))), saved);
  }
  const completed = engine.quickSim(engine.initialState(), 1), saved = JSON.stringify(completed);
  boardPlacementOptions(completed.tournament);
  assert.ok(engine.validSave(completed));
  assert.equal(JSON.stringify(engine.restoreSave(JSON.parse(saved))), saved);
});

test('specialist placement equals the best played arrangement and changes nothing until applied', async () => {
  const {specialistOrder} = await import('../dist/squad-strategy.js');
  const sides = new Set();
  let moved = 0;
  for (const format of ['swiss', 'round-robin']) {
    let t = engine.startTournament(draft.squad, draft.teamName, 41, draft.traits, draft.profiles, format);
    for (let round = 0; round < 11 && (round < 4 || sides.size < 2); round++) {
      const before = structuredClone(t), current = engine.previewRound(t), fixtures = engine.roundFixtures(t);
      sides.add(current.a === 'YOU');
      const plan = specialistOrder(t);
      assert.deepEqual(t, before);
      assert.deepEqual([...plan.order].sort(), t.squad.slice(0, 4).sort());
      let best = -Infinity;
      for (const order of permutations(t.squad.slice(0, 4))) {
        const played = userMatch(engine.simulateRound(engine.setBoardOrder(t, order)));
        best = Math.max(best, total(played));
      }
      const applied = engine.setBoardOrder(t, plan.order), played = userMatch(engine.simulateRound(applied));
      assert.deepEqual(engine.roundFixtures(applied), fixtures);
      assert.ok(Math.abs(total(played) - best) < 1e-12);
      assert.ok(Math.abs(plan.change - (total(played) - total(current))) < 1e-12);
      assert.ok(plan.change >= 0);
      assert.equal(plan.moves.length === 0, plan.order.every((id, i) => id === t.squad[i]));
      for (const move of plan.moves) {
        assert.equal(plan.order[move.to], move.id);assert.equal(t.squad[move.from], move.id);
        assert.deepEqual(move.context, current.boards[move.to].context);
      }
      moved += plan.moves.length;
      t = engine.simulateRound(t);
    }
  }
  assert.equal(sides.size, 2);
  assert.ok(moved > 0);
  assert.equal(specialistOrder(null), null);
  assert.equal(specialistOrder({round: 11}), null);
});
