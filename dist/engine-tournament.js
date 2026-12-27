// Team registration, round preparation, simulation and user lineup actions.
import {copy} from './content.js';
import {validDifficulty,OPPONENT_POLICY} from './tournament-difficulties.js';
import {formatById} from './tournament-formats.js';
import { ROUND_COUNT } from './engine-rules.js';
import { random } from './engine-random.js';
import { tournamentOpponents, playerById, average, sortBoards, rosterRating } from './engine-catalogue.js';
import { rollTraits, validTraits } from './traits.js';
import {
  rollProfiles,
  validProfiles,
  profileFatigue,
  performanceSwing,
  performanceSeed,
  FORM_ELO,
  nextForm,
  nextFatigue,
  restedForm,
} from './player-profile.js';
import { roundFixtures, projectedLineup } from './engine-fixtures.js';
import { resolveBoard } from './engine-match.js';
import { planLineup } from './engine-planning.js';
export function startTournament(
  squad, teamName, seed = Date.now() >>> 0, traits = null, profiles = null, format = 'swiss', difficulty = 'normal',
  policy = OPPONENT_POLICY) {
  if (
    squad.length !== 5 || squad.some(id => !playerById(id)) ||
    new Set(squad.map(id => playerById(id).personId)).size !== 5)
    throw new Error('Complete a valid five-player squad first.');
  const rules = formatById(format);
  if (!validDifficulty(difficulty)) throw new Error(copy.difficulty.invalid);
  if (!rules) throw new Error('Invalid tournament format.');
  const rng = random(seed ^ 0x54524149), lineup = sortBoards(squad);
  const ownTraits = traits === null ? rollTraits(lineup.map(playerById), rng) : traits;
  if (!validTraits(lineup, ownTraits, playerById)) throw new Error('Invalid player traits.');
  const ownProfiles =
    profiles === null ? rollProfiles(lineup.map(playerById), random(seed ^ 0x50524F46)) : profiles;
  if (!validProfiles(lineup, ownProfiles, playerById)) throw new Error('Invalid player profiles.');
  const make = (id, name, flag, players, assigned, attributes) => ({
    id,
    name,
    flag,
    rating: average(players.slice(0, 4)),
    seedingRating: rosterRating(players),
    players: [...players],
    lineup: [...players],
    traits: {...assigned},
    profiles: structuredClone(attributes),
    forms: Object.fromEntries(players.map(id => [id, attributes[id].form])),
    streaks: Object.fromEntries(players.map(id => [id, 0])),
    loads: Object.fromEntries(players.map(id => [id, 0])),
    mp: 0,
    bp: 0,
    w: 0,
    d: 0,
    l: 0,
    history: []
  });
  // Use a separate stream for opponents so their rolls never depend on how the
  // caller supplied the user's traits or on later reserve decisions.
  const opponentRng = random(seed ^ 0x41495452), profileRng = random(seed ^ 0x41495052);
  return {
    seed, difficulty, opponentPolicy: policy,
    ...(format === 'swiss' ? {} : {format}),
    round: 0,
    squad: lineup,
    streaks: Object.fromEntries(squad.map(id => [id, 0])),
    loads: Object.fromEntries(squad.map(id => [id, 0])),
    teams: [
      make('YOU', teamName, '✦', lineup, ownTraits, ownProfiles),
      ...tournamentOpponents(difficulty, rules.teams - 1, seed, false, policy).map(
        o => make(
          o.id, o.name, o.flag, o.players, rollTraits(o.players.map(playerById), opponentRng),
          rollProfiles(o.players.map(playerById), profileRng)))
    ],
    rounds: []
  };
}
// Completed rounds are append-only history: simulateRound pushes a new entry and
// no engine path changes a recorded match afterwards. Copies therefore share
// those entries, keep every field's order, and copy only the containers that
// round preparation and simulation write. Players, traits, profiles and
// recorded history entries are never written after registration and stay shared.
const copied = value => Array.isArray(value) ? [...value] :
  value && typeof value === 'object' ? {...value} : value;
