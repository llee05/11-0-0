import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import * as engine from '../dist/engine.js';
import {ratingGap, compareSource, rosterFacts, traceDraft} from '../scripts/audit-refinement.mjs';
import {alignPlayerMaps, verifySave} from '../scripts/verify-refinement-saves.mjs';
import {V8_LINE} from './machine-roundoff.mjs';
import {rankedState, rankedAction, completeRankedDraft} from '../dist/ranked-run.js';
import {rankedTicket} from '../scripts/ruleset-guard.mjs';
import {ACCEPTANCE, compareBalance} from '../scripts/compare-balance.mjs';
import {benchmark} from '../scripts/benchmark-refinement.mjs';

const db = openDatabase(':memory:');
const catalogue = await readCatalogue(db);
db.close();
engine.configureCatalogue(catalogue);

test('source and game leaders can differ and ties cost zero regardless of offer order', () => {
  const a = {id: 'a', rawRating: 2700, rating: 2800};
  const b = {id: 'b', rawRating: 2750, rating: 2750};
  const c = {id: 'c', rawRating: 2750, rating: 2740};
  assert.deepEqual(ratingGap([a, b, c], c, 'rawRating'), {highest: 'b', gap: 0});
  assert.deepEqual(ratingGap([a, b, c], c, 'rating'), {highest: 'a', gap: 60});
});

test('source strategy follows legal offers and the paired audit preserves the measured profile path', () => {
  const report = JSON.parse(execFileSync(process.execPath, ['scripts/audit-drafts.mjs', '--runs', '1',
    '--offset', '100', '--workers', '1'], {cwd: fileURLToPath(new URL('../', import.meta.url))}));
  const [trial] = report.trials;
  const source = traceDraft(trial.draftSeed);
  assert.ok(engine.validSave(source.draft));
  assert.ok(source.picks.every(p => p.source.gap === 0));
  const result = compareSource(report);
  assert.equal(result.picks, 5);
  assert.equal(result.belowGame, report.overall.find(p => p.policy === 'profile').lower);
  // This seed's Profile and rating squads coincide. Check against all six
  // recorded scores, without turning them into six independent trials.
  assert.equal(result.differentRatingSquads, 0);
  assert.deepEqual(result.rows[0].delta, trial.results.map(r => r.profile.mp - r.rating.mp));
  assert.equal(result.profileMinusSourceMP.interval95, null);
  trial.picks.profile[0].gap++;
  assert.throws(() => compareSource(report), assert.AssertionError);
});

test('field summaries count repeat registrations and exclude the fifth player from the seeding mean', () => {
  const field = rosterFacts({format: 'swiss', difficulty: 'master'}, [736, 737]);
  assert.equal(field.registrations, 98);
  assert.equal(field.distinctFields, 1);
  assert.equal(field.distinctTeams, 49);
  assert.equal(field.maxFour, 11221 / 4); // Soviet Union, 1950
  assert.ok(field.meanFifth < field.meanFour);
  const normal = rosterFacts({format: 'round-robin', difficulty: 'normal'}, [736, 737]);
  assert.equal(normal.registrations, 22);
  assert.equal(normal.distinctFields, 2);
});

test('benchmark records every board, excludes warmup and distinguishes encoded bytes from characters', () => {
  const result = benchmark(catalogue, 1);
  assert.equal(result.fields.length, 6);
  for (const {format, save, samples} of result.fields) {
    assert.equal(save.boards, 11 * 4 * (format === 'swiss' ? 25 : 6));
    assert.ok(save.bytes > save.characters);
    assert.ok(save.characters > save.boardCharacters && save.boardCharacters > save.reportCharacters);
    assert.equal(samples.length, 1);
    for (const key of ['quickSim', 'rankedReplay', 'stringify', 'parse', 'restore']) {
      assert.ok(samples[0][key].wallMs >= 0 && samples[0][key].cpuMs >= 0);
    }
  }
});

