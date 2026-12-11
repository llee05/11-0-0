// Board effects and probability arithmetic; no catalogue or saved state.
import { ELO_SCALE } from './engine-rules.js';
import { styleEffect } from './player-profile.js';
import { matchupEffects } from './traits.js';
export function boardProbabilities(a, b, white = true, drawShift = 0) {
  const difference = a - b + (white ? 28 : -28);
  const expected = 1 / (1 + 10 ** (-difference / ELO_SCALE));
  const draw = Math.max(
    0,
    Math.min(
      0.5 * Math.exp(-Math.abs(difference) / 600) + drawShift,
      2 * Math.min(expected, 1 - expected)));
  return {win: expected - draw / 2, draw, loss: 1 - expected - draw / 2};
}
// Board resolution is shared by visible forecasts and matchup planning.
export function resolveBoard(a, b, context, white) {
  const ap = {...a}, bp = {...b}, as = styleEffect(ap.style, bp.style, context),
        bs = styleEffect(bp.style, ap.style, context);
  ap.styleBonus = as.bonus;
  bp.styleBonus = bs.bonus;
  ap.rating += as.bonus;
  bp.rating += bs.bonus;
  const effects = matchupEffects(ap.trait, bp.trait, context, ap.rating, bp.rating);
  for (const [p, e, style] of [[ap, effects.a, as], [bp, effects.b, bs]]) {
    p.traitBonus = e.bonus;
    p.drawShift = e.draw + style.draw;
    p.rating += e.bonus;
  }
  return {
    a: ap,
    b: bp,
    context,
    white,
    probabilities: boardProbabilities(ap.rating, bp.rating, white, ap.drawShift + bp.drawShift)
  };
}
export function expectedMatchPoints(probabilities) {
  let distribution = [1];
  for (const p of probabilities) {
    const next = Array(distribution.length + 2).fill(0);
    distribution.forEach(
      (value,
       i) => [p.loss, p.draw, p.win].forEach((chance, score) => next[i + score] += value * chance));
    distribution = next;
  }
  return distribution[4] + 2 * distribution.slice(5).reduce((sum, value) => sum + value, 0);
}