function cloneTournament(tournament) {
  return {
    ...tournament,
    squad: copied(tournament.squad),
    streaks: copied(tournament.streaks),
    loads: copied(tournament.loads),
    teams: tournament.teams.map(team => ({
      ...team,
      lineup: copied(team.lineup),
      forms: copied(team.forms),
      streaks: copied(team.streaks),
      loads: copied(team.loads),
      history: copied(team.history),
    })),
    rounds: [...tournament.rounds],
  };
}
// Returns the prepared copy and the fixtures of the unprepared tournament.
function prepareRound(tournament, teamId = null) {
  const t = cloneTournament(tournament), fixtures = roundFixtures(t, teamId);
  // A forecast or reserve recommendation needs the pairings for the full
  // field, but only the two teams at the user's match need board projections.
  const teams = teamId === null ? t.teams :
    t.teams.filter(team => team.id === fixtures[0].a || team.id === fixtures[0].b);
  const own = teams.find(team => team.id === 'YOU');
  const projections = new Map(teams.map(team => [team.id, projectedLineup(t, team)]));
  // Fixtures read loads, never lineups or ratings. They stay valid for the
  // prepared copy unless the tournament's own loads differ from the team's.
  const reusable = own.players.every(id => own.loads[id] === t.loads[id]);
  for (const team of teams) {
    if (team.id === 'YOU') {
      team.lineup = [...t.squad];
      team.streaks = {...t.streaks};
      team.loads = {...t.loads};
    } else {
      const fixture = fixtures.find(m => m.a === team.id || m.b === team.id),
            side = fixture.a === team.id ? 'a' : 'b';
      const other = t.teams.find(other => other.id === (side === 'a' ? fixture.b : fixture.a));
      team.lineup = planLineup(
        team, ROUND_COUNT - t.round,
        {opponent: {...other, lineup: projections.get(other.id)}, boards: fixture.boards, side});
    }
    team.rating = average(team.lineup.slice(0, 4));
  }
  return {t, fixtures, reusable, teamId};
}
export const previewTeams = tournament => tournament.round >= ROUND_COUNT ?
  structuredClone(tournament.teams) :
  prepareRound(tournament).t.teams;
