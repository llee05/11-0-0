// Read-only scouting notes from the existing board resolver. These reference
// situations describe game archetypes, never new abilities or team bonuses.
import {resolveBoard} from './engine-match.js';
import {previewRound, rotateReserve} from './engine-tournament.js';
import {ROUND_COUNT} from './engine-rules.js';
import {nextFatigue, profileFatigue} from './player-profile.js';

const conditions = [
  ['theory', 'theory', null], ['sharp', 'sharp', null], ['quiet', 'quiet', null],
  ['rook', 'technical', 'rook'], ['minor', 'technical', 'minor'],
];
const targets = [
  {id: 'attacking', trait: 'attacker', style: 'attacking'},
  {id: 'theory', trait: 'preparation', style: 'positional'},
  {id: 'unorthodox', trait: 'unorthodox', style: 'attacking'},
  {id: 'prophylaxis', trait: 'prophylaxis', style: 'defensive'},
];
const neutral = {rating: 2720, trait: null, style: 'universal'};
const ownEffect = board => board.a.styleBonus + board.a.traitBonus;

export function playerFit(trait, profile) {
  if (!profile) return {conditions: [], counters: [], cautions: []};
  const player = {...neutral, trait, style: profile.style};
  const effects = conditions.map(([id, kind, ending]) => {
    const context = {kind, ending, timePressure: false};
    return {id, context, bonus: ownEffect(resolveBoard(player, neutral, context, true))};
  });
  const peak = Math.max(...effects.map(e => e.bonus));
  const floor = Math.min(...effects.map(e => e.bonus));
  const preferred = peak > floor ? effects.filter(e => e.bonus === peak).map(e => e.id) : [];
  if (effects.some(e => ownEffect(resolveBoard(player, neutral, {...e.context, timePressure: true}, true)) > e.bonus))
    preferred.push('pressure');
  const counters = [], cautions = [];
  for (const target of targets) {
    // Compare with the neutral opponent. Both trait and style counters count;
    // reductions from opposing abilities remain visible as cautions.
    const differences = effects.map(e => ownEffect(resolveBoard(player, {...neutral, ...target}, e.context, true)) - e.bonus);
    if (differences.some(n => n > 0)) counters.push(target.id);
    if (differences.some(n => n < 0)) cautions.push(target.id);
  }
  return {conditions: preferred, counters, cautions};
}

export function squadFit(squad, traits, profiles) {
  return squad.filter(Boolean).map(id => ({id, ...playerFit(traits[id], profiles[id])}));
}

export function candidateFit(trait, profile, squad, traits, profiles) {
  const fit = playerFit(trait, profile), existing = squadFit(squad, traits, profiles);
  const covered = new Set(existing.flatMap(p => p.conditions));
  const counters = new Set(existing.flatMap(p => p.counters));
  return {...fit, adds: fit.conditions.filter(id => !covered.has(id)),
    addsCounters: fit.counters.filter(id => !counters.has(id))};
}

const boardScore = (board, us) => (us ? board.probabilities.win : board.probabilities.loss) + board.probabilities.draw / 2;

// Only the next round's fatigue is known. Form still depends on today's result.
export function restTradeoff(team, id) {
  const load = team.loads[id], profile = team.profiles[id], trait = team.traits[id];
  const restLoad = nextFatigue(load, false, profile), playLoad = nextFatigue(load, true, profile);
  return {restLoad, playLoad, restPenalty: profileFatigue(trait, restLoad), playPenalty: profileFatigue(trait, playLoad)};
}

// Exact-slot substitutions use today's existing forecast, including its fixed
// daily performance. No game is played and no load, fixture or save is changed.
export function reserveOptions(tournament) {
  if (!tournament || tournament.round >= ROUND_COUNT) return [];
  const current = previewRound(tournament), us = current.a === 'YOU';
  return tournament.squad.slice(0, 4).map((rest, slot) => {
    const changed = previewRound(rotateReserve(tournament, slot)), board = changed.boards[slot];
    return {rest, slot, incoming: tournament.squad[4],
      score: boardScore(board, us), change: boardScore(board, us) - boardScore(current.boards[slot], us),
      player: us ? board.a : board.b, opponent: us ? board.b : board.a};
  });
}

