// Draft eligibility, complete offers and shared candidate estimates.
import { NATIONS, CATALOGUE, playerById, nationById, sortBoards } from './engine-catalogue.js';
import { ROUND_COUNT, SAVE_VERSION, RULES_VERSION } from './engine-rules.js';
import { boardProbabilities } from './engine-match.js';
import { rollTraits, validTraits, CONTEXTS, contextWeights, STEERING_PULL, TRAITS } from './traits.js';
import {
  rollProfiles,
  validProfiles,
  profileOutlook,
  SWINGS,
  FORM_ELO,
  profileFatigue,
  nextFatigue,
  conditionOutlook,
  CONDITIONS,
} from './player-profile.js';
export function canDraft(player, squad) {
  if (!player || !nationById(player.nation) || squad.filter(Boolean).length >= 5) return false;
  const used = new Set(squad.filter(Boolean).map(id => playerById(id)?.personId));
  return !used.has(player.personId);
}
export function createOffer(squad, rng = Math.random) {
  const nations = NATIONS.filter(n => n.players.some(id => canDraft(playerById(id), squad)));
  if (!nations.length) return null;
  const weights = nations.map(n => offerWeight(n, squad));
  let ticket = rng() * weights.reduce((sum, weight) => sum + weight, 0), nation = nations.at(-1);
  for (let i = 0; i < nations.length; i++) {
    ticket -= weights[i];
    if (ticket < 0) {
      nation = nations[i];
      break;
    }
  }
  // Always reveal the source list's full top five. Ineligible picks are shown
  // disabled by the UI; no lower-ranked player replaces an already drafted person.
  return {
    nation: nation.id,
    players: [...nation.players],
    traits: rollTraits(nation.players.map(playerById), rng),
    profiles: rollProfiles(nation.players.map(playerById), rng)
  };
}
export function drawOffer(state, rng = Math.random) {
  if (state.phase !== 'draft') return state;
  return {...state, offer: createOffer(state.squad, rng)};
}
// Every eligible snapshot remains rollable. Stronger available leaders receive
// extra weight for strength and depth, matching the all-time field better.
export function offerWeight(nation, squad) {
  const available = nation.players.map(playerById).filter(player => canDraft(player, squad));
  if (!available.length) return 0;
  const ratings = available.map(player => player.rating).sort((a, b) => b - a),
        top = ratings.slice(0, 3);
  const strength = (ratings[0] + top.reduce((sum, rating) => sum + rating, 0) / top.length) / 2;
  return 2 ** ((strength - 2600) / 50);
}
export function draftValue(player, trait, profile) {
  const outlook = profileOutlook(trait, profile.style, player.rating);
  const swing = SWINGS[profile.consistency];
  let load = 0, score = 0, games = 0;
  for (let round = 0; round < ROUND_COUNT; round++) {
    const playing = round % 5 !== 4;
    if (playing) {
      const rating = player.rating - profileFatigue(trait, load) + outlook.bonus +
        profile.form * FORM_ELO * 0.65 ** round;
      // Integrate the real rounded uniform daily swing; do not favour a lucky
      // sampled day or treat high consistency as an unconditional Elo bonus.
      for (let daily = -swing; daily <= swing; daily++) {
        const weight = (Math.abs(daily) === swing ? 0.5 : 1) / (2 * swing);
        for (const white of [false, true]) {
          const p = boardProbabilities(rating + daily, 2720, white, outlook.draw);
          score += weight / 2 * (p.win + p.draw / 2);
        }
      }
      games++;
    }
    load = nextFatigue(load, playing, profile);
  }
  return score / games;
}
// Squad composition. Styles steer both teams' board conditions, and the
// captain sees each fixture before permuting the four active boards. Integrate
// every combination of four conditions under the squad's steered mix; each
// player rests one round in five, as fatigue forces, and the starters take the
// best permutation. PLACEMENT_WEIGHT is the share of that ideal placement the
// tournament captaincy realises. Undrafted slots and opponents are neutral
// reference rosters; opponents use the profileOutlook reference mix.
export const PLACEMENT_WEIGHT = 0.5;
const PERMUTATIONS = (function permute(items) {
  return items.length ? items.flatMap((item, i) =>
    permute(items.filter((_, j) => j !== i)).map(rest => [item, ...rest])) : [[]];
})([0, 1, 2, 3]);
// Flat value indices for every reserve (24 board orders of the other four).
const ASSIGNMENTS = Int8Array.from([0, 1, 2, 3, 4].flatMap(reserve => {
  const active = [0, 1, 2, 3, 4].filter(i => i !== reserve);
  return PERMUTATIONS.flatMap(order => order.map((player, board) => active[player] * 4 + board));
}));
const PATTERNS = (() => {
  const patterns = [], factorial = n => n < 2 ? 1 : n * factorial(n - 1);
  const visit = (start, chosen) => {
    if (chosen.length === 4) {
      const counts = CONDITIONS.map((_, c) => chosen.filter(x => x === c).length);
      patterns.push({conditions: chosen, counts, permutations: counts.reduce((w, n) => w / factorial(n), factorial(4))});
      return;
    }
    for (let c = start; c < CONDITIONS.length; c++) visit(c, [...chosen, c]);
  };
  visit(0, []);
  return patterns;
})();
const neutralScore = (rating, draw) => {
  const white = boardProbabilities(rating, 2720, true, draw), black = boardProbabilities(rating, 2720, false, draw);
  return (white.win + white.draw / 2 + black.win + black.draw / 2) / 2;
};
const deltaCache = new Map();
// Expected score per condition relative to the player's averaged outlook.
export function conditionDeltas(player, trait, profile) {
  const key = `${player.rating}:${trait}:${profile.style}`;
  if (!deltaCache.has(key)) {
    const outlook = profileOutlook(trait, profile.style, player.rating),
          base = neutralScore(player.rating + outlook.bonus, outlook.draw);
    if (deltaCache.size >= 4096) deltaCache.clear();
    deltaCache.set(key, conditionOutlook(trait, profile.style, player.rating)
      .map(o => neutralScore(player.rating + o.bonus, o.draw) - base));
  }
  return deltaCache.get(key);
}
// Condition probabilities for a partly drafted squad. Undrafted players and
// the opponent are average rosters: unprofiled trait rolls, 25% without a trait.
const AVERAGE_PULL = CONTEXTS.map((_, k) =>
  0.75 * TRAITS.reduce((sum, t) => sum + contextWeights([t.id])[k] - 1, 0) / TRAITS.length / STEERING_PULL);
