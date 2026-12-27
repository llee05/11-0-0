// Summarise per-draft observations. Six fields on the same draft are paired
// within the draft before computing intervals. Keep the two captains distinct.
import {readFileSync} from 'node:fs';
import {meanCI} from './audit-captaincy.mjs';

const inputs = process.argv.slice(2).map(path => JSON.parse(readFileSync(path)));
if (!inputs.length) throw Error('Supply calibration report files.');
const offers = inputs.flatMap(input => input.offers);
const originals = inputs.flatMap(input => input.originals);
const pairs = inputs.flatMap(input => input.pairs.map(pair => ({original: input.originals.find(r => r.index === pair.index), alternative: pair.alternative})));
const sum = values => values.reduce((a, b) => a + b, 0);
const mean = values => values.length ? sum(values) / values.length : null;
const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? null;
const sacrificed = offers.filter(r => r.gameGap > 0);
const bySlot = [1, 2, 3, 4, 5].map(slot => {
  const rows = offers.filter(r => r.slot === slot);
  return {slot, n: rows.length, lower: rows.filter(r => r.gameGap > 0).length,
    belowSource: rows.filter(r => r.sourceGap > 0).length, tied: rows.filter(r => r.jointLeaders > 1).length,
    medianGap: median(rows.map(r => r.topTwoGap).filter(Number.isFinite)),
    adds: rows.filter(r => r.added.length).length, addsCounter: rows.filter(r => r.addedCounters.length).length,
    overlapping: rows.filter(r => r.shared.length).length};
});
const byGap = [[0, 0], [1, 20], [21, 40], [41, 80], [81, Infinity]].map(([low, high]) => {
  const rows = offers.filter(r => r.topTwoGap !== null && r.topTwoGap >= low && r.topTwoGap <= high);
  return {low, high: Number.isFinite(high) ? high : null, offers: rows.length, lower: rows.filter(r => r.gameGap > 0).length};
});
function choose(captain) {
  const all = [], observedMP = [], observedScore = [], errors = {main: [], candidate: []};
  for (const pair of pairs) {
    const [original, alternative] = [pair.original, pair.alternative].map(squad => squad.runs.filter(row => row.captain === captain));
    observedMP.push(mean(original.map((r, i) => r.mp - alternative[i].mp)));
    const delta = mean(original.map((r, i) => r.normalized - alternative[i].normalized));
    observedScore.push(delta);
    for (const model of Object.keys(errors)) {
      const predicted = pair.original.prediction[model] - pair.alternative.prediction[model];
      errors[model].push(Math.abs(predicted - delta));
    }
  }
  // Include every predeclared Profile draft in calibration, even if a swap
  // changed its later offers and therefore supplied no paired comparison.
  for (const original of originals) for (const row of original.runs)
    if (row.captain === captain) all.push({...row, prediction: original.prediction});
  const starts = all.length * 44;
  const byRole = Array.from({length: 5}, (_, i) => {
    const players = all.map(row => row.players[row.prediction.role[i]]), games = sum(players.map(p => p.starts));
    return {role: i + 1, starts: games / all.length, restRecovery: mean(players.map(p => p.restRecovery)),
      fatiguePerStart: sum(players.map(p => p.fatigue)) / games};
  });
  const byForm = [-2, -1, 0, 1, 2].map(form => {
    const players = all.flatMap(row => Object.entries(row.players).filter(([id]) => row.prediction.startingForms[id] === form).map(([, p]) => p));
    const starts = sum(players.map(p => p.starts));
    return {form, starts, observed: sum(players.map(p => p.form)) / starts, decay: sum(players.map(p => p.decay)) / starts};
  });
  const byCondition = ['theory', 'sharp', 'quiet', 'rook', 'minor'].map((id, i) => ({
    id, forecast: mean(all.map(row => row.prediction.conditions[i])), observed: sum(all.map(row => row.conditions[id] ?? 0)) / starts,
  }));
  const byStyle = Object.fromEntries(['universal', 'attacking', 'positional', 'defensive']
    .map(s => [s, sum(all.map(row => row.styles[s] ?? 0)) / starts]));
  const models = Object.fromEntries(Object.keys(errors).map(model => {
    const residuals = all.map(row => row.prediction[model] - row.normalized);
    return [model, {bias: mean(residuals), meanAbsoluteError: mean(residuals.map(Math.abs)),
      matchedMeanAbsoluteError: mean(errors[model])}];
  }));
  const placement = sum(all.map(r => r.placed)), available = sum(all.map(r => r.possible));
  return {games: all.length, starts, byRole, byForm, byCondition, byStyle, opponentBase: mean(all.map(r => r.opposition)),
    placement, available, placementShare: placement / available, models,
    profileMinusAlternativeMP: meanCI(observedMP), profileMinusAlternativeReferenceScore: meanCI(observedScore)};
}
const componentMeans = sacrificed.length ? Object.fromEntries(Object.keys(sacrificed[0].difference).map(k =>
  [k, mean(sacrificed.map(r => r.difference[k]))])) : {};
console.log(JSON.stringify({sets: inputs.map(i => i.offset), bySlot, byGap, pairs: pairs.length,
  excluded: inputs.flatMap(i => i.excluded.map(row => ({offset: i.offset, ...row}))),
  lowerByProjectedRole: bySlot.map(({slot}) => sacrificed.filter(r => r.role === slot).length), componentMeans,
  byCaptain: {quick: choose('quick'), boards: choose('boards')}}, null, 2));
