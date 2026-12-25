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
// Distribution of board points for any number of boards. Each slot receives its
// win, draw and loss terms in the original order (an empty slot starts at 0),
// so results are bit-identical to the earlier array-callback form. Two reused
// scratch buffers avoid allocations; the function is synchronous and
// non-reentrant, and only slots below the current length are ever read.
let current = new Float64Array(9), following = new Float64Array(9);
export function expectedMatchPoints(probabilities) {
  const size = 2 * probabilities.length + 1;
  if (current.length < size) {
    current = new Float64Array(size);
    following = new Float64Array(size);
  }
  let distribution = current, next = following, length = 1;
  distribution[0] = 1;
  for (const p of probabilities) {
    const loss = p.loss, draw = p.draw, win = p.win;
    next.fill(0, 0, length + 2);
    for (let i = 0; i < length; i++) {
      const value = distribution[i];
      next[i] += value * loss;
      next[i + 1] += value * draw;
      next[i + 2] += value * win;
    }
    [distribution, next] = [next, distribution];
    length += 2;
  }
  let sum = 0;
  for (let i = 5; i < length; i++) sum += distribution[i];
  return (length > 4 ? distribution[4] : undefined) + 2 * sum;
}
