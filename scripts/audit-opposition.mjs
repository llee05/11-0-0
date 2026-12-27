// Read-only audit of registrations, actual starts and current-round alternatives.
// Run from the repo root. The two offsets match the difficulty cohort audit.
import assert from 'node:assert/strict';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import * as game from '../dist/engine.js';
import {projectedLineup} from '../dist/engine-fixtures.js';
import {tournamentOpponents} from '../dist/engine-catalogue.js';
import {OPPONENT_POLICY, DIFFICULTIES} from '../dist/tournament-difficulties.js';
import {readCatalogue} from '../server/catalog.mjs';
import {openDatabase} from '../server/sqlite.mjs';
import {sqlPools, expectedField} from './opposition-fields.mjs';

// Work only from the four recorded board scores and the registered seeding.
// SB uses each opponent's final MP times the board points scored against them.
export function scoreTable(teams, rounds) {
  const table = new Map(teams.map(({id, seedingRating}) =>
    [id, {id, seedingRating, bp: 0, mp: 0, sb: 0, w: 0, d: 0, l: 0}]));
  const meetings = [];
  for (const matches of rounds) for (const {a, b, boards} of matches) {
    const points = boards.reduce((n, board) => n + board.score, 0);
    for (const [id, other, bp] of [[a, b, points], [b, a, 4 - points]]) {
      const row = table.get(id);
      row.bp += bp;
      if (bp > 2) { row.w++; row.mp += 2; }
      else if (bp === 2) { row.d++; row.mp++; }
      else row.l++;
      meetings.push({row, other, bp});
    }
  }
  for (const {row, other, bp} of meetings) row.sb += table.get(other).mp * bp;
  return [...table.values()].sort((a, b) => b.mp - a.mp || b.sb - a.sb || b.bp - a.bp ||
    b.seedingRating - a.seedingRating || a.id.localeCompare(b.id));
}

function reserveOptions(team, manual) {
  if (!manual) return team.players.map(rest => [
    ...team.players.filter(id => id !== rest), rest,
  ]); // AI registrations and active boards both use game-rating order.
  return manual.map((id, i) => {
    const option = [...manual];
    [option[i], option[4]] = [option[4], id];
    return option;
  });
}

function choiceStats() {
  return {decisions: 0, belowImmediateBest: 0, mpConceded: 0, highestConcession: 0,
    chosenExpectedMP: 0, changes: 0, signedRatingDropOnChange: 0};
}

function traceChoices(t, played, fixture, stats) {
  const pair = [fixture.a, fixture.b].map(id => t.teams.find(team => team.id === id));
  for (const [i, team] of pair.entries()) {
    const manual = team.id === 'YOU' ? t.squad : null, other = pair[1 - i];
    const starts = played.teams.find(p => p.id === team.id).lineup;
    const lineup = manual ? played.teams.find(p => p.id === other.id).lineup : projectedLineup(t, other);
    // Reconstruct what was visible. Only board colours, contexts and the
    // announced AI lineup enter the comparison. Readiness is pre-round.
    const matchup = {opponent: {...other, lineup}, boards: fixture.boards, side: i ? 'b' : 'a'};
    const options = reserveOptions(team, manual);
    const selected = options.findIndex(order => order.every((id, index) => starts[index] === id));
    assert.notEqual(selected, -1);
    const scores = options.map(lineup => game.lineupExpectation(team, lineup, matchup));
    const cost = Math.max(...scores) - scores[selected];
    const row = manual ? stats.user : stats.ai;
    row.decisions++;
    row.chosenExpectedMP += scores[selected];
    if (cost > 1e-12) {
      assert.ok(t.round < 10, 'Final-round reserve gave up expected match points');
      row.belowImmediateBest++;
      row.mpConceded += cost;
      row.highestConcession = Math.max(row.highestConcession, cost);
    }
    const previousReserve = team.lineup[4], rested = starts[4];
    if (previousReserve !== rested) {
      row.changes++;
      row.signedRatingDropOnChange += game.playerById(rested).rating - game.playerById(previousReserve).rating;
    }
  }
}

