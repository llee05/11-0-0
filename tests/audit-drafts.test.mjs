import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import * as engine from '../dist/engine.js';
import {candidateFit} from '../dist/squad-strategy.js';
import {draftPolicy} from '../scripts/audit-drafts.mjs';

const db = openDatabase(':memory:');
engine.configureCatalogue(await readCatalogue(db));
db.close();

test('draft policies retain legal assignments and distinguish rating, outlook and added coverage', () => {
  for (const seed of [469626703, 469708457]) {
    const results = {};
    for (const policy of ['rating', 'profile', 'coverage']) {
      const {draft, picks} = draftPolicy(engine, candidateFit, policy, seed);
      assert.ok(engine.validSave(draft));
      let state = engine.initialState();
      for (const [slot, pick] of picks.entries()) {
        state = engine.drawOffer(state, engine.random(seed ^ Math.imul(slot + 1, 0x9E3779B1)));
        const {offer} = state;
        const eligible = offer.players.map(engine.playerById).filter(p => engine.canDraft(p, state.squad));
        const best = Math.max(...eligible.map(p => p.rating));
        assert.equal(best - engine.playerById(pick.id).rating, pick.gap);
        if (policy === 'rating') assert.equal(pick.gap, 0);
        if (policy === 'profile') assert.equal(pick.id, engine.rankedCandidates(offer, state.squad, state.traits, state.profiles)[0]);
        assert.deepEqual(draft.profiles[pick.id], offer.profiles[pick.id]);
        assert.equal(draft.traits[pick.id], offer.traits[pick.id]);
        state = engine.selectPlayer(state, pick.id, slot);
      }
      results[policy] = picks.map(p => p.id);
    }
    // Pick two is a 5-point profile trade in Russia 2018 or, in the
    // other draft, a 13-point trade for a new counter in Yugoslavia 1958.
    const second = policy => engine.playerById(results[policy][1]).name;
    if (seed === 469626703) {
      assert.equal(second('rating'), 'Vladimir Kramnik');
      assert.equal(second('profile'), 'Peter Svidler');
    } else {
      assert.equal(second('profile'), 'Aleksandar Matanovic');
      assert.equal(second('coverage'), 'Borislav Ivkov');
    }
  }
});

test('draft audit pairs every field and reuses identical seeded squads without losing observations', () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const report = JSON.parse(execFileSync(process.execPath,
    ['scripts/audit-drafts.mjs', '--runs', '1', '--workers', '2', '--offset', '100'], {cwd: root, timeout: 120000}));
  assert.equal(report.table.length, 18);
  assert.equal(report.trials[0].draftSeed, 469708457);
  assert.equal(report.tournamentsPlayed, 12);
  assert.equal(report.drafts.length, 2);
  assert.equal(report.hashes['squad-strategy.js'].length, 64);
  for (const [i, field] of report.fields.entries()) {
    const result = report.trials[0].results[i];
    assert.deepEqual(result.rating, result.profile);
    assert.ok(result.coverage.place >= 1 && result.coverage.place <= (field.format === 'swiss' ? 50 : 12));
    const row = report.table.find(r => r.format === field.format && r.difficulty === field.difficulty && r.policy === 'coverage');
    assert.equal(row.pairedMP.mean, result.coverage.mp - result.rating.mp);
    assert.equal(row.titleRate, Number(result.coverage.place === 1));
    assert.equal(row.matchWinRate, result.coverage.wins / 11);
  }
});

test('draft audit compares a candidate Quick Draft with main on the same seeds and engine', () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const report = JSON.parse(execFileSync(process.execPath,
    ['scripts/audit-drafts.mjs', '--runs', '1', '--workers', '2', '--offset', '100', '--candidate', 'dist'], {cwd: root, timeout: 120000}));
  // The working tree as its own candidate repeats Profile exactly and plays nothing extra.
  assert.deepEqual(report.candidateHashes, report.hashes);
  assert.equal(report.tournamentsPlayed, 12);
  assert.equal(report.trials[0].indices.candidate, report.trials[0].indices.profile);
  assert.deepEqual(report.trials[0].picks.candidate, report.trials[0].picks.profile);
  const row = report.overall.find(r => r.policy === 'candidate');
  assert.equal(row.picksDifferentFromMain, 0);
  assert.equal(row.differentFromProfileSquads, 0);
  assert.equal(row.pairedVsProfile.mean, 0);
  assert.equal(report.table.length, 24);
  for (const result of report.trials[0].results) assert.deepEqual(result.candidate, result.profile);
});

test('a clear leader survives both scouting policies and the remaining draft keeps the assigned profile', () => {
  const seed = 469609754;
  const offered = engine.drawOffer(engine.initialState(), engine.random(seed ^ 0x9E3779B1));
  assert.equal(offered.offer.nation, 'NOR-2022');
  const [leader, second] = offered.offer.players.map(engine.playerById).sort((a, b) => b.rating - a.rating);
  assert.equal(leader.personId, 'fide:1503014');
  assert.ok(leader.rating - second.rating > 100);
  for (const policy of ['rating', 'profile', 'coverage']) {
    const {draft, picks} = draftPolicy(engine, candidateFit, policy, seed);
    assert.equal(picks[0].id, leader.id);
    assert.deepEqual(draft.profiles[leader.id], offered.offer.profiles[leader.id]);
    assert.equal(draft.traits[leader.id], offered.offer.traits[leader.id]);
  }
});

test('a matched substitution keeps the same four teammates and every later offer assignment or rejects the pair', async () => {
  const {substitute, trace} = await import('../scripts/audit-draft-calibration.mjs');
  for (const [seed, slot] of [[469608757, 0], [469610751, 2]]) {
    const {picks} = draftPolicy(engine, candidateFit, 'profile', seed);
    const path = trace({draftSeed: seed, picks: {profile: picks}});
    const changed = substitute(path, seed, slot);
    if (slot === 0) {
      // Changing the Azerbaijan pick alters the later legal offer stream.
      assert.equal(changed, null);
      continue;
    }
    const retained = path.draft.squad.filter(id => id !== 'ENG-2008:fide:400041');
    assert.deepEqual(new Set(changed.squad), new Set([...retained, 'ENG-2008:fide:400025']));
    for (const id of retained) {
      assert.deepEqual(changed.profiles[id], path.draft.profiles[id]);
      assert.equal(changed.traits[id], path.draft.traits[id]);
    }
    assert.ok(engine.validSave(changed));
  }
});
