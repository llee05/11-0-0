import {formatById,roundRobinPairs} from './tournament-formats.js';
// Standings, Swiss pairs, historical colour allocation and fixture conditions.
import { TEAM_COUNT } from './tournament-rules.js';
import { ROUND_COUNT } from './engine-rules.js';
import { random } from './engine-random.js';
import { planLineup } from './engine-planning.js';
import { matchContext, contextWeights } from './traits.js';
import { performanceSeed } from './player-profile.js';
import { projectsPlayedOrder } from './tournament-difficulties.js';
export function standings(t) {
  const sb = team => team.history.reduce(
    (s, h) => s + (t.teams.find(o => o.id === h.opponent)?.mp || 0) * h.points, 0);
  return t.teams.map(team => ({...team, sb: sb(team)}))
    .sort(
      (a, b) => b.mp - a.mp || b.sb - a.sb || b.bp - a.bp || b.seedingRating - a.seedingRating ||
        a.id.localeCompare(b.id));
}
// A small score-group Swiss matcher. Backtracking guarantees no repeated opponents.
export function pairTeams(t) {
  if (formatById(t.format)?.pairing === 'round-robin') return roundRobinPairs(t.teams.map(team => team.id), t.round);
  const ordered = standings(t);
  if (!t.round) {
    const ranked = [...ordered].sort((a, b) => b.seedingRating - a.seedingRating);
    return ranked.slice(0, TEAM_COUNT / 2)
      .map((team, i) => [team.id, ranked[i + TEAM_COUNT / 2].id]);
  }
  function match(remaining) {
    if (!remaining.length) return [];
    const [a, ...rest] = remaining;
    const candidates = rest.filter(b => !a.history.some(h => h.opponent === b.id))
                         .sort(
                           (b, c) => Math.abs(a.mp - b.mp) - Math.abs(a.mp - c.mp) ||
                             Math.abs(a.bp - b.bp) - Math.abs(a.bp - c.bp));
    for (const b of candidates) {
      const result = match(rest.filter(c => c.id !== b.id));
      if (result) return [[a.id, b.id], ...result];
    }
    return null;
  }
  const pairs = match(ordered);
  if (!pairs) throw new Error('No valid pairing found.');
  return pairs;
}
function colourHistory(t, team) {
  const players = new Map(team.players.map(id => [id, {balance: 0, last: null, run: 0}]));
  const first = {balance: 0, last: null, run: 0};
  const record = (entry, white) => {
    entry.balance += white ? 1 : -1;
    entry.run = entry.last === white ? entry.run + 1 : 1;
    entry.last = white;
  };
  for (const matches of t.rounds) {
    const match = matches.find(m => m.a === team.id || m.b === team.id),
          side = match.a === team.id ? 'a' : 'b';
    record(first, side === 'a' ? match.boards[0].white : !match.boards[0].white);
    match.boards.forEach(
      board => record(players.get(board[side].id), side === 'a' ? board.white : !board.white));
  }
  return {players, first};
}
// The reference is each side's projected four for this fixture, independent of
// manual proposals; it anticipates board shifts when a reserve rotates in.
function colourCost(history, firstWhite, reference) {
  const penalty = (entry, white) => {
    const imbalance = Math.abs(entry.balance + (white ? 1 : -1));
    return 2 * imbalance ** 2 + 16 * Math.max(0, imbalance - 2) ** 2 +
      (entry.last === white && entry.run >= 2 ? 25 * (entry.run - 1) ** 2 : 0);
  };
  let cost = 0.5 * penalty(history.first, firstWhite);
  reference.forEach(
    (id, i) => cost += penalty(history.players.get(id), i % 2 === 0 ? firstWhite : !firstWhite));
  return cost;
}
// The user's boards keep their order between rounds and a substitute takes the
// rested player's exact board. Under policies that say so, the user's neutral
// projection starts from the order last played (registration order before round
// one) with that same rule; opponents always play in rating order. Played
// history only: proposals never move fixtures. Earlier tournaments project
// every team in rating order, as recorded.
function lastPlayedOrder(t, team) {
  if (team.id !== 'YOU' || !projectsPlayedOrder(t.opponentPolicy)) return null;
  const match = t.rounds.at(-1)?.find(m => m.a === team.id || m.b === team.id);
  if (!match) return [...team.players];
  const side = match.a === team.id ? 'a' : 'b', starters = match.boards.map(board => board[side].id);
  return [...starters, ...team.players.filter(id => !starters.includes(id))];
}
export const projectedLineup = (t, team, roundsRemaining = 1, matchup = null) =>
  planLineup(team, roundsRemaining, matchup, lastPlayedOrder(t, team));
// Pairings, colours and abstract conditions depend on played history, never on
// a proposed substitution. Each fixture/board has its own random stream.
export function matchSetup(t, aid, bid) {
  const a = t.teams.find(team => team.id === aid), b = t.teams.find(team => team.id === bid);
  const ah = colourHistory(t, a), bh = colourHistory(t, b);
  const key = [aid, bid].sort().join('|');
  const weights = contextWeights([a, b].flatMap(team => team.players.map(id => team.traits[id])));
  const contexts = Array.from(
    {length: 4},
    (_, i) => matchContext(random(performanceSeed(t.seed, t.round, key, `context:${i}`)), weights));
  const projectedA = {...a, lineup: projectedLineup(t, a)},
        projectedB = {...b, lineup: projectedLineup(t, b)};
  const cost = firstWhite => {
    const boards =
      contexts.map((context, i) => ({context, white: i % 2 === 0 ? firstWhite : !firstWhite}));
    const al = projectedLineup(t, a, ROUND_COUNT - t.round, {opponent: projectedB, boards, side: 'a'});
    const bl = projectedLineup(t, b, ROUND_COUNT - t.round, {opponent: projectedA, boards, side: 'b'});
    return colourCost(ah, firstWhite, al.slice(0, 4)) + colourCost(bh, !firstWhite, bl.slice(0, 4));
  };
  const whiteCost = cost(true), blackCost = cost(false);
  const firstWhite = whiteCost === blackCost ?
    random(performanceSeed(t.seed, t.round, key, 'colour'))() < 0.5 :
    whiteCost < blackCost;
  return Array.from({length: 4}, (_, i) => ({
                                   white: i % 2 === 0 ? firstWhite : !firstWhite,
                                   context: contexts[i],
                                 }));
}
export function roundFixtures(t, teamId = null) {
  const pairs = pairTeams(t);
  const selected = teamId === null ? pairs : pairs.filter(pair => pair.includes(teamId));
  return selected.map(([a, b]) => ({a, b, boards: matchSetup(t, a, b)}));
}
