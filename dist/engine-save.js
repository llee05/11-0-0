import {validRankedSave} from './ranked-protocol.js';
import {validDifficulty,difficultyId,validOpponentPolicy} from './tournament-difficulties.js';
import {formatById,roundRobinPairs} from './tournament-formats.js';
import {snapshotRun} from './run-history.js';
// Active-save compatibility and temporal report validation. No browser storage.
import { ROUND_COUNT, SAVE_VERSION, RULES_VERSION, SAVE_UPGRADES } from './engine-rules.js';
import { replayTournament } from './engine-tournament.js';
import {
  CATALOGUE,
  tournamentOpponents,
  playerById,
  nationById,
  sortBoards,
  average,
  rosterRating,
} from './engine-catalogue.js';
import { canDraft } from './engine-draft.js';
import { random } from './engine-random.js';
import { boardProbabilities } from './engine-match.js';
import { matchSetup } from './engine-fixtures.js';
import { validTraits, validContext, matchupEffects } from './traits.js';
import {
  validProfiles,
  validForm,
  validFatigue,
  profileFatigue,
  styleEffect,
  performanceSwing,
  performanceSeed,
  FORM_ELO,
  nextForm,
  nextFatigue,
  restedForm,
} from './player-profile.js';
export function validSave(s) {
  try {
    return validateSave(s);
  } catch {
    return false;
  }
}
// Order-insensitive equality of JSON data. Non-integers may differ by machine
// roundoff, as stored probabilities can between supported V8 versions.
function sameData(a, b) {
  if (typeof a === 'number' && typeof b === 'number')
    return a === b || !Number.isInteger(a) && !Number.isInteger(b) &&
      Math.abs(a - b) <= 4 * Number.EPSILON * Math.max(1, Math.abs(a), Math.abs(b));
  if (Array.isArray(a) || Array.isArray(b))
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => sameData(v, b[i]));
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && sameData(a[k], b[k]));
  }
  return a === b;
}
// Continue an active save from a listed earlier identity (SAVE_UPGRADES) under
// the current one, only when nothing it records would differ: it must validate in
// full and the current rules must replay its played rounds exactly. Completed and
// ranked saves keep their recorded identity (Best runs, tickets), so never carry.
export const carryForward = (saved, upgrades = SAVE_UPGRADES) => explainCarryForward(saved, upgrades).game;
// The same decision with its reason, for audits: carried, current, ineligible
// (not an active, unranked version-4 save), unlisted, invalid or replay.
export function explainCarryForward(saved, upgrades = SAVE_UPGRADES) {
  const result = (reason, game = null) => ({reason, game});
  if (!saved || typeof saved !== 'object' || saved.version !== SAVE_VERSION || saved.difficulty === undefined ||
      saved.ranked !== undefined || Object.hasOwn(saved, 'challenge') || !['draft', 'tournament'].includes(saved.phase))
    return result('ineligible');
  if (saved.rulesVersion === RULES_VERSION && saved.catalogueRelease === CATALOGUE.release) return result('current');
  const entry = upgrades.find(u => u.rulesVersion === saved.rulesVersion && u.catalogueRelease === saved.catalogueRelease);
  if (!entry?.phases.includes(saved.phase)) return result('unlisted');
  const game = {...saved, rulesVersion: RULES_VERSION, catalogueRelease: CATALOGUE.release};
  if (!validSave(game)) return result('invalid');
  try {
    if (game.phase === 'tournament' &&
        !sameData(JSON.parse(JSON.stringify(replayTournament(game.tournament))), game.tournament)) return result('replay');
  } catch {
    return result('replay');
  }
  return result('carried', game);
}
// True when restoreSave moved a save to the current identity, so the caller can
// keep the original and tell the player.
export const carriedForward = (saved, restored) => !!saved && !!restored && saved.difficulty !== undefined &&
  (saved.rulesVersion !== restored.rulesVersion || saved.catalogueRelease !== restored.catalogueRelease);
