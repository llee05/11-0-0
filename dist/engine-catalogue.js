// Configured catalogue, roster ordering and catalogue-dependent memoization.
import {historicalRosters,selectHistorical,OPPONENT_POLICY} from './tournament-difficulties.js';
import { OPPONENT_COUNT } from './tournament-rules.js';
import { RATING_RULESET, ERA_ADJUSTMENT_CAP } from './rating-rules.js';
// SQL supplies the versioned catalogue through an API or a static build export.
export let NATIONS = [], PLAYERS = [], OPPONENTS = [], CATALOGUE = {
  release: null
};
export let LEGACY_OPPONENTS = [], HISTORICAL_OPPONENTS = [];
export const planningCache = new Map(), outlookCache = new Map(), searchCache = new Map();
// Catalogue-dependent planner memoization. Results never depend on these caches.
export function clearPlanningCaches() {
  planningCache.clear();
  outlookCache.clear();
  searchCache.clear();
}
const fieldCache = new Map();
let playerIndex = new Map(), nationIndex = new Map(), sourceNationIndex = new Map();
export let opponentIndex = new Map();
export function configureCatalogue(catalogue) {
  if (
    !catalogue?.metadata?.release || !Array.isArray(catalogue.nations) ||
    !Array.isArray(catalogue.players) || catalogue.nations.length < 1)
    throw new Error('Invalid rating catalogue.');
  const players = new Map([...catalogue.players,...(catalogue.opponentPool?.players ?? [])].map(p => [p.id, p]));
  if (
    catalogue.metadata.normalization !== RATING_RULESET ||
    [...catalogue.players,...(catalogue.opponentPool?.players??[])].some(
      p => !Number.isInteger(p.rawRating) || !Number.isInteger(p.rating) ||
        !Number.isInteger(p.eraAdjustment) || Math.abs(p.eraAdjustment) > ERA_ADJUSTMENT_CAP ||
        p.rating !== p.rawRating + p.eraAdjustment))
    throw new Error('Invalid era-balanced ratings.');
  if (
    players.size !== catalogue.players.length + (catalogue.opponentPool?.players.length ?? 0) ||
    [...catalogue.nations,...(catalogue.opponentPool?.nations??[])].some(
      n => n.players.length !== 5 || new Set(n.players).size !== 5 ||
        n.players.some(id => players.get(id)?.nation !== n.id)))
    throw new Error('Incomplete country-year roster.');
  const opponents = catalogue.opponents;
  const usedPeople = new Set();
  if (
    !Array.isArray(opponents) || opponents.length !== OPPONENT_COUNT ||
    new Set(opponents.map(o => o.id)).size !== OPPONENT_COUNT ||
    opponents.some(
      o => !o.id.startsWith('alltime:') || o.players.length !== 5 || o.players.some(id => {
        const p = players.get(id);
        if (!p || p.federation !== o.code || usedPeople.has(p.personId)) return true;
        usedPeople.add(p.personId);
        return false;
      }) ||
        o.rating !==
          Math.round(
            o.players.slice(0, 4).reduce((sum, id) => sum + players.get(id).rating, 0) / 4)))
    throw new Error('Invalid all-time tournament field.');
  fieldCache.clear();
  clearPlanningCaches();
  NATIONS = catalogue.nations;
  PLAYERS = catalogue.players;
  OPPONENTS = opponents;
  LEGACY_OPPONENTS = catalogue.legacyOpponents ?? opponents;
  HISTORICAL_OPPONENTS = historicalRosters(catalogue.opponentPool?.nations ?? catalogue.nations, id=>players.get(id));
  CATALOGUE = catalogue.metadata;
  playerIndex = players;
  nationIndex = new Map(NATIONS.map(n => [n.id, n]));
  sourceNationIndex = new Map([...NATIONS,...(catalogue.opponentPool?.nations??[])].map(n=>[n.id,n]));
  opponentIndex = new Map([...LEGACY_OPPONENTS,...OPPONENTS,...HISTORICAL_OPPONENTS].map(o => [o.id, o]));
}
export const sourceNationById = id => sourceNationIndex.get(id);
export const nationById = id => nationIndex.get(id);
export const playerById = id => playerIndex.get(id);
export const average = squad => {
  const p = squad.filter(Boolean).map(playerById);
  return p.length ? Math.round(p.reduce((n, p) => n + p.rating, 0) / p.length) : 0;
};
export function sortBoards(squad) {
  return [
    ...squad.slice(0, 4).filter(Boolean).sort(
      (a, b) => playerById(b).rating - playerById(a).rating),
    ...Array(4 - squad.slice(0, 4).filter(Boolean).length).fill(null), squad[4]
  ];
}
export const rosterRating = ids =>
  average([...ids].sort((a, b) => playerById(b).rating - playerById(a).rating).slice(0, 4));

export function tournamentOpponents(difficulty, count, seed, legacy = false, policy = OPPONENT_POLICY) {
  if(legacy)return LEGACY_OPPONENTS.slice(0,count);
  if(difficulty==='grandmaster')return OPPONENTS.slice(0,count);
  const key=`${policy}:${difficulty}:${count}:${difficulty==='master'?0:seed}`;
  if(!fieldCache.has(key)) {
    if(fieldCache.size>=128)fieldCache.delete(fieldCache.keys().next().value);
    fieldCache.set(key,selectHistorical(HISTORICAL_OPPONENTS,playerById,count,seed,difficulty,policy));
  }
  return structuredClone(fieldCache.get(key));
}
