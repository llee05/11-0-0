// Fixed public-boundary observations captured before the structural refactor.
// This is a Node markup harness, not browser automation: only the few DOM
// properties used to receive generated strings are supplied.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import * as game from '../dist/engine.js';
import * as traits from '../dist/traits.js';
import {buildSeed, seedStatements, readCatalogue, LEGENDS_DATA} from '../server/catalog.mjs';
import {openDatabase} from '../server/sqlite.mjs';
import {ui} from '../dist/app-state.js';
import {renderDraft, compareDraft} from '../dist/app-draft.js';
import {renderTournament, runDetails} from '../dist/app-tournament.js';
import * as catalogueUI from '../dist/app-catalogue.js';
import {matchPreparation} from '../dist/app-planning.js';
import {snapshotRun} from '../dist/run-history.js';

export const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function markupReceiver() {
  const nodes = new Map();
  return {
    activeElement: {dataset: {}},
    querySelector(selector) {
      if (!nodes.has(selector)) nodes.set(selector, {
        innerHTML: '', textContent: '', open: false, scrollTop: 0,
        classList: {toggle() {}}, focus() {}, showModal() {this.open = true;},
      });
      return nodes.get(selector);
    },
  };
}

export async function captureCharacterization() {
  const observed = {};
  // Math powers can differ in their last bits across supported V8 versions.
  // Normalize only characterization observations, never simulation arithmetic
  // or the exact digests used by the balance-audit contract.
  const normalize = value => JSON.parse(JSON.stringify(value, (_key, item) =>
    typeof item === 'number' && !Number.isInteger(item) ? Number(item.toPrecision(12)) : item));
  const record = (name, value) => {observed[name] = digest(normalize(value));};
  const db = openDatabase(':memory:');
  let catalogue;
  try {catalogue = await readCatalogue(db);} finally {db.close();}
  game.configureCatalogue(catalogue);
  record('engine public exports', Object.keys(game).sort());
  record('catalogue API including release and source details', catalogue);
  const data = name => JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url)));
  const seed = buildSeed(data('fide-snapshots.json'), data('federations.json'), data('historical-snapshots.json'), LEGENDS_DATA);
  record('catalogue seed rows and metadata', seed);
  record('atomic SQL statements and parameters', seedStatements(seed, catalogue.metadata.release));
  record('trait definitions and career source records', [traits.TRAITS, traits.CAREER_PROFILES]);
  for (const seed of [0, 1, -1, 0xffffffff, 831]) {
    const rng = game.random(seed);
    record(`random stream ${seed}`, Array.from({length: 20}, () => rng()));
    record(`shuffle ${seed}`, game.shuffle(['a', 'b', 'c', 'd', 'e'], game.random(seed)));
    record(`draft ${seed}`, game.completeDraft(game.initialState(), game.random(seed)));
  }
  record('board probability extremes and draw shifts', [-1200, -80, 0, 80, 1200].flatMap(gap =>
    [false, true].flatMap(white => [-1, 0, 0.3, 1].map(draw => game.boardProbabilities(2720 + gap, 2720, white, draw)))));

  let draft = game.initialState();
  draft.offer = game.createOffer(draft.squad, game.random(4));
  draft = game.selectPlayer(draft, draft.offer.players[0], 4);
  draft.offer = game.createOffer(draft.squad, game.random(7));
  const completed = game.completeDraft(draft, game.random(23));
  record('partial draft completion retains picked and offered assignments', completed);
  let tournament = game.startTournament(completed.squad, completed.teamName, 831, completed.traits, completed.profiles);
  const save = () => ({...completed, phase: tournament.round === 11 ? 'results' : 'tournament', tournament});
  for (let round = 0; round < 11; round++) {
    const fixtures = game.roundFixtures(tournament);
    if (round % 3 === 0) tournament = game.rotateReserve(tournament, round % 4);
    if (round % 3 === 1) tournament = game.setBoardOrder(tournament, tournament.squad.slice(0, 4).reverse());
    if (round % 3 === 2) tournament = game.applyRecommendedLineup(tournament);
    record(`round ${round + 1} fixtures`, fixtures);
    record(`round ${round + 1} forecast`, game.previewRound(tournament));
    record(`round ${round + 1} recommended lineup`, game.recommendedLineup(tournament));
    record(`round ${round + 1} validation and restore identity`, [game.validSave(save()), game.restoreSave(save())?.tournament === tournament]);
    tournament = game.simulateRound(tournament);
  }
  record('manually rotated completed tournament', tournament);
  record('completed standings', game.standings(tournament));
  record('completed save round trip', game.restoreSave(JSON.parse(JSON.stringify(save()))));
  const mutations = [
    s => {s.version = 3;}, s => {s.rulesVersion += '/old';},
    s => {s.catalogueRelease = 'old';}, s => {s.tournament.loads[s.tournament.squad[0]]++;},
    s => {s.tournament.rounds[2][0].boards[0].white = !s.tournament.rounds[2][0].boards[0].white;},
    s => {s.tournament.rounds[3][0].boards[0].a.formBonus++;},
    s => {s.tournament.teams[1].history[0].points = 0.25;},
  ];
  record('invalid saves reject without throwing or restoring', mutations.map(mutate => {
    const changed = structuredClone(save()); mutate(changed);
    return [game.validSave(changed), game.restoreSave(changed)];
  }));
  record('Quick Sim fixed-seed result', game.quickSim(draft, 831));
  const finishedTournament = tournament;
  const changedCatalogue = structuredClone(catalogue);
  changedCatalogue.metadata.release = 'characterization-reconfigured';
  for (const player of changedCatalogue.players) {
    const change = player.eraAdjustment < 150 ? 1 : -1;
    player.rating += change; player.eraAdjustment += change;
  }
  const byId = new Map([...changedCatalogue.players,...changedCatalogue.opponentPool.players].map(p => [p.id, p]));
  for (const opponent of changedCatalogue.opponents) opponent.rating = Math.round(opponent.players.slice(0, 4).reduce((sum, id) => sum + byId.get(id).rating, 0) / 4);
  game.configureCatalogue(changedCatalogue);
  record('catalogue live exports and lookups after reconfiguration', [game.CATALOGUE, game.NATIONS, game.PLAYERS, game.OPPONENTS, game.playerById(completed.squad[0]), game.nationById('USA-2026')]);
  record('planner after catalogue reconfiguration', game.planLineup(tournament.teams[0]));
  game.configureCatalogue(catalogue);
  tournament = finishedTournament;


  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const previousUI = structuredClone(ui);
  const document = markupReceiver();
  Object.defineProperty(globalThis, 'document', {value: document, configurable: true});
  // Fix the date text while preserving the options the view supplies. Dates
  // themselves are independently covered by run-history tests.
  const dateString = Date.prototype.toLocaleDateString;
  Date.prototype.toLocaleDateString = function(locale, options) {return JSON.stringify([this.toISOString(), locale, options]);};
  const dialog = (name, render) => {
    document.querySelector('#dialog-content').innerHTML = '';
    render(); record(name, document.querySelector('#dialog-content').innerHTML);
  };
  try {
    ui.state = draft;
    for (const mode of ['classic', 'expert']) {
      ui.state = {...draft, mode};
      record(`draft markup ${mode}`, renderDraft());
      dialog(`draft comparison markup ${mode}`, compareDraft);
      dialog(`profiles markup ${mode}`, catalogueUI.teamProfiles);
    }
    ui.state = completed;
    for (const name of ['ratingGuide', 'traitsGuide', 'rules', 'allTimeField']) dialog(`${name} markup`, catalogueUI[name]);
    dialog('national source markup', () => catalogueUI.snapshotSource('USA-2026'));
    dialog('Legends source markup', () => catalogueUI.snapshotSource(game.NATIONS.find(n => n.kind === 'legends').id));
    dialog('archive markup', catalogueUI.archive);
    for (const year of [2026, 1930, 1944]) {
      catalogueUI.renderArchiveYear(year);
      record(`archive year markup ${year}`, document.querySelector('#archive-countries').innerHTML);
    }
    dialog('player explorer markup', catalogueUI.playerExplorer);
    record('player explorer results', document.querySelector('#explorer-results').innerHTML);
    record('player explorer count', document.querySelector('#explorer-count').textContent);
    dialog('player history markup', () => catalogueUI.playerHistory('fide:1503014'));
    ui.state = {...completed, phase: 'tournament', tournament: game.startTournament(completed.squad, completed.teamName, 831, completed.traits, completed.profiles)};
    record('tournament before round one markup', renderTournament());
    dialog('match preparation markup', matchPreparation);
    ui.state.tournament = game.simulateRound(ui.state.tournament);
    for (const view of ['matches', 'standings']) {
      ui.view = view;
      record(`active tournament markup ${view}`, renderTournament());
    }
    dialog('active opponent markup', () => catalogueUI.allTimeTeam(game.OPPONENTS[0].id));
    ui.state = save();
    ui.view = 'matches';
    record('results markup', renderTournament());
    // Report IDs hash probabilities too; stabilize this markup fixture's input.
    const run = snapshotRun(normalize(ui.state), '2026-10-30T00:00:00.000Z');
    ui.bestRuns = [run];
    for (const view of ['matches', 'story', 'standings', 'squad']) {
      ui.runView = view;
      dialog(`archived report markup ${view}`, () => runDetails(run.id));
    }
  } finally {
    Object.assign(ui, previousUI);
    Date.prototype.toLocaleDateString = dateString;
    if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument);
    else delete globalThis.document;
  }
  return observed;
}
