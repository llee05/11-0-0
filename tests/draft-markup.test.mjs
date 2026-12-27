// Draft and squad markup: the Classic squad estimate on offer cards, the
// aligned candidate comparison and Expert privacy. A Node markup harness
// receives generated strings; browser layout is covered by the QA scripts.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../dist/engine.js';
import {readCatalogue} from '../server/catalog.mjs';
import {openDatabase} from '../server/sqlite.mjs';
import {ui} from '../dist/app-state.js';
import {renderDraft, compareDraft} from '../dist/app-draft.js';
import {renderTournament} from '../dist/app-tournament.js';

const db = openDatabase(':memory:');
try {game.configureCatalogue(await readCatalogue(db));} finally {db.close();}

const nodes = new Map();
Object.defineProperty(globalThis, 'document', {configurable: true, value: {
  activeElement: {dataset: {}},
  querySelector(selector) {
    if (!nodes.has(selector)) nodes.set(selector, {innerHTML: '', open: false, scrollTop: 0,
      classList: {toggle() {}}, focus() {}, showModal() {this.open = true;}});
    return nodes.get(selector);
  },
}});
const comparison = () => {compareDraft(); return document.querySelector('#dialog-content').innerHTML;};

let draft = game.initialState();
draft.offer = game.createOffer(draft.squad, game.random(4));
draft = game.selectPlayer(draft, draft.offer.players[0], 0);
draft.offer = game.createOffer(draft.squad, game.random(7));

test('Classic offer cards show the shared squad estimate and mark Quick Draft’s pick', () => {
  ui.state = {...draft, mode: 'classic'};
  const html = renderDraft();
  const estimates = game.draftEstimates(draft.offer, draft.squad, draft.traits, draft.profiles);
  const shown = [...html.matchAll(/candidate-estimate( best)?"><b>([\d.]+)%<\/b>/g)];
  assert.equal(shown.length, draft.offer.players.filter(id => game.canDraft(game.playerById(id), draft.squad)).length);
  assert.equal(shown.filter(match => match[1]).length, 1);
  const best = shown.find(match => match[1])[2];
  assert.equal(best, (estimates[0].value * 100).toFixed(1));
});

test('the comparison gives every card the same seven aligned rows', () => {
  ui.state = {...draft, mode: 'classic'};
  const html = comparison();
  const cards = html.split('<article class="comparison-card').slice(1);
  assert.equal(cards.length, 5);
  for (const card of cards) {
    for (const part of ['<header>', 'class="comparison-rating"', 'class="comparison-estimate"', 'class="comparison-trait"',
      'class="comparison-profile"', 'class="comparison-notes"', 'data-action="pick"']) assert.ok(card.includes(part), part);
    assert.match(card, /load a game/);
    assert.match(card, /Elo daily swing/);
  }
  assert.equal((html.match(/comparison-card best-estimate/g) || []).length, 1);
  assert.doesNotMatch(html, /Starting form|Workload per game/);
});

test('Expert hides rating-derived estimates on offer cards and in the comparison', () => {
  ui.state = {...draft, mode: 'expert'};
  for (const html of [renderDraft(), comparison()]) {
    assert.doesNotMatch(html, /candidate-estimate|squad estimate|squad fit|best-estimate|\d{4}<\/strong> game Elo/);
  }
});

test('draft rank labels belong to Classic and every mode keeps the assigned offer order', () => {
  const saved = JSON.stringify(draft);
  for (const mode of ['classic', 'expert']) {
    ui.state = {...draft, mode};
    for (const html of [renderDraft(), comparison()]) {
      const ids = [...html.matchAll(/data-action="pick" data-id="([^"]+)"/g)].map(match => match[1]);
      assert.deepEqual(ids, draft.offer.players);
      const ranks = [...html.matchAll(/#(\d+) · /g)].map(match => Number(match[1]));
      assert.deepEqual(ranks, mode === 'classic' ? ids.map(id => game.playerById(id).rank) : []);
      if (mode === 'expert') assert.doesNotMatch(html, /&quot;(?:rating|rawRating)&quot;:/);
    }
  }
  assert.equal(JSON.stringify(draft), saved);
});

test('the squad column uses sentence-case readouts and hides decorative status marks', () => {
  const completed = game.completeDraft(draft, game.random(23));
  const tournament = game.startTournament(completed.squad, completed.teamName, 831, completed.traits, completed.profiles);
  ui.state = {...completed, phase: 'tournament', tournament: game.simulateRound(tournament)};
  ui.view = 'matches';
  const html = renderTournament().split('<div class="live-squad">')[1];
  assert.match(html, /\d{4} game Elo · \d{4} source/);
  assert.doesNotMatch(html, /CONSECUTIVE ROUNDS|GAME ELO ·/);
  assert.equal((html.match(/class="energy[^"]*" aria-hidden="true"/g) || []).length, 5);
});
