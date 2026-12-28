// Observe errors on drafted squads. Only the scoring pass reads played boards.
// All predictions are made from the offer and the current or completed draft.
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {pathToFileURL, fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import * as game from '../dist/engine.js';
import {candidateFit} from '../dist/squad-strategy.js';
import {styleEffect, CONDITIONS, profileOutlook, FORM_ELO, nextFatigue, profileFatigue} from '../dist/player-profile.js';
import {matchupEffects} from '../dist/traits.js';
import {conditionDeltas, squadConditionValue} from '../dist/engine-draft.js';
import {captainLineup, permutations} from './audit-captaincy.mjs';
import {resolveBoard} from '../dist/engine-match.js';

const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
const bp = p => p.win + p.draw / 2;
const score = rating => mean([false, true].map(white => bp(game.boardProbabilities(rating, 2720, white))));
const offersByRating = (offer, squad) => offer.players.map(game.playerById).filter(p => game.canDraft(p, squad))
  .sort((a, b) => b.rating - a.rating);
const slotOffer = (state, seed, slot) => game.drawOffer(state, game.random(seed ^ Math.imul(slot + 1, 0x9E3779B1)));
const member = (id, trait, profile) => ({trait, deltas: conditionDeltas(game.playerById(id), trait, profile)});
function unplaced(members) {
  const mix = game.conditionMix(members.map(m => m.trait));
  return members.reduce((sum, {deltas}) => sum + 0.8 * deltas.reduce((s, d, i) => s + d * mix[i], 0), 0);
}

// Split the shipped estimate into successive changes in board points per game.
// Counter includes suppression and other opposing-trait interactions. This
// ordered attribution is a diagnostic, not a separate estimate or game rule.
function components(state, estimate) {
  const {id, individual, composition} = estimate, p = game.playerById(id);
  const profile = state.offer.profiles[id], trait = state.offer.traits[id];
  const refs = [[null, 'universal', 0.25], ['attacker', 'attacking', 0.1875], ['preparation', 'positional', 0.1875],
    ['endgame', 'positional', 0.1875], ['defender', 'defensive', 0.1875]];
  let style = 0, direct = 0;
  for (const [other, otherStyle, weight] of refs) for (const c of CONDITIONS) for (const timePressure of [false, true]) {
    const context = {...c, timePressure}, w = weight * c.weight * (timePressure ? 0.2 : 0.8);
    const ours = styleEffect(profile.style, otherStyle, context).bonus, theirs = styleEffect(otherStyle, profile.style, context).bonus;
    style += w * (ours - theirs);
    const a = p.rating + ours, b = 2720 + theirs;
    direct += w * (matchupEffects(trait, null, context, a, b).a.bonus - matchupEffects(null, other, context, a, b).b.bonus);
  }
  const outlook = profileOutlook(trait, profile.style, p.rating);
  function rotation(stamina, form) {
    let load = 0;
    const games = [];
    for (let round = 0; round < game.ROUND_COUNT; round++) {
      const playing = round % 5 !== 4;
      if (playing) games.push(score(p.rating + outlook.bonus - profileFatigue(trait, load) + form * FORM_ELO * 0.65 ** round));
      load = nextFatigue(load, playing, {stamina});
    }
    return mean(games);
  }
  const current = state.squad.filter(Boolean).map(id => member(id, state.traits[id], state.profiles[id]));
  const pull = 1.25 * (unplaced([...current, member(id, trait, profile)]) - unplaced(current));
  const levels = [score(p.rawRating), score(p.rating), score(p.rating + style), score(p.rating + style + direct),
    score(p.rating + outlook.bonus), rotation(3, 0), rotation(profile.stamina, 0), rotation(profile.stamina, profile.form),
    individual, individual + pull, individual + composition];
  return Object.fromEntries(['source', 'era', 'style', 'trait', 'counter', 'fatigue', 'stamina', 'form', 'consistency', 'steering', 'placement']
    .map((key, i) => [key, levels[i] - (i ? levels[i - 1] : 0)]));
}

export function trace(trial) {
  let state = game.initialState();
  const slots = [], records = [];
  for (const [slot, pick] of trial.picks.profile.entries()) {
    state = slotOffer(state, trial.draftSeed, slot);
    const {offer, squad, traits, profiles} = state;
    const eligible = offersByRating(offer, squad), top = eligible[0];
    const estimates = game.draftEstimates(offer, squad, traits, profiles);
    const chosen = estimates[0], rivalId = eligible.find(p => p.id !== chosen.id)?.id;
    const alternative = estimates.find(e => e.id === rivalId);
    assert.equal(chosen.id, pick.id);
    assert.equal(top.id, pick.highest);
    const player = game.playerById(pick.id), gap = top.rating - player.rating;
    assert.equal(gap, pick.gap);
    const fit = candidateFit(offer.traits[pick.id], offer.profiles[pick.id], squad, traits, profiles);
    let difference = null;
    if (alternative) {
      const terms = components(state, chosen), rival = components(state, alternative);
      difference = Object.fromEntries(Object.keys(terms).map(key => [key, terms[key] - rival[key]]));
      assert.ok(Math.abs(Object.values(difference).reduce((a, b) => a + b, 0) - chosen.value + alternative.value) < 1e-12);
    }
    records.push({slot: slot + 1, eligible: eligible.length, topTwoGap: eligible[1] ? top.rating - eligible[1].rating : null,
      jointLeaders: eligible.filter(p => p.rating === top.rating).length, gameGap: gap,
      sourceGap: Math.max(...eligible.map(p => p.rawRating)) - player.rawRating,
      role: 1 + squad.filter(id => id && game.playerById(id).rating >= player.rating).length,
      id: chosen.id, rival: rivalId ?? null, rivalRating: rivalId ? game.playerById(rivalId).rating : null, rating: player.rating,
      added: fit.adds, shared: fit.conditions.filter(c => !fit.adds.includes(c)), addedCounters: fit.addsCounters, difference});
    slots.push({state, chosen, alternative});
    state = game.selectPlayer(state, chosen.id, slot);
  }
  return {records, slots, draft: {...state, squad: game.sortBoards(state.squad)}};
}

// Fix the rest of the draft, including every pending assignment. If an earlier
// substitution changes a later offer or makes its pick illegal, exclude the pair.
export function substitute(trace, seed, slot) {
  const {slots} = trace, branch = slots[slot];
  if (!branch.alternative) return null;
  let state = game.selectPlayer(branch.state, branch.alternative.id, slot);
  for (let next = slot + 1; next < slots.length; next++) {
    state = slotOffer(state, seed, next);
    if (JSON.stringify(state.offer) !== JSON.stringify(slots[next].state.offer)) return null;
    const selected = game.selectPlayer(state, slots[next].chosen.id, next);
    if (selected === state) return null;
    state = selected;
  }
  return {...state, squad: game.sortBoards(state.squad)};
}

function squadPrediction(draft, engine, strategy) {
  const members = draft.squad.map(id => ({trait: draft.traits[id],
    deltas: strategy.conditionDeltas(engine.playerById(id), draft.traits[id], draft.profiles[id])}));
  return mean(draft.squad.map(id => engine.draftValue(engine.playerById(id), draft.traits[id], draft.profiles[id]))) +
    strategy.squadConditionValue(members) / 4;
}
const orders = permutations([0, 1, 2, 3]);
const ready = p => ({...p, rating: p.baseRating + p.formBonus - p.fatigue});
function play(draft, seed, field, captain) {
  let t = game.startTournament(draft.squad, draft.teamName, seed, draft.traits, draft.profiles, field.format, field.difficulty);
  const players = Object.fromEntries(draft.squad.map(id => [id, {starts: 0, restRecovery: 0, fatigue: 0, form: 0, decay: 0}]));
  const styles = {}, conditions = {};
  let normalized = 0, placed = 0, possible = 0, opposition = 0;
  while (t.round < game.ROUND_COUNT) {
    const prior = t;
    t = game.simulateRound(captainLineup(game, t, captain));
    const match = t.rounds.at(-1).find(m => m.a === 'YOU' || m.b === 'YOU'), ours = match.a === 'YOU' ? 'a' : 'b';
    const other = ours === 'a' ? 'b' : 'a';
    const matrix = match.boards.map(board => {
      const p = board[ours], opp = board[other], row = players[p.id];
      row.starts++; row.fatigue += p.fatigue; row.form += p.formBonus;
      row.decay += draft.profiles[p.id].form * FORM_ELO * 0.65 ** prior.round;
      styles[opp.style] = (styles[opp.style] ?? 0) + 1;
      const c = board.context.ending ?? board.context.kind;
      conditions[c] = (conditions[c] ?? 0) + 1;
      opposition += opp.baseRating;
      // The draft estimates a per-board score against 2720, averaged over both
      // colours, with own readiness and both sides' trait/style effects. Retain
      // realised interactions, removing opponent base strength and readiness.
      normalized += score(p.rating - opp.traitBonus - opp.styleBonus);
      return match.boards.map(from => bp(resolveBoard(ready(from[ours]), ready(opp), board.context,
        ours === 'a' ? board.white : !board.white).probabilities));
    });
    const reserve = t.squad[4];
    players[reserve].restRecovery += prior.loads[reserve] - t.loads[reserve];
    const values = orders.map(order => order.reduce((sum, index, board) => sum + matrix[board][index], 0));
    const randomOrder = mean(values);
    placed += values[0] - randomOrder;
    possible += Math.max(...values) - randomOrder;
  }
  const own = t.teams.find(team => team.id === 'YOU');
  return {mp: own.mp, normalized: normalized / 44, opposition: opposition / 44, players, styles, conditions, placed, possible};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [input, directory, output] = process.argv.slice(2);
  if (!input || !directory || !output) throw Error('Pass a raw draft report, candidate directory and output filename.');
  const report = JSON.parse(readFileSync(input));
  const digest = createHash('sha256').update(JSON.stringify(report.drafts)).digest('hex');
  assert.equal(digest, report.assignmentsHash);
  const db = openDatabase(':memory:');
  let catalogue;
  try {catalogue = await readCatalogue(db);} finally {db.close();}
  game.configureCatalogue(catalogue);
  const moduleURL = file => pathToFileURL(join(resolve(directory), file));
  const candidate = await import(moduleURL('engine.js')), strategy = await import(moduleURL('engine-draft.js'));
  candidate.configureCatalogue(catalogue);
  const offers = [], pairs = [], originals = [], excluded = [];
  for (const [index, trial] of report.trials.entries()) {
    const path = trace(trial);
    assert.deepEqual(path.draft, report.drafts[trial.indices.profile]);
    offers.push(...path.records);
    if (index >= 24) continue;
    const slot = index % 5, alternative = substitute(path, trial.draftSeed, slot);
    if (!alternative) excluded.push({index, slot});
    const predictions = [], runs = [];
    for (const draft of [path.draft, alternative].filter(Boolean)) {
      predictions.push({main: squadPrediction(draft, game, {conditionDeltas, squadConditionValue}),
        candidate: squadPrediction(draft, candidate, strategy),
        conditions: game.conditionMix(draft.squad.map(id => draft.traits[id])),
        startingForms: Object.fromEntries(draft.squad.map(id => [id, draft.profiles[id].form])),
        role: [...draft.squad].sort((a, b) => game.playerById(b).rating - game.playerById(a).rating)});
      runs.push(report.fields.flatMap(field => ['quick', 'boards'].map(captain => ({
        ...field, captain, ...play(draft, trial.seed, field, captain),
      }))));
    }
    originals.push({index, prediction: predictions[0], runs: runs[0]});
    if (alternative) pairs.push({index, slot, seed: trial.seed, picks: [path.slots[slot].chosen.id, path.slots[slot].alternative.id],
      alternative: {prediction: predictions[1], runs: runs[1]}});
  }
  writeFileSync(output, JSON.stringify({assignmentsHash: digest, offset: report.offset, offers, originals, pairs, excluded}) + '\n');
}
