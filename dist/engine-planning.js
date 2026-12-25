// Neutral-performance reserve search shared by user and opposing teams.
import { playerById, sortBoards, planningCache, outlookCache, searchCache } from './engine-catalogue.js';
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
  const ids = team.players;
  // Neutral boards and every search state that does not use the known fixture
  // depend only on the squad's fixed identity and the manual order, never on
  // the matchup, horizon or current loads and forms (which are part of each
  // state key). Calls for the same squad share them across colour choices,
  // round preparation and later rounds, together with the reference outlooks
  // and reserve choices, which depend on the identity alone.
  const identity = JSON.stringify([ids.map(id => [id, team.traits[id], team.profiles[id]]), preferredLineup]);
  // Boards are keyed by value in a fixed field order, so the fixture's colour
  // search and the round preparation share entries for identical matchups.
  // JSON never contains a raw U+0000, so the separator keeps keys distinct.
  const cacheKey = identity + '\u0000' + JSON.stringify([
    roundsRemaining, ids.map(id => team.forms[id]), ids.map(id => team.loads[id]),
    matchup ? [matchup.opponent.players.map(id => [
                 id, matchup.opponent.traits[id], matchup.opponent.profiles[id],
                 matchup.opponent.forms[id], matchup.opponent.loads[id]]),
               matchup.opponent.lineup,
               matchup.boards.map(board => [board.context, board.white]), matchup.side] :
              null
  ]);
  if (planningCache.has(cacheKey)) return [...planningCache.get(cacheKey)];
  const horizon = Math.max(1, Math.min(3, roundsRemaining));
  let shared = searchCache.get(identity);
  if (!shared || shared.memo.size >= 8192) {
    if (!shared && searchCache.size >= 512) searchCache.clear();
    shared = {memo: new Map(), boards: new Map(), ...squadPlan(team, preferredLineup)};
    searchCache.set(identity, shared);
  }
  const {outlooks, choices, stamina} = shared;
  const boardCache = shared.boards, sharedMemo = shared.memo, fixtureMemo = new Map(),
        neutral = [null, null, null, null];
  // The known fixture fixes each board's opponent, condition and colour, so a
  // board's probabilities depend only on who plays it. Reserve choices share
  // them within this call.
  const fixtureBoards = matchup && [new Map(), new Map(), new Map(), new Map()];
  function fixtureExpectation(lineup) {
    return expectedMatchPoints(lineup.slice(0, 4).map((id, board) => {
      let probabilities = fixtureBoards[board].get(id);
      if (probabilities === undefined) {
        const setup = matchup.boards[board], other = matchup.opponent.lineup[board];
        probabilities = resolveBoard(
          planningPlayer(team, id), planningPlayer(matchup.opponent, other), setup.context,
          matchup.side === 'a' ? setup.white : !setup.white).probabilities;
        fixtureBoards[board].set(id, probabilities);
      }
      return probabilities;
    }));
  }
  // Fatigue loads are integers 0–100 and forms integers −2…2 in every valid
  // game, so states pack into exact numeric keys; anything else uses strings.
  const packable = (load, form) => Number.isInteger(load) && load >= 0 && load <= 100 &&
    Number.isInteger(form) && form >= -2 && form <= 2;
  function neutralBoard(i, load, form) {
    const key = packable(load, form) ? (i * 101 + load) * 5 + form + 2 : `${i}:${load}:${form}`;
    let board = boardCache.get(key);
    if (board === undefined) {
      const rating = planningPlayer(team, ids[i], load, form).rating + outlooks[i].bonus;
      const a = boardProbabilities(rating, 2720, true, outlooks[i].draw),
            b = boardProbabilities(rating, 2720, false, outlooks[i].draw);
      board = {win: (a.win + b.win) / 2, draw: (a.draw + b.draw) / 2, loss: (a.loss + b.loss) / 2};
      boardCache.set(key, board);
    }
    return board;
  }
  function stateKey(loads, forms, depth) {
    let key = depth;
    // Five players and depth ≤ 3 stay far below 2 ** 53, so packed keys are exact.
    if (loads.length > 5) return `${depth}:${loads.join(',')}:${forms.join(',')}`;
    for (let i = 0; i < loads.length; i++) {
      if (!packable(loads[i], forms[i])) return `${depth}:${loads.join(',')}:${forms.join(',')}`;
      key = (key * 101 + loads[i]) * 5 + forms[i] + 2;
    }
    return key;
  }
  function search(loads, forms, depth) {
    const memo = matchup && depth === horizon ? fixtureMemo : sharedMemo;
    const key = stateKey(loads, forms, depth), known = memo.get(key);
    if (known !== undefined) return known;
    let best = null;
    const fixture = matchup && depth === horizon;
    for (const choice of choices) {
      let current;
      if (fixture) current = fixtureExpectation(choice.lineup);
      else {
        for (let board = 0; board < 4; board++) {
          const i = choice.boards[board];
          neutral[board] = neutralBoard(i, loads[i], forms[i]);
        }
        current = expectedMatchPoints(neutral);
      }
      // Leaves need no successor state.
      const score = current + (depth > 1 ? search(
        loads.map((load, i) => nextFatigue(load, i !== choice.index, stamina[i])),
        forms.map((form, i) => i === choice.index ? restedForm(form) : form), depth - 1).score : 0);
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
  return [...lineup];
}
// Reference outlooks, reserve choices and stamina for one squad identity. They
// are copied so that later changes to the caller's objects cannot reach them.
function squadPlan(team, preferredLineup) {
  const ids = [...team.players], index = new Map(ids.map((id, i) => [id, i]));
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
                      return {reserve, index: i, lineup,
                              boards: lineup.slice(0, 4).map(id => index.get(id))};
                    })
                    .sort(
                      (a, b) => playerById(a.reserve).rating - playerById(b.reserve).rating ||
                        a.reserve.localeCompare(b.reserve));
  return {outlooks, choices, stamina: ids.map(id => ({stamina: team.profiles[id].stamina}))};
}