export function recommendedLineup(tournament) {
  const own = tournament.teams.find(team => team.id === 'YOU');
  if (tournament.round >= ROUND_COUNT) return [...tournament.squad];
  const {t: prepared, fixtures: [fixture]} = prepareRound(tournament, 'YOU'),
        side = fixture.a === 'YOU' ? 'a' : 'b';
  const opponent = prepared.teams.find(team => team.id === (side === 'a' ? fixture.b : fixture.a));
  return planLineup(
    own, ROUND_COUNT - tournament.round, {opponent, boards: fixture.boards, side},
    tournament.squad);
}
export function applyRecommendedLineup(tournament) {
  if (tournament.round >= ROUND_COUNT) return tournament;
  return withUserLineup(tournament, recommendedLineup(tournament));
}
function upcomingMatches({t, fixtures, reusable, teamId}) {
  return (reusable ? fixtures : roundFixtures(t, teamId)).map(({a: aid, b: bid, boards: setup}) => {
    const a = t.teams.find(x => x.id === aid), b = t.teams.find(x => x.id === bid);
    const boards = Array.from({length: 4}, (_, i) => {
      const {context, white} = setup[i];
      const player = (team) => {
        const p = playerById(team.lineup[i]), trait = team.traits[p.id],
              profile = team.profiles[p.id], form = team.forms[p.id], streak = team.streaks[p.id],
              fatigueLoad = team.loads[p.id];
        const fatigue = profileFatigue(trait, fatigueLoad),
              performance = performanceSwing(
                profile.consistency, random(performanceSeed(t.seed, t.round, team.id, p.id)));
        return {
          ...p,
          ...profile,
          form,
          streak,
          fatigueLoad,
          baseRating: p.rating,
          trait,
          fatigue,
          performance,
          formBonus: form * FORM_ELO,
          rating: p.rating - fatigue + form * FORM_ELO + performance
        };
      };
      return resolveBoard(player(a), player(b), context, white);
    });
    return {a: aid, b: bid, boards};
  });
}
// Pure forecast: repeated previews and reloads cannot reroll abilities or games.
export function previewRound(tournament) {
  if (tournament.round >= ROUND_COUNT) return null;
  return upcomingMatches(prepareRound(tournament, 'YOU'))[0];
}
export function simulateRound(tournament) {
  if (tournament.round >= ROUND_COUNT) return tournament;
  const prepared = prepareRound(tournament), {t} = prepared, matches = [];
  for (const match of upcomingMatches(prepared)) {
    const {a: aid, b: bid, boards} = match, a = t.teams.find(x => x.id === aid),
                           b = t.teams.find(x => x.id === bid);
    for (const [i, board] of boards.entries()) {
      const p = board.probabilities,
            roll = random(
              performanceSeed(t.seed, t.round, [aid, bid].sort().join('|'), `result:${i}`))();
      board.score = roll < p.win ? 1 : roll < p.win + p.draw ? 0.5 : 0;
      board.a.afterForm = nextForm(board.a.form, board.score, p.win + p.draw / 2);
      board.b.afterForm = nextForm(board.b.form, 1 - board.score, p.loss + p.draw / 2);
      for (const player of [board.a, board.b])
        player.afterFatigue = nextFatigue(player.fatigueLoad, true, player);
      a.forms[board.a.id] = board.a.afterForm;
      b.forms[board.b.id] = board.b.afterForm;
    }
    const points = boards.reduce((n, board) => n + board.score, 0);
    const apply = (team, other, pts) => {
      team.bp += pts;
      team.mp += pts > 2 ? 2 : pts === 2 ? 1 : 0;
      team[pts > 2 ? 'w' : pts === 2 ? 'd' : 'l']++;
      team.history.push({opponent: other.id, points: pts});
    };
    apply(a, b, points);
    apply(b, a, 4 - points);
    matches.push({a: aid, b: bid, points, boards});
  }
  for (const team of t.teams)
    for (const id of team.players) {
      const playing = team.lineup.slice(0, 4).includes(id);
      team.streaks[id] = playing ? team.streaks[id] + 1 : 0;
      team.loads[id] = nextFatigue(team.loads[id], playing, team.profiles[id]);
      if (!playing) team.forms[id] = restedForm(team.forms[id]);
    }
  t.streaks = {...t.teams.find(team => team.id === 'YOU').streaks};
  t.loads = {...t.teams.find(team => team.id === 'YOU').loads};
  t.round++;
  t.rounds.push(matches);
  return t;
}
// A lineup change writes only the squad and the user's lineup and rating, so
// the copy shares every other team and field with the input. Neither is
// mutated later: round preparation clones before it writes.
function withUserLineup(tournament, lineup) {
  return {
    ...tournament,
    squad: [...lineup],
    teams: tournament.teams.map(team => team.id === 'YOU' ?
      {...team, lineup: [...lineup], rating: average(lineup.slice(0, 4))} : team),
  };
}
// Rebuild a stored tournament under the current rules from its seed, registered
// squad, opponent policy and the lineups the user played, then the lineup the
// user has set for the next round. Save carry-forward compares it with the save.
export function replayTournament(stored) {
  const own = stored.teams.find(team => team.id === 'YOU');
  let t = startTournament(
    own.players, own.name, stored.seed, own.traits, own.profiles, stored.format ?? 'swiss',
    stored.difficulty, stored.opponentPolicy);
  for (const matches of stored.rounds) {
    const match = matches.find(m => m.a === 'YOU' || m.b === 'YOU'), side = match.a === 'YOU' ? 'a' : 'b';
    const starters = match.boards.map(board => board[side].id);
    t = simulateRound(withUserLineup(t, [...starters, ...own.players.filter(id => !starters.includes(id))]));
  }
  return withUserLineup(t, stored.squad);
}
export function setBoardOrder(tournament, order) {
  if (
    tournament.round >= ROUND_COUNT || !Array.isArray(order) || order.length !== 4 ||
    new Set(order).size !== 4 || order.some(id => !tournament.squad.slice(0, 4).includes(id)) ||
    order.every((id, i) => id === tournament.squad[i]))
    return tournament;
  return withUserLineup(tournament, [...order, tournament.squad[4]]);
}
export function rotateReserve(tournament, boardIndex) {
  if (!Number.isInteger(boardIndex) || boardIndex < 0 || boardIndex > 3 || tournament.round >= 11)
    return tournament;
  const lineup = [...tournament.squad];
  [lineup[boardIndex], lineup[4]] = [lineup[4], lineup[boardIndex]];
  return withUserLineup(tournament, lineup);
}
