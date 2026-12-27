// Supplement the two unchanged balance audits. Read reports from this tree,
// reconstruct the offers and fields, and play only new source-rating squads.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import * as engine from '../dist/engine.js';
import {HISTORICAL_OPPONENTS, sourceNationById, tournamentOpponents} from '../dist/engine-catalogue.js';
import {formatById} from '../dist/tournament-formats.js';
import {meanCI, playPolicy} from './audit-captaincy.mjs';
import {snapshotModules} from './audit-modules.mjs';
import {GUARD_FIELDS, loadCatalogue, replayIdentity} from './ruleset-guard.mjs';

const mean = values => values.reduce((sum, v) => sum + v, 0) / values.length;
const hash = data => createHash('sha256').update(data).digest('hex');

// Keep the first eligible offer member on ties, as audit-drafts does.
// A tie with the highest rating is never a sacrifice.
const leader = (players, key) => players.reduce((a, b) => b[key] > a[key] ? b : a);
export function ratingGap(players, pick, key) {
  const highest = leader(players, key);
  return {highest: highest.id, gap: highest[key] - pick[key]};
}

// Follow each policy's own legal offers. Identical slot seeds do not guarantee
// identical offers once two policies have picked different people.
export function traceDraft(seed, profilePicks) {
  const picks = [];
  let state = engine.initialState();
  for (let slot = 0; slot < 5; slot++) {
    state = engine.drawOffer(state, engine.random(seed ^ Math.imul(slot + 1, 0x9E3779B1)));
    const players = state.offer.players.map(engine.playerById).filter(p => engine.canDraft(p, state.squad));
    const id = profilePicks ? profilePicks[slot].id : leader(players, 'rawRating').id;
    const player = players.find(p => p.id === id);
    assert.ok(player, 'Pick missing from this seeded offer');
    const game = ratingGap(players, player, 'rating');
    const source = ratingGap(players, player, 'rawRating');
    if (profilePicks) {
      assert.equal(game.highest, profilePicks[slot].highest);
      assert.equal(game.gap, profilePicks[slot].gap);
    }
    picks.push({id, game, source});
    state = engine.selectPlayer(state, id, slot);
  }
  return {picks, draft: {...state, squad: engine.sortBoards(state.squad)}};
}

export function compareSource(report) {
  const {trials, fields, drafts} = report;
  assert.equal(trials.length, report.runs);
  assert.equal(hash(JSON.stringify(drafts)), report.assignmentsHash);
  const rows = trials.map(({draftSeed, seed, picks, indices, results}) => {
    const profile = traceDraft(draftSeed, picks.profile);
    assert.deepEqual(profile.draft, drafts[indices.profile]);
    const source = traceDraft(draftSeed);
    const same = JSON.stringify(source.draft) === JSON.stringify(drafts[indices.rating]);
    const delta = fields.map((field, i) => {
      const outcome = same ? results[i].rating : playPolicy(engine, {...source.draft, ...field}, seed, 'boards');
      return results[i].profile.mp - outcome.mp;
    });
    return {draftSeed, seed, same, source: source.picks.map(p => p.id), profile: profile.picks, delta};
  });
  const picks = rows.flatMap(row => row.profile);
  return {
    offset: report.offset, assignmentsHash: report.assignmentsHash, picks: picks.length,
    belowGame: picks.filter(p => p.game.gap > 0).length,
    belowSource: picks.filter(p => p.source.gap > 0).length,
    differentLeaders: picks.filter(p => p.source.highest !== p.game.highest).length,
    differentRatingSquads: rows.filter(row => !row.same).length,
    profileMinusSourceMP: meanCI(rows.map(row => mean(row.delta))),
    fields: fields.map((field, i) => ({...field, profileMinusSourceMP: meanCI(rows.map(row => row.delta[i]))})),
    rows,
  };
}

export function rosterFacts({format, difficulty}, seeds) {
  const count = formatById(format).teams - 1;
  const teams = new Set(), strengths = [], reserves = [], fields = new Set();
  let belowCutoff = 0, secondTeams = 0;
  for (const seed of seeds) {
    const field = tournamentOpponents(difficulty, count, seed);
    assert.equal(field.length, count);
    const people = new Set(), federations = new Map();
    fields.add(hash(JSON.stringify(field.map(team => team.players))));
    for (const team of field) {
      teams.add(team.id);
      const players = team.players.map(engine.playerById);
      assert.equal(players.length, 5);
      const limit = difficulty === 'grandmaster' || (difficulty === 'master' && format === 'swiss') ? 2 : 1;
      federations.set(team.code, (federations.get(team.code) ?? 0) + 1);
      assert.ok(federations.get(team.code) <= limit, team.id);
      for (const [i, p] of players.entries()) {
        assert.ok(!people.has(p.personId), p.personId);
        people.add(p.personId);
        assert.equal(p.federation, team.code);
        assert.ok(!i || players[i - 1].rating >= p.rating, team.id);
        const nation = sourceNationById(p.nation);
        assert.equal(nation.kind, 'country');
        assert.ok(nation.players.includes(p.id));
        if (difficulty !== 'grandmaster') {
          assert.equal(team.id, 'historical:' + nation.id);
          assert.equal(team.year, p.year);
        }
      }
      if (difficulty !== 'grandmaster' && players.every(p => p.rawRating < 2700)) belowCutoff++;
      if (team.division === 'B') secondTeams++;
      strengths.push(mean(players.slice(0, 4).map(p => p.rating)));
      reserves.push(players[4].rating);
    }
  }
  return {format, difficulty, seeds: seeds.length, distinctFields: fields.size, distinctTeams: teams.size,
    registrations: strengths.length, meanFour: mean(strengths), meanFifth: mean(reserves),
    minFour: Math.min(...strengths), maxFour: Math.max(...strengths),
    belowDraftCutoff: difficulty === 'grandmaster' ? null : belowCutoff, secondTeams};
}

async function audit(difficulty, drafts) {
  await loadCatalogue();
  const identity = replayIdentity();
  const {hashes} = await snapshotModules(file => readFileSync(new URL('../dist/' + file, import.meta.url), 'utf8'),
    undefined, ['squad-strategy.js']);
  assert.equal(difficulty.catalogueRelease, identity.catalogueRelease);
  assert.equal(drafts.release, identity.catalogueRelease);
  assert.equal(difficulty.opponentPolicy, identity.opponentPolicy);
  assert.equal(difficulty.rules, identity.rulesVersion);
  assert.equal(drafts.rules, identity.rulesVersion);
  assert.deepEqual(drafts.hashes, hashes, 'Use draft reports from this engine');
  for (const [file, digest] of Object.entries(difficulty.hashes)) assert.equal(hashes[file], digest, file);
  const rosters = GUARD_FIELDS.map(field => {
    const seeds = difficulty.trials.filter(t => t.cohort === 'overall' && t.format === field.format &&
      t.difficulty === field.difficulty).map(t => t.seed);
    assert.equal(new Set(seeds).size, difficulty.overall);
    return rosterFacts(field, seeds);
  });
  return {identity, node: process.version, hashes, historicalRosters: HISTORICAL_OPPONENTS.length,
    difficultyOffset: difficulty.offset, rosters, draft: compareSource(drafts)};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const {values} = parseArgs({options: {difficulty: {type: 'string'}, drafts: {type: 'string'}}});
  const read = file => JSON.parse(readFileSync(file));
  console.log(JSON.stringify(await audit(read(values.difficulty), read(values.drafts)), null, 2));
}
