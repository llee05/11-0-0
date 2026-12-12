import {random} from './engine-random.js';
import {DAILY_VERSION,dailyDate,dailySeed,dailyOfferSeed} from './daily-challenge.js';
// Draft eligibility, complete offers and shared candidate estimates.
import { NATIONS, CATALOGUE, playerById, nationById, sortBoards } from './engine-catalogue.js';
import { ROUND_COUNT, SAVE_VERSION, RULES_VERSION } from './engine-rules.js';
import { boardProbabilities } from './engine-match.js';
import { rollTraits, validTraits } from './traits.js';
import {
  rollProfiles,
  validProfiles,
  profileOutlook,
  SWINGS,
  FORM_ELO,
  profileFatigue,
  nextFatigue,
} from './player-profile.js';
export function canDraft(player, squad) {
  if (!player || !nationById(player.nation) || squad.filter(Boolean).length >= 5) return false;
  const used = new Set(squad.filter(Boolean).map(id => playerById(id)?.personId));
  return !used.has(player.personId);
}
export function createOffer(squad, rng = Math.random) {
  const nations = NATIONS.filter(n => n.players.some(id => canDraft(playerById(id), squad)));
  if (!nations.length) return null;
  const weights = nations.map(n => offerWeight(n, squad));
  let ticket = rng() * weights.reduce((sum, weight) => sum + weight, 0), nation = nations.at(-1);
  for (let i = 0; i < nations.length; i++) {
    ticket -= weights[i];
    if (ticket < 0) {
      nation = nations[i];
      break;
    }
  }
  // Always reveal the source list's full top five. Ineligible picks are shown
  // disabled by the UI; no lower-ranked player replaces an already drafted person.
  return {
    nation: nation.id,
    players: [...nation.players],
    traits: rollTraits(nation.players.map(playerById), rng),
    profiles: rollProfiles(nation.players.map(playerById), rng)
  };
}
// Daily offers have independent numbered streams, so reload and Quick Draft agree.
export function drawOffer(state, rng = Math.random) {
  if (state.phase !== 'draft' || state.challenge?.roll >= 7) return state;
  // Draw daily lists independently of picks: everyone sees the same full top five.
  // With at most four picks, at least one of those five people remains eligible.
  const offer = createOffer(state.challenge ? [] : state.squad, state.challenge ? random(dailyOfferSeed(state.challenge)) : rng);
  return {...state, offer, ...(state.challenge ? {challenge: {...state.challenge, roll: state.challenge.roll + 1}} : {})};
}
export function dailyState(date = dailyDate(), difficulty = 'normal') {
  return {...initialState(), difficulty, challenge: {version: DAILY_VERSION, difficulty, date, seed: dailySeed(date,difficulty), roll: 0}};
}
// Every eligible snapshot remains rollable. Stronger available leaders receive
// extra weight for strength and depth, matching the all-time field better.
export function offerWeight(nation, squad) {
  const available = nation.players.map(playerById).filter(player => canDraft(player, squad));
  if (!available.length) return 0;
  const ratings = available.map(player => player.rating).sort((a, b) => b - a),
        top = ratings.slice(0, 3);
  const strength = (ratings[0] + top.reduce((sum, rating) => sum + rating, 0) / top.length) / 2;
  return 2 ** ((strength - 2600) / 50);
}
export function draftValue(player, trait, profile) {
  const outlook = profileOutlook(trait, profile.style, player.rating);
  const swing = SWINGS[profile.consistency];
  let load = 0, score = 0, games = 0;
  for (let round = 0; round < ROUND_COUNT; round++) {
    const playing = round % 5 !== 4;
    if (playing) {
      const rating = player.rating - profileFatigue(trait, load) + outlook.bonus +
        profile.form * FORM_ELO * 0.65 ** round;
      // Integrate the real rounded uniform daily swing; do not favour a lucky
      // sampled day or treat high consistency as an unconditional Elo bonus.
      for (let daily = -swing; daily <= swing; daily++) {
        const weight = (Math.abs(daily) === swing ? 0.5 : 1) / (2 * swing);
        for (const white of [false, true]) {
          const p = boardProbabilities(rating + daily, 2720, white, outlook.draw);
          score += weight / 2 * (p.win + p.draw / 2);
        }
      }
      games++;
    }
    load = nextFatigue(load, playing, profile);
  }
  return score / games;
}
export function rankedCandidates(offer, squad) {
  return offer.players.filter(id => canDraft(playerById(id), squad))
    .map(id => ({id, value: draftValue(playerById(id), offer.traits[id], offer.profiles[id])}))
    .sort(
      (a, b) => b.value - a.value || playerById(b.id).rating - playerById(a.id).rating ||
        a.id.localeCompare(b.id))
    .map(candidate => candidate.id);
}
export function initialState() {
  return {
    version: SAVE_VERSION,
    rulesVersion: RULES_VERSION,
    catalogueRelease: CATALOGUE.release,
    phase: 'draft',
    difficulty: 'normal',
    mode: 'classic',
    squad: [null, null, null, null, null],
    traits: {},
    profiles: {},
    offer: null,
    rerolls: 2,
    tournament: null,
    teamName: 'The Dream Team'
  };
}
export function selectPlayer(state, id, slot) {
  const player = playerById(id);
  if (
    state.phase !== 'draft' || !nationById(state.offer?.nation)?.players.includes(id) ||
    !state.offer?.players.includes(id) ||
    !validTraits(state.offer.players, state.offer.traits, playerById) ||
    !validProfiles(state.offer.players, state.offer.profiles, playerById) || !player ||
    !canDraft(player, state.squad) || !Number.isInteger(slot) || slot < 0 || slot > 4 ||
    state.squad[slot])
    return state;
  return {
    ...state,
    squad: state.squad.map((p, i) => i === slot ? id : p),
    traits: {...state.traits, [id]: state.offer.traits[id]},
    profiles: {...state.profiles, [id]: {...state.offer.profiles[id]}},
    offer: null
  };
}
export function completeDraft(state, rng = Math.random) {
  if (state.phase !== 'draft') return state;
  let s = state;
  for (let slot = 0; slot < 5; slot++) {
    if (s.squad[slot]) continue;
    s = s.offer ? s : drawOffer(s, rng);
    const offer = s.offer;
    if (!offer) throw new Error('No eligible country-year offer.');
    const candidates = rankedCandidates(offer, s.squad);
    if (!candidates.length) throw new Error('No eligible player in this offer.');
    const current = {...s, offer}, id = candidates[0];
    s = selectPlayer(current, id, slot);
    if (s === current) throw new Error('Invalid draft offer.');
  }
  return {...s, squad: sortBoards(s.squad)};
}
