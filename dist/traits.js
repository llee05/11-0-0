// Career-inspired labels; the numerical effects are fictional game rules.
export const TRAIT_RULESET = 'career-traits-7';
export const TRAIT_BONUS_CAP = 80;
import {TRAITS,CAREER_PROFILES} from './trait-data.js';
export {TRAITS,CAREER_PROFILES} from './trait-data.js';
const index = new Map(TRAITS.map(t => [t.id, t]));
export const traitById = id => index.get(id);
export const validTrait = id => id === null || index.has(id);
export const traitLabel = id => traitById(id)?.name || 'No trait';

const profiles = new Map(CAREER_PROFILES.map(p => [p.personId, p]));
export const careerProfile = player => profiles.get(player?.personId);
export function rollTrait(player, rng = Math.random) {
  const career = careerProfile(player);
  if (career) return career.trait;
  const roll = rng();
  return roll < 0.25 ? null : TRAITS[Math.min(TRAITS.length - 1, Math.floor((roll - 0.25) / 0.75 * TRAITS.length))].id;
}
export const rollTraits = (players, rng = Math.random) => Object.fromEntries(players.map(p => [p.id, rollTrait(p, rng)]));
export function validTraits(ids, traits, lookup) {
  return !!traits && typeof traits === 'object' && !Array.isArray(traits) && Object.keys(traits).length === ids.length &&
    ids.every(id => Object.hasOwn(traits, id) && validTrait(traits[id]) && (!careerProfile(lookup(id)) || traits[id] === careerProfile(lookup(id)).trait));
}
const attacking = new Set(['attacker', 'sacrificer', 'dynamic', 'tactician']);
const theory = new Set(['preparation', 'specialist', 'innovator']);
export const CONTEXTS = ['theory', 'sharp', 'quiet', 'technical'];
// Condition specialists steer the games of both teams toward their condition.
// Weights use both complete rosters, so board order, substitutions and
// proposed lineups never change a fixture. Equal weights keep the uniform draw.
export const STEERING_PULL = 1;
export const TRAIT_CONDITIONS = Object.freeze({
  attacker: ['sharp'], sacrificer: ['sharp'], dynamic: ['sharp'], tactician: ['sharp'], calculator: ['sharp'],
  unorthodox: ['sharp'], positional: ['quiet'], exchange: ['quiet'], coordinator: ['quiet'],
  endgame: ['technical'], rook: ['technical'], simplifier: ['technical'], grinder: ['technical'],
  preparation: ['theory'], specialist: ['theory'], intuitive: ['sharp', 'quiet'], 'time-trouble': ['sharp', 'theory'],
});
export const contextWeights = traits => CONTEXTS.map(kind => 1 + STEERING_PULL *
  traits.reduce((sum, trait) => sum + ((TRAIT_CONDITIONS[trait] || []).includes(kind) ? 1 / TRAIT_CONDITIONS[trait].length : 0), 0));