export function conditionMix(traits) {
  const kinds = contextWeights(traits).map((weight, k) => weight + STEERING_PULL * AVERAGE_PULL[k] * (10 - traits.length));
  const total = kinds.reduce((sum, weight) => sum + weight, 0);
  return CONDITIONS.map(c => kinds[CONTEXTS.indexOf(c.kind)] / total * (c.kind === 'technical' ? 0.5 : 1));
}
// Expected board points per round above the uniform reference for up to five
// players: steered conditions plus the realised share of ideal placement.
export function squadConditionValue(members) {
  const mix = conditionMix(members.map(m => m.trait));
  const squad = [...members.map(m => m.deltas), ...Array(5 - members.length).fill(CONDITIONS.map(() => 0))];
  let placed = 0, unplaced = 0;
  const values = new Float64Array(20);
  for (const {conditions, counts, permutations} of PATTERNS) {
    const weight = counts.reduce((w, n, c) => w * mix[c] ** n, permutations);
    for (let player = 0; player < 5; player++)
      for (let board = 0; board < 4; board++) values[player * 4 + board] = squad[player][conditions[board]];
    let sum = 0;
    for (let i = 0; i < ASSIGNMENTS.length;) {
      let best = -Infinity;
      for (const end = i + 96; i < end; i += 4) {
        const score = values[ASSIGNMENTS[i]] + values[ASSIGNMENTS[i + 1]] + values[ASSIGNMENTS[i + 2]] + values[ASSIGNMENTS[i + 3]];
        if (score > best) best = score;
      }
      sum += best;
    }
    placed += weight * sum / 5;
  }
  for (const deltas of squad) unplaced += 0.8 * deltas.reduce((sum, d, c) => sum + mix[c] * d, 0);
  return PLACEMENT_WEIGHT * placed + (1 - PLACEMENT_WEIGHT) * unplaced;
}
const member = (id, trait, profile) =>
  ({trait, deltas: conditionDeltas(playerById(id), trait, profile)});