export function restoreSave(saved) {
  if(!saved)return null;
  const legacy=saved.difficulty===undefined;
  const compatible=saved.catalogueRelease===CATALOGUE.release || legacy && CATALOGUE.compatibleReleases?.includes(saved.catalogueRelease);
  if(!compatible||!legacy&&saved.rulesVersion!==RULES_VERSION)return carryForward(saved);
  let restored=legacy ? {...saved,difficulty:'grandmaster',catalogueRelease:CATALOGUE.release,recordCatalogueRelease:saved.catalogueRelease,
    ...(saved.tournament ? {tournament:{...saved.tournament,difficulty:'grandmaster',opponentPolicy:'legacy-alltime-3'}} : {})} : saved;
  if (!validSave(restored)) return null;
  if (Object.hasOwn(restored, 'challenge')) {
    // Preserve completed report identity before discarding retired mode metadata.
    const completedRunId = restored.phase === 'results' ? snapshotRun(restored).id : undefined;
    const {challenge, ...game} = restored;
    restored = {...game, ...(completedRunId ? {completedRunId} : {})};
  }
  return restored;
}
function validateSave(s) {
  if (
    !s || !validRankedSave(s) || !validDifficulty(s.difficulty) || !formatById(s.format) || Object.hasOwn(s, 'captain') || s.version !== SAVE_VERSION ||
    s.rulesVersion !== RULES_VERSION || s.catalogueRelease !== CATALOGUE.release ||
    !['draft', 'tournament', 'results'].includes(s.phase) ||
    !['classic', 'expert'].includes(s.mode) || !Array.isArray(s.squad) || s.squad.length !== 5 ||
    s.squad.some(id => id !== null && (!playerById(id)||!nationById(playerById(id).nation))) ||
    new Set(s.squad.filter(Boolean).map(id => playerById(id).personId)).size !==
      s.squad.filter(Boolean).length ||
    !validTraits(s.squad.filter(Boolean), s.traits, playerById) ||
    !validProfiles(s.squad.filter(Boolean), s.profiles, playerById) ||
    !Number.isInteger(s.rerolls) || s.rerolls < 0 || s.rerolls > 2 ||
    typeof s.teamName !== 'string' || s.teamName.length > 30 ||
    (s.completedRunId !== undefined && (s.phase !== 'results' || typeof s.completedRunId !== 'string' ||
      !new RegExp(`^${s.tournament?.seed}-[0-9a-f]{2,16}$`).test(s.completedRunId))))
    return false;
  return s.phase === 'draft' ? validateDraft(s) : validateTournament(s);
}
function validateDraft(s) {
  const nation = nationById(s.offer?.nation);
  return !s.tournament &&
    (!s.offer ||
     !!nation && Array.isArray(s.offer.players) && s.offer.players.length === 5 &&
       s.offer.players.every((id, i) => id === nation.players[i]) &&
       validTraits(s.offer.players, s.offer.traits, playerById) &&
       validProfiles(s.offer.players, s.offer.profiles, playerById) &&
       s.offer.players.some(id => canDraft(playerById(id), s.squad)));
}
function validateTournament(s) {
  const t = s.tournament, format = formatById(s.format), teamCount = format.teams;
  const legacy=!t?.opponentPolicy||t.opponentPolicy==='legacy-alltime-3';
  if(!t||!validDifficulty(t.difficulty)||difficultyId(t.difficulty)!==difficultyId(s.difficulty)||
    (legacy ? difficultyId(t.difficulty)!=='grandmaster' : !validOpponentPolicy(t.opponentPolicy)))return false;
  const field=tournamentOpponents(difficultyId(t.difficulty),teamCount-1,t.seed,legacy,t.opponentPolicy);
  if (
    s.offer || s.squad.some(id => !id) || !t || !Number.isInteger(t.seed) || !formatById(t.format) || formatById(t.format).id !== format.id ||
    !Number.isInteger(t.round) || t.round < 0 || t.round > ROUND_COUNT ||
    (s.phase === 'results' ? t.round !== ROUND_COUNT : t.round >= ROUND_COUNT) ||
    !Array.isArray(t.teams) || t.teams.length !== teamCount ||
    new Set(t.teams.map(x => x?.id)).size !== teamCount || !t.teams.some(x => x.id === 'YOU') ||
    field.some(o => !t.teams.some(x => x.id === o.id)))
    return false;
  const same = (a, b) => a.length === b.length && a.every((id, i) => id === b[i]);
  const streaks = (ids, values) => values && Object.keys(values).length === 5 &&
    ids.every(id => Number.isInteger(values[id]) && values[id] >= 0 && values[id] <= t.round);
  const loads = (ids, values) =>
    values && Object.keys(values).length === 5 && ids.every(id => validFatigue(values[id]));
  if (
    !Array.isArray(t.squad) || !same([...t.squad].sort(), [...s.squad].sort()) ||
    !streaks(t.squad, t.streaks) || !loads(t.squad, t.loads))
    return false;
  if (!validateTeams(s, t, same, streaks, loads, field)) return false;
  return validateRounds(t, same);
}
function validateTeams(s, t, same, streaks, loads, field) {
  for (const team of t.teams) {
    const source = field.find(o=>o.id===team.id), own = team.id === 'YOU';
    const canonical = own ? sortBoards(s.squad) : source?.players;
    if (
      !canonical || typeof team.name !== 'string' || typeof team.flag !== 'string' ||
      (own ? team.name !== s.teamName || team.flag !== '✦' :
             team.name !== source.name || team.flag !== source.flag) ||
      !Array.isArray(team.players) || !same(team.players, canonical) ||
      !Array.isArray(team.lineup) || !same([...team.lineup].sort(), [...canonical].sort()) ||
      (!own && !same(team.lineup, sortBoards(team.lineup))) ||
      team.rating !== average(team.lineup.slice(0, 4)) ||
      team.seedingRating !== rosterRating(team.players) ||
      !validTraits(team.players, team.traits, playerById) ||
      !validProfiles(team.players, team.profiles, playerById) || Object.hasOwn(team, 'captain') ||
      !team.forms || Object.keys(team.forms).length !== 5 ||
      team.players.some(id => !validForm(team.forms[id])) || !streaks(team.players, team.streaks) ||
      !loads(team.players, team.loads) || !Array.isArray(team.history) ||
      team.history.length !== t.round)
      return false;
    if (
      own &&
      (!same(team.lineup, t.squad) ||
       team.players.some(
         id => team.traits[id] !== s.traits[id] || team.streaks[id] !== t.streaks[id] ||
           team.loads[id] !== t.loads[id] ||
           Object.keys(s.profiles[id]).some(k => s.profiles[id][k] !== team.profiles[id][k]))))
      return false;
    const opponents = new Set();
    let mp = 0, bp = 0, w = 0, d = 0, l = 0;
    for (const h of team.history) {
      if (
        !h || h.opponent === team.id || opponents.has(h.opponent) ||
        !t.teams.some(o => o.id === h.opponent) ||
        ![0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4].includes(h.points))
        return false;
      opponents.add(h.opponent);
      bp += h.points;
      mp += h.points > 2 ? 2 : h.points === 2 ? 1 : 0;
      if (h.points > 2)
        w++;
      else if (h.points === 2)
        d++;
      else
        l++;
    }
    if (team.mp !== mp || team.bp !== bp || team.w !== w || team.d !== d || team.l !== l)
      return false;
  }
  return true;
}
function validateRounds(t, same) {
  if (!Array.isArray(t.rounds) || t.rounds.length !== t.round) return false;
  const tracked = new Map(
    t.teams.map(team => [team.id, {
                  forms: Object.fromEntries(team.players.map(id => [id, team.profiles[id].form])),
                  streaks: Object.fromEntries(team.players.map(id => [id, 0])),
                  loads: Object.fromEntries(team.players.map(id => [id, 0]))
                }]));
  const roundsValid = t.rounds.every(
    (matches, round) => Array.isArray(matches) && matches.length === t.teams.length / 2 &&
      new Set(matches.flatMap(m => [m?.a, m?.b])).size === t.teams.length && matches.every(m => {
        if (t.format === 'round-robin' && !roundRobinPairs(t.teams.map(team => team.id), round)
          .some(([a,b]) => a === m?.a && b === m?.b)) return false;
        const a = t.teams.find(x => x.id === m?.a), b = t.teams.find(x => x.id === m?.b);
        if (
          !a || !b || a === b || !Array.isArray(m.boards) || m.boards.length !== 4 ||
          m.points !== m.boards.reduce((sum, board) => sum + board.score, 0) ||
          a.history[round].opponent !== b.id || b.history[round].opponent !== a.id ||
          a.history[round].points !== m.points || b.history[round].points !== 4 - m.points)
          return false;
        if (
          new Set(m.boards.map(board => board.a?.id)).size !== 4 ||
          new Set(m.boards.map(board => board.b?.id)).size !== 4)
          return false;
        const lineup = side => {
          const ids = m.boards.map(board => board[side].id), team = side === 'a' ? a : b;
          return [...ids, ...team.players.filter(id => !ids.includes(id))];
        };
        const lineups = {a: lineup('a'), b: lineup('b')};
        for (const [side, team] of [['a', a], ['b', b]])
          if (team.id !== 'YOU' && !same(lineups[side], sortBoards(lineups[side]))) return false;
        const setup = matchSetup(
          {
            format: t.format,
            seed: t.seed,
            opponentPolicy: t.opponentPolicy,
            round,
            rounds: t.rounds.slice(0, round),
            teams: [{...a, ...tracked.get(a.id)}, {...b, ...tracked.get(b.id)}]
          },
          a.id, b.id);
        const valid = m.boards.every((board, i) => {
          if (
            !validContext(board.context) ||
            Object.keys(setup[i].context)
              .some(key => board.context[key] !== setup[i].context[key]) ||
            board.white !== setup[i].white || ![0, 0.5, 1].includes(board.score))
            return false;
          const before = {};
          for (const [p, team, side, other] of [
                 [board.a, a, 'a', board.b], [board.b, b, 'b', board.a]]) {
            const source = playerById(p?.id), profile = team.profiles[p?.id],
                  track = tracked.get(team.id);
            if (
              !source || !team.players.includes(p.id) || p.name !== source.name ||
              p.year !== source.year || p.baseRating !== source.rating ||
              p.rawRating !== source.rawRating || p.eraAdjustment !== source.eraAdjustment ||
              p.source?.id !== source.source.id || p.trait !== team.traits[p.id] ||
              ['captainId', 'captainBonus', 'captaincy'].some(key => Object.hasOwn(p, key)) ||
              !['style', 'stamina', 'consistency'].every(k => p[k] === profile[k]) ||
              p.form !== track.forms[p.id] || p.streak !== track.streaks[p.id] ||
              p.fatigueLoad !== track.loads[p.id] ||
              p.fatigue !== profileFatigue(p.trait, p.fatigueLoad))
              return false;
            const style = styleEffect(p.style, other.style, board.context),
                  performance = performanceSwing(
                    p.consistency, random(performanceSeed(t.seed, round, team.id, p.id)));
            if (
              p.styleBonus !== style.bonus || p.performance !== performance ||
              p.formBonus !== p.form * FORM_ELO)
              return false;
            before[side] = p.baseRating - p.fatigue + p.formBonus + p.performance + p.styleBonus;
          }
          const effects =
            matchupEffects(board.a.trait, board.b.trait, board.context, before.a, before.b);
          for (const [p, e, side, other] of [
                 [board.a, effects.a, 'a', board.b], [board.b, effects.b, 'b', board.a]])
            if (
              p.traitBonus !== e.bonus ||
              p.drawShift !== e.draw + styleEffect(p.style, other.style, board.context).draw ||
              p.rating !== before[side] + e.bonus)
              return false;
          const probabilities = boardProbabilities(
            board.a.rating, board.b.rating, board.white, board.a.drawShift + board.b.drawShift);
          // V8 versions can differ by an ulp in the Elo power. Accept only
          // machine roundoff in stored probabilities; simulation stays exact.
          if (!['win', 'draw', 'loss'].every(k => Number.isFinite(board.probabilities?.[k]) &&
            board.probabilities[k] >= 0 && board.probabilities[k] <= 1 &&
            Math.abs(board.probabilities[k] - probabilities[k]) <= 4 * Number.EPSILON))
            return false;
          for (const [p, team, score, expected] of [
                 [board.a, a, board.score, probabilities.win + probabilities.draw / 2],
                 [board.b, b, 1 - board.score, probabilities.loss + probabilities.draw / 2]]) {
            if (
              p.afterForm !== nextForm(p.form, score, expected) ||
              p.afterFatigue !== nextFatigue(p.fatigueLoad, true, team.profiles[p.id]))
              return false;
            const track = tracked.get(team.id);
            track.forms[p.id] = p.afterForm;
            track.streaks[p.id]++;
            track.loads[p.id] = p.afterFatigue;
          }
          return true;
        });
        for (const [team, side] of [[a, 'a'], [b, 'b']]) {
          const reserve = lineups[side][4], track = tracked.get(team.id);
          track.forms[reserve] = restedForm(track.forms[reserve]);
          track.streaks[reserve] = 0;
          track.loads[reserve] = nextFatigue(track.loads[reserve], false, team.profiles[reserve]);
        }
        return valid;
      }));
  return roundsValid &&
    t.teams.every(
      team => team.players.every(
        id => team.forms[id] === tracked.get(team.id).forms[id] &&
          team.streaks[id] === tracked.get(team.id).streaks[id] &&
          team.loads[id] === tracked.get(team.id).loads[id]));
}
