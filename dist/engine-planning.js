// Neutral-performance reserve search shared by user and opposing teams.
import { playerById, sortBoards, planningCache, outlookCache } from './engine-catalogue.js';
import { boardProbabilities, resolveBoard, expectedMatchPoints } from './engine-match.js';
import {
  profileFatigue,
  FORM_ELO,
  profileOutlook,
  nextFatigue,
  restedForm,
} from './player-profile.js';
const planningPlayer = (team, id, load = team.loads[id], form = team.forms[id]) => ({
  ...team.profiles[id],
  trait: team.traits[id],
  rating: playerById(id).rating - profileFatigue(team.traits[id], load) + form * FORM_ELO,
});
export function lineupExpectation(team, lineup, matchup) {
  return expectedMatchPoints(lineup.slice(0, 4).map((id, board) => {
    const setup = matchup.boards[board], other = matchup.opponent.lineup[board];
    return resolveBoard(
             planningPlayer(team, id), planningPlayer(matchup.opponent, other), setup.context,
             matchup.side === 'a' ? setup.white : !setup.white)
      .probabilities;
  }));
}
// Maximise expected match points over up to three rounds. The known fixture
// uses exact trait/style matchups; later rounds use averaged reference effects.
// Future outcomes, contexts, form changes and daily swings are never revealed.
export function planLineup(team, roundsRemaining = 3, matchup = null, preferredLineup = null) {
  if (
    preferredLineup &&
    (!Array.isArray(preferredLineup) || preferredLineup.length !== 5 ||
     new Set(preferredLineup).size !== 5 || preferredLineup.some(id => !team.players.includes(id))))
    throw new Error('Invalid planned board order.');
  const signature = t =>
    t.players.map(id => [id, t.traits[id], t.profiles[id], t.forms[id], t.loads[id]]);
  const cacheKey = JSON.stringify([
    roundsRemaining, signature(team), preferredLineup,
    matchup ? [signature(matchup.opponent), matchup.opponent.lineup, matchup.boards, matchup.side] :
              null
  ]);
  if (planningCache.has(cacheKey)) return [...planningCache.get(cacheKey)];
  const ids = team.players, profiles = ids.map(id => team.profiles[id]),
        index = new Map(ids.map((id, i) => [id, i]));
  const horizon = Math.max(1, Math.min(3, roundsRemaining));
  const outlooks = ids.map(id => {
    const key = JSON.stringify([team.traits[id], team.profiles[id].style, playerById(id).rating]);
    if (!outlookCache.has(key))
      outlookCache.set(
        key, profileOutlook(team.traits[id], team.profiles[id].style, playerById(id).rating));
    return outlookCache.get(key);
  });
  const choices = ids
                    .map((reserve, i) => {
                      // Manual orders survive recommendations. A substitute takes the exact
                      // board being rested; unknown future scores depend only on the active set.
                      const lineup = preferredLineup ?
                        [...preferredLineup] :
                        sortBoards([...ids.filter(id => id !== reserve), reserve]);
                      if (preferredLineup) {
                        const position = lineup.indexOf(reserve);
                        [lineup[position], lineup[4]] = [lineup[4], lineup[position]];
                      }
                      return {reserve, index: i, lineup};
                    })
                    .sort(
                      (a, b) => playerById(a.reserve).rating - playerById(b.reserve).rating ||
                        a.reserve.localeCompare(b.reserve));
  const memo = new Map(), boardCache = new Map();
  function neutralBoard(i, load, form) {
    const key = `${i}:${load}:${form}`;
    if (!boardCache.has(key)) {
      const rating = planningPlayer(team, ids[i], load, form).rating + outlooks[i].bonus;
      const a = boardProbabilities(rating, 2720, true, outlooks[i].draw),
            b = boardProbabilities(rating, 2720, false, outlooks[i].draw);
      boardCache.set(
        key, Object.fromEntries(['win', 'draw', 'loss'].map(k => [k, (a[k] + b[k]) / 2])));
    }
    return boardCache.get(key);
  }
  function search(loads, forms, depth) {
    const key = `${depth}:${loads.join(',')}:${forms.join(',')}`;
    if (memo.has(key)) return memo.get(key);
    let best = null;
    for (const choice of choices) {
      const current = matchup && depth === horizon ?
        lineupExpectation(team, choice.lineup, matchup) :
        expectedMatchPoints(choice.lineup.slice(0, 4).map(id => {
          const i = index.get(id);
          return neutralBoard(i, loads[i], forms[i]);
        }));
      const futureLoads =
        loads.map((load, i) => nextFatigue(load, i !== choice.index, profiles[i]));
      const futureForms = forms.map((form, i) => i === choice.index ? restedForm(form) : form);
      const score = current + (depth > 1 ? search(futureLoads, futureForms, depth - 1).score : 0);
      if (
        !best || score > best.score + 1e-12 ||
        Math.abs(score - best.score) <= 1e-12 && current > best.current + 1e-12)
        best = {score, current, lineup: choice.lineup};
    }
    memo.set(key, best);
    return best;
  }
  const lineup =
    search(ids.map(id => team.loads[id]), ids.map(id => team.forms[id]), horizon).lineup;
  if (planningCache.size >= 2048) planningCache.clear();
  planningCache.set(cacheKey, [...lineup]);
  return lineup;
}