function traceGame(draft, seed, field, stats) {
  const {format, difficulty} = field;
  let t = game.startTournament(draft.squad, draft.teamName, seed, draft.traits, draft.profiles, format, difficulty);
  assert.equal(t.teams.length, format === 'swiss' ? 50 : 12);
  const meetings = new Set(), individual = new Map(), registered = t.teams;
  for (const team of registered) {
    const ratings = team.players.map(id => game.playerById(id).rating).sort((a, b) => b - a);
    assert.equal(team.seedingRating, Math.round((ratings[0] + ratings[1] + ratings[2] + ratings[3]) / 4));
  }
  while (t.round < 11) {
    const plan = game.applyRecommendedLineup(t);
    const next = game.simulateRound(plan);
    const matches = next.rounds.at(-1);
    assert.equal(new Set(matches.flatMap(m => [m.a, m.b])).size, t.teams.length);
    for (const match of matches) {
      const key = [match.a, match.b].sort().join('/');
      assert.ok(!meetings.has(key));
      meetings.add(key);
      assert.equal(match.boards.filter(b => b.white).length, 2);
      traceChoices(t, next, match, stats);
      for (const [i, board] of match.boards.entries()) for (const side of ['a', 'b']) {
        const player = board[side], id = match[side] + '/' + player.id;
        const entry = individual.get(id) ?? {plays: 0, balance: 0, last: null, run: 0};
        const white = side === 'a' ? board.white : !board.white;
        entry.plays++;
        entry.balance += white ? 1 : -1;
        entry.run = entry.last === white ? entry.run + 1 : 1;
        entry.last = white;
        individual.set(id, entry);
        if (match[side] === 'YOU') continue;
        const team = t.teams.find(team => team.id === match[side]);
        assert.equal(player.fatigueLoad, team.loads[player.id]);
        stats.startsAtMaximumLoad += Number(player.fatigueLoad === 100);
        stats.maxColourRun = Math.max(stats.maxColourRun, entry.run);
        stats.maxColourImbalance = Math.max(stats.maxColourImbalance, Math.abs(entry.balance));
        if (t.round === 10) stats.finalFatigue[i] += player.fatigue;
      }
    }
    for (const [i, team] of next.teams.entries()) for (const id of team.players) {
      const playing = team.lineup.slice(0, 4).includes(id);
      const change = playing ? 14 - team.profiles[id].stamina : -30;
      assert.equal(team.loads[id], Math.max(0, Math.min(100, t.teams[i].loads[id] + change)));
    }
    t = next;
  }
  for (const team of t.teams.slice(1)) {
    const starts = team.players.map(id => individual.get(team.id + '/' + id)?.plays ?? 0);
    stats.fifthStarts[starts[4]]++;
    stats.teams++;
    if (starts.includes(11)) stats.everPresent++;
    assert.equal(starts.reduce((a, b) => a + b, 0), 44);
  }
  if (format === 'round-robin') assert.equal(meetings.size, 66);
  const expected = scoreTable(registered, t.rounds);
  const actual = game.standings(t).map(({id, seedingRating, bp, mp, sb, w, d, l}) =>
    ({id, seedingRating, bp, mp, sb, w, d, l}));
  assert.deepEqual(actual, expected);
}

export async function audit(offset, registrations, games) {
  const db = openDatabase(':memory:');
  let pools, catalogue;
  try {
    catalogue = await readCatalogue(db);
    pools = await sqlPools(db, catalogue);
  } finally { db.close(); }
  game.configureCatalogue(catalogue);
  const rows = [];
  for (const format of ['swiss', 'round-robin']) for (const difficulty of DIFFICULTIES) {
    const field = {format, difficulty}, count = format === 'swiss' ? 49 : 11;
    const row = {...field, teams: 0, everPresent: 0, startsAtMaximumLoad: 0, fifthStarts: Array(12).fill(0),
      finalFatigue: [0, 0, 0, 0], maxColourRun: 0, maxColourImbalance: 0,
      ai: choiceStats(), user: choiceStats()};
    for (let i = 0; i < registrations; i++) {
      const seed = (0x544f5552 + (offset + i) * 1009) >>> 0;
      const actual = tournamentOpponents(difficulty, count, seed);
      const oracle = expectedField(pools, count, difficulty, seed);
      assert.deepEqual(actual.map(t => [t.id, t.code, t.players]), oracle.map(t => [t.id, t.code, t.players]));
      if (i < games) {
        const draft = game.completeDraft(game.initialState(), game.random((0x44524146 + (offset + i) * 997) >>> 0));
        traceGame(draft, seed, field, row);
      }
    }
    rows.push(row);
  }
  return {release: catalogue.metadata.release, rules: game.RULES_VERSION, policy: OPPONENT_POLICY,
    node: process.version, offset, registrations, games, sql: pools.summary, rows};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const {values} = parseArgs({options: {offset: {type: 'string', default: '0'},
    registrations: {type: 'string', default: '200'}, games: {type: 'string', default: '24'}}});
  const [offset, registrations, games] = [values.offset, values.registrations, values.games].map(Number);
  if (![offset, registrations, games].every(Number.isSafeInteger) || offset < 0 || games < 1 ||
    registrations < games) throw Error('Invalid audit sizes');
  console.log(JSON.stringify(await audit(offset, registrations, games), null, 2));
}