// Re-resolve two visible boards after a starter swap. Preserve each player's
// readiness and fixed daily swing, but discard their previous board's effects.
// The preview already contains the opponent's fixed planned lineup and fixture.
const readyPlayer = p => ({...p, rating: p.baseRating - p.fatigue + p.formBonus + p.performance});
export function boardPlacementOptions(tournament) {
  if (!tournament || tournament.round >= ROUND_COUNT) return [];
  const match = previewRound(tournament), us = match.a === 'YOU';
  const ownSide = us ? 'a' : 'b', otherSide = us ? 'b' : 'a';
  return match.boards.map((current, slot) => match.boards.flatMap((other, from) => {
    if (slot === from) return [];
    const resolve = (board, incoming) => resolveBoard(
      readyPlayer(us ? incoming : board.a), readyPlayer(us ? board.b : incoming), board.context, board.white);
    const moved = resolve(current, other[ownSide]), displaced = resolve(other, current[ownSide]);
    const here = boardScore(moved, us) - boardScore(current, us);
    const there = boardScore(displaced, us) - boardScore(other, us);
    return [{slot, from, id: other[ownSide].id, displaced: current[ownSide].id, here, there,
      score: boardScore(moved, us),
      change: here + there,
      player: moved[ownSide], opponent: moved[otherSide]}];
  }));
}

export function matchupStatus(player, opponent, context) {
  const fit = playerFit(player.trait, player),
    condition = context.kind === 'technical' ? context.ending === 'rook' ? 'rook' : 'minor' : context.kind;
  const preferred = fit.conditions.includes(condition) || context.timePressure && fit.conditions.includes('pressure');
  const reference = resolveBoard(readyPlayer(player), {...readyPlayer(opponent), trait: null, style: 'universal'}, context, true).a;
  return {condition: fit.conditions.length ? preferred ? 'preferred' : 'other' : 'steady',
    opponentEffect: ownEffect({a: player}) - ownEffect({a: reference})};
}

// The best arrangement of the four current starters against the visible
// forecast. Opponents, colours, conditions and daily performance stay fixed;
// exact ties keep the current order. Nothing is played or saved.
export function specialistOrder(tournament) {
  if (!tournament || tournament.round >= ROUND_COUNT) return null;
  const match = previewRound(tournament), us = match.a === 'YOU', own = us ? 'a' : 'b';
  const starters = match.boards.map(board => board[own]);
  const resolve = (board, player) => resolveBoard(
    readyPlayer(us ? player : board.a), readyPlayer(us ? board.b : player), board.context, board.white);
  const scores = match.boards.map(board => starters.map(player => boardScore(resolve(board, player), us)));
  const current = scores.reduce((sum, row, slot) => sum + row[slot], 0);
  let best = {order: [0, 1, 2, 3], score: current};
  for (const order of permutations([0, 1, 2, 3])) {
    const score = order.reduce((sum, player, slot) => sum + scores[slot][player], 0);
    if (score > best.score + 1e-12) best = {order, score};
  }
  return {
    order: best.order.map(i => starters[i].id), change: best.score - current,
    moves: best.order.flatMap((player, slot) => player === slot ? [] : [{
      id: starters[player].id, from: player, to: slot, context: match.boards[slot].context,
      preferred: matchupStatus(starters[player], match.boards[slot][own === 'a' ? 'b' : 'a'], match.boards[slot].context).condition === 'preferred'}]),
  };
}
const permutations = items => items.length ? items.flatMap((item, i) =>
  permutations(items.filter((_, j) => j !== i)).map(rest => [item, ...rest])) : [[]];