// Individual eleven-round value plus the composition value the candidate adds
// to the players already drafted, per game against 2720. Each player starts in
// four rounds of five, so a round's squad value counts 5/4 per game.
export function draftEstimates(offer, squad, traits = {}, profiles = {}) {
  const members = squad.filter(id => id && Object.hasOwn(traits, id) && profiles[id])
    .map(id => member(id, traits[id], profiles[id]));
  const current = squadConditionValue(members);
  return offer.players.filter(id => canDraft(playerById(id), squad)).map(id => {
    const individual = draftValue(playerById(id), offer.traits[id], offer.profiles[id]);
    const composition = 1.25 * (squadConditionValue([...members, member(id, offer.traits[id], offer.profiles[id])]) - current);
    return {id, value: individual + composition, individual, composition};
  }).sort((a, b) => b.value - a.value || playerById(b.id).rating - playerById(a.id).rating ||
    a.id.localeCompare(b.id));
}
export function rankedCandidates(offer, squad, traits, profiles) {
  return draftEstimates(offer, squad, traits, profiles).map(candidate => candidate.id);
}
export function initialState() {
  return {
    version: SAVE_VERSION,
    rulesVersion: RULES_VERSION,
    catalogueRelease: CATALOGUE.release,
    phase: 'draft',
    difficulty: 'normal',
    mode: 'classic',
    squad: [null, null, null, null, null],
    traits: {},
    profiles: {},
    offer: null,
    rerolls: 2,
    tournament: null,
    teamName: 'The Dream Team'
  };
}
export function selectPlayer(state, id, slot) {
  const player = playerById(id);
  if (
    state.phase !== 'draft' || !nationById(state.offer?.nation)?.players.includes(id) ||
    !state.offer?.players.includes(id) ||
    !validTraits(state.offer.players, state.offer.traits, playerById) ||
    !validProfiles(state.offer.players, state.offer.profiles, playerById) || !player ||
    !canDraft(player, state.squad) || !Number.isInteger(slot) || slot < 0 || slot > 4 ||
    state.squad[slot])
    return state;
  return {
    ...state,
    squad: state.squad.map((p, i) => i === slot ? id : p),
    traits: {...state.traits, [id]: state.offer.traits[id]},
    profiles: {...state.profiles, [id]: {...state.offer.profiles[id]}},
    offer: null
  };
}
export function completeDraft(state, rng = Math.random) {
  if (state.phase !== 'draft') return state;
  let s = state;
  for (let slot = 0; slot < 5; slot++) {
    if (s.squad[slot]) continue;
    s = s.offer ? s : drawOffer(s, rng);
    const offer = s.offer;
    if (!offer) throw new Error('No eligible country-year offer.');
    const candidates = rankedCandidates(offer, s.squad, s.traits, s.profiles);
    if (!candidates.length) throw new Error('No eligible player in this offer.');
    const current = {...s, offer}, id = candidates[0];
    s = selectPlayer(current, id, slot);
    if (s === current) throw new Error('Invalid draft offer.');
  }
  return {...s, squad: sortBoards(s.squad)};
}