export function matchContext(rng, weights = [1, 1, 1, 1]) {
  let ticket = rng() * weights.reduce((sum, weight) => sum + weight, 0), index = 0;
  while (index < CONTEXTS.length - 1 && ticket >= weights[index]) ticket -= weights[index++];
  const kind = CONTEXTS[index];
  return {kind, ending: kind === 'technical' ? (rng() < 0.5 ? 'rook' : 'minor') : null, timePressure: rng() < 0.2};
}
export function validContext(c) {
  return !!c && CONTEXTS.includes(c.kind) && typeof c.timePressure === 'boolean' &&
    (c.kind === 'technical' ? ['rook', 'minor'].includes(c.ending) : c.ending === null);
}
export function contextLabel(c) {
  return `${({theory:'Opening theory', sharp:'Sharp play', quiet:'Quiet maneuvering', technical:c.ending === 'rook' ? 'Rook ending' : 'Technical ending'})[c.kind]}${c.timePressure ? ' · time pressure' : ''}`;
}
function effect(id, other, c, difference) {
  const sharp = c.kind === 'sharp', quiet = c.kind === 'quiet', technical = c.kind === 'technical', opening = c.kind === 'theory';
  let bonus = 0, draw = 0, block = 0;
  switch (id) {
    case 'attacker': bonus = sharp ? 64 : quiet ? -16 : 0; draw = -0.06; break;
    case 'sacrificer': bonus = sharp ? (difference < 0 ? 80 : 64) : technical ? -16 : 0; draw = -0.08; break;
    case 'dynamic': bonus = sharp ? 64 : technical ? -12 : 0; break;
    case 'tactician': bonus = sharp ? 64 : technical ? -12 : 0; draw = -0.06; break;
    case 'positional': bonus = quiet ? 56 : sharp ? -12 : 0; break;
    case 'prophylaxis': bonus = quiet || technical ? 12 : 0; block = 0.5; draw = 0.04; break;
    case 'counterattacker': bonus = attacking.has(other) ? 64 : 0; break;
    case 'defender':
      bonus = Math.round((48 * Math.max(0, Math.min(1, (-difference - 20) / 80)) - 8 * Math.max(0, Math.min(1, (difference - 60) / 80))) * 2) / 2;
      draw = 0.04; break;
    case 'endgame': bonus = technical ? 64 : sharp ? -12 : 0; break;
    case 'simplifier': bonus = technical ? 40 : 0; draw = quiet || technical ? 0.06 : 0; break;
    case 'grinder': bonus = technical ? 16 : 0; break;
    case 'rook': bonus = technical && c.ending === 'rook' ? 80 : 0; break;
    case 'exchange': bonus = quiet ? 56 : sharp ? -12 : 0; block = quiet ? 0.25 : 0; break;
    case 'universal': bonus = 8; break;
    case 'coordinator': bonus = quiet ? 56 : opening ? -8 : 0; break;
    case 'practical': bonus = (quiet || technical ? 8 : 0) + (c.timePressure ? 24 : 0); draw = difference <= -40 ? 0.08 : difference >= 40 ? -0.08 : 0; break;
    case 'innovator': bonus = ['preparation','specialist'].includes(other) ? 64 : sharp ? 16 : 0; break;
    case 'preparation': bonus = opening ? 56 : 0; break;
    case 'specialist': bonus = (opening ? 72 : 0) - (other === 'unorthodox' ? 16 : 0); break;
    case 'flexible': bonus = theory.has(other) ? 64 : 0; break;
    case 'unorthodox': bonus = (theory.has(other) ? 64 : sharp ? 32 : 0) - (technical ? 16 : 0); draw = -0.04; break;
    case 'calculator': bonus = (sharp ? 64 : 0) - (c.timePressure ? 16 : 0); break;
    case 'intuitive': bonus = sharp || quiet ? 32 : opening ? -12 : 0; break;
    case 'time-trouble': bonus = (sharp || opening ? 40 : 0) - (c.timePressure ? 32 : 0); break;
    case 'materialist': bonus = (attacking.has(other) ? 64 : 0) - (quiet ? 8 : 0); break;
  }
  return {bonus, draw, block};
}
// Resolve simultaneously, so counters do not depend on which side is evaluated first.
export function matchupEffects(a, b, context, ratingA, ratingB) {
  const ae = effect(a, b, context, ratingA - ratingB), be = effect(b, a, context, ratingB - ratingA);
  const clamp = n => Math.max(-TRAIT_BONUS_CAP, Math.min(TRAIT_BONUS_CAP, n)) || 0;
  return {
    a: {bonus: clamp(ae.bonus > 0 ? ae.bonus * (1 - be.block) : ae.bonus), draw: ae.draw},
    b: {bonus: clamp(be.bonus > 0 ? be.bonus * (1 - ae.block) : be.bonus), draw: be.draw},
  };
}