test('a current ticket still needs its actual decisions to reproduce the saved tournament', () => {
  const start = rankedState(rankedTicket({format:'round-robin', difficulty:'normal'}, 1));
  const game = rankedAction(completeRankedDraft(start), {type:'start'});
  const raw = JSON.stringify(game);
  assert.equal(verifySave(raw, V8_LINE), 'unchanged');
  assert.equal(verifySave(raw, 'other'), 'unchanged');
  let played = game;
  for (let round = 0; round < 3; round++) {
    played = rankedAction(played, {type:'play', lineup:played.tournament.squad});
    assert.equal(verifySave(JSON.stringify(played), V8_LINE), 'unchanged');
  }
  const swap = {type:'swap', a:0, b:4};
  game.ranked.actions.splice(-1, 0, swap);
  assert.equal(verifySave(JSON.stringify(game), V8_LINE), 'ranked actions differ');
  game.tournament.seed++;
  assert.equal(verifySave(JSON.stringify(game), V8_LINE), 'rejected');
});

test('only the reconstructed user maps may differ in insertion order, never keys or values', () => {
  const maps = {loads:{a:5, b:9}, streaks:{a:1, b:2}};
  const saved = {...maps, teams:[{id:'YOU', ...maps}, {id:'other', ...maps}]};
  const raw = JSON.stringify(saved);
  const replay = structuredClone(saved);
  replay.loads = {b:9, a:5};
  replay.teams[0].streaks = {b:2, a:1};
  replay.teams[1].loads = {b:9, a:5};
  assert.ok(alignPlayerMaps(replay, saved));
  assert.equal(JSON.stringify(replay.loads), JSON.stringify(saved.loads));
  assert.equal(JSON.stringify(replay.teams[0]), JSON.stringify(saved.teams[0]));
  assert.notEqual(JSON.stringify(replay.teams[1]), JSON.stringify(saved.teams[1]));
  assert.equal(JSON.stringify(saved), raw);
  for (const loads of [{a:9, b:5}, {a:5, c:9}, {a:5}, {a:5, b:9, c:0}]) {
    assert.equal(alignPlayerMaps({...structuredClone(saved), loads}, saved), false);
  }
});

test('a mixed-year offer changes the source-only path and keeps all subsequent picks legal', () => {
  const {picks, draft} = traceDraft(469616733);
  const [first] = picks;
  assert.equal(first.id, 'LEGENDS-3:chessmetrics:58966');
  assert.equal(first.game.highest, 'LEGENDS-3:chessmetrics:67035');
  assert.ok(first.game.gap > 0);
  assert.equal(picks[2].id, 'RUS-2004:fide:4100018');
  assert.ok(engine.validSave(draft));
});

test('recorded main audits reproduce the published counts and preserve every failing draft row', () => {
  // The independent oracle is the December 26 integration report.
  for (const [set, d, s, counts, lower] of [
    ['baseline', 0, 0, [58, 11, 4, 54, 11, 2], 67],
    ['confirmation', 20000, 4096, [59, 13, 1, 62, 10, 2], 69],
  ]) {
    const path = new URL('../reports/refinement-' + set + '-2026-12-27.json', import.meta.url);
    const report = JSON.parse(readFileSync(path));
    assert.deepEqual(report.acceptance, ACCEPTANCE);
    assert.equal(report.difficulty.identity.opponentPolicy, 'historical-fields-3');
    assert.equal(report.difficulty.identity.offset, d);
    assert.equal(report.drafts.identity.offset, s);
    assert.equal(report.drafts.picks, 1280);
    assert.equal(report.drafts.policies.profile.lowerRated, lower);
    assert.deepEqual(report.difficulty.fields.map(row => row.exceptional.perfect), counts);
    const {rows} = compareBalance(report, report.difficulty, report.drafts);
    assert.equal(rows.filter(row => row.status === 'FAIL').length, s === 0 ? 2 : 3);
    assert.ok(rows.filter(row => row.check.startsWith('ordinary')).every(row => row.delta === 0));
  }
});
