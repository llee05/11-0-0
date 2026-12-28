// Board effects and probability arithmetic; no catalogue or saved state.
import { ELO_SCALE } from './engine-rules.js';
import { styleEffect } from './player-profile.js';
import { matchupEffects } from './traits.js';
// The same rating differences recur across projected lineups. Quarter points
// include the halved grinder fatigue penalty. Other differences use the formula.
const maxDifference = 1024;
const expectedScores = new Float64Array(8 * maxDifference + 1);
const baseDraws = new Float64Array(expectedScores.length);
export function boardProbabilities(a, b, white = true, drawShift = 0) {
  const difference = a - b + (white ? 28 : -28);
  const quarter = difference * 4;
  const index = Number.isInteger(quarter) && Math.abs(difference) <= maxDifference
    ? quarter + 4 * maxDifference : -1;
  let expected = expectedScores[index], baseDraw = baseDraws[index];
  if (!expected) {
    expected = 1 / (1 + 10 ** (-difference / ELO_SCALE));
    baseDraw = 0.5 * Math.exp(-Math.abs(difference) / 600);
    if (index >= 0) {
      expectedScores[index] = expected;
      baseDraws[index] = baseDraw;
    }
  }
  const draw = Math.max(
    0,
    Math.min(
      baseDraw + drawShift,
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
  if (probabilities.length === 4) return fourBoardMatchPoints(probabilities);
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
// The four-board case unrolls the loop above with the same operations in the
// same order, including each slot's initial 0 +, so it is bit-identical. Only
// the slots that the match-point sum reads (four to eight) are formed last.
function fourBoardMatchPoints([p1, p2, p3, p4]) {
  const l1 = p1.loss, d1 = p1.draw, w1 = p1.win;
  const a0 = 0 + 1 * l1, a1 = 0 + 1 * d1, a2 = 0 + 1 * w1;
  const l2 = p2.loss, d2 = p2.draw, w2 = p2.win;
  const b0 = 0 + a0 * l2, b1 = 0 + a0 * d2 + a1 * l2, b2 = 0 + a0 * w2 + a1 * d2 + a2 * l2,
        b3 = 0 + a1 * w2 + a2 * d2, b4 = 0 + a2 * w2;
  const l3 = p3.loss, d3 = p3.draw, w3 = p3.win;
  const c2 = 0 + b0 * w3 + b1 * d3 + b2 * l3, c3 = 0 + b1 * w3 + b2 * d3 + b3 * l3,
        c4 = 0 + b2 * w3 + b3 * d3 + b4 * l3, c5 = 0 + b3 * w3 + b4 * d3, c6 = 0 + b4 * w3;
  const l4 = p4.loss, d4 = p4.draw, w4 = p4.win;
  const e4 = 0 + c2 * w4 + c3 * d4 + c4 * l4, e5 = 0 + c3 * w4 + c4 * d4 + c5 * l4,
        e6 = 0 + c4 * w4 + c5 * d4 + c6 * l4, e7 = 0 + c5 * w4 + c6 * d4, e8 = 0 + c6 * w4;
  return e4 + 2 * (0 + e5 + e6 + e7 + e8);
}
